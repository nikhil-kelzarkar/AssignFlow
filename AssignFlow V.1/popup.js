const syncMeta = document.getElementById('sync-meta');
const diffBanner = document.getElementById('diff-banner');
const fieldComponents = document.getElementById('field-components');
const fieldWorld = document.getElementById('field-world');
const fieldSub = document.getElementById('field-sub');
const listEl = document.getElementById('suggestions-list');
const refreshBtn = document.getElementById('refresh-btn');
const pickBtn = document.getElementById('pick-btn');

function renderSuggestions(response, tab, issue) {
  listEl.replaceChildren();
  const ev = response.evaluation;
  syncMeta.textContent = 'Confluence v' + response.versionNumber + ' · ' + response.status + ' · ' + ev.prunedRules + ' rules pruned';

  if (Array.isArray(response.changes) && response.changes.length > 0) {
    diffBanner.textContent = 'Updated: ' + response.changes[0];
    diffBanner.classList.remove('hidden');
  } else {
    diffBanner.classList.add('hidden');
  }

  if (!ev.suggestions.length) {
    const empty = document.createElement('p');
    empty.className = 'meta';
    empty.textContent = 'No matching assignee branch found for this issue.';
    listEl.appendChild(empty);
    return;
  }

  const origin = tab?.url ? new URL(tab.url).origin : '';

  ev.suggestions.forEach((s, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    const head = document.createElement('div');
    head.className = 'card-head';
    const name = document.createElement('span');
    name.className = 'name';
    const wl = response.workloads && typeof response.workloads[s.assignee] === 'number'
      ? ' · ' + response.workloads[s.assignee] + ' open'
      : '';
    name.textContent = idx + 1 + '. ' + s.assignee + wl;
    const role = document.createElement('span');
    role.className = 'role';
    role.textContent = s.roleLabel + (s.available ? '' : ' (OOO)');
    head.appendChild(name);
    head.appendChild(role);

    const reason = document.createElement('p');
    reason.className = 'reason';
    reason.textContent = s.reason;

    const btn = document.createElement('button');
    btn.className = 'btn-primary';
    btn.type = 'button';
    btn.textContent = response.preferJiraApiAssign ? 'Assign in Jira' : 'Assign / Copy';
    btn.addEventListener('click', () => {
      if (response.preferJiraApiAssign && origin && issue.issueKey) {
        btn.textContent = 'Assigning…';
        chrome.runtime.sendMessage(
          { type: 'ASSIGN_VIA_JIRA_API', jiraOrigin: origin, issueKey: issue.issueKey, assignee: s.assignee },
          (apiRes) => {
            if (apiRes && apiRes.ok) {
              btn.textContent = 'Assigned via Jira API';
            } else if (tab?.id) {
              chrome.tabs.sendMessage(tab.id, { type: 'APPLY_ASSIGNEE', assignee: s.assignee }, () => {
                btn.textContent = 'Copied & Opened';
              });
            }
          }
        );
      } else if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'APPLY_ASSIGNEE', assignee: s.assignee }, () => {
          btn.textContent = 'Copied & Applied';
        });
      }
    });

    const btnRow = document.createElement('div');
    btnRow.className = 'btn-row';
    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn-secondary';
    copyBtn.type = 'button';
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

    card.appendChild(head);
    card.appendChild(reason);
    card.appendChild(btnRow);
    listEl.appendChild(card);
  });
}

async function run(forceRefresh = false) {
  syncMeta.textContent = 'Verifying latest Confluence page…';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const origin = tab?.url ? new URL(tab.url).origin : '';
  const fallbackIssue = { issueKey: 'BUG-SAMPLE', components: ['Payments', 'Checkout'], worldRegion: 'EMEA', subRegion: 'DACH' };

  const requestSuggest = (issue) => {
    fieldComponents.textContent = issue.components.join(', ') || 'None';
    fieldWorld.textContent = issue.worldRegion || '*';
    fieldSub.textContent = issue.subRegion || '*';
    chrome.runtime.sendMessage({ type: 'SUGGEST_ASSIGNEES', issue, jiraOrigin: origin, forceRefresh }, (resp) => {
      if (resp && resp.ok) renderSuggestions(resp, tab, issue);
    });
  };

  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'READ_JIRA_ISSUE' }, (issueData) => {
      if (chrome.runtime.lastError || !issueData || !issueData.components?.length) {
        requestSuggest(fallbackIssue);
        return;
      }
      requestSuggest(issueData);
    });
  } else {
    requestSuggest(fallbackIssue);
  }
}

pickBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'START_FIELD_PICKER' });
    window.close();
  }
});
refreshBtn.addEventListener('click', () => run(true));
run(false);
