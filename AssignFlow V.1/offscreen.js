// Uses real DOMParser inside an MV3 Offscreen Document to expand rowspan/colspan merged Confluence tables safely.
function normHeader(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function normToken(v) {
  const clean = String(v || '').trim();
  if (!clean) return '*';
  const low = clean.toLowerCase();
  if (low === '*' || low === 'all' || low === 'any' || low === 'global' || low === 'default') return '*';
  return clean;
}

function parseAvail(v) {
  const low = String(v || '').toLowerCase().trim();
  if (!low) return true;
  return !(low.includes('ooo') || low.includes('out') || low.includes('leave') || low.includes('away') || low === 'no' || low === 'false');
}

function cellText(cell) {
  const clone = cell.cloneNode(true);
  clone.querySelectorAll('table, script, style').forEach((el) => el.remove());
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

function directRows(table) {
  const rows = [];
  for (const child of Array.from(table.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'tr') rows.push(child);
    else if (tag === 'thead' || tag === 'tbody' || tag === 'tfoot') {
      for (const inner of Array.from(child.children)) {
        if (inner.tagName.toLowerCase() === 'tr') rows.push(inner);
      }
    }
  }
  return rows;
}

function expandTable(table) {
  const rows = directRows(table);
  const grid = [];
  for (let r = 0; r < rows.length; r++) {
    if (!grid[r]) grid[r] = [];
    const cells = Array.from(rows[r].children).filter((el) => {
      const t = el.tagName.toLowerCase();
      return t === 'td' || t === 'th';
    });
    let c = 0;
    for (const cell of cells) {
      while (grid[r][c] !== undefined) c++;
      const text = cellText(cell);
      const colSpan = Math.max(1, Math.min(50, parseInt(cell.getAttribute('colspan') || '1', 10) || 1));
      const rowSpan = Math.max(1, Math.min(500, parseInt(cell.getAttribute('rowspan') || '1', 10) || 1));
      for (let dr = 0; dr < rowSpan; dr++) {
        const tr = r + dr;
        if (!grid[tr]) grid[tr] = [];
        for (let dc = 0; dc < colSpan; dc++) {
          if (grid[tr][c + dc] === undefined) grid[tr][c + dc] = text;
        }
      }
      c += colSpan;
    }
  }
  return grid;
}

function parseConfluenceHtml(html) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  const precedence = [];
  const rules = [];

  for (const table of tables) {
    const grid = expandTable(table);
    if (grid.length < 2) continue;

    let hIdx = 0;
    for (let r = 0; r < Math.min(3, grid.length - 1); r++) {
      if ((grid[r] || []).some((cell) => normHeader(cell).includes('component'))) {
        hIdx = r;
        break;
      }
    }

    const headers = (grid[hIdx] || []).map(normHeader);
    const find = (keys) => headers.findIndex((h) => keys.some((k) => h === k || h.includes(k)));

    const isPrec =
      table.getAttribute('data-table-type') === 'precedence' ||
      (find(['rank', 'priority', 'order', 'precedence']) !== -1 &&
        find(['component']) !== -1 &&
        find(['assignee', 'owner']) === -1);

    if (isPrec) {
      const rIdx = find(['rank', 'priority', 'order', 'precedence']);
      const cIdx = find(['component']);
      const nIdx = find(['rationale', 'reason', 'note', 'description']);
      for (let i = hIdx + 1; i < grid.length; i++) {
        const row = grid[i] || [];
        const comp = (row[cIdx] || '').trim();
        if (!comp) continue;
        precedence.push({
          rank: parseInt(row[rIdx], 10) || i,
          component: comp,
          rationale: (nIdx >= 0 ? row[nIdx] : '') || '',
        });
      }
      continue;
    }

    const cIdx = find(['component']);
    const wIdx = find(['world region', 'worldregion', 'region', 'geo']);
    const sIdx = find(['sub region', 'subregion', 'sub-region', 'country', 'territory']);
    const pIdx = find(['primary assignee', 'primary', 'assignee', 'owner']);
    const bIdx = find(['backup', 'secondary', 'escalation']);
    const tIdx = find(['team', 'squad', 'group']);
    const aIdx = find(['availability', 'status', 'active', 'ooo']);
    const nIdx = find(['note', 'notes', 'reason', 'scope']);

    if (cIdx === -1 || pIdx === -1) continue;

    for (let i = hIdx + 1; i < grid.length; i++) {
      const row = grid[i] || [];
      const component = (row[cIdx] || '').trim();
      const primaryAssignee = (row[pIdx] || '').trim();
      if (!component || !primaryAssignee) continue;
      rules.push({
        component,
        worldRegion: normToken(wIdx >= 0 ? row[wIdx] : '*'),
        subRegion: normToken(sIdx >= 0 ? row[sIdx] : '*'),
        primaryAssignee,
        backupAssignee: bIdx >= 0 ? (row[bIdx] || '').trim() : '',
        teamName: tIdx >= 0 ? (row[tIdx] || '').trim() || component : component,
        primaryAvailable: aIdx >= 0 ? parseAvail(row[aIdx]) : true,
        notes: nIdx >= 0 ? (row[nIdx] || '').trim() : '',
      });
    }
  }

  return { precedence, rules };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'PARSE_CONFLUENCE_HTML_OFFSCREEN') {
    sendResponse(parseConfluenceHtml(message.html || ''));
    return true;
  }
});
