# Privacy Policy — Job Opportunity Triage

**Last Updated:** December 15, 2026  
**Publisher:** Strictly Consulting LLC

Job Opportunity Triage ("the Add-on") is a Bring-Your-Own-LLM (BYO-LLM) Google Workspace Add-on for Gmail and Google Docs. Protecting your privacy is foundational to its design: **Strictly Consulting LLC does not operate any backend server and never receives, stores, or views your emails, resumes, API keys, or evaluations.**

## 1. Information Accessed

When you actively open the Add-on and invoke its features, it accesses only the minimum Google Workspace data required:

- **Current Gmail Message (`gmail.addons.current.message.readonly`):** Reads the sender, subject, date, and body of the single email currently open in Gmail to evaluate job fit.
- **Reply Draft Creation (`gmail.addons.current.action.compose`):** Creates a reply draft inside Gmail only when you click one of the Draft buttons. The Add-on never sends emails automatically.
- **Current Google Doc (`documents.currentonly`):** Reads text from the currently open Google Doc only when you explicitly click **Bind Current Doc as Active Resume** in Google Docs.
- **User Settings (`PropertiesService.getUserProperties()` & `CacheService.getUserCache()`):** Stores your LLM provider, model name, API key, candidate profile, active resume text, and temporary 6-hour evaluation cache strictly inside your own Google account's private Apps Script storage.

## 2. How Your Data Is Used (BYO-LLM)

- When you evaluate an email or draft a reply, the Add-on sends the email content, your resume text, and your candidate profile directly from Google Apps Script servers to the **third-party LLM API endpoint you configure** (Google Gemini, OpenAI, Anthropic, or a custom OpenAI-compatible URL) using your own API key (`script.external_request`).
- Review the privacy policy and data-retention terms of your chosen LLM provider.
- **No Sale or Advertising:** Strictly Consulting LLC does not sell, rent, or share user data with data brokers or advertisers.

## 3. Google API Services User Data Policy (Limited Use)

Job Opportunity Triage's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements:

- Google Workspace user data is used solely to provide and display job opportunity evaluations and draft replies inside your Gmail sidebar.
- Google Workspace user data is **never** used by Strictly Consulting LLC to train, fine-tune, or improve generalized AI or machine learning models.
- No humans at Strictly Consulting LLC read your Workspace data.

## 4. Data Retention & Deletion

- Because Strictly Consulting LLC stores no data externally, your settings and cached evaluations remain solely in your Google account.
- You can clear your saved resume/settings at any time via the Add-on Settings UI or by revoking the Add-on's access at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

## 5. Contact

For privacy questions or support, please open an issue at [github.com/BStrickland01/Job-Evaluator](https://github.com/BStrickland01/Job-Evaluator) or contact Strictly Consulting LLC.
