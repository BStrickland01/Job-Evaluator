# Google Workspace Marketplace & OAuth Verification Guide

This project is already stripped of restricted scopes (`drive.readonly` and broad `documents` access were removed), so **no annual CASA security audit is required**.

## 1. OAuth Scopes & Justifications

Use these justifications when filling out the Google Cloud **OAuth Consent Screen** and **Google Workspace Marketplace SDK** verification forms:

| Scope | Classification | Justification |
| --- | --- | --- |
| `https://www.googleapis.com/auth/gmail.addons.execute` | Non-sensitive | Required to run the add-on contextual sidebar inside Gmail. |
| `https://www.googleapis.com/auth/gmail.addons.current.message.readonly` | Sensitive | Reads only the currently open Gmail message (sender, subject, body) when the user opens the add-on to evaluate a job opportunity. Never scans the mailbox or stores messages externally. |
| `https://www.googleapis.com/auth/gmail.addons.current.action.compose` | Sensitive | Creates a reply draft inside Gmail only when the user explicitly clicks one of the Draft buttons (Connect, Ask Info, or Decline). Never sends emails automatically. |
| `https://www.googleapis.com/auth/documents.currentonly` | Non-sensitive / Narrow | Reads only the currently open Google Doc when the user clicks "Bind Current Doc as Active Resume" in the Google Docs sidebar, storing the extracted resume text in the user's own `UserProperties`. |
| `https://www.googleapis.com/auth/script.external_request` | Sensitive | Sends the active email, resume text, and candidate profile via `UrlFetchApp` strictly to the user-configured LLM API host listed in `urlFetchWhitelist` using the user's own API key. |

## 2. Manual Console Checklist (Before Submitting)

1. **Link a Standard Google Cloud Project:**
   - In Google Cloud Console, create a project and enable **Google Workspace Marketplace SDK** and **Apps Script API**.
   - In Apps Script **Project Settings**, replace the default GCP Project Number with your new standard GCP Project Number.
2. **Host Privacy Policy & Terms of Service:**
   - Enable **GitHub Pages** on this repo (or copy [`PRIVACY_POLICY.md`](PRIVACY_POLICY.md) and [`TERMS_OF_SERVICE.md`](TERMS_OF_SERVICE.md) to your company website) and enter the live HTTPS URLs in the OAuth Consent Screen and Marketplace SDK listing.
3. **Record an OAuth Demo Video (YouTube, Unlisted):**
   - Show the OAuth consent screen with the visible Client ID in the URL bar.
   - Open Gmail → open Settings → save test LLM key & resume → open a job email → click **YouTube** link on a missing skill → click **Draft: Connect** to show draft creation.
   - Open Google Docs → click **Bind Current Doc as Active Resume**.
4. **Reviewer Test Instructions:**
   - Provide Google's reviewer with a temporary test Gemini API key and sample recruiter email text (or mention the **Test LLM** button in Settings) so they can verify end-to-end functionality without creating their own paid LLM account.
5. **Listing Visibility:**
   - Choose **Unlisted** (direct install link only, ideal for a private sales funnel) or **Public** (searchable in Workspace Marketplace).
