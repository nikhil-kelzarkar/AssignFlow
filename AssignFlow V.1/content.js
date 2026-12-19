// Extracts [Component], [World Region], and [Sub-Region] from the active Jira Bug page,
// renders an isolated Shadow DOM drawer over Jira issues, and supports Click-to-Capture field selection.
const DEFAULT_SELECTORS = {
  "componentSelector": "[data-testid=\"issue.views.field.multi-select.components\"] a, [data-field-id=\"components\"] span",
  "worldRegionSelector": "[data-field-name=\"World Region\"] [data-testid*=\"field-value\"], [data-testid*=\"world-region\"]",
  "subRegionSelector": "[data-field-name=\"Sub-Region\"] [data-testid*=\"field-value\"], [data-testid*=\"sub-region\"]",
  "assigneeSelector": "[data-testid=\"issue.views.field.user.assignee\"]"
};

const SHOW_IN_PAGE_OVERLAY = true;
const HOST_ID = 'assignflow-jira-overlay-host';
let activeSelectors = { ...DEFAULT_SELECTORS };
let overlayEnabled = SHOW_IN_PAGE_OVERLAY;

function loadRuntimeConfig(cb) {
  chrome.storage.sync.get(['assignflowConfig'], (res) => {
    const cfg = res && res.assignflowConfig ? res.assignflowConfig : {};
    activeSelectors = {
      componentSelector: cfg.componentSelector || DEFAULT_SELECTORS.componentSelector,
      worldRegionSelector: cfg.worldRegionSelector || DEFAULT_SELECTORS.worldRegionSelector,
      subRegionSelector: cfg.subRegionSelector || DEFAULT_SELECTORS.subRegionSelector,
      assigneeSelector: cfg.assigneeSelector || DEFAULT_SELECTORS.assigneeSelector,
    };
    if (typeof cfg.showInPageOverlay === 'boolean') {
      overlayEnabled = cfg.showInPageOverlay;
    }
    if (cb) cb(cfg);
  });
}

function readMultiValues(selector) {
  try {
    const nodes = Array.from(document.querySelectorAll(selector));
    const items = [];
    for (const el of nodes) {
      const text = (el.textContent || '').trim();
      if (text) items.push(text);
    }
    return Array.from(new Set(items));
  } catch {
    return [];
  }
}

function readSingleValue(selector) {
  try {
    const el = document.querySelector(selector);
    return el ? (el.textContent || el.value || '').trim() : '';
  } catch {
    return '';
  }
}

function readIssueKey() {
  const match = window.location.pathname.match(/\/browse\/([A-Z]+-\d+)/i);
  if (match) return match[1].toUpperCase();
  const qp = new URLSearchParams(window.location.search).get('selectedIssue');
  if (qp) return qp.toUpperCase();
  const el = document.querySelector('[data-testid="issue.views.issue-base.foundation.breadcrumbs.current-issue.item"]');
  return el ? (el.textContent || '').trim() : '';
}

function readCurrentIssue() {
  return {
    issueKey: readIssueKey(),
    components: readMultiValues(activeSelectors.componentSelector),
    worldRegion: readSingleValue(activeSelectors.worldRegionSelector),
    subRegion: readSingleValue(activeSelectors.subRegionSelector),
  };
}

function isJiraIssuePage() {
  return (
    /\/browse\/[A-Z]+-\d+/i.test(window.location.pathname) ||
    window.location.search.includes('selectedIssue=') ||
    Boolean(readSingleValue(activeSelectors.assigneeSelector))
  );
}

function fallbackClickAndCopy(assignee) {
  try {
    const target = document.querySelector(activeSelectors.assigneeSelector);
    if (target) target.click();
  } catch {
    // ignore invalid selector
  }
  if (navigator.clipboard && assignee) {
    navigator.clipboard.writeText(assignee).catch(() => {});
  }
}

// Interactive Click-to-Capture selector generator for non-technical testers
function buildStableSelector(el) {
  if (!el || el.nodeType !== 1) return '';
  if (el.id && !/^\d/.test(el.id)) return '#' + CSS.escape(el.id);

  const testIdEl = el.closest('[data-testid]');
  if (testIdEl) {
    const tid = testIdEl.getAttribute('data-testid');
    if (tid) return '[data-testid="' + tid.replace(/"/g, '\\"') + '"]';
  }
  const fieldIdEl = el.closest('[data-field-id]');
  if (fieldIdEl) {
    const fid = fieldIdEl.getAttribute('data-field-id');
    if (fid) return '[data-field-id="' + fid.replace(/"/g, '\\"') + '"] span';
  }
  const fieldNameEl = el.closest('[data-field-name]');
  if (fieldNameEl) {
    const fn = fieldNameEl.getAttribute('data-field-name');
    if (fn) return '[data-field-name="' + fn.replace(/"/g, '\\"') + '"]';
  }

  const tag = el.tagName.toLowerCase();
  const cls = Array.from(el.classList || []).slice(0, 2).filter((c) => !c.includes(':'));
  return cls.length ? tag + '.' + cls.map((c) => CSS.escape(c)).join('.') : tag;
}

function startFieldPicker() {
  const steps = [
    { key: 'componentSelector', label: 'Click the Components field value on Jira' },
    { key: 'worldRegionSelector', label: 'Click the World Region field value on Jira' },
    { key: 'subRegionSelector', label: 'Click the Sub-Region field value on Jira' },
    { key: 'assigneeSelector', label: 'Click the Assignee field on Jira' },
  ];
  let idx = 0;
  const captured = {};

  const banner = document.createElement('div');
  banner.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483600;background:#0f172a;color:#fff;padding:10px 16px;border-radius:8px;font:600 13px -apple-system,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.25);';
  banner.textContent = 'AssignFlow Picker (1/4): ' + steps[0].label + ' (Esc to cancel)';
  document.body.appendChild(banner);

  let hovered = null;
  const onMove = (e) => {
    if (hovered) hovered.style.outline = '';
    if (e.target === banner) return;
    hovered = e.target;
    hovered.style.outline = '2px solid #2563eb';
  };
  const cleanup = () => {
    if (hovered) hovered.style.outline = '';
    banner.remove();
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') cleanup();
  };
  const onClick = (e) => {
    if (e.target === banner) return;
    e.preventDefault();
    e.stopPropagation();
    const sel = buildStableSelector(e.target);
    captured[steps[idx].key] = sel;
    idx++;
    if (idx >= steps.length) {
      cleanup();
      chrome.storage.sync.get(['assignflowConfig'], (res) => {
        const nextCfg = { ...(res.assignflowConfig || {}), ...captured };
        chrome.storage.sync.set({ assignflowConfig: nextCfg }, () => {
          activeSelectors = { ...activeSelectors, ...captured };
          const done = document.createElement('div');
          done.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483600;background:#15803d;color:#fff;padding:10px 16px;border-radius:8px;font:600 13px -apple-system,sans-serif;';
          done.textContent = 'AssignFlow saved all 4 Jira field selectors.';
          document.body.appendChild(done);
          setTimeout(() => done.remove(), 3000);
        });
      });
    } else {
      banner.textContent = 'AssignFlow Picker (' + (idx + 1) + '/4): ' + steps[idx].label + ' (Esc to cancel)';
    }
  };

  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
}

function mountInPageOverlay() {
  if (!overlayEnabled || !isJiraIssuePage()) return;
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483000;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; }
    .launcher { display:inline-flex;align-items:center;gap:8px;background:#0a0a0a;color:#fafafa;border:1px solid #3f3f46;border-radius:8px;padding:10px 14px;font-size:13px;font-weight:600;box-shadow:0 10px 28px rgba(0,0,0,0.65);cursor:pointer; }
    .launcher:hover { background:#18181b;border-color:#52525b; }
    .panel { width:392px;max-height:76vh;display:flex;flex-direction:column;background:#000;border:1px solid #27272a;border-radius:10px;box-shadow:0 20px 44px rgba(0,0,0,0.8);overflow:hidden;color:#fafafa; }
    .head { display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:12px 14px;border-bottom:1px solid #27272a;background:#09090b; }
    .title { margin:0;font-size:14px;font-weight:700;color:#fff; }
    .meta { margin:2px 0 0;font-size:11px;color:#a1a1aa; }
    .actions { display:flex;gap:6px; }
    .btn-ghost { background:#18181b;color:#e4e4e7;border:1px solid #3f3f46;border-radius:6px;padding:4px 8px;font-size:11.5px;cursor:pointer; }
    .btn-ghost:hover { background:#27272a; }
    .notice { padding:7px 14px;border-bottom:1px solid #1e3a8a;font-size:11px;color:#bfdbfe;background:#0b1930; }
    .fields { padding:8px 14px;border-bottom:1px solid #27272a;font-size:11.5px;color:#a1a1aa;background:#050505; }
    .body { overflow-y:auto;padding:10px 14px;display:flex;flex-direction:column;gap:10px;background:#000; }
    .card { border:1px solid #27272a;background:#0a0a0a;border-radius:7px;padding:10px; }
    .row { display:flex;justify-content:space-between;gap:8px;align-items:baseline; }
    .name { font-size:13px;font-weight:700;color:#fff; }
    .role { font-size:11px;color:#a1a1aa; }
    .reason { margin:5px 0 8px;font-size:11.5px;line-height:1.4;color:#d4d4d8; }
    .btn-primary { background:#2563eb;color:#fff;border:none;border-radius:5px;padding:5px 10px;font-size:11.5px;font-weight:600;cursor:pointer; }
    .btn-primary:hover { background:#3b82f6; }
    .btn-row { display:flex;flex-wrap:wrap;gap:6px;align-items:center; }
    .btn-copy { background:#18181b;color:#e4e4e7;border:1px solid #3f3f46;border-radius:5px;padding:4px 9px;font-size:11.5px;font-weight:500;cursor:pointer; }
    .btn-copy:hover { background:#27272a; }
    .foot { padding:8px 14px;border-top:1px solid #27272a;background:#09090b;font-size:10.5px;color:#a1a1aa;text-align:right; }
    .hidden { display:none; }
  `;
  shadow.appendChild(style);

  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'launcher';
  launcher.textContent = 'Suggest Assignee';

  const panel = document.createElement('section');
  panel.className = 'panel hidden';

  const head = document.createElement('div');
  head.className = 'head';
  const headText = document.createElement('div');
  const title = document.createElement('h2');
  title.className = 'title';
  title.textContent = 'AssignFlow';
  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent = 'Ready to check Confluence';
  headText.appendChild(title);
  headText.appendChild(meta);

  const headActions = document.createElement('div');
  headActions.className = 'actions';
  const pickBtn = document.createElement('button');
  pickBtn.type = 'button';
  pickBtn.className = 'btn-ghost';
  pickBtn.textContent = 'Pick Fields';
  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'btn-ghost';
  refreshBtn.textContent = 'Refresh';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-ghost';
  closeBtn.textContent = 'Close';
  headActions.appendChild(pickBtn);
  headActions.appendChild(refreshBtn);
  headActions.appendChild(closeBtn);
  head.appendChild(headText);
  head.appendChild(headActions);

  const diffNotice = document.createElement('div');
  diffNotice.className = 'notice hidden';
  const fields = document.createElement('div');
  fields.className = 'fields';
  const body = document.createElement('div');
  body.className = 'body';
  const foot = document.createElement('div');
  foot.className = 'foot';
  foot.textContent = 'Created by : Nikhil Kelzarkar';

  panel.appendChild(head);
  panel.appendChild(diffNotice);
  panel.appendChild(fields);
  panel.appendChild(body);
  panel.appendChild(foot);
  shadow.appendChild(launcher);
  shadow.appendChild(panel);

  function loadSuggestions(forceRefresh) {
    loadRuntimeConfig(() => {
      const issue = readCurrentIssue();
      fields.textContent =
        (issue.issueKey || 'Issue') +
        ' · Components: ' +
        (issue.components.join(', ') || 'None') +
        ' · ' +
        (issue.worldRegion || '*') +
        ' / ' +
        (issue.subRegion || '*');
      meta.textContent = 'Verifying latest Confluence page…';
      diffNotice.classList.add('hidden');
      body.replaceChildren();

      chrome.runtime.sendMessage(
        { type: 'SUGGEST_ASSIGNEES', issue, jiraOrigin: window.location.origin, forceRefresh },
        (resp) => {
          if (chrome.runtime.lastError || !resp || !resp.ok) {
            meta.textContent = 'Could not load suggestions.';
            return;
          }
          const ev = resp.evaluation;
          meta.textContent =
            'Confluence v' + resp.versionNumber + ' · ' + resp.status + ' · ' + ev.prunedRules + ' rules pruned';

          if (Array.isArray(resp.changes) && resp.changes.length > 0) {
            diffNotice.textContent = 'Updated since last check: ' + resp.changes[0];
            diffNotice.classList.remove('hidden');
          }

          if (!ev.suggestions.length) {
            const empty = document.createElement('p');
            empty.className = 'meta';
            empty.textContent = 'No matching assignee branch found for this issue.';
            body.appendChild(empty);
            return;
          }

          ev.suggestions.forEach((s, idx) => {
            const card = document.createElement('div');
            card.className = 'card';

            const row = document.createElement('div');
            row.className = 'row';
            const name = document.createElement('span');
            name.className = 'name';
            const wl = resp.workloads && typeof resp.workloads[s.assignee] === 'number'
              ? ' · ' + resp.workloads[s.assignee] + ' open'
              : '';
            name.textContent = idx + 1 + '. ' + s.assignee + wl;
            const role = document.createElement('span');
            role.className = 'role';
            role.textContent = s.roleLabel + (s.available ? '' : ' (OOO)');
            row.appendChild(name);
            row.appendChild(role);

            const reason = document.createElement('p');
            reason.className = 'reason';
            reason.textContent = s.reason;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-primary';
            btn.textContent = resp.preferJiraApiAssign ? 'Assign in Jira' : 'Assign / Copy';
            btn.addEventListener('click', () => {
              if (resp.preferJiraApiAssign && issue.issueKey) {
                btn.textContent = 'Assigning…';
                chrome.runtime.sendMessage(
                  { type: 'ASSIGN_VIA_JIRA_API', jiraOrigin: window.location.origin, issueKey: issue.issueKey, assignee: s.assignee },
                  (apiRes) => {
                    if (apiRes && apiRes.ok) {
                      btn.textContent = 'Assigned via Jira API';
                    } else {
                      fallbackClickAndCopy(s.assignee);
                      btn.textContent = 'Opened Assignee & Copied';
                    }
                  }
                );
              } else {
                fallbackClickAndCopy(s.assignee);
                btn.textContent = 'Opened Assignee & Copied';
              }
            });

            const btnRow = document.createElement('div');
            btnRow.className = 'btn-row';
            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'btn-copy';
            copyBtn.textContent = 'Copy Name';
            copyBtn.addEventListener('click', () => {
              if (navigator.clipboard && s.assignee) {
                navigator.clipboard.writeText(s.assignee).catch(() => {});
              }
              copyBtn.textContent = 'Copied';
              setTimeout(() => { copyBtn.textContent = 'Copy Name'; }, 1800);
            });

            btnRow.appendChild(btn);
            btnRow.appendChild(copyBtn);

            card.appendChild(row);
            card.appendChild(reason);
            card.appendChild(btnRow);
            body.appendChild(card);
          });
        }
      );
    });
  }

  launcher.addEventListener('click', () => {
    launcher.classList.add('hidden');
    panel.classList.remove('hidden');
    loadSuggestions(false);
  });
  closeBtn.addEventListener('click', () => {
    panel.classList.add('hidden');
    launcher.classList.remove('hidden');
  });
  refreshBtn.addEventListener('click', () => loadSuggestions(true));
  pickBtn.addEventListener('click', () => {
    panel.classList.add('hidden');
    launcher.classList.remove('hidden');
    startFieldPicker();
  });
}

let lastHref = location.href;
new MutationObserver(() => {
  if (location.href !== lastHref) {
    lastHref = location.href;
    const existing = document.getElementById(HOST_ID);
    if ((!isJiraIssuePage() || !overlayEnabled) && existing) existing.remove();
    else if (isJiraIssuePage() && overlayEnabled && !existing) mountInPageOverlay();
  }
}).observe(document.documentElement, { childList: true, subtree: true });

loadRuntimeConfig(() => {
  if (overlayEnabled) mountInPageOverlay();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'READ_JIRA_ISSUE') {
    loadRuntimeConfig(() => sendResponse(readCurrentIssue()));
    return true;
  }
  if (message.type === 'APPLY_ASSIGNEE') {
    fallbackClickAndCopy(message.assignee);
    sendResponse({ ok: true, copied: true });
    return true;
  }
  if (message.type === 'START_FIELD_PICKER') {
    startFieldPicker();
    sendResponse({ ok: true });
    return true;
  }
});
