# Job Opportunity Triage

A privacy-first Google Workspace Add-on for Gmail and Google Docs that audits inbound recruiter emails against your active resume and candidate profile using your own Large Language Model (LLM) API key (BYO-LLM).

Strictly Consulting LLC does not operate any backend server—your emails, resume, API key, and settings stay strictly inside your own Google account and are sent only to the LLM provider you configure.

## Features

- **BYO-LLM Routing:** Supports Google Gemini (defaults to `gemini-3.5-flash-lite`), OpenAI, Anthropic Claude, and OpenRouter / custom OpenAI-compatible endpoints.
- **Honest Role Auditing:** Splits multi-role recruiter digests into individual roles, calculates a match percentage, flags pay/location mismatches, and lists missing skills with clickable **YouTube** tutorial search links next to each item.
- **On-Demand Recruiter Verification:** Click **Verify Recruiter** on any evaluated role card to open a dedicated **Recruiter Risk Assessment** card checking email authentication, domain alignment, domain age, scam indicators, staffing/VMS advisories, and optional live web reputation.
- **Minimal, CASA-Free Permissions (4 Scopes Only):** Read-only access to the single open Gmail message, optional current-document resume binding in Google Docs (`documents.currentonly`), and outbound requests strictly to your configured LLM API and `rdap.org`. No broad Google Drive access and no email-sending permissions.
- **Light & Dark Mode Ready:** Uses native Google Workspace `CardService` components with color-coded authentication statuses, bold red free-webmail warnings, and a light-blue **"Powered by: Strictly Consulting LLC"** footer banner across every card.

![Job Opportunity Triage in Gmail](assets/triage-overview.jpg)

### Detailed Evaluation Example

When an email includes full requirements, clearance notes, or hybrid/location contingencies, the add-on flags missing skills with clickable **YouTube** tutorial links, calculates the match percentage, and offers an on-demand **Verify Recruiter** check:

![Detailed Job Description and Evaluation](assets/triage-detailed.jpg)

---

## Recruiter Verification (Recruiter Risk Assessment)

Recruiter Verification is strictly **on-demand**—it never runs automatically when you open an email. Clicking **Verify Recruiter** on any role card opens a dedicated **Recruiter Risk Assessment** card and runs six checks. Results are cached per message in your private `CacheService.getUserCache()` for **6 hours** (`VERIFY_<messageId>`), with **Re-check** and **Back to Role** buttons at the bottom.

### Example: Passing Verification (LOW RISK + Staffing/VMS Advisory)

![Recruiter Verification Passing Example](assets/verify-recruiter-pass.jpg)

### Example: Failing Verification (HIGH RISK — Scam / Unverified Sender)

![Recruiter Verification Failing Example](assets/verify-recruiter-fail.jpg)

### Tests Performed

1. **Email Authentication Header Analysis (`SPF` / `DKIM` / `DMARC`)**
   - Reads the email's `Authentication-Results` header directly from Gmail (no extra permissions required) to confirm whether the sending mail server is authorized and whether the message was cryptographically signed.
   - Status words are color-coded for fast scanning:
     - **Green:** `pass`, `bestguesspass`
     - **Orange:** `none`, `neutral`, `missing`, `permerror`, `temperror`
     - **Red:** `fail`, `softfail`
   - Includes a concise inline legend directly below the statuses, plus an automatic note explaining that `permerror`/`temperror` usually indicates a sender's IT/DNS misconfiguration rather than confirmed spoofing.

2. **Sender & Company Domain Alignment**
   - Extracts the root domain from the `From` address, `Reply-To` address, and claimed company website (handling subdomains such as `mail.company.com` and two-level country-code domains such as `.co.uk` or `.com.au`).
   - Flags three conditions:
     - **Free webmail sender** (e.g., `gmail.com`, `yahoo.com`, `outlook.com`, `proton.me`, etc.) — highlighted in **bold red** in both the overall assessment summary and the domain row.
     - **`Reply-To` mismatch** — replies would go to a different domain than the `From` address.
     - **Claimed company website mismatch** — sender domain does not match the company website extracted from the email.

3. **Domain Age Lookup (`RDAP`)**
   - Queries `https://rdap.org/domain/<domain>` for non-webmail sender domains to look up the official registration date.
   - Flags newly registered domains (**under 90 days old**) as a strong scam indicator.
   - Automatically skips free webmail providers (so `gmail.com` is not falsely treated as an established company domain) and degrades gracefully if RDAP is unavailable or times out.

4. **Hard Red-Flag Scam Scan (Always Escalates to HIGH RISK)**
   - Scans the email subject and body for high-confidence recruiting scam patterns:
     - Requests for a **full SSN**, Social Security card, or unqualified SSN/Social Security number.
     - Requests for **bank account numbers**, routing numbers, voided checks, wire transfers, or bank login credentials.
     - Mentions of **cryptocurrency**, gift cards, or upfront training/background-check/registration fees.
     - **Check-cashing** or **"equipment check" / home-office check** deposit scams (including Zelle/Venmo/Cash App reimbursement).
     - **Off-platform-only messaging** requests (Telegram or WhatsApp links, handles, or instructions).
     - **Third-party free webmail or external secondary addresses in headers only (`From`, `Reply-To`, `To`, `Cc`)** — flags addresses that don't match your email (including Gmail dot/`+tag` aliases) or the sender's company domain (same-company teammates on the sender's domain are allowed, and email addresses mentioned inside the email body are never falsely flagged).
     - **Unrealistic pay**, guaranteed/instant hire, or **no-interview-required** offers.

5. **Context-Dependent Staffing / `VMS` Advisory (Avoiding False Positives)**
   - Legitimate staffing agencies (e.g., TEKsystems, Insight Global, Apex Systems, Robert Half) routinely ask candidates for the **last 4 digits of their SSN**, **birth month/day (`MM/DD`)**, **Right to Represent (`RTR`)**, or **ID verification** to generate unique Vendor Management System (`VMS`) candidate IDs.
   - Rather than falsely labeling those requests as scams, the verifier evaluates **sender context**:
     - **Verified sender** (passing `SPF`/`DKIM`/`DMARC`, domain ≥ 90 days old, matching official company domain, no hard red flags): displays an **amber Staffing / VMS Advisory** reminding you to verify the recruiter first and submit via their official portal or phone rather than plain-text email, keeping the rating at **LOW RISK** (or **MEDIUM RISK** if web verification was skipped/inconclusive).
     - **Unverified sender** (failed authentication, free webmail sender, domain mismatch, new domain `< 90` days, or paired with any hard red flag): **escalates immediately to HIGH RISK**.

6. **Live Web Verification (Optional Gemini Search Grounding)**
   - When Google Gemini is selected and an API key is configured, runs `gemini-3.5-flash-lite` with Google Search grounding to check company legitimacy, official domain alignment, and public reviews or scam reports across Reddit, BBB, Glassdoor, and LinkedIn.
   - Displays the verdict (`LEGITIMATE`, `CAUTION`, `HIGH RISK`, or `UNKNOWN`), a short summary, key findings, and clickable source links (capped at 5 deduplicated `http`/`https` links).
   - **Graceful fallback:** If you use a non-Gemini provider (OpenAI, Anthropic, OpenRouter/custom) or if the search times out/errors, all five local/header/RDAP checks still render normally with a clear note that live web search was skipped.

### Overall Risk Levels & Safety Reminder

| Risk Level | Color | Meaning |
| --- | --- | --- |
| **LOW RISK** | Green | Passing authentication, established matching domain, no hard red flags, and (if present) only standard staffing/VMS items from a verified sender. |
| **MEDIUM RISK** | Orange | A single caution signal (e.g., free webmail sender, domain mismatch, missing header, auth failure, new domain, cautious web verdict, or staffing/VMS request when web verification was skipped). Verify independently before replying. |
| **HIGH RISK** | Red | Any hard red flag, sensitive PII/ID request from an unverified sender, multiple domain/auth failures, or scam reports found via live web verification. Do not share sensitive details. |

Every assessment card concludes with a permanent safety reminder:
> **Safety reminder:** Never send your full SSN, bank/account details, or cash checks via email.

---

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
   > **Important:** `clasp create` overwrites `appsscript.json` with a blank default manifest—running `git checkout -- appsscript.json` restores the required OAuth scopes, URL whitelist (`https://rdap.org/` and LLM API hosts), and Gmail/Docs add-on triggers before pushing.

### Option B — Manual Copy-Paste (No CLI)

1. Create a new project at [script.google.com](https://script.google.com/).
2. Open **Project Settings** (gear icon) and check **Show "appsscript.json" manifest file in editor**.
3. Replace `appsscript.json` with the contents of [`appsscript.json`](appsscript.json) from this repository, and copy every `.js` file into the editor:
   - `Code.js`
   - `Config.js`
   - `GmailCard.js`
   - `LlmRouter.js`
   - `RecruiterVerifier.js`
   - `ResumeLoader.js`
   - `SettingsCard.js`

### Install & Configure in Gmail

1. **Install as a Gmail Add-on:**
   - Open your project in the Apps Script editor (`clasp open-script` or via [script.google.com](https://script.google.com/)).
   - Click **Deploy → Test deployments**.
   - Select **Gmail / Workspace Add-on** and click **Install**.

![Installing via Apps Script Test Deployments](assets/setup-install.jpg)

### Configure Settings & Update Your Candidate Profile

You can update your LLM settings, **Active Resume**, or **Candidate Profile** (base location, compensation floor, work arrangement, and core stack) at any time right inside Gmail:

1. Open Gmail and click the **Job Opportunity Triage** (`JOB`) icon in the right-hand add-on sidebar.
2. Enter your **LLM Provider**, **Model Name** (defaults to `gemini-3.5-flash-lite`), and **API Key**.
3. Paste your resume text directly into **Active Resume**, or bind a native Google Doc from Google Docs (**File → Save as Google Docs**, open the **JOB** add-on sidebar in Docs, and click **Bind Current Doc as Active Resume**).
4. Edit your **Candidate Profile** with your base location, compensation floor, work arrangement, and core skills.
5. Click **Save Settings**, then click **Test LLM** to verify your connection.

![Configuring Settings and Updating Candidate Profile in Gmail](assets/setup-settings-profile.jpg)

---

## Glossary of Acronyms & Terms

To make every security check and status code transparent and easy to verify, here is a plain-English explanation of every acronym used in this add-on:

### Email Authentication & Domain Security

- **SPF (Sender Policy Framework):** An email authentication standard that checks whether the sending mail server's IP address is authorized to send mail on behalf of the sender's domain (listed in that domain's DNS records).
  - `pass` *(Green)* — The email came from a server approved by the domain.
  - `softfail` / `fail` *(Red)* — The sending server is not authorized by the domain (possible spoofing or misconfigured forwarding).
  - `none` / `neutral` / `missing` *(Orange)* — No SPF record or result was present to confirm authorization.
- **DKIM (DomainKeys Identified Mail):** A cryptographic digital signature attached to outgoing emails. Receiving mail servers verify the signature against a public key published in the sender domain's DNS records to confirm the message truly originated from that domain and was not altered in transit.
  - `pass` *(Green)* — Signature verified; message integrity confirmed.
  - `fail` *(Red)* — Signature did not match (possible tampering or spoofing).
  - `none` / `missing` *(Orange)* — Email was not signed with DKIM.
  - `permerror` / `temperror` *(Orange)* — **Permanent error** or **temporary error** while looking up or parsing the domain's DKIM DNS record (e.g., syntax error, malformed key, missing/duplicate selector, or transient DNS outage). Usually indicates a sender IT/admin misconfiguration rather than proving an email is fake—check SPF and DMARC alongside it.
- **DMARC (Domain-based Message Authentication, Reporting, and Conformance):** An overall email policy published in DNS that tells receiving mail servers (like Gmail) how to handle messages that fail SPF/DKIM alignment. DMARC passes if **either** SPF or DKIM passes **and** aligns with the visible `From` domain.
  - `pass` / `bestguesspass` *(Green)* — The domain's authentication policy was satisfied (for example, if SPF passes and aligns, DMARC can still pass even when DKIM shows `permerror`).
  - `fail` *(Red)* — Neither SPF nor DKIM aligned with the `From` domain.
  - `none` / `missing` *(Orange)* — No DMARC policy or result was found.
- **DNS (Domain Name System):** The internet's directory that translates domain names (like `example.com`) into server IP addresses and publishes security records such as SPF, DKIM, and DMARC.
- **RDAP (Registration Data Access Protocol):** The modern, standardized successor to WHOIS used to query authoritative domain registration registries for public metadata—here, specifically the domain's official **registration date** to detect newly created domains (`< 90` days old) often used in phishing or fake-recruiter campaigns.

### Recruiting, Staffing & Employment Terms

- **VMS (Vendor Management System):** Enterprise software (such as Fieldglass, Beeline, or IQNavigator) used by large companies to manage staffing agencies and contract worker submissions. Agencies often generate a unique candidate ID inside a VMS to prevent duplicate submissions.
- **RTR (Right to Represent):** A brief written confirmation authorizing a staffing agency to submit your resume for a specific job opening at a specific client company so two agencies don't submit you for the same role.
- **PII (Personally Identifiable Information):** Sensitive personal data that can identify you—such as your full name combined with your SSN, birth date, driver's license, passport, or financial account numbers.
- **SSN (Social Security Number):** Nine-digit U.S. government identification number. **Never** send your full 9-digit SSN via email. Legitimate staffing firms sometimes ask only for the **last 4 digits** (plus birth month/day) solely for VMS ID generation—prefer sharing even partial info over an official portal or phone call after verifying the recruiter.
- **FTE (Full-Time Employee):** A permanent, salaried position employed directly by the hiring company (typically including benefits).
- **W2 / C2C (W-2 / Corp-to-Corp):** Common U.S. contract employment arrangements. **W2** means taxes are withheld by the staffing firm/employer; **C2C** means you invoice the agency through your own registered business entity (e.g., an LLC).
- **JD (Job Description):** The full list of role responsibilities, required skills, location/remote policy, and qualifications.
- **BBB (Better Business Bureau):** A nonprofit organization that tracks business profiles, customer complaints, and accreditation—commonly checked during web verification for company legitimacy and scam reports.

### Technology, AI & Google Permissions

- **LLM (Large Language Model):** An AI model (such as Google Gemini, OpenAI GPT, or Anthropic Claude) used to extract structured job details, score resume fit, and optionally perform grounded web checks.
- **BYO-LLM (Bring Your Own LLM):** Architecture where you supply your own API key and choose your preferred AI provider directly in Settings, so no developer middleman sees your data or pays for your usage.
- **API (Application Programming Interface):** A secure communication interface that lets this add-on send requests directly from Google Apps Script to your chosen LLM provider or the public RDAP service.
- **OAuth (Open Authorization):** Google's permission framework that lets you grant the add-on specific, narrowly scoped access (e.g., reading only the currently open email) without ever sharing your Google password.
- **CASA (Cloud Application Security Assessment):** An annual third-party security audit required by Google for apps that request broad/restricted Google Workspace scopes (such as reading all of Google Drive or scanning an entire mailbox). Because this add-on uses only 4 minimal/narrow scopes, **no CASA audit is required**.
- **CLI (Command-Line Interface):** A text-based terminal tool—such as `clasp` (Google's Apps Script CLI)—used by developers to push code directly from a local folder to Google Apps Script.

---

## Documentation & Policies

- [Privacy Policy](docs/PRIVACY_POLICY.md)
- [Terms of Service](docs/TERMS_OF_SERVICE.md)
- [Google Workspace Marketplace Submission Guide](docs/MARKETPLACE_SUBMISSION.md)

## License

Licensed under the [MIT License](LICENSE).
