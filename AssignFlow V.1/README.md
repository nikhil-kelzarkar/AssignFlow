# AssignFlow — Jira Bug Assignee Suggester Setup Guide

AssignFlow is a Manifest V3 Chrome extension and testing workbench that suggests ranked **Jira Bug assignees** based on **[Component]**, **[World Region]**, and **[Sub-Region]**. Before every suggestion, it checks your **Confluence** routing page for updates, compiles the rules into a fast 3-level **component precedence branch tree**, and displays a floating **Suggest Assignee** panel directly over Jira Bug issue pages (plus the toolbar popup).

## Key Capabilities

- **In-Page Jira Overlay (Shadow DOM):** Floating **Suggest Assignee** button and drawer over any Jira issue page.
- **Full Merged-Cell HTML Parsing:** Uses a Chrome MV3 Offscreen Document (`DOMParser`) to expand `rowspan`/`colspan` cells accurately.
- **Direct Jira REST Assignment:** Assigns directly via your active Jira session (`PUT /rest/api/3/issue/{key}/assignee`, with v2 fallback), falling back gracefully to opening the Assignee field + copying the name.
- **Click-to-Capture Field Picker:** Click **Pick Fields** in the overlay or popup to click Components, World Region, Sub-Region, and Assignee directly on a Jira Bug — no DevTools required.
- **Alias Mapping:** Resolves naming drift (e.g. `UK&I` -> `UK & Ireland`, `Auth` -> `Identity & Auth`) in O(1) time.
- **Confluence Change Highlights:** Flags owner/OOO updates when Confluence advances to a new version.
- **Optional Live Workload Hint:** Queries Jira for open bug counts per suggested assignee when enabled in Options.
- **Missing-Rule Gap Log & Self-Test:** Records fallback hits and validates selectors, Confluence connectivity, and config JSON.
- **Shareable Team Config JSON:** Export/import non-secret settings + aliases across your QA team.

## Quick Setup: What to Provide, Where to Provide It, and Where to Find It

| Setting | Where to Provide | Where to Find It |
| --- | --- | --- |
| **Confluence Page URL** | Web app -> **Confluence Source** -> **Live Confluence Sync**; Extension -> **Options** | Copy the full `https://...` URL of your routing page in Confluence. |
| **Confluence Page ID** | Same as above (optional if in URL) | Number after `/pages/` or `pageId=` under `...` -> **Page information**. |
| **Jira Host Pattern** | Web app -> **Extension Pack** (before downloading ZIP) | Your Jira origin + `/*`, e.g. `https://yourcompany.atlassian.net/*`. |
| **4 Jira CSS Selectors** | Extension **Pick Fields** button (easiest) OR **Extension Pack / Options** | Click directly on the live Jira fields with the picker, or Inspect in Chrome DevTools. |
| **Aliases** | Web app -> **Confluence Source** -> **Aliases** (bundled in ZIP & JSON export) | Map Jira labels to Confluence canonical names. |
| **Team Config JSON** | **Export / Import Config JSON** in Extension Pack or Options | Share one non-secret JSON file with your entire QA team. |

## Install in Chrome (Unpacked)

1. Unzip the downloaded package into a permanent folder.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.
4. Open **Options** to enter your Confluence URL and run **Test Confluence Connection**.
5. Open any Jira Bug issue, click **Suggest Assignee** (bottom-right), and click **Pick Fields** if any field shows `None`.

## Credits

Created by : Nikhil Kelzarkar
