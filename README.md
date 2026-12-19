# AssignFlow
ssignFlow: Manifest V3 Chrome extension &amp; black UI workbench suggesting ranked Jira Bug assignees from Component, World Region, and Sub-Region. Syncs live Confluence tables into a 3-level precedence branch tree with OOO backups, Shadow DOM drawer, one-click Jira REST API assignment, alias mapping &amp; JSON config. By Nikhil Kelzarkar.
STEP-BY-STEP SETUP GUIDE FOR NEW USERS:

Prerequisites:
- Google Chrome (latest version)
- Access to your team's Confluence Assignee Routing page URL while signed in
- Access to Jira where you view Bug issues

Step 1 - Download and Unzip the Extension
1. Open the AssignFlow web app.
2. Optional (only if you use a custom/self-hosted Jira domain instead of *.atlassian.net): open the Extension Pack tab and change Jira Host Pattern to https://your-jira-domain/*.
3. Click "Download Extension" in the top-right corner.
4. Unzip the downloaded assignflow-jira-extension-vN.zip file into a permanent folder (for example Documents/AssignFlow-Extension). Do not delete or move this folder after installing.

Step 2 - Install the Extension in Chrome
1. Open a new tab and go to: chrome://extensions
2. Turn ON "Developer mode" (top-right toggle).
3. Click "Load unpacked" (top-left button).
4. Select the unzipped folder containing manifest.json and click "Select Folder".
5. Click the puzzle icon in Chrome's toolbar and pin AssignFlow.

Step 3 - Sign In to Confluence and Jira
1. Open a Chrome tab, sign in to Confluence, open your Assignee Routing page, and copy its full https:// URL from the address bar. (No API token is required for the Chrome extension; it uses your logged-in browser session.)
2. Open a second tab and sign in to Jira.
3. If your Confluence page uses diagrams or bullet lists instead of two clean tables, use CONFLUENCE_FORMAT_PROMPT.txt inside the unzipped folder to convert it first.

Step 4 - Connect Your Confluence Page in Settings
1. Click the pinned AssignFlow icon -> Settings (or chrome://extensions -> AssignFlow -> Details -> Extension options).
2. Paste your full URL into "Confluence Page URL".
3. Leave "Confluence Page ID (optional)" blank if the numeric ID is already in the URL. For short links (/x/...), open Confluence -> "..." -> Page information -> copy the pageId number.
4. Keep these checkboxes enabled:
   - Show floating Suggest Assignee overlay directly over Jira issues
   - Assign directly via Jira REST API (falls back to click + copy)
   - Check Confluence freshness before every suggestion
   - Include secondary component owners as additional options
5. Click "Save Settings", then click "Test Confluence Connection" to verify the rules load.
   (Tip: If a teammate shared an assignflow-config.json file, click "Import Config JSON" to skip Step 5.)

Step 5 - Map Your Jira Bug Fields (One-Time Setup)
1. Open any Jira Bug issue with Components, World Region, and Sub-Region populated, and reload the tab once.
2. Click the floating black "Suggest Assignee" button in the bottom-right corner.
3. Click "Pick Fields" inside the drawer (or "Pick" in the toolbar popup).
4. Follow the top banner and click directly on the VALUES of these 4 fields in order:
   1) Components
   2) World Region
   3) Sub-Region
   4) Assignee
5. Selectors are saved automatically.

Step 6 - Use AssignFlow on a Jira Bug
1. Open any Jira Bug issue.
2. Click "Suggest Assignee" (floating overlay) or the AssignFlow toolbar icon.
3. Review the fresh Confluence version status and ranked suggestions with their reasons and OOO status.
4. Click "Assign in Jira" to assign directly, or click "Copy Name" beside it to copy just the person's name.
5. Click "Refresh" anytime after a Confluence update to fetch the latest version immediately.

Created by : Nikhil Kelzarkar
