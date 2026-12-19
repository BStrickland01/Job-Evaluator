function evaluateEmailWithLlm(emailData, resumeText, candidateProfile) {
  const cfg = getConfig();
  if (!cfg.apiKey) {
    throw new Error('LLM API Key is not set. Open Add-on Settings to configure your provider and key.');
  }

  const compactResume = resumeText.replace(/\n{2,}/g, '\n').replace(/[ \t]{2,}/g, ' ').slice(0, 8000);
  const compactBody = emailData.body
    .split(/confidentiality notice|unsubscribe|this email and any files/i)[0]
    .replace(/\n{2,}/g, '\n')
    .slice(0, 7000);

  const systemPrompt = [
    'You are a candid Senior Technical Recruiter auditing inbound job outreach.',
    'Extract all distinct job opportunities from the email. Return {"opportunities": []} for newsletters, promotions, or non-job emails.',
    'Split multi-role recruiter digests into separate opportunity objects.',
    'Audit each role honestly against the candidate resume and profile (flagging pay under-leveling, non-local onsite roles, or missing required skills/clearances).',
    'Format jobSkillsMissing as a concise comma-separated list of individual skill names (or "None identified").',
    'Keep descriptions concise (under 25 words per field) and return ONLY valid JSON.'
  ].join(' ');

  const userPrompt = [
    '=== CANDIDATE PROFILE ===',
    candidateProfile,
    '\n=== ACTIVE RESUME ===',
    compactResume,
    '\n=== INBOUND EMAIL ===',
    'From: ' + emailData.from,
    'Reply-To: ' + emailData.replyTo,
    'Date: ' + emailData.date,
    'Subject: ' + emailData.subject,
    'Body:\n' + compactBody
  ].join('\n');

  const rawText = dispatchLlmCall_(cfg, systemPrompt, userPrompt, true);
  return normalizeAndValidate_(rawText, emailData);
}

function verifyRecruiterWithLlm(recruiterInfo) {
  const cfg = getConfig();
  if (cfg.provider !== 'gemini' || !cfg.apiKey) {
    return {
      skipped: true,
      reason: 'Live web search skipped (requires Google Gemini provider and API key in Settings).',
      verdict: 'unknown',
      summary: '',
      findings: [],
      sources: []
    };
  }

  const info = recruiterInfo || {};
  const prompt = [
    'Verify the legitimacy of this recruiting company and outreach.',
    'Check official website/domain alignment, public reviews, and any scam/phishing reports on Reddit, BBB, Glassdoor, or LinkedIn.',
    'Company: ' + (info.companyName || 'Unknown'),
    'Recruiter Name: ' + (info.recruiterName || 'Unknown'),
    'Sender Domain: ' + (info.senderDomain || 'Unknown'),
    'Claimed Website: ' + (info.website || 'Not Listed'),
    'Email Subject: ' + (info.subject || ''),
    '',
    'Return ONLY a compact JSON object (no markdown fences) with this exact shape:',
    '{"verdict":"legitimate|caution|high_risk|unknown","summary":"<1-2 sentence summary>","findings":["<concise bullet>", "..."]}'
  ].join('\n');

  try {
    const model = 'gemini-3.5-flash-lite';
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey);

    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ googleSearch: {} }]
      })
    });

    const bodyText = res.getContentText();
    if (res.getResponseCode() >= 400) {
      let msg = bodyText;
      try {
        const errJson = JSON.parse(bodyText);
        if (errJson.error && errJson.error.message) msg = errJson.error.message;
      } catch (e) {}
      throw new Error('HTTP ' + res.getResponseCode() + ': ' + msg);
    }

    const json = JSON.parse(bodyText);
    const candidate = (json.candidates && json.candidates[0]) || {};
    const parts = (candidate.content && candidate.content.parts) || [];
    const outputPart = parts.find(function (p) { return !p.thought && p.text; }) || parts[parts.length - 1];
    const rawText = (outputPart && outputPart.text) ? String(outputPart.text).trim() : '';

    const sources = [];
    const seenUrls = {};
    const chunks = (candidate.groundingMetadata && candidate.groundingMetadata.groundingChunks) || [];
    chunks.forEach(function (chunk) {
      const web = chunk && chunk.web;
      const uri = web && web.uri ? String(web.uri).trim() : '';
      if (!/^https?:\/\//i.test(uri) || seenUrls[uri] || sources.length >= 5) return;
      seenUrls[uri] = true;
      sources.push({
        title: String((web && web.title) || uri).trim().slice(0, 80),
        url: uri
      });
    });

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let verdict = 'unknown';
    let summary = '';
    let findings = [];

    try {
      const parsed = JSON.parse(cleaned);
      const rawVerdict = String(parsed.verdict || '').toLowerCase().trim();
      if (rawVerdict === 'legitimate' || rawVerdict === 'caution' || rawVerdict === 'high_risk' || rawVerdict === 'unknown') {
        verdict = rawVerdict;
      }
      summary = String(parsed.summary || '').trim().slice(0, 400);
      if (Array.isArray(parsed.findings)) {
        findings = parsed.findings
          .map(function (f) { return String(f || '').trim(); })
          .filter(Boolean)
          .slice(0, 5);
      }
    } catch (parseErr) {
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsedFallback = JSON.parse(jsonMatch[0]);
          const rv = String(parsedFallback.verdict || '').toLowerCase().trim();
          if (rv === 'legitimate' || rv === 'caution' || rv === 'high_risk' || rv === 'unknown') {
            verdict = rv;
          }
          summary = String(parsedFallback.summary || '').trim().slice(0, 400);
          if (Array.isArray(parsedFallback.findings)) {
            findings = parsedFallback.findings
              .map(function (f) { return String(f || '').trim(); })
              .filter(Boolean)
              .slice(0, 5);
          }
        } catch (nestedErr) {
          summary = cleaned.slice(0, 350);
        }
      } else {
        summary = cleaned.slice(0, 350);
      }
    }

    return {
      skipped: false,
      reason: '',
      verdict: verdict,
      summary: summary || 'No web summary returned.',
      findings: findings,
      sources: sources
    };
  } catch (err) {
    console.warn('verifyRecruiterWithLlm failed:', err && (err.stack || err));
    return {
      skipped: true,
      reason: 'Live web search unavailable: ' + String((err && err.message) || err).slice(0, 140),
      verdict: 'unknown',
      summary: '',
      findings: [],
      sources: []
    };
  }
}

function dispatchLlmCall_(cfg, systemPrompt, userPrompt, expectJson) {
  switch (cfg.provider) {
    case 'gemini':
      return callGemini_(cfg, systemPrompt, userPrompt, expectJson);
    case 'anthropic':
      return callAnthropic_(cfg, systemPrompt, userPrompt, expectJson);
    case 'openai':
    case 'custom':
    default:
      return callOpenAiCompatible_(cfg, systemPrompt, userPrompt, expectJson);
  }
}

function callGemini_(cfg, systemPrompt, userPrompt, expectJson) {
  const model = cfg.model || 'gemini-3.5-flash-lite';
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey);

  const generationConfig = expectJson
    ? {
        thinkingConfig: { thinkingLevel: 'LOW' },
        responseMimeType: 'application/json',
        responseSchema: getGeminiResponseSchema_()
      }
    : {};

  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig: generationConfig
    })
  });

  const bodyText = res.getContentText();
  const json = JSON.parse(bodyText);
  if (res.getResponseCode() >= 400) {
    throw new Error('Gemini API (' + res.getResponseCode() + '): ' + (json.error ? json.error.message : bodyText));
  }

  const parts = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) || [];
  const outputPart = parts.find(function (p) { return !p.thought && p.text; }) || parts[parts.length - 1];
  if (!outputPart || !outputPart.text) {
    throw new Error('No text returned in Gemini candidates: ' + bodyText.slice(0, 400));
  }
  return outputPart.text;
}

function callOpenAiCompatible_(cfg, systemPrompt, userPrompt, expectJson) {
  const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const schemaHint = expectJson
    ? '\nRespond with JSON: {"opportunities":[{"emailType":"Direct Request|Job Board Alert|Interview Request","recruitingCompanyName":"","recruiterName":"","recruiterPhone":"","recruiterEmailAddress":"","recruitingCompanyWebsite":"","jobLocation":"","jobType":"Onsite|Remote|Hybrid|Unknown","isJobFulltimeOrContract":"Full-time|Contract|Contract-to-Hire|Unknown","jobSkillsListed":"","jobPay":"","jobMatchPercent":0,"jobSkillsMissing":"","shouldIApply":"Yes|Conditional - Confirm Rate/Location|No - <1-line reason>"}]}'
    : '';

  const payload = {
    model: cfg.model || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt + schemaHint },
      { role: 'user', content: userPrompt }
    ]
  };
  if (expectJson) payload.response_format = { type: 'json_object' };

  const res = UrlFetchApp.fetch(base + '/chat/completions', {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + cfg.apiKey },
    payload: JSON.stringify(payload)
  });

  const json = JSON.parse(res.getContentText());
  if (res.getResponseCode() >= 400) {
    throw new Error('OpenAI-Compatible API Error: ' + (json.error ? json.error.message : res.getContentText()));
  }
  return json.choices[0].message.content;
}

function callAnthropic_(cfg, systemPrompt, userPrompt, expectJson) {
  const body = {
    model: cfg.model || 'claude-sonnet-4-6',
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }]
  };

  if (expectJson) {
    body.tools = [{
      name: 'record_opportunities',
      description: 'Record normalized job opportunities extracted from the email.',
      input_schema: getStandardJsonSchema_()
    }];
    body.tool_choice = { type: 'tool', name: 'record_opportunities' };
  }

  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: {
      'x-api-key': cfg.apiKey,
      'anthropic-version': '2023-06-01'
    },
    payload: JSON.stringify(body)
  });

  const json = JSON.parse(res.getContentText());
  if (res.getResponseCode() >= 400) {
    throw new Error('Anthropic API Error: ' + (json.error ? json.error.message : res.getContentText()));
  }
  if (expectJson) {
    const toolBlock = json.content.find(function (b) { return b.type === 'tool_use'; });
    return JSON.stringify(toolBlock ? toolBlock.input : { opportunities: [] });
  }
  return json.content[0].text;
}

function normalizeAndValidate_(rawText, emailData) {
  console.log('Raw LLM output: ' + String(rawText).slice(0, 1500));
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  const list = Array.isArray(parsed.opportunities) ? parsed.opportunities : [];
  const fallbackEmail = extractEmailAddress_(emailData && (emailData.replyTo || emailData.from));

  return list
    .filter(function (item) {
      return item && typeof item === 'object' && Object.keys(item).length > 0;
    })
    .map(function (item) {
      const rawPhone = cleanStr_(item.recruiterPhone, 'Not Listed');
      const safePhone = /^[=+\-@]/.test(rawPhone) ? "'" + rawPhone : rawPhone;

      const rawPercent = String(
        item.jobMatchPercent !== undefined && item.jobMatchPercent !== null ? item.jobMatchPercent : ''
      ).replace(/[^0-9.]/g, '');
      const matchPercent = Math.max(0, Math.min(100, Math.round(Number(rawPercent) || 0)));

      return {
        emailType: cleanStr_(item.emailType, 'Direct Request'),
        recruitingCompanyName: cleanStr_(item.recruitingCompanyName, 'Not Listed'),
        recruiterName: cleanStr_(item.recruiterName, 'Not Listed'),
        recruiterPhone: safePhone,
        recruiterEmailAddress: cleanStr_(item.recruiterEmailAddress, '') || fallbackEmail || 'Not Listed',
        recruitingCompanyWebsite: cleanStr_(item.recruitingCompanyWebsite, 'Not Listed'),
        jobLocation: cleanStr_(item.jobLocation, 'Unknown'),
        jobType: cleanStr_(item.jobType, 'Unknown'),
        isJobFulltimeOrContract: cleanStr_(item.isJobFulltimeOrContract, 'Unknown'),
        jobSkillsListed: cleanStr_(item.jobSkillsListed, 'Not Listed'),
        jobPay: cleanStr_(item.jobPay, 'Not Listed'),
        jobMatchPercent: matchPercent,
        jobSkillsMissing: cleanStr_(item.jobSkillsMissing, 'None identified'),
        shouldIApply: cleanStr_(item.shouldIApply, 'Conditional - Review Details')
      };
    });
}

function cleanStr_(val, fallback) {
  if (val === null || val === undefined) return fallback;
  const str = Array.isArray(val) ? val.join(', ') : String(val);
  const trimmed = str.replace(/\s+/g, ' ').trim();
  if (!trimmed || /^(null|undefined|n\/a|none|not listed|unknown)$/i.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

function extractEmailAddress_(raw) {
  const match = String(raw || '').match(/<([^>]+)>/);
  return match ? match[1].trim() : String(raw || '').trim();
}

function getStandardJsonSchema_() {
  return {
    type: 'object',
    properties: {
      opportunities: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            emailType: { type: 'string' },
            recruitingCompanyName: { type: 'string' },
            recruiterName: { type: 'string' },
            recruiterPhone: { type: 'string' },
            recruiterEmailAddress: { type: 'string' },
            recruitingCompanyWebsite: { type: 'string' },
            jobLocation: { type: 'string' },
            jobType: { type: 'string' },
            isJobFulltimeOrContract: { type: 'string' },
            jobSkillsListed: { type: 'string' },
            jobPay: { type: 'string' },
            jobMatchPercent: { type: 'integer' },
            jobSkillsMissing: { type: 'string' },
            shouldIApply: { type: 'string' }
          },
          required: [
            'recruitingCompanyName', 'recruiterName', 'recruiterEmailAddress',
            'jobLocation', 'isJobFulltimeOrContract', 'jobType', 'jobPay',
            'jobSkillsListed', 'jobMatchPercent', 'jobSkillsMissing', 'shouldIApply'
          ]
        }
      }
    },
    required: ['opportunities']
  };
}

function getGeminiResponseSchema_() {
  return {
    type: 'OBJECT',
    properties: {
      opportunities: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            emailType: { type: 'STRING' },
            recruitingCompanyName: { type: 'STRING' },
            recruiterName: { type: 'STRING' },
            recruiterPhone: { type: 'STRING' },
            recruiterEmailAddress: { type: 'STRING' },
            recruitingCompanyWebsite: { type: 'STRING' },
            jobLocation: { type: 'STRING' },
            jobType: { type: 'STRING' },
            isJobFulltimeOrContract: { type: 'STRING' },
            jobSkillsListed: { type: 'STRING' },
            jobPay: { type: 'STRING' },
            jobMatchPercent: { type: 'INTEGER' },
            jobSkillsMissing: { type: 'STRING' },
            shouldIApply: { type: 'STRING' }
          },
          required: [
            'recruitingCompanyName', 'recruiterName', 'recruiterEmailAddress',
            'jobLocation', 'isJobFulltimeOrContract', 'jobType', 'jobPay',
            'jobSkillsListed', 'jobMatchPercent', 'jobSkillsMissing', 'shouldIApply'
          ]
        }
      }
    },
    required: ['opportunities']
  };
}