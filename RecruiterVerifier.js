const FREE_WEBMAIL_DOMAINS_ = {
  'gmail.com': true,
  'googlemail.com': true,
  'yahoo.com': true,
  'ymail.com': true,
  'hotmail.com': true,
  'outlook.com': true,
  'live.com': true,
  'msn.com': true,
  'aol.com': true,
  'icloud.com': true,
  'me.com': true,
  'mac.com': true,
  'proton.me': true,
  'protonmail.com': true,
  'zoho.com': true,
  'gmx.com': true,
  'gmx.net': true,
  'mail.com': true,
  'yandex.com': true,
  'fastmail.com': true,
  'tutanota.com': true,
  'pm.me': true
};

const TWO_LEVEL_CCTLDS_ = {
  'co.uk': true,
  'org.uk': true,
  'com.au': true,
  'co.in': true,
  'com.br': true,
  'co.jp': true,
  'com.sg': true,
  'co.nz': true,
  'com.mx': true,
  'co.za': true
};

function extractDomainFromAddress_(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  const angleMatch = str.match(/<([^>]+)>/);
  const candidate = angleMatch ? angleMatch[1].trim() : str;
  const atIdx = candidate.lastIndexOf('@');
  if (atIdx === -1) return '';
  return candidate
    .slice(atIdx + 1)
    .toLowerCase()
    .replace(/[>\s.;,]+$/g, '')
    .trim();
}

function extractDomainFromWebsite_(raw) {
  const str = String(raw || '').trim();
  if (!str || /^(not listed|unknown|n\/a|none|null)$/i.test(str)) return '';
  const stripped = str
    .replace(/^https?:\/\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./i, '')
    .toLowerCase()
    .replace(/\.+$/, '')
    .trim();
  if (!stripped || stripped.indexOf('.') === -1 || /\s/.test(stripped)) return '';
  return stripped;
}

function extractRootDomain_(host) {
  const clean = String(host || '')
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/\.+$/, '')
    .trim();
  if (!clean) return '';
  const parts = clean.split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_LEVEL_CCTLDS_[lastTwo] && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function extractUnfoldedHeaderBlock_(rawContent) {
  const raw = String(rawContent || '');
  if (!raw) return '';
  const splitMatch = raw.match(/\r?\n\r?\n/);
  const block = splitMatch ? raw.slice(0, splitMatch.index) : raw;
  return block.replace(/\r?\n[ \t]+/g, ' ');
}

function getAllHeadersFromBlock_(unfoldedBlock, headerName) {
  if (!unfoldedBlock || !headerName) return [];
  const escaped = String(headerName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('^' + escaped + '\\s*:\\s*(.*)$', 'i');
  const values = [];
  unfoldedBlock.split(/\r?\n/).forEach(function (line) {
    const m = line.match(re);
    if (m && m[1]) {
      values.push(m[1].trim());
    }
  });
  return values;
}

function extractMessageHeaderSignals_(message) {
  let rawBlock = '';
  try {
    if (message && typeof message.getRawContent === 'function') {
      rawBlock = extractUnfoldedHeaderBlock_(message.getRawContent());
    }
  } catch (rawErr) {
    console.warn('getRawContent unavailable, falling back to getHeader:', rawErr && rawErr.message);
  }

  const googleAuth = [];
  const otherAuth = [];
  if (rawBlock) {
    getAllHeadersFromBlock_(rawBlock, 'Authentication-Results').forEach(function (val) {
      if (/mx\.google\.com/i.test(val)) {
        googleAuth.push(val);
      } else {
        otherAuth.push(val);
      }
    });
    getAllHeadersFromBlock_(rawBlock, 'ARC-Authentication-Results').forEach(function (val) {
      otherAuth.push(val);
    });
  }

  if (!googleAuth.length && !otherAuth.length && message && typeof message.getHeader === 'function') {
    const ar = message.getHeader('Authentication-Results') || '';
    const arc = message.getHeader('ARC-Authentication-Results') || '';
    if (ar) (/mx\.google\.com/i.test(ar) ? googleAuth : otherAuth).push(ar);
    if (arc) otherAuth.push(arc);
  }

  const authResultsHeader = googleAuth.concat(otherAuth).join('\n');

  const knownUserEmails = [];
  const seen = {};
  function addUserEmail_(raw) {
    extractAllEmailAddresses_(raw).forEach(function (addr) {
      if (!seen[addr]) {
        seen[addr] = true;
        knownUserEmails.push(addr);
      }
    });
  }

  let rawTo = '';
  let rawCc = '';
  if (rawBlock) {
    const deliveredList = getAllHeadersFromBlock_(rawBlock, 'Delivered-To');
    if (deliveredList.length > 0) {
      addUserEmail_(deliveredList[0]);
    } else {
      const origToList = getAllHeadersFromBlock_(rawBlock, 'X-Original-To');
      if (origToList.length > 0) addUserEmail_(origToList[0]);
    }
    rawTo = getAllHeadersFromBlock_(rawBlock, 'To').join(', ');
    rawCc = getAllHeadersFromBlock_(rawBlock, 'Cc').join(', ');
    const receivedLines = getAllHeadersFromBlock_(rawBlock, 'Received');
    if (receivedLines.length > 0) {
      const forMatch = receivedLines[0].match(/\bfor\s+<?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})>?/i);
      if (forMatch && forMatch[1]) addUserEmail_(forMatch[1]);
    }
  }

  if (knownUserEmails.length === 0 && message && typeof message.getHeader === 'function') {
    const dt = message.getHeader('Delivered-To') || '';
    if (dt) {
      addUserEmail_(dt);
    } else {
      addUserEmail_(message.getHeader('X-Original-To') || '');
    }
  }

  try {
    if (typeof Session !== 'undefined' && Session.getActiveUser) {
      addUserEmail_(Session.getActiveUser().getEmail() || '');
    }
  } catch (userErr) {}

  try {
    if (typeof getConfig === 'function') {
      const cfg = getConfig();
      if (cfg && cfg.activeResumeText) {
        addUserEmail_(cfg.activeResumeText);
      }
    }
  } catch (cfgErr) {}

  return {
    authResultsHeader: authResultsHeader,
    knownUserEmails: knownUserEmails,
    rawTo: rawTo,
    rawCc: rawCc
  };
}

function parseAuthenticationResults_(headerValue) {
  const raw = String(headerValue || '').trim();
  if (!raw) {
    return {
      spf: 'missing',
      dkim: 'missing',
      dmarc: 'missing',
      allPass: false,
      hasFail: false,
      hasHeader: false,
      summary: 'No Authentication-Results header found'
    };
  }

  let spf = '';
  let dkim = '';
  let dmarc = '';

  raw.split(/\r?\n/).forEach(function (line) {
    if (!spf) {
      const spfMatch = line.match(/\bspf\s*=\s*([a-z0-9_-]+)/i);
      if (spfMatch) spf = spfMatch[1].toLowerCase();
    }
    if (!dkim) {
      const dkimMatch = line.match(/\bdkim\s*=\s*([a-z0-9_-]+)/i);
      if (dkimMatch) dkim = dkimMatch[1].toLowerCase();
    }
    if (!dmarc) {
      const dmarcMatch = line.match(/\bdmarc\s*=\s*([a-z0-9_-]+)/i);
      if (dmarcMatch) dmarc = dmarcMatch[1].toLowerCase();
    }
  });

  spf = spf || 'none';
  dkim = dkim || 'none';
  dmarc = dmarc || 'none';

  const failRegex = /^(fail|softfail|permerror)$/i;
  const hasFail = failRegex.test(spf) || failRegex.test(dkim) || failRegex.test(dmarc);
  const allPass = spf === 'pass' && dkim === 'pass' && (dmarc === 'pass' || dmarc === 'bestguesspass');

  return {
    spf: spf,
    dkim: dkim,
    dmarc: dmarc,
    allPass: allPass,
    hasFail: hasFail,
    hasHeader: true,
    summary: 'SPF: ' + spf + ' • DKIM: ' + dkim + ' • DMARC: ' + dmarc
  };
}

function checkSenderAndCompanyDomain_(emailData, opp) {
  const data = emailData || {};
  const role = opp || {};

  const fromDomain = extractDomainFromAddress_(data.from);
  const fromRoot = extractRootDomain_(fromDomain);
  const replyToDomain = extractDomainFromAddress_(data.replyTo);
  const replyToRoot = extractRootDomain_(replyToDomain);
  const oppEmailDomain = extractDomainFromAddress_(role.recruiterEmailAddress);
  const oppEmailRoot = extractRootDomain_(oppEmailDomain);
  const claimedWebsiteDomain = extractDomainFromWebsite_(role.recruitingCompanyWebsite);
  const claimedWebsiteRoot = extractRootDomain_(claimedWebsiteDomain);

  const isFreeWebmail = Boolean(
    (fromRoot && FREE_WEBMAIL_DOMAINS_[fromRoot]) ||
    (replyToRoot && FREE_WEBMAIL_DOMAINS_[replyToRoot])
  );

  const replyToMismatch = Boolean(fromRoot && replyToRoot && fromRoot !== replyToRoot);

  const companyDomainMismatch = Boolean(
    claimedWebsiteRoot &&
    (fromRoot || replyToRoot) &&
    fromRoot !== claimedWebsiteRoot &&
    replyToRoot !== claimedWebsiteRoot
  );

  let effectiveDomain = '';
  if (fromRoot && !FREE_WEBMAIL_DOMAINS_[fromRoot]) {
    effectiveDomain = fromRoot;
  } else if (replyToRoot && !FREE_WEBMAIL_DOMAINS_[replyToRoot]) {
    effectiveDomain = replyToRoot;
  } else if (oppEmailRoot && !FREE_WEBMAIL_DOMAINS_[oppEmailRoot]) {
    effectiveDomain = oppEmailRoot;
  }

  const issues = [];
  if (isFreeWebmail) {
    issues.push('Free webmail sender (' + (fromRoot || replyToRoot) + ')');
  }
  if (replyToMismatch) {
    issues.push('Reply-To domain (' + replyToRoot + ') differs from From domain (' + fromRoot + ')');
  }
  if (companyDomainMismatch) {
    issues.push('Sender domain (' + (fromRoot || replyToRoot) + ') does not match claimed website (' + claimedWebsiteRoot + ')');
  }

  let summary;
  if (issues.length) {
    summary = issues.join('; ');
  } else if (fromRoot && claimedWebsiteRoot) {
    summary = 'Matched: ' + fromRoot + ' matches ' + claimedWebsiteRoot;
  } else if (fromRoot) {
    summary = 'Sender domain: ' + fromRoot + ' (no company website listed)';
  } else {
    summary = 'Unable to determine sender domain';
  }

  return {
    fromDomain: fromDomain,
    fromRoot: fromRoot,
    replyToDomain: replyToDomain,
    replyToRoot: replyToRoot,
    oppEmailDomain: oppEmailDomain,
    oppEmailRoot: oppEmailRoot,
    claimedWebsiteDomain: claimedWebsiteDomain,
    claimedWebsiteRoot: claimedWebsiteRoot,
    effectiveDomain: effectiveDomain,
    isFreeWebmail: isFreeWebmail,
    replyToMismatch: replyToMismatch,
    companyDomainMismatch: companyDomainMismatch,
    issues: issues,
    summary: summary
  };
}

function lookupDomainAgeRdap_(domain) {
  const cleanDomain = String(domain || '').trim().toLowerCase();
  if (!cleanDomain) {
    return {
      status: 'skipped',
      ageDays: null,
      registeredDate: null,
      isNewDomain: false,
      summary: 'Skipped (free webmail or no domain)'
    };
  }

  try {
    const res = UrlFetchApp.fetch('https://rdap.org/domain/' + encodeURIComponent(cleanDomain), {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true
    });

    if (res.getResponseCode() !== 200) {
      return {
        status: 'unavailable',
        ageDays: null,
        registeredDate: null,
        isNewDomain: false,
        summary: 'RDAP lookup unavailable (HTTP ' + res.getResponseCode() + ')'
      };
    }

    const json = JSON.parse(res.getContentText());
    const events = Array.isArray(json.events) ? json.events : [];
    const regEvent = events.find(function (ev) {
      return ev && /^registration$/i.test(String(ev.eventAction || '')) && ev.eventDate;
    });

    if (!regEvent) {
      return {
        status: 'unavailable',
        ageDays: null,
        registeredDate: null,
        isNewDomain: false,
        summary: 'RDAP lookup unavailable (no registration date)'
      };
    }

    const regDate = new Date(regEvent.eventDate);
    if (isNaN(regDate.getTime())) {
      return {
        status: 'unavailable',
        ageDays: null,
        registeredDate: null,
        isNewDomain: false,
        summary: 'RDAP lookup unavailable (invalid registration date)'
      };
    }

    const ageDays = Math.max(0, Math.floor((Date.now() - regDate.getTime()) / 86400000));
    const dateStr = regDate.toISOString().slice(0, 10);
    const isNewDomain = ageDays < 90;
    const summary = isNewDomain
      ? ageDays + ' days — NEW DOMAIN (<90 days, registered ' + dateStr + ')'
      : (ageDays >= 365
          ? (ageDays / 365.25).toFixed(1) + ' years (registered ' + dateStr + ')'
          : ageDays + ' days (registered ' + dateStr + ')');

    return {
      status: 'ok',
      ageDays: ageDays,
      registeredDate: dateStr,
      isNewDomain: isNewDomain,
      summary: summary
    };
  } catch (err) {
    console.warn('lookupDomainAgeRdap_ failed for ' + cleanDomain + ':', err && (err.stack || err));
    return {
      status: 'unavailable',
      ageDays: null,
      registeredDate: null,
      isNewDomain: false,
      summary: 'RDAP lookup unavailable'
    };
  }
}

function extractAllEmailAddresses_(raw) {
  const matches = String(raw || '').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || [];
  const seen = {};
  const result = [];
  matches.forEach(function (addr) {
    const clean = addr.toLowerCase().trim();
    if (!seen[clean]) {
      seen[clean] = true;
      result.push(clean);
    }
  });
  return result;
}

function normalizeEmailForCompare_(addr) {
  const list = extractAllEmailAddresses_(addr);
  if (!list.length) return '';
  const email = list[0];
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  let local = parts[0];
  const domain = parts[1];
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.split('+')[0].replace(/\./g, '');
    return local + '@gmail.com';
  }
  return local + '@' + domain;
}

function inspectAdditionalFreeWebmail_(emailData) {
  const data = emailData || {};
  const flags = [];
  const knownUserSet = {};
  let hasKnownUser = false;

  const rawKnown = Array.isArray(data.knownUserEmails) ? data.knownUserEmails.slice() : [];
  if (data.deliveredTo) rawKnown.push(data.deliveredTo);
  if (data.recipientEmail) rawKnown.push(data.recipientEmail);
  rawKnown.forEach(function (entry) {
    extractAllEmailAddresses_(entry).forEach(function (addr) {
      const norm = normalizeEmailForCompare_(addr);
      if (norm) {
        knownUserSet[norm] = true;
        hasKnownUser = true;
      }
    });
  });

  const fromEmails = extractAllEmailAddresses_(data.from || '');
  const fromEmail = fromEmails[0] || '';
  const fromNorm = normalizeEmailForCompare_(fromEmail);
  const fromRoot = extractRootDomain_(extractDomainFromAddress_(fromEmail));
  const fromIsCorporate = Boolean(fromRoot && !FREE_WEBMAIL_DOMAINS_[fromRoot]);

  function isSameCorporateDomain_(addr) {
    if (!fromIsCorporate) return false;
    return extractRootDomain_(extractDomainFromAddress_(addr)) === fromRoot;
  }

  function isUserOrPrimarySender_(addr) {
    const norm = normalizeEmailForCompare_(addr);
    if (!norm) return true;
    if (hasKnownUser && knownUserSet[norm]) return true;
    if (fromNorm && norm === fromNorm) return true;
    if (isSameCorporateDomain_(addr)) return true;
    return false;
  }

  const toHeader = String(data.to || '');
  const ccHeader = String(data.cc || '');
  const toCcEmails = extractAllEmailAddresses_(toHeader + ' ' + ccHeader);
  const recipientInToCc = hasKnownUser && toCcEmails.some(function (addr) {
    return Boolean(knownUserSet[normalizeEmailForCompare_(addr)]);
  });
  const hasQuotedSelfEmailDisplay = /["'][^"']*@[a-z0-9.-]+\.[a-z]{2,}["']\s*<[^>]+>/i.test(toHeader);

  const toCcFreeWebmail = [];
  const toCcExternalCorporate = [];
  toCcEmails.forEach(function (addr) {
    if (isUserOrPrimarySender_(addr)) return;
    const root = extractRootDomain_(extractDomainFromAddress_(addr));
    const isWebmail = Boolean(root && FREE_WEBMAIL_DOMAINS_[root]);
    if (isWebmail) {
      if (hasKnownUser || toCcEmails.length > 1 || hasQuotedSelfEmailDisplay) {
        toCcFreeWebmail.push(addr);
      }
    } else if (hasKnownUser || toCcEmails.length > 1) {
      toCcExternalCorporate.push(addr);
    }
  });

  if (toCcFreeWebmail.length > 0) {
    const list = toCcFreeWebmail.slice(0, 3).join(', ');
    if (hasKnownUser && !recipientInToCc) {
      flags.push('Third-party free webmail address in To/Cc (' + list + ') — you were BCC\'d; replies or forwarding could expose your personal info to this account');
    } else {
      flags.push('Additional third-party free webmail address in To/Cc (' + list + ') — Reply-All or forwarding could expose your personal info to this account');
    }
  }

  if (toCcExternalCorporate.length > 0) {
    const list = toCcExternalCorporate.slice(0, 3).join(', ');
    if (hasKnownUser && !recipientInToCc) {
      flags.push('Secondary external address in To/Cc (' + list + ') — does not match your email or the sender\'s domain; you were BCC\'d and replies or forwarding could expose your personal info');
    } else {
      flags.push('Secondary external address in To/Cc (' + list + ') — does not match your email or the sender\'s domain; Reply-All or forwarding could expose your personal info');
    }
  }

  // Check secondary From & Reply-To headers only (never scan email body)
  const secondarySenderCandidates = fromEmails.slice(1).concat(extractAllEmailAddresses_(data.replyTo || ''));
  const seenSecondary = {};
  const replyFreeWebmail = [];
  const replyExternalCorporate = [];
  secondarySenderCandidates.forEach(function (addr) {
    if (seenSecondary[addr] || isUserOrPrimarySender_(addr)) return;
    seenSecondary[addr] = true;
    const root = extractRootDomain_(extractDomainFromAddress_(addr));
    if (root && FREE_WEBMAIL_DOMAINS_[root]) {
      replyFreeWebmail.push(addr);
    } else {
      replyExternalCorporate.push(addr);
    }
  });

  if (replyFreeWebmail.length > 0) {
    flags.push('Reply-To/From includes a free webmail address (' + replyFreeWebmail.slice(0, 3).join(', ') + ') different from the primary sender — replies could route your personal info to an unverified webmail account');
  }
  if (replyExternalCorporate.length > 0) {
    flags.push('Secondary external address in From/Reply-To (' + replyExternalCorporate.slice(0, 3).join(', ') + ') differs from the primary sender domain (' + (fromRoot || 'unknown') + ') — replies may route to a different organization');
  }

  return {
    flags: flags,
    thirdPartyHeaderAddresses: toCcFreeWebmail.concat(toCcExternalCorporate, replyFreeWebmail, replyExternalCorporate),
    thirdPartyToCcWebmail: toCcFreeWebmail
  };
}

function scanAdditionalFreeWebmailFlags_(emailData) {
  return inspectAdditionalFreeWebmail_(emailData).flags;
}

function scanHardRedFlags_(text) {
  const input = String(text || '');
  const flags = [];

  const explicitFullSsn = /\b(full\s+(?:ssn|social\s+security(?:\s+number)?)|social\s+security\s+card|9[-\s]?digit\s+ssn|entire\s+ssn|complete\s+ssn)\b/i.test(input);
  let unqualifiedSsn = false;
  if (!explicitFullSsn) {
    const clauses = input.split(/[.!?\n;]+/);
    for (let i = 0; i < clauses.length; i++) {
      const clause = clauses[i];
      if (/\b(?:ssn|social\s+security\s+number|social\s+security\s*#)\b/i.test(clause)) {
        if (!/\b(?:last|final)\s*(?:4|four)\b|\b4[-\s]?digits?\b/i.test(clause)) {
          unqualifiedSsn = true;
          break;
        }
      }
    }
  }
  if (explicitFullSsn || unqualifiedSsn) {
    flags.push('Requests full SSN / Social Security card');
  }

  if (/\b(bank\s+(?:account|routing|login|credentials?)|routing\s+(?:number|#)|account\s+number|voided\s+check|wire\s+transfer|direct\s+deposit\s+form\s+(?:now|before|to\s+start))\b/i.test(input)) {
    flags.push('Requests bank account, routing number, or wire transfer details');
  }

  if (/\b(crypto(?:currency)?|bitcoin|btc|ethereum|eth|usdt|gift\s+cards?|apple\s+card|steam\s+card|upfront\s+fee|training\s+fee|background[-\s]?check\s+fee|registration\s+fee|pay\s+to\s+(?:apply|start|train))\b/i.test(input)) {
    flags.push('Mentions cryptocurrency, gift cards, or upfront fees');
  }

  if (/\b(equipment\s+check|home[-\s]?office\s+check|cash\s+(?:a|this|the)\s+check|deposit\s+(?:a|this|the)\s+check|check\s+to\s+(?:buy|purchase)\s+(?:equipment|laptop|software)|reimburse\s+via\s+(?:zelle|venmo|cash\s*app|wire|crypto))\b/i.test(input)) {
    flags.push('Possible check-cashing or equipment check scam');
  }

  if (/\b(telegram|t\.me\/|whatsapp|wa\.me\/)\b/i.test(input)) {
    flags.push('Requests off-platform messaging (Telegram / WhatsApp)');
  }

  if (/\b(no\s+interview(?:\s+required|\s+needed)?|guaranteed\s+(?:hire|job|offer|placement)|instant\s+hire|hired\s+(?:immediately|on\s+the\s+spot)|earn\s+\$\s*(?:[3-9]\d{2}|[1-9]\d{3})\+?\s*(?:\/|per\s+)?(?:day|hr|hour)\b|easy\s+money|work\s+(?:1|2)\s+hours?\s+(?:a|per)\s+day\s+for\s+\$)/i.test(input)) {
    flags.push('Unrealistic pay or guaranteed hire / no-interview offer');
  }

  return flags;
}

function scanVmsAdvisories_(text) {
  const input = String(text || '');
  const advisories = [];

  if (/\b(?:last|final)\s*(?:4|four)\s*(?:digits?\s*)?(?:of\s+)?(?:your\s+)?(?:ssn|social\s+security)|\b(?:ssn|social\s+security)(?:\s+number)?\s*(?:\(|:|-)?\s*(?:last|final)\s*(?:4|four)\b/i.test(input)) {
    advisories.push('Last 4 digits of SSN requested');
  }

  if (/\b(?:month\s+and\s+day\s+of\s+birth|birth\s+(?:month|day)|date\s+of\s+birth\s*\(?mm\s*\/\s*dd\)?|dob\s*\(?mm\s*\/\s*dd\)?|mm\s*\/\s*dd\s+(?:of\s+birth|dob)|month\/day\s+of\s+birth)\b/i.test(input)) {
    advisories.push('Birth month/day (MM/DD) requested');
  }

  if (/\b(right\s+to\s+represent|\brtr\b|vms\s+(?:id|candidate\s+id|submission)|candidate\s+id\s+(?:for\s+vms|submission)|id\s+verification|verify\s+your\s+identity|photo\s+id|driver'?s\s+license|passport\s+(?:copy|number|scan)|work\s+authorization\s+(?:document|proof))\b/i.test(input)) {
    advisories.push('ID verification / RTR / VMS submission details requested');
  }

  return advisories;
}

function computeRecruiterRisk_(signals) {
  const auth = (signals && signals.auth) || {};
  const domainCheck = (signals && signals.domainCheck) || {};
  const rdap = (signals && signals.rdap) || {};
  const hardRedFlags = (signals && signals.hardRedFlags) || [];
  const vmsAdvisories = (signals && signals.vmsAdvisories) || [];
  const web = (signals && signals.web) || {};

  const isSenderVerified = Boolean(
    auth.allPass &&
    !domainCheck.isFreeWebmail &&
    !domainCheck.companyDomainMismatch &&
    !domainCheck.replyToMismatch &&
    !rdap.isNewDomain &&
    (rdap.ageDays === null || rdap.ageDays >= 90) &&
    web.verdict !== 'high_risk'
  );

  const isSenderUnverified = Boolean(
    auth.hasFail ||
    domainCheck.isFreeWebmail ||
    domainCheck.companyDomainMismatch ||
    domainCheck.replyToMismatch ||
    rdap.isNewDomain ||
    web.verdict === 'high_risk'
  );

  const vmsEscalated = Boolean(vmsAdvisories.length > 0 && (isSenderUnverified || hardRedFlags.length > 0));
  const majorTechSignals = [
    auth.hasFail,
    domainCheck.isFreeWebmail,
    domainCheck.companyDomainMismatch,
    rdap.isNewDomain
  ].filter(Boolean).length;

  let riskLevel = 'LOW';
  const reasons = [];

  if (hardRedFlags.length > 0) {
    riskLevel = 'HIGH';
    reasons.push(hardRedFlags.length + ' hard red flag(s) detected');
  }
  if (vmsEscalated) {
    riskLevel = 'HIGH';
    reasons.push(
      isSenderUnverified
        ? 'Sensitive PII/ID request from an unverified sender'
        : 'Sensitive PII/ID request paired with hard red flag(s)'
    );
  }
  if (web.verdict === 'high_risk') {
    riskLevel = 'HIGH';
    reasons.push('Web check reported high risk / scam concerns');
  }
  if (majorTechSignals >= 2) {
    riskLevel = 'HIGH';
    reasons.push('Multiple domain/authentication failures');
  }

  if (riskLevel !== 'HIGH') {
    const mediumReasons = [];
    if (auth.hasFail) mediumReasons.push('Email authentication failure');
    if (domainCheck.isFreeWebmail) mediumReasons.push('Free webmail sender');
    if (domainCheck.companyDomainMismatch) mediumReasons.push('Sender domain mismatch');
    if (domainCheck.replyToMismatch) mediumReasons.push('Reply-To domain mismatch');
    if (rdap.isNewDomain) mediumReasons.push('Domain registered under 90 days ago');
    if (web.verdict === 'caution') mediumReasons.push('Web check suggests caution');
    if (!auth.hasHeader) mediumReasons.push('Missing Authentication-Results header');
    if (auth.hasHeader && auth.spf === 'none' && auth.dkim === 'none' && auth.dmarc === 'none') {
      mediumReasons.push('No SPF/DKIM/DMARC authentication results found');
    }
    if (vmsAdvisories.length > 0 && (rdap.ageDays === null || web.skipped || web.verdict !== 'legitimate')) {
      mediumReasons.push('Staffing/VMS PII requested; verify recruiter independently');
    }

    if (mediumReasons.length > 0) {
      riskLevel = 'MEDIUM';
      reasons.push.apply(reasons, mediumReasons);
    }
  }

  let summaryReason;
  if (reasons.length) {
    summaryReason = reasons.join(' • ');
  } else if (vmsAdvisories.length > 0) {
    summaryReason = 'Verified sender with standard staffing/VMS request — see amber advisory below';
  } else {
    summaryReason = 'Passing authentication, established domain, and no red flags detected';
  }

  return {
    riskLevel: riskLevel,
    isSenderVerified: isSenderVerified,
    isSenderUnverified: isSenderUnverified,
    vmsEscalated: vmsEscalated,
    summaryReason: summaryReason
  };
}

function assessRecruiter_(emailData, opp) {
  const data = emailData || {};
  const role = opp || {};
  const scanText = (data.subject || '') + '\n' + (data.body || '');

  const auth = parseAuthenticationResults_(data.authResultsHeader);
  const domainCheck = checkSenderAndCompanyDomain_(data, role);
  const rdap = lookupDomainAgeRdap_(domainCheck.effectiveDomain);
  const webmailInspection = inspectAdditionalFreeWebmail_(data);
  const hardRedFlags = scanHardRedFlags_(scanText).concat(webmailInspection.flags);
  const vmsAdvisories = scanVmsAdvisories_(scanText);
  const web = verifyRecruiterWithLlm({
    companyName: role.recruitingCompanyName || '',
    recruiterName: role.recruiterName || '',
    senderDomain: domainCheck.fromRoot || domainCheck.replyToRoot || '',
    website: role.recruitingCompanyWebsite || '',
    subject: data.subject || ''
  });
  const risk = computeRecruiterRisk_({
    auth: auth,
    domainCheck: domainCheck,
    rdap: rdap,
    hardRedFlags: hardRedFlags,
    vmsAdvisories: vmsAdvisories,
    web: web
  });

  return {
    checkedAt: new Date().toISOString(),
    auth: auth,
    domainCheck: domainCheck,
    rdap: rdap,
    hardRedFlags: hardRedFlags,
    thirdPartyHeaderAddresses: webmailInspection.thirdPartyHeaderAddresses,
    thirdPartyToCcWebmail: webmailInspection.thirdPartyToCcWebmail,
    vmsAdvisories: vmsAdvisories,
    web: web,
    risk: risk
  };
}

function buildRecruiterRiskCard_(assessment, messageId, opp) {
  const role = opp || {};
  const risk = assessment.risk || { riskLevel: 'MEDIUM', vmsEscalated: false, summaryReason: '' };
  const colorMap = {
    LOW: '#2E9E4F',
    MEDIUM: '#E37400',
    HIGH: '#D93025'
  };
  const riskColor = colorMap[risk.riskLevel] || '#E37400';

  const subtitleParts = [];
  if (role.recruitingCompanyName) subtitleParts.push(role.recruitingCompanyName);
  if (role.recruiterName && !/^not listed$/i.test(role.recruiterName)) subtitleParts.push(role.recruiterName);

  const card = CardService.newCardBuilder().setHeader(
    CardService.newCardHeader()
      .setTitle('Recruiter Risk Assessment')
      .setSubtitle(subtitleParts.join(' • ') || 'Recruiter Verification')
  );

  // Overall assessment section
  card.addSection(
    CardService.newCardSection()
      .addWidget(CardService.newDecoratedText()
        .setTopLabel('Overall Risk Level')
        .setText('<font color="' + riskColor + '"><b>' + escapeHtml_(risk.riskLevel) + ' RISK</b></font>')
        .setWrapText(true))
      .addWidget(CardService.newTextParagraph()
        .setText(highlightFreeWebmailRed_(risk.summaryReason || '')))
  );

  // Hard red flags section
  if (assessment.hardRedFlags && assessment.hardRedFlags.length > 0) {
    const redFlagSection = CardService.newCardSection()
      .setHeader('Hard Red Flags');
    assessment.hardRedFlags.forEach(function (flag) {
      redFlagSection.addWidget(
        CardService.newTextParagraph()
          .setText('<font color="#D93025"><b>• ' + escapeHtml_(flag) + '</b></font>')
      );
    });
    card.addSection(redFlagSection);
  }

  // Context-dependent Staffing / VMS advisory section
  if (assessment.vmsAdvisories && assessment.vmsAdvisories.length > 0) {
    const advisorySection = CardService.newCardSection();
    if (risk.vmsEscalated) {
      advisorySection.addWidget(
        CardService.newTextParagraph()
          .setText('<font color="#D93025"><b>Unverified Sensitive Info Request (Escalated to HIGH RISK)</b></font>')
      );
      advisorySection.addWidget(
        CardService.newTextParagraph()
          .setText('Sensitive PII or ID details were requested by an unverified sender. Do not share these details via email.')
      );
    } else {
      advisorySection.addWidget(
        CardService.newTextParagraph()
          .setText('<font color="#E37400"><b>Staffing / VMS Advisory</b></font>')
      );
      advisorySection.addWidget(
        CardService.newTextParagraph()
          .setText('Common for staffing/VMS submissions — verify the recruiter first and prefer submitting via their official portal or phone rather than plain-text email.')
      );
    }
    assessment.vmsAdvisories.forEach(function (item) {
      advisorySection.addWidget(
        CardService.newTextParagraph()
          .setText('• ' + escapeHtml_(item))
      );
    });
    card.addSection(advisorySection);
  }

  // Technical checks section
  const techSection = CardService.newCardSection()
    .setHeader('Technical Checks')
    .addWidget(CardService.newDecoratedText()
      .setTopLabel('Email Auth (SPF / DKIM / DMARC)')
      .setText(formatEmailAuthSummaryHtml_(assessment.auth))
      .setWrapText(true))
    .addWidget(CardService.newTextParagraph()
      .setText(buildEmailAuthLegend_(assessment.auth)))
    .addWidget(CardService.newDecoratedText()
      .setTopLabel('Sender & Company Domain')
      .setText(highlightFreeWebmailRed_((assessment.domainCheck && assessment.domainCheck.summary) || 'Unavailable'))
      .setWrapText(true));

  const thirdPartyAddrs = (assessment.thirdPartyHeaderAddresses && assessment.thirdPartyHeaderAddresses.length > 0)
    ? assessment.thirdPartyHeaderAddresses
    : (assessment.thirdPartyToCcWebmail || []);
  if (thirdPartyAddrs.length > 0) {
    techSection.addWidget(CardService.newDecoratedText()
      .setTopLabel('Third-Party / Secondary Header Address')
      .setText('<font color="#D93025"><b>' + escapeHtml_(thirdPartyAddrs.join(', ')) + '</b></font> — forwarding/Reply-All could expose your personal info')
      .setWrapText(true));
  }

  techSection.addWidget(CardService.newDecoratedText()
    .setTopLabel('Domain Age (RDAP)')
    .setText(escapeHtml_((assessment.rdap && assessment.rdap.summary) || 'Unavailable'))
    .setWrapText(true));

  card.addSection(techSection);

  // Live web verification section
  const webSection = CardService.newCardSection().setHeader('Live Web Verification');
  const web = assessment.web || { skipped: true, reason: 'Live web search skipped.' };
  if (web.skipped) {
    webSection.addWidget(
      CardService.newTextParagraph().setText(escapeHtml_(web.reason || 'Live web search skipped.'))
    );
  } else {
    const verdictLabel = String(web.verdict || 'unknown').replace(/_/g, ' ').toUpperCase();
    const verdictColor = web.verdict === 'legitimate'
      ? '#2E9E4F'
      : (web.verdict === 'high_risk' ? '#D93025' : '#E37400');

    webSection.addWidget(
      CardService.newDecoratedText()
        .setTopLabel('Web Verdict')
        .setText('<font color="' + verdictColor + '"><b>' + escapeHtml_(verdictLabel) + '</b></font>')
        .setWrapText(true)
    );
    if (web.summary) {
      webSection.addWidget(CardService.newTextParagraph().setText(escapeHtml_(web.summary)));
    }
    if (Array.isArray(web.findings) && web.findings.length > 0) {
      webSection.addWidget(
        CardService.newTextParagraph().setText(
          web.findings.map(function (f) { return '• ' + escapeHtml_(f); }).join('<br>')
        )
      );
    }
    if (Array.isArray(web.sources) && web.sources.length > 0) {
      const sourceLines = web.sources
        .filter(function (s) { return s && /^https?:\/\//i.test(String(s.url || '')); })
        .map(function (s) {
          return '• <a href="' + escapeAttr_(s.url) + '">' + escapeHtml_(s.title || s.url) + '</a>';
        });
      if (sourceLines.length > 0) {
        webSection.addWidget(
          CardService.newDecoratedText()
            .setTopLabel('Sources')
            .setText(sourceLines.join('<br>'))
            .setWrapText(true)
        );
      }
    }
  }
  card.addSection(webSection);

  // Safety reminder & actions section
  const recheckAction = CardService.newAction()
    .setFunctionName('handleVerifyRecruiter')
    .setParameters({
      messageId: messageId,
      oppJson: JSON.stringify(role),
      forceRefresh: 'true',
      isRecheck: 'true'
    });
  const backAction = CardService.newAction()
    .setFunctionName('handleBackToRole');

  card.addSection(
    CardService.newCardSection()
      .addWidget(
        CardService.newTextParagraph()
          .setText('<b>Safety reminder:</b> Never send your full SSN, bank/account details, or cash checks via email.')
      )
      .addWidget(
        CardService.newButtonSet()
          .addButton(CardService.newTextButton()
            .setText('Re-check')
            .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
            .setOnClickAction(recheckAction))
          .addButton(CardService.newTextButton()
            .setText('Back to Role')
            .setOnClickAction(backAction))
      )
  );

  return addBrandingFooter_(card).build();
}

function handleVerifyRecruiter(e) {
  try {
    GmailApp.setCurrentMessageAccessToken(e.gmail.accessToken);
    const params = (e && e.parameters) || {};
    const messageId = params.messageId || (e && e.gmail && e.gmail.messageId);
    const opp = params.oppJson ? JSON.parse(params.oppJson) : {};
    const forceRefresh = params.forceRefresh === 'true';
    const isRecheck = params.isRecheck === 'true';

    const cache = CacheService.getUserCache();
    const cacheKey = 'VERIFY_V3_' + messageId;
    let assessment = null;

    if (!forceRefresh) {
      const cached = cache.get(cacheKey);
      if (cached) {
        try {
          assessment = JSON.parse(cached);
        } catch (parseErr) {}
      }
    }

    if (!assessment) {
      const message = GmailApp.getMessageById(messageId);
      const headerSignals = extractMessageHeaderSignals_(message);
      const emailData = {
        messageId: messageId,
        from: message.getFrom(),
        replyTo: message.getReplyTo(),
        to: [message.getTo() || '', headerSignals.rawTo || ''].filter(Boolean).join(', '),
        cc: [message.getCc() || '', headerSignals.rawCc || ''].filter(Boolean).join(', '),
        knownUserEmails: headerSignals.knownUserEmails,
        subject: message.getSubject(),
        body: extractReadableBody_(message),
        authResultsHeader: headerSignals.authResultsHeader
      };
      assessment = assessRecruiter_(emailData, opp);
      try {
        cache.put(cacheKey, JSON.stringify(assessment), 21600);
      } catch (cacheErr) {}
    }

    const card = buildRecruiterRiskCard_(assessment, messageId, opp);
    const nav = isRecheck
      ? CardService.newNavigation().updateCard(card)
      : CardService.newNavigation().pushCard(card);

    return CardService.newActionResponseBuilder()
      .setNavigation(nav)
      .build();
  } catch (err) {
    console.error('handleVerifyRecruiter failed:', err && (err.stack || err));
    const errCard = addBrandingFooter_(
      CardService.newCardBuilder()
        .setHeader(CardService.newCardHeader().setTitle('Verification Error'))
        .addSection(
          CardService.newCardSection()
            .addWidget(CardService.newTextParagraph().setText(escapeHtml_(String((err && err.message) || err))))
            .addWidget(CardService.newTextButton()
              .setText('Back to Role')
              .setOnClickAction(CardService.newAction().setFunctionName('handleBackToRole')))
        )
    ).build();

    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().pushCard(errCard))
      .build();
  }
}

function handleBackToRole() {
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().popCard())
    .build();
}

function formatAuthStatusHtml_(status) {
  const s = String(status || 'none').toLowerCase().trim();
  const safe = escapeHtml_(s);
  if (s === 'pass' || s === 'bestguesspass') {
    return '<font color="#2E9E4F"><b>' + safe + '</b></font>';
  }
  if (s === 'fail' || s === 'softfail') {
    return '<font color="#D93025"><b>' + safe + '</b></font>';
  }
  if (s === 'none' || s === 'neutral' || s === 'missing' || s === 'permerror' || s === 'temperror') {
    return '<font color="#E37400"><b>' + safe + '</b></font>';
  }
  return safe;
}

function formatEmailAuthSummaryHtml_(auth) {
  if (!auth || !auth.hasHeader) {
    return escapeHtml_((auth && auth.summary) || 'Unavailable');
  }
  return 'SPF: ' + formatAuthStatusHtml_(auth.spf) +
    ' • DKIM: ' + formatAuthStatusHtml_(auth.dkim) +
    ' • DMARC: ' + formatAuthStatusHtml_(auth.dmarc);
}

function buildEmailAuthLegend_(auth) {
  if (!auth || !auth.hasHeader) {
    return [
      '<b>SPF</b>: Checks whether the sending server is authorized by the domain (not present in headers).',
      '<b>DKIM</b>: Checks the email\'s cryptographic signature (not present in headers).',
      '<b>DMARC</b>: Checks the domain\'s SPF/DKIM alignment policy (not present in headers).'
    ].join('<br>');
  }

  const spf = String(auth.spf || 'none').toLowerCase().trim();
  const dkim = String(auth.dkim || 'none').toLowerCase().trim();
  const dmarc = String(auth.dmarc || 'none').toLowerCase().trim();

  let spfDesc;
  if (spf === 'pass') {
    spfDesc = 'Sending server is authorized by the domain.';
  } else if (spf === 'fail' || spf === 'softfail') {
    spfDesc = 'Sending server is NOT authorized by the domain.';
  } else if (spf === 'permerror' || spf === 'temperror') {
    spfDesc = 'Error reading the domain\'s SPF DNS record (usually IT misconfiguration).';
  } else {
    spfDesc = 'No SPF authorization record or result found for this email.';
  }

  let dkimDesc;
  if (dkim === 'pass') {
    dkimDesc = 'Cryptographic signature verified; email was not altered.';
  } else if (dkim === 'fail') {
    dkimDesc = 'Cryptographic signature failed (possible spoofing or tampering).';
  } else if (dkim === 'permerror' || dkim === 'temperror') {
    dkimDesc = 'Sender\'s DKIM DNS record has a configuration error (usually IT misconfiguration, not confirmed spoofing).';
  } else {
    dkimDesc = 'No cryptographic signature result found for this email.';
  }

  let dmarcDesc;
  if (dmarc === 'pass' || dmarc === 'bestguesspass') {
    dmarcDesc = 'Domain policy passed (SPF or DKIM aligned with the sender domain).';
  } else if (dmarc === 'fail') {
    dmarcDesc = 'Domain policy failed (neither SPF nor DKIM aligned with the sender domain).';
  } else if (dmarc === 'permerror' || dmarc === 'temperror') {
    dmarcDesc = 'Error reading the domain\'s DMARC DNS policy (usually IT misconfiguration).';
  } else {
    dmarcDesc = 'No DMARC policy or result found for this email.';
  }

  return [
    '<b>SPF</b>: ' + spfDesc,
    '<b>DKIM</b>: ' + dkimDesc,
    '<b>DMARC</b>: ' + dmarcDesc
  ].join('<br>');
}

function highlightFreeWebmailRed_(text) {
  return escapeHtml_(text).replace(
    /Free webmail sender(?:\s*\([^)]*\))?/gi,
    function (match) {
      return '<font color="#D93025"><b>' + match + '</b></font>';
    }
  );
}

function escapeAttr_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
