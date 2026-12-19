const fields = ['confluenceUrl', 'confluencePageId', 'componentSelector', 'worldRegionSelector', 'subRegionSelector', 'assigneeSelector'];
const checks = ['showInPageOverlay', 'preferJiraApiAssign', 'showWorkloadHint', 'alwaysCheckFresh', 'includeSecondaryComponents'];
const statusEl = document.getElementById('status');
const gapsBox = document.getElementById('gaps-box');

function loadGaps() {
  chrome.storage.local.get(['assignflowGaps'], (res) => {
    const gaps = Array.isArray(res.assignflowGaps) ? res.assignflowGaps : [];
    gapsBox.replaceChildren();
    if (!gaps.length) {
      gapsBox.textContent = 'No missing-rule gaps recorded yet.';
      return;
    }
    gaps.forEach((g) => {
      const line = document.createElement('div');
      line.style.padding = '3px 0';
      line.textContent = g.component + ' / ' + g.worldRegion + ' / ' + g.subRegion + ' — ' + g.hitCount + ' hit(s) · Last: ' + g.lastIssueKey + ' (' + g.reason + ')';
      gapsBox.appendChild(line);
    });
  });
}

chrome.storage.sync.get(['assignflowConfig'], (res) => {
  const cfg = res.assignflowConfig || {};
  fields.forEach((f) => { if (cfg[f] !== undefined) document.getElementById(f).value = cfg[f]; });
  checks.forEach((c) => {
    document.getElementById(c).checked = c === 'showWorkloadHint' ? Boolean(cfg[c]) : cfg[c] !== false;
  });
});
loadGaps();

document.getElementById('save-btn').addEventListener('click', () => {
  chrome.storage.sync.get(['assignflowConfig'], (res) => {
    const cfg = { ...(res.assignflowConfig || {}) };
    fields.forEach((f) => { cfg[f] = document.getElementById(f).value.trim(); });
    checks.forEach((c) => { cfg[c] = document.getElementById(c).checked; });
    chrome.storage.sync.set({ assignflowConfig: cfg }, () => {
      statusEl.textContent = 'Settings saved.';
    });
  });
});

document.getElementById('test-cf-btn').addEventListener('click', () => {
  statusEl.textContent = 'Testing Confluence connection…';
  chrome.runtime.sendMessage({ type: 'TEST_CONFLUENCE_CONNECTION' }, (resp) => {
    if (!resp) {
      statusEl.textContent = 'Extension worker did not respond.';
      return;
    }
    statusEl.textContent = 'Status: ' + resp.status + ' · Version v' + resp.versionNumber + ' · ' + resp.ruleCount + ' rule(s) compiled.';
  });
});

document.getElementById('export-btn').addEventListener('click', () => {
  chrome.storage.sync.get(['assignflowConfig'], (res) => {
    const blob = new Blob([JSON.stringify({ schema: 'assignflow-config-v1', config: res.assignflowConfig || {} }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'assignflow-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
});

document.getElementById('import-btn').addEventListener('click', () => document.getElementById('import-file').click());
document.getElementById('import-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const json = JSON.parse(await file.text());
    const cfg = json.config || json;
    chrome.storage.sync.set({ assignflowConfig: cfg }, () => {
      fields.forEach((f) => { if (typeof cfg[f] === 'string') document.getElementById(f).value = cfg[f]; });
      checks.forEach((c) => { if (typeof cfg[c] === 'boolean') document.getElementById(c).checked = cfg[c]; });
      statusEl.textContent = 'Imported config from ' + file.name + '.';
    });
  } catch {
    statusEl.textContent = 'Invalid JSON config file.';
  }
});

document.getElementById('clear-gaps-btn').addEventListener('click', () => {
  chrome.storage.local.set({ assignflowGaps: [] }, loadGaps);
});
