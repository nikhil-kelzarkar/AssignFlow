import { compileBranchTree, diffTrees, evaluateIssue } from './branch-engine.js';

const DEFAULT_CONFIG = {
  "jiraHostPattern": "https://*.atlassian.net/*",
  "confluenceUrl": "",
  "confluencePageId": "",
  "componentSelector": "[data-testid=\"issue.views.field.multi-select.components\"] a, [data-field-id=\"components\"] span",
  "worldRegionSelector": "[data-field-name=\"World Region\"] [data-testid*=\"field-value\"], [data-testid*=\"world-region\"]",
  "subRegionSelector": "[data-field-name=\"Sub-Region\"] [data-testid*=\"field-value\"], [data-testid*=\"sub-region\"]",
  "assigneeSelector": "[data-testid=\"issue.views.field.user.assignee\"]",
  "alwaysCheckFresh": true,
  "includeSecondaryComponents": true,
  "showInPageOverlay": true,
  "preferJiraApiAssign": true,
  "showWorkloadHint": false,
  "aliases": [
    {
      "id": "al-comp-auth",
      "scope": "component",
      "canonical": "Identity & Auth",
      "aliases": [
        "Auth",
        "SSO",
        "IAM",
        "Identity",
        "Login"
      ]
    },
    {
      "id": "al-wr-na",
      "scope": "worldRegion",
      "canonical": "NA",
      "aliases": [
        "North America",
        "Americas",
        "NORAM",
        "US & Canada"
      ]
    },
    {
      "id": "al-wr-emea",
      "scope": "worldRegion",
      "canonical": "EMEA",
      "aliases": [
        "EU",
        "Europe",
        "Europe & Middle East"
      ]
    },
    {
      "id": "al-sr-uki",
      "scope": "subRegion",
      "canonical": "UK & Ireland",
      "aliases": [
        "UK&I",
        "UK",
        "United Kingdom",
        "Great Britain",
        "GB",
        "IE"
      ]
    },
    {
      "id": "al-sr-use",
      "scope": "subRegion",
      "canonical": "US-East",
      "aliases": [
        "US East",
        "USEast",
        "NA-East",
        "East Coast"
      ]
    },
    {
      "id": "al-sr-usw",
      "scope": "subRegion",
      "canonical": "US-West",
      "aliases": [
        "US West",
        "USWest",
        "NA-West",
        "West Coast"
      ]
    }
  ]
};
const SEED_SNAPSHOT = {"versionNumber":1,"pageTitle":"QA Bug Assignee & Component Precedence Matrix","precedence":[{"component":"Payments","rank":1,"rationale":"Transaction failures and settlement defects carry direct revenue and compliance risk."},{"component":"Identity & Auth","rank":2,"rationale":"Sign-in, SSO, and token issues block access across downstream product areas."},{"component":"Checkout","rank":3,"rationale":"Cart, tax, and order placement bugs affect active buyer conversion."},{"component":"Search","rank":4,"rationale":"Indexing and query relevance bugs degrade discovery without blocking checkout."},{"component":"Notifications","rank":5,"rationale":"Email, SMS, and webhook alerts are handled after core flow owners are evaluated."}],"rules":[{"id":"r-pay-na-use","component":"Payments","worldRegion":"NA","subRegion":"US-East","primaryAssignee":"Maya Krishnan","primaryEmail":"m.krishnan@company.example","backupAssignee":"David Okafor","backupEmail":"d.okafor@company.example","teamName":"Core Payments","notes":"Primary owner for Stripe ACH & card settlement in US-East.","primaryAvailable":true},{"id":"r-pay-na-usw","component":"Payments","worldRegion":"NA","subRegion":"US-West","primaryAssignee":"Hannah Lindqvist","primaryEmail":"h.lindqvist@company.example","backupAssignee":"Maya Krishnan","backupEmail":"m.krishnan@company.example","teamName":"Core Payments","notes":"Handles wallet checkout & PST-hour gateway escalations.","primaryAvailable":true},{"id":"r-pay-na-any","component":"Payments","worldRegion":"NA","subRegion":"*","primaryAssignee":"David Okafor","primaryEmail":"d.okafor@company.example","backupAssignee":"Maya Krishnan","backupEmail":"m.krishnan@company.example","teamName":"Core Payments NA","notes":"Regional triage lead when sub-region is Canada or unspecified.","primaryAvailable":true},{"id":"r-pay-emea-dach","component":"Payments","worldRegion":"EMEA","subRegion":"DACH","primaryAssignee":"Lukas Weber","primaryEmail":"l.weber@company.example","backupAssignee":"Priya Nair","backupEmail":"p.nair@company.example","teamName":"EMEA FinOps","notes":"SEPA, Klarna, and German VAT invoicing flows.","primaryAvailable":false},{"id":"r-pay-emea-uki","component":"Payments","worldRegion":"EMEA","subRegion":"UK & Ireland","primaryAssignee":"Sophie Bennett","primaryEmail":"s.bennett@company.example","backupAssignee":"Priya Nair","backupEmail":"p.nair@company.example","teamName":"EMEA FinOps","notes":"Faster Payments, GBP reconciliation, and PSD2 SCA.","primaryAvailable":true},{"id":"r-pay-emea-any","component":"Payments","worldRegion":"EMEA","subRegion":"*","primaryAssignee":"Priya Nair","primaryEmail":"p.nair@company.example","backupAssignee":"Sophie Bennett","backupEmail":"s.bennett@company.example","teamName":"EMEA FinOps","notes":"Default EMEA payments lead for Nordics, Benelux, and Southern Europe.","primaryAvailable":true},{"id":"r-pay-apac-in","component":"Payments","worldRegion":"APAC","subRegion":"India","primaryAssignee":"Rohan Kulkarni","primaryEmail":"r.kulkarni@company.example","backupAssignee":"Kenji Takahashi","backupEmail":"k.takahashi@company.example","teamName":"APAC Billing","notes":"UPI, RuPay, and RBI e-mandate recurring billing.","primaryAvailable":true},{"id":"r-pay-apac-any","component":"Payments","worldRegion":"APAC","subRegion":"*","primaryAssignee":"Kenji Takahashi","primaryEmail":"k.takahashi@company.example","backupAssignee":"Rohan Kulkarni","backupEmail":"r.kulkarni@company.example","teamName":"APAC Billing","notes":"Covers Japan, ANZ, and Southeast Asia settlement rails.","primaryAvailable":true},{"id":"r-pay-global","component":"Payments","worldRegion":"*","subRegion":"*","primaryAssignee":"Elena Morales","primaryEmail":"e.morales@company.example","backupAssignee":"Maya Krishnan","backupEmail":"m.krishnan@company.example","teamName":"Payments Staff","notes":"Global fallback for LATAM or unmapped payment gateways.","primaryAvailable":true},{"id":"r-auth-na-use","component":"Identity & Auth","worldRegion":"NA","subRegion":"US-East","primaryAssignee":"Marcus Vance","primaryEmail":"m.vance@company.example","backupAssignee":"Amina Hassan","backupEmail":"a.hassan@company.example","teamName":"Access Platform","notes":"SAML 2.0 enterprise SSO and MFA challenge bugs.","primaryAvailable":true},{"id":"r-auth-emea-dach","component":"Identity & Auth","worldRegion":"EMEA","subRegion":"DACH","primaryAssignee":"Clara Hofmann","primaryEmail":"c.hofmann@company.example","backupAssignee":"Amina Hassan","backupEmail":"a.hassan@company.example","teamName":"EU Identity","notes":"GDPR consent scopes, EU residency login endpoints.","primaryAvailable":true},{"id":"r-auth-emea-any","component":"Identity & Auth","worldRegion":"EMEA","subRegion":"*","primaryAssignee":"Amina Hassan","primaryEmail":"a.hassan@company.example","backupAssignee":"Clara Hofmann","backupEmail":"c.hofmann@company.example","teamName":"EU Identity","notes":"Default EMEA auth lead.","primaryAvailable":true},{"id":"r-auth-apac-jp","component":"Identity & Auth","worldRegion":"APAC","subRegion":"Japan","primaryAssignee":"Yuki Sato","primaryEmail":"y.sato@company.example","backupAssignee":"Marcus Vance","backupEmail":"m.vance@company.example","teamName":"APAC Access","notes":"Handles Tokyo IdP cluster and passkey fallback.","primaryAvailable":true},{"id":"r-auth-global","component":"Identity & Auth","worldRegion":"*","subRegion":"*","primaryAssignee":"Daniel Cho","primaryEmail":"d.cho@company.example","backupAssignee":"Marcus Vance","backupEmail":"m.vance@company.example","teamName":"Identity Core","notes":"Global rotation for token refresh and OAuth bugs.","primaryAvailable":true},{"id":"r-chk-na-use","component":"Checkout","worldRegion":"NA","subRegion":"US-East","primaryAssignee":"Nora Alvarez","primaryEmail":"n.alvarez@company.example","backupAssignee":"Samir Patel","backupEmail":"s.patel@company.example","teamName":"Checkout Experience","notes":"State tax calculation and shipping address validation.","primaryAvailable":true},{"id":"r-chk-emea-dach","component":"Checkout","worldRegion":"EMEA","subRegion":"DACH","primaryAssignee":"Jonas Becker","primaryEmail":"j.becker@company.example","backupAssignee":"Ananya Deshmukh","backupEmail":"a.deshmukh@company.example","teamName":"EMEA Commerce","notes":"Localized German/Austrian checkout legal disclosures.","primaryAvailable":true},{"id":"r-chk-emea-uki","component":"Checkout","worldRegion":"EMEA","subRegion":"UK & Ireland","primaryAssignee":"Oliver Grant","primaryEmail":"o.grant@company.example","backupAssignee":"Jonas Becker","backupEmail":"j.becker@company.example","teamName":"EMEA Commerce","notes":"Postcode lookup and B2B invoice PO capture.","primaryAvailable":true},{"id":"r-chk-apac-any","component":"Checkout","worldRegion":"APAC","subRegion":"*","primaryAssignee":"Mei-Ling Zhou","primaryEmail":"m.zhou@company.example","backupAssignee":"Samir Patel","backupEmail":"s.patel@company.example","teamName":"APAC Commerce","notes":"Multi-currency display and GST breakdown.","primaryAvailable":true},{"id":"r-chk-latam-br","component":"Checkout","worldRegion":"LATAM","subRegion":"Brazil","primaryAssignee":"Rafael Costa","primaryEmail":"r.costa@company.example","backupAssignee":"Nora Alvarez","backupEmail":"n.alvarez@company.example","teamName":"LATAM Commerce","notes":"CPF/CNPJ validation and Pix installment summary.","primaryAvailable":true},{"id":"r-chk-global","component":"Checkout","worldRegion":"*","subRegion":"*","primaryAssignee":"Samir Patel","primaryEmail":"s.patel@company.example","backupAssignee":"Nora Alvarez","backupEmail":"n.alvarez@company.example","teamName":"Checkout Core","notes":"Global fallback for cart state and promo engine issues.","primaryAvailable":true},{"id":"r-src-na-usw","component":"Search","worldRegion":"NA","subRegion":"US-West","primaryAssignee":"Trevor Kim","primaryEmail":"t.kim@company.example","backupAssignee":"Farah Malik","backupEmail":"f.malik@company.example","teamName":"Search Ranking","notes":"Autocomplete latency and NA facet filtering.","primaryAvailable":true},{"id":"r-src-emea-any","component":"Search","worldRegion":"EMEA","subRegion":"*","primaryAssignee":"Farah Malik","primaryEmail":"f.malik@company.example","backupAssignee":"Trevor Kim","backupEmail":"t.kim@company.example","teamName":"Search Localization","notes":"Multi-language stemming (DE/FR/ES) and synonym dictionaries.","primaryAvailable":true},{"id":"r-src-global","component":"Search","worldRegion":"*","subRegion":"*","primaryAssignee":"Liam Murphy","primaryEmail":"l.murphy@company.example","backupAssignee":"Trevor Kim","backupEmail":"t.kim@company.example","teamName":"Search Infra","notes":"Global fallback for indexing lag or zero-result spikes.","primaryAvailable":true},{"id":"r-ntf-emea-dach","component":"Notifications","worldRegion":"EMEA","subRegion":"DACH","primaryAssignee":"Ananya Deshmukh","primaryEmail":"a.deshmukh@company.example","backupAssignee":"Carlos Mendez","backupEmail":"c.mendez@company.example","teamName":"Messaging EU","notes":"Order receipt templates and German bounce handling.","primaryAvailable":true},{"id":"r-ntf-na-any","component":"Notifications","worldRegion":"NA","subRegion":"*","primaryAssignee":"Carlos Mendez","primaryEmail":"c.mendez@company.example","backupAssignee":"Grace Osei","backupEmail":"g.osei@company.example","teamName":"Messaging Core","notes":"SMS delivery rates and webhook retry queues.","primaryAvailable":true},{"id":"r-ntf-global","component":"Notifications","worldRegion":"*","subRegion":"*","primaryAssignee":"Grace Osei","primaryEmail":"g.osei@company.example","backupAssignee":"Carlos Mendez","backupEmail":"c.mendez@company.example","teamName":"Messaging Core","notes":"Global fallback for email/push delivery defects.","primaryAvailable":true}]};

async function getConfig() {
  const stored = await chrome.storage.sync.get(['assignflowConfig']);
  return { ...DEFAULT_CONFIG, ...(stored.assignflowConfig || {}) };
}

function buildConfluenceApiEndpoint(pageUrl, pageId) {
  const parsed = new URL(pageUrl);
  const match = parsed.pathname.match(/\/pages\/(\d+)/);
  const id = (pageId || '').trim() || (match ? match[1] : parsed.searchParams.get('pageId') || '');
  if (!id) return null;
  const isCloud = parsed.hostname.endsWith('.atlassian.net') || parsed.pathname.startsWith('/wiki');
  const prefix = isCloud ? '/wiki' : '';
  return parsed.origin + prefix + '/rest/api/content/' + encodeURIComponent(id) + '?expand=body.view,body.storage,version';
}

async function parseHtmlViaOffscreen(html) {
  try {
    const existing = await chrome.runtime.getContexts?.({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (!existing || existing.length === 0) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['DOM_PARSER'],
        justification: 'Parse Confluence HTML routing tables including rowspan/colspan merged cells safely.',
      });
    }
    const parsed = await chrome.runtime.sendMessage({ type: 'PARSE_CONFLUENCE_HTML_OFFSCREEN', html });
    if (parsed && Array.isArray(parsed.rules)) return parsed;
  } catch {
    // Fall through to lightweight regex fallback if offscreen unavailable
  }
  return parseRulesFallback(html);
}

function parseRulesFallback(html) {
  const rules = [];
  const precedence = [];
  const tableMatches = (html || '').match(/<table[\s\S]*?<\/table>/gi) || [];
  const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

  for (const tbl of tableMatches) {
    const rows = tbl.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    if (rows.length < 2) continue;
    const cellsOf = (r) => (r.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || []).map(strip);
    const headers = cellsOf(rows[0]).map((h) => h.toLowerCase());
    const find = (keys) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
    const cIdx = find(['component']);
    const pIdx = find(['primary', 'assignee', 'owner']);
    if (cIdx === -1 || pIdx === -1) continue;
    const wIdx = find(['world region', 'region']);
    const sIdx = find(['sub-region', 'sub region', 'subregion']);
    const bIdx = find(['backup', 'escalation']);
    const tIdx = find(['team']);
    const aIdx = find(['availability', 'status']);
    const nIdx = find(['note', 'reason']);
    for (let i = 1; i < rows.length; i++) {
      const c = cellsOf(rows[i]);
      if (!c[cIdx] || !c[pIdx]) continue;
      const avail = (c[aIdx] || '').toLowerCase();
      rules.push({
        component: c[cIdx],
        worldRegion: wIdx >= 0 ? c[wIdx] || '*' : '*',
        subRegion: sIdx >= 0 ? c[sIdx] || '*' : '*',
        primaryAssignee: c[pIdx],
        backupAssignee: bIdx >= 0 ? c[bIdx] || '' : '',
        teamName: tIdx >= 0 ? c[tIdx] || c[cIdx] : c[cIdx],
        primaryAvailable: !(avail.includes('ooo') || avail.includes('out') || avail.includes('leave')),
        notes: nIdx >= 0 ? c[nIdx] || '' : '',
      });
    }
  }
  return { precedence, rules };
}

async function recordGapIfNeeded(gap, issueKey) {
  if (!gap) return;
  const key = (gap.component + '::' + gap.worldRegion + '::' + gap.subRegion).toLowerCase();
  const stored = await chrome.storage.local.get(['assignflowGaps']);
  const gaps = Array.isArray(stored.assignflowGaps) ? stored.assignflowGaps : [];
  const idx = gaps.findIndex((g) => g.key === key);
  const now = new Date().toISOString();
  if (idx >= 0) {
    gaps[idx] = { ...gaps[idx], hitCount: (gaps[idx].hitCount || 1) + 1, lastIssueKey: issueKey || 'BUG', lastSeenAt: now };
  } else {
    gaps.unshift({ key, ...gap, hitCount: 1, lastIssueKey: issueKey || 'BUG', lastSeenAt: now });
  }
  await chrome.storage.local.set({ assignflowGaps: gaps.slice(0, 30) });
}

async function fetchFreshBranchTree(forceRefresh = false) {
  const config = await getConfig();
  const local = await chrome.storage.local.get(['compiledTree', 'lastEtag', 'lastChanges']);
  let tree =
    local.compiledTree ||
    compileBranchTree(SEED_SNAPSHOT.precedence, SEED_SNAPSHOT.rules, SEED_SNAPSHOT.versionNumber, config.aliases);
  let status = 'seed';
  let changes = Array.isArray(local.lastChanges) ? local.lastChanges : [];

  if (config.confluenceUrl) {
    const endpoint = buildConfluenceApiEndpoint(config.confluenceUrl, config.confluencePageId);
    if (endpoint && (config.alwaysCheckFresh || forceRefresh || !local.compiledTree)) {
      try {
        const headers = { Accept: 'application/json' };
        if (local.lastEtag && !forceRefresh) headers['If-None-Match'] = local.lastEtag;
        const resp = await fetch(endpoint, { headers, credentials: 'include' });
        if (resp.status === 304 && local.compiledTree) {
          status = 'verified-unchanged';
        } else if (resp.ok) {
          const json = await resp.json();
          const remoteVersion = json?.version?.number || 1;
          if (!forceRefresh && local.compiledTree && local.compiledTree.versionNumber === remoteVersion) {
            status = 'verified-unchanged';
          } else {
            const html = json?.body?.view?.value || json?.body?.storage?.value || '';
            const parsed = await parseHtmlViaOffscreen(html);
            if (parsed.rules.length > 0) {
              const nextTree = compileBranchTree(parsed.precedence, parsed.rules, remoteVersion, config.aliases);
              changes = diffTrees(local.compiledTree, nextTree);
              tree = nextTree;
              await chrome.storage.local.set({
                compiledTree: tree,
                lastEtag: resp.headers.get('etag') || '',
                lastChanges: changes,
                lastSyncedAt: new Date().toISOString(),
              });
              status = 'updated';
            }
          }
        } else {
          status = 'http-' + resp.status;
        }
      } catch {
        status = 'offline-fallback';
      }
    }
  }

  return { tree, status, changes, syncedAt: new Date().toISOString() };
}

async function assignViaJiraApi(jiraOrigin, issueKey, assigneeName) {
  if (!jiraOrigin || !issueKey || !assigneeName) return { ok: false, reason: 'missing-params' };
  try {
    // Try Jira Cloud v3 first
    const userResp = await fetch(
      jiraOrigin + '/rest/api/3/user/search?query=' + encodeURIComponent(assigneeName),
      { credentials: 'include', headers: { Accept: 'application/json' } }
    );
    if (userResp.ok) {
      const users = await userResp.json();
      const match = (users || []).find((u) => (u.displayName || '').toLowerCase() === assigneeName.toLowerCase()) || users[0];
      if (match && match.accountId) {
        const put = await fetch(
          jiraOrigin + '/rest/api/3/issue/' + encodeURIComponent(issueKey) + '/assignee',
          {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', 'X-Atlassian-Token': 'no-check' },
            body: JSON.stringify({ accountId: match.accountId }),
          }
        );
        if (put.ok) return { ok: true, method: 'jira-cloud-v3', assignedTo: match.displayName || assigneeName };
      }
    }

    // Fallback to Jira Server/Data Center v2
    const v2UserResp = await fetch(
      jiraOrigin + '/rest/api/2/user/search?username=' + encodeURIComponent(assigneeName),
      { credentials: 'include', headers: { Accept: 'application/json' } }
    );
    if (v2UserResp.ok) {
      const users = await v2UserResp.json();
      const match = (users || []).find((u) => (u.displayName || '').toLowerCase() === assigneeName.toLowerCase()) || users[0];
      if (match && match.name) {
        const put = await fetch(
          jiraOrigin + '/rest/api/2/issue/' + encodeURIComponent(issueKey) + '/assignee',
          {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', 'X-Atlassian-Token': 'no-check' },
            body: JSON.stringify({ name: match.name }),
          }
        );
        if (put.ok) return { ok: true, method: 'jira-server-v2', assignedTo: match.displayName || assigneeName };
      }
    }
    return { ok: false, reason: 'api-unavailable' };
  } catch {
    return { ok: false, reason: 'network-error' };
  }
}

async function fetchWorkloadCounts(jiraOrigin, names) {
  const counts = {};
  if (!jiraOrigin || !Array.isArray(names) || names.length === 0) return counts;
  await Promise.all(
    names.slice(0, 6).map(async (name) => {
      try {
        const safeName = name.replace(/["\\]/g, '');
        const jql = 'issuetype = Bug AND statusCategory != Done AND assignee ~ "' + safeName + '"';
        const resp = await fetch(
          jiraOrigin + '/rest/api/2/search?maxResults=0&jql=' + encodeURIComponent(jql),
          { credentials: 'include', headers: { Accept: 'application/json' } }
        );
        if (resp.ok) {
          const data = await resp.json();
          if (typeof data.total === 'number') counts[name] = data.total;
        }
      } catch {
        // Ignore workload errors silently
      }
    })
  );
  return counts;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SUGGEST_ASSIGNEES') {
    (async () => {
      const config = await getConfig();
      const { tree, status, changes, syncedAt } = await fetchFreshBranchTree(Boolean(message.forceRefresh));
      const evaluation = evaluateIssue(tree, message.issue || {}, config.includeSecondaryComponents);
      await recordGapIfNeeded(evaluation.missingGap, message.issue?.issueKey);

      let workloads = {};
      if (config.showWorkloadHint && message.jiraOrigin && evaluation.suggestions.length > 0) {
        workloads = await fetchWorkloadCounts(
          message.jiraOrigin,
          evaluation.suggestions.map((s) => s.assignee)
        );
      }

      sendResponse({
        ok: true,
        status,
        changes,
        syncedAt,
        versionNumber: tree.versionNumber,
        preferJiraApiAssign: config.preferJiraApiAssign !== false,
        workloads,
        evaluation,
      });
    })();
    return true;
  }

  if (message.type === 'ASSIGN_VIA_JIRA_API') {
    (async () => {
      const config = await getConfig();
      if (config.preferJiraApiAssign === false) {
        sendResponse({ ok: false, reason: 'disabled' });
        return;
      }
      const origin = message.jiraOrigin || (sender.tab?.url ? new URL(sender.tab.url).origin : '');
      const result = await assignViaJiraApi(origin, message.issueKey, message.assignee);
      sendResponse(result);
    })();
    return true;
  }

  if (message.type === 'TEST_CONFLUENCE_CONNECTION') {
    (async () => {
      const res = await fetchFreshBranchTree(true);
      sendResponse({
        ok: res.status === 'updated' || res.status === 'verified-unchanged' || res.status === 'seed',
        status: res.status,
        versionNumber: res.tree.versionNumber,
        ruleCount: res.tree.totalRules,
        changes: res.changes,
      });
    })();
    return true;
  }
});
