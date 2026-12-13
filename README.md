# Job Opportunity Triage

A Google Workspace Add-on for Gmail, Docs, and Sheets that audits inbound recruiter emails against your active Google Doc resume and candidate profile using your own LLM API key (BYO-LLM).

## Features

- **BYO-LLM Routing:** Supports Google Gemini, OpenAI, Anthropic Claude, and OpenRouter / custom OpenAI-compatible endpoints.
- **Honest Role Auditing:** Splits multi-role recruiter digests, calculates a match percentage, flags missing skills (with clickable **YouTube** tutorial links next to each missing skill) or pay/location mismatches, and recommends whether to apply.
- **One-Click Reply Drafts:** Generates tailored Gmail reply drafts for three scenarios:
  - **Draft: Connect** — Interested and sharing interview availability
  - **Draft: Ask Info** — Requesting full JD, compensation range, and location/remote details
  - **Draft: Decline** — Politely declining while keeping the door open on LinkedIn
- **Google Docs Resume Binding:** Uses your pinned Google Doc resume (or searches your configured Resumes Folder ID).

![Job Opportunity Triage in Gmail](assets/screenshot-triage.jpg)

### Detailed Evaluation Example

When an email includes full requirements, clearance notes, or hybrid/location contingencies, the add-on flags missing skills with clickable **YouTube** tutorial links, calculates the match percentage, and highlights the recommended draft action (e.g., **Draft: Ask Info**):

![Detailed Job Description and Evaluation](assets/screenshot-detailed-triage.jpg)

## Installation

1. **Clone this repository:**
   ```bash
   git clone https://github.com/BStrickland01/Job-Evaluator.git
   cd Job-Evaluator
   ```

2. **Create and push the Apps Script project** (using [`clasp`](https://github.com/google/clasp)):
   ```bash
   npm install -g @google/clasp
   clasp login
   clasp create --type standalone --title "Job Opportunity Triage"
   clasp push --force
   ```
   *(Alternatively, create a new project at [script.google.com](https://script.google.com/) and copy the `.js` files and `appsscript.json` manifest manually.)*

3. **Install as a Gmail Add-on:**
   - Open the project in the Apps Script editor (`clasp open-script` or via `script.google.com`).
   - Click **Deploy → Test deployments**.
   - Select **Gmail / Workspace Add-on** and click **Install**.

4. **Configure your settings in Gmail:**
   - Open Gmail and click the **Job Opportunity Triage** icon in the right-hand add-on sidebar.
   - Enter your **LLM Provider**, **Model Name**, **API Key**, **Resumes Folder ID** (or bind a Google Doc directly from the Docs add-on sidebar), and **Candidate Profile**.
   - Click **Save Settings**, then click **Test LLM** to verify your connection.

![Installation and Add-on Settings](assets/screenshot-settings.jpg)

## License

Licensed under the [MIT License](LICENSE).
