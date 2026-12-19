// Shared O(1) component precedence branch compiler with alias resolution and diffing
export function normalizeKey(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (!clean || clean === '*' || clean === 'all' || clean === 'any' || clean === 'global' || clean === 'default') {
    return '*';
  }
  return clean.replace(/\s+/g, ' ');
}

function buildAliasMap(aliases = [], scope) {
  const map = {};
  for (const entry of aliases) {
    if (!entry || entry.scope !== scope) continue;
    const cKey = normalizeKey(entry.canonical);
    if (!cKey || cKey === '*') continue;
    map[cKey] = cKey;
    for (const a of entry.aliases || []) {
      const aKey = normalizeKey(a);
      if (aKey && aKey !== '*') map[aKey] = cKey;
    }
  }
  return map;
}

function resolveAlias(raw, map) {
  const nKey = normalizeKey(raw);
  if (nKey === '*') return { key: '*', usedAlias: false };
  const mapped = map && map[nKey];
  if (mapped && mapped !== nKey) return { key: mapped, usedAlias: true, canonical: mapped };
  return { key: nKey, usedAlias: false };
}

export function compileBranchTree(precedence, rules, versionNumber = 1, aliases = []) {
  const aliasMaps = {
    component: buildAliasMap(aliases, 'component'),
    worldRegion: buildAliasMap(aliases, 'worldRegion'),
    subRegion: buildAliasMap(aliases, 'subRegion'),
  };

  const precMap = new Map();
  const sortedPrec = [...(precedence || [])].sort((a, b) => a.rank - b.rank);
  sortedPrec.forEach((p, idx) => {
    precMap.set(resolveAlias(p.component, aliasMaps.component).key, { ...p, rank: idx + 1 });
  });

  const componentMap = {};
  for (const rule of rules || []) {
    const cKey = resolveAlias(rule.component, aliasMaps.component).key;
    const wKey = resolveAlias(rule.worldRegion, aliasMaps.worldRegion).key;
    const sKey = resolveAlias(rule.subRegion, aliasMaps.subRegion).key;

    if (!componentMap[cKey]) {
      const pInfo = precMap.get(cKey);
      componentMap[cKey] = {
        component: pInfo ? pInfo.component : rule.component,
        precedenceRank: pInfo ? pInfo.rank : sortedPrec.length + Object.keys(componentMap).length + 1,
        worldRegions: {},
      };
    }
    const cBranch = componentMap[cKey];
    if (!cBranch.worldRegions[wKey]) {
      cBranch.worldRegions[wKey] = { worldRegion: wKey === '*' ? 'Global (*)' : rule.worldRegion, subRegions: {} };
    }
    const wBranch = cBranch.worldRegions[wKey];
    if (!wBranch.subRegions[sKey]) {
      wBranch.subRegions[sKey] = [];
    }
    wBranch.subRegions[sKey].push(rule);
  }

  return {
    versionNumber,
    totalRules: (rules || []).length,
    componentMap,
    aliasMaps,
    flatRules: rules || [],
    compiledAt: new Date().toISOString(),
  };
}

export function diffTrees(prevTree, nextTree) {
  if (!prevTree || !nextTree) return [];
  const changes = [];
  const keyOf = (r) => normalizeKey(r.component) + '::' + normalizeKey(r.worldRegion) + '::' + normalizeKey(r.subRegion);
  const prevMap = new Map((prevTree.flatRules || []).map((r) => [keyOf(r), r]));
  const nextMap = new Map((nextTree.flatRules || []).map((r) => [keyOf(r), r]));

  for (const [k, nr] of nextMap.entries()) {
    const old = prevMap.get(k);
    const scope = nr.component + ' / ' + nr.worldRegion + ' / ' + nr.subRegion;
    if (!old) {
      changes.push('Added ' + scope + ' -> ' + nr.primaryAssignee);
      continue;
    }
    if (old.primaryAssignee !== nr.primaryAssignee) {
      changes.push(scope + ': Primary ' + old.primaryAssignee + ' -> ' + nr.primaryAssignee);
    }
    if ((old.primaryAvailable !== false) !== (nr.primaryAvailable !== false)) {
      changes.push(nr.primaryAssignee + ' (' + scope + ') is now ' + (nr.primaryAvailable === false ? 'OOO' : 'Available'));
    }
  }
  return changes;
}

export function evaluateIssue(tree, issue, includeSecondary = true) {
  const start = performance.now();
  const aliasMaps = tree.aliasMaps || { component: {}, worldRegion: {}, subRegion: {} };
  const worldR = resolveAlias(issue.worldRegion, aliasMaps.worldRegion);
  const subR = resolveAlias(issue.subRegion, aliasMaps.subRegion);
  const nWorld = worldR.key;
  const nSub = subR.key;

  const aliasNotes = [];
  if (worldR.usedAlias) aliasNotes.push(issue.worldRegion + ' -> ' + worldR.canonical);
  if (subR.usedAlias) aliasNotes.push(issue.subRegion + ' -> ' + subR.canonical);

  const matchedComponents = [];
  const seenComps = new Set();
  for (const c of issue.components || []) {
    const cr = resolveAlias(c, aliasMaps.component);
    if (cr.usedAlias) aliasNotes.push(c + ' -> ' + cr.canonical);
    if (seenComps.has(cr.key)) continue;
    const branch = tree.componentMap[cr.key];
    if (branch) {
      seenComps.add(cr.key);
      matchedComponents.push(branch);
    }
  }
  matchedComponents.sort((a, b) => a.precedenceRank - b.precedenceRank);

  const winning = matchedComponents[0] || null;
  const toWalk = includeSecondary ? matchedComponents : winning ? [winning] : [];
  const results = [];
  const seen = new Set();
  let rulesEvaluated = 0;
  let winningHadExact = false;

  const pushUnique = (item) => {
    const key = item.assignee.toLowerCase() + '::' + item.component.toLowerCase() + '::' + item.matchType;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  for (let i = 0; i < toWalk.length; i++) {
    const cBranch = toWalk[i];
    const isPrimary = i === 0;
    const otherNames = matchedComponents.slice(1).map((m) => m.component).join(', ');
    const exactRegion = nWorld !== '*' ? cBranch.worldRegions[nWorld] : null;
    const globalRegion = cBranch.worldRegions['*'];

    if (exactRegion) {
      const exactRules = nSub !== '*' ? exactRegion.subRegions[nSub] || [] : [];
      if (exactRules.length && isPrimary) winningHadExact = true;

      for (const r of exactRules) {
        rulesEvaluated++;
        const precText = isPrimary
          ? otherNames
            ? 'Precedence #' + cBranch.precedenceRank + ' beats ' + otherNames + '. '
            : 'Precedence #' + cBranch.precedenceRank + '. '
          : 'Secondary component (#' + cBranch.precedenceRank + ', after ' + winning.component + '). ';
        const aliasSuffix = aliasNotes.length ? ' (Alias: ' + aliasNotes.join(', ') + ')' : '';

        if (r.primaryAvailable !== false) {
          pushUnique({
            assignee: r.primaryAssignee,
            teamName: r.teamName,
            roleLabel: isPrimary ? 'Primary Owner' : 'Secondary Component',
            matchType: isPrimary ? 'exact' : 'secondary-component',
            component: r.component,
            available: true,
            reason: precText + 'Exact match on [' + r.component + '] + [' + r.worldRegion + '] + [' + r.subRegion + ']. ' + (r.notes || '') + aliasSuffix,
          });
        }
        if (r.backupAssignee) {
          pushUnique({
            assignee: r.backupAssignee,
            teamName: r.teamName,
            roleLabel: 'Designated Backup',
            matchType: isPrimary ? 'backup' : 'secondary-component',
            component: r.component,
            available: true,
            reason: (r.primaryAvailable === false ? 'Promoted because ' + r.primaryAssignee + ' is OOO. ' : 'Backup alongside ' + r.primaryAssignee + '. ') +
              'Assigned for [' + r.component + '] / [' + r.worldRegion + '] / [' + r.subRegion + '].',
          });
        }
        if (r.primaryAvailable === false) {
          pushUnique({
            assignee: r.primaryAssignee,
            teamName: r.teamName,
            roleLabel: isPrimary ? 'Primary Owner' : 'Secondary Component',
            matchType: isPrimary ? 'exact' : 'secondary-component',
            component: r.component,
            available: false,
            reason: 'Exact match for [' + r.component + '] / [' + r.worldRegion + '] / [' + r.subRegion + '], currently marked OOO on Confluence.',
          });
        }
      }

      const defaultRules = exactRegion.subRegions['*'] || [];
      for (const r of defaultRules) {
        rulesEvaluated++;
        pushUnique({
          assignee: r.primaryAssignee,
          teamName: r.teamName,
          roleLabel: 'Regional Default',
          matchType: 'regional-default',
          component: r.component,
          available: r.primaryAvailable !== false,
          reason: 'Regional default for [' + r.component + '] across [' + r.worldRegion + '] (*).',
        });
      }
    }

    if (globalRegion && globalRegion.subRegions['*'] && (isPrimary || results.length < 3)) {
      for (const r of globalRegion.subRegions['*']) {
        rulesEvaluated++;
        pushUnique({
          assignee: r.primaryAssignee,
          teamName: r.teamName,
          roleLabel: 'Global Owner',
          matchType: 'global-fallback',
          component: r.component,
          available: r.primaryAvailable !== false,
          reason: 'Global component fallback for [' + r.component + '] (* / *).',
        });
      }
    }
  }

  const order = { exact: 10, backup: 20, 'regional-default': 30, 'secondary-component': 40, 'global-fallback': 60 };
  results.sort((a, b) => (a.available ? 0 : 500) + order[a.matchType] - ((b.available ? 0 : 500) + order[b.matchType]));

  let missingGap = null;
  if ((issue.components || []).length > 0 && nWorld !== '*' && nSub !== '*') {
    if (!winning || results.length === 0) {
      missingGap = { component: issue.components[0], worldRegion: issue.worldRegion, subRegion: issue.subRegion, reason: 'no-match' };
    } else if (!winningHadExact) {
      missingGap = { component: winning.component, worldRegion: issue.worldRegion, subRegion: issue.subRegion, reason: 'wildcard-fallback' };
    }
  }

  return {
    suggestions: results,
    winningComponent: winning ? winning.component : null,
    rulesEvaluated,
    prunedRules: Math.max(0, tree.totalRules - rulesEvaluated),
    aliasNotes,
    missingGap,
    lookupMs: Number((performance.now() - start).toFixed(3)),
  };
}
