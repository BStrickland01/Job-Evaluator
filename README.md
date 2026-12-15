# Job Opportunity Triage

A Google Workspace Add-on for Gmail and Google Docs that audits inbound recruiter emails against your active resume and candidate profile using your own LLM API key (BYO-LLM).

## Features

- **BYO-LLM Routing:** Supports Google Gemini (defaults to `gemini-3.5-flash-lite`), OpenAI, Anthropic Claude, and OpenRouter / custom OpenAI-compatible endpoints.
- **Honest Role Auditing:** Splits multi-role recruiter digests, calculates a match percentage, flags missing skills (with clickable **YouTube** tutorial links next to each missing skill) or pay/location mismatches, and recommends whether to apply.
- **One-Click Reply Drafts:** Generates tailored Gmail reply drafts for three scenarios:
  - **Draft: Connect** — Interested and sharing interview availability
  - **Draft: Ask Info** — Requesting full JD, compensation range, and location/remote details
  - **Draft: Decline** — Politely declining while keeping the door open on LinkedIn
- **Minimal, CASA-Free Permissions:** No broad Google Drive access (`drive.readonly` is not used). Paste your resume text directly in Gmail Settings, or open a native Google Doc resume and click **Bind Current Doc as Active Resume** (`documents.currentonly`).

![Job Opportunity Triage in Gmail](assets/screenshot-triage.jpg)

### Detailed Evaluation Example

When an email includes full requirements, clearance notes, or hybrid/location contingencies, the add-on flags missing skills with clickable **YouTube** tutorial links, calculates the match percentage, and highlights the recommended draft action (e.g., **Draft: Ask Info**):

![Detailed Job Description and Evaluation](assets/screenshot-detailed-triage.jpg)

## Installation

### Option A — Deploy via `clasp` (Recommended for Developers)

1. **Enable the Apps Script API:**
   Visit [script.google.com/home/usersettings](https://script.google.com/home/usersettings) and turn **Google Apps Script API** **On**.

2. **Clone this repository:**
   ```bash
   git clone https://github.com/BStrickland01/Job-Evaluator.git
   cd Job-Evaluator
   ```

3. **Create and push your Apps Script project:**
   ```bash
   npm install -g @google/clasp
   clasp login
   clasp create --type standalone --title "Job Opportunity Triage"
   git checkout -- appsscript.json
   clasp push --force
   ```
   > **Important:** `clasp create` overwrites `appsscript.json` with a blank default manifest—running `git checkout -- appsscript.json` restores the required OAuth scopes, URL whitelist, and Gmail/Docs add-on triggers before pushing.

### Option B — Manual Copy-Paste (No CLI)

1. Create a new project at [script.google.com](https://script.google.com/).
2. Open **Project Settings** (gear icon) and check **Show "appsscript.json" manifest file in editor**.
3. Replace `appsscript.json` with the contents of [`appsscript.json`](appsscript.json) from this repository, and copy each `.js` file (`Code.js`, `Config.js`, `GmailCard.js`, `LlmRouter.js`, `ResumeLoader.js`, `SettingsCard.js`) into the editor.

### Install & Configure in Gmail

1. **Install as a Gmail Add-on:**
   - Open your project in the Apps Script editor (`clasp open-script` or via [script.google.com](https://script.google.com/)).
   - Click **Deploy → Test deployments**.
   - Select **Gmail / Workspace Add-on** and click **Install**.

2. **Configure your settings in Gmail:**
   - Open Gmail and click the **Job Opportunity Triage** (`JOB`) icon in the right-hand add-on sidebar.
   - Enter your **LLM Provider**, **Model Name** (defaults to `gemini-3.5-flash-lite`), **API Key**, **Active Resume** text, and **Candidate Profile**.
   - *(Optional)* To bind a resume from Google Docs instead of pasting text, open a **native Google Doc** (not an uploaded `.docx` file — convert via **File → Save as Google Docs**), open the **JOB** add-on sidebar in Docs, and click **Bind Current Doc as Active Resume**.
   - Click **Save Settings**, then click **Test LLM** to verify your connection.

![Installation and Add-on Settings](assets/screenshot-settings.jpg)

## Documentation & Policies

- [Privacy Policy](docs/PRIVACY_POLICY.md)
- [Terms of Service](docs/TERMS_OF_SERVICE.md)
- [Google Workspace Marketplace Submission Guide](docs/MARKETPLACE_SUBMISSION.md)

## License

Licensed under the [MIT License](LICENSE).
