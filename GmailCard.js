function onGmailMessageOpen(e) {
  const isButtonAction = Boolean(e && e.parameters && e.parameters.isAction === 'true');
  const cfg = getConfig();
  if (!cfg.apiKey) {
    return finishCardResponse_(buildSetupRequiredCard_(), isButtonAction);
  }

  try {
    GmailApp.setCurrentMessageAccessToken(e.gmail.accessToken);
    const messageId = e.gmail.messageId;
    const message = GmailApp.getMessageById(messageId);
    const emailDate = message.getDate().toISOString();

    const resume = getActiveResume();
    const cache = CacheService.getUserCache();
    const cacheKey = 'EVAL_' + messageId;
    let opportunities = null;

    if (!e.parameters || e.parameters.forceRefresh !== 'true') {
      const cachedEval = cache.get(cacheKey);
      if (cachedEval) {
        try {
          opportunities = JSON.parse(cachedEval);
        } catch (err) {}
      }
    }

    if (!opportunities) {
      const emailData = {
        messageId: messageId,
        from: message.getFrom(),
        replyTo: message.getReplyTo(),
        date: emailDate,
        subject: message.getSubject(),
        body: extractReadableBody_(message)
      };
      opportunities = evaluateEmailWithLlm(emailData, resume.text, cfg.candidateProfile);
      try {
        cache.put(cacheKey, JSON.stringify(opportunities), 21600);
      } catch (err) {}
    }

    const reevalAction = CardService.newAction()
      .setFunctionName('onGmailMessageOpen')
      .setParameters({ isAction: 'true', forceRefresh: 'true' });

    if (!opportunities.length) {
      const emptyCard = CardService.newCardBuilder()
        .setHeader(CardService.newCardHeader().setTitle('No Qualified Roles Found'))
        .addSection(
          CardService.newCardSection()
            .addWidget(CardService.newTextParagraph().setText(
              'This message appears to be a newsletter, alert noise, or non-job email.\n\nActive Resume: ' + resume.title
            ))
            .addWidget(CardService.newTextButton()
              .setText('Re-evaluate')
              .setOnClickAction(reevalAction))
        )
        .build();
      return finishCardResponse_(emptyCard, isButtonAction);
    }

    const card = CardService.newCardBuilder().setHeader(
      CardService.newCardHeader()
        .setTitle('Job Opportunity Triage (' + opportunities.length + ')')
        .setSubtitle('Resume: ' + resume.title)
    );

    opportunities.forEach(function (opp, idx) {
      const section = CardService.newCardSection()
        .setHeader('Role #' + (idx + 1) + ': ' + opp.recruitingCompanyName)
        .addWidget(CardService.newDecoratedText()
          .setTopLabel('Should I Apply')
          .setText('<b>' + escapeHtml_(opp.shouldIApply) + '</b>')
          .setWrapText(true))
        .addWidget(CardService.newDecoratedText()
          .setTopLabel('Job Match % | Terms')
          .setText(opp.jobMatchPercent + '% • ' + opp.isJobFulltimeOrContract + ' • ' + opp.jobType + ' • ' + opp.jobLocation)
          .setWrapText(true))
        .addWidget(CardService.newDecoratedText()
          .setTopLabel('Compensation')
          .setText(opp.jobPay));

      const missingSkills = parseMissingSkills_(opp.jobSkillsMissing);
      if (!missingSkills.length) {
        section.addWidget(CardService.newDecoratedText()
          .setTopLabel('Job Skills I\'m Missing')
          .setText('None identified')
          .setWrapText(true));
      } else {
        missingSkills.forEach(function (skill, skillIdx) {
          const skillWidget = CardService.newDecoratedText()
            .setText('• ' + escapeHtml_(skill))
            .setWrapText(true)
            .setButton(
              CardService.newTextButton()
                .setText('YouTube')
                .setOpenLink(
                  CardService.newOpenLink()
                    .setUrl(buildYoutubeTutorialUrl_(skill))
                    .setOpenAs(CardService.OpenAs.FULL_SIZE)
                )
            );
          if (skillIdx === 0) {
            skillWidget.setTopLabel('Job Skills I\'m Missing');
          }
          section.addWidget(skillWidget);
        });
      }

      const recommendedReply = /^yes\b/i.test(opp.shouldIApply)
        ? 'interested'
        : (/^no\b/i.test(opp.shouldIApply) ? 'decline' : 'more_info');

      const draftButtons = CardService.newButtonSet();
      [
        { label: 'Draft: Connect', type: 'interested' },
        { label: 'Draft: Ask Info', type: 'more_info' },
        { label: 'Draft: Decline', type: 'decline' }
      ].forEach(function (opt) {
        const action = CardService.newAction()
          .setFunctionName('handleDraftReply')
          .setParameters({
            messageId: messageId,
            oppJson: JSON.stringify(opp),
            replyType: opt.type
          });
        const btn = CardService.newTextButton()
          .setText(opt.label)
          .setComposeAction(action, CardService.ComposedEmailType.REPLY_AS_DRAFT);
        if (opt.type === recommendedReply) {
          btn.setTextButtonStyle(CardService.TextButtonStyle.FILLED);
        }
        draftButtons.addButton(btn);
      });

      section.addWidget(draftButtons);

      const verifyAction = CardService.newAction()
        .setFunctionName('handleVerifyRecruiter')
        .setParameters({
          messageId: messageId,
          oppJson: JSON.stringify(opp),
          forceRefresh: 'false'
        });
      section.addWidget(
        CardService.newTextButton()
          .setText('Verify Recruiter')
          .setOnClickAction(verifyAction)
      );

      card.addSection(section);
    });

    card.addSection(
      CardService.newCardSection().addWidget(
        CardService.newTextButton()
          .setText('Re-evaluate Email')
          .setOnClickAction(reevalAction)
      )
    );

    return finishCardResponse_(card.build(), isButtonAction);
  } catch (err) {
    if (/do not have permission|Required permissions/i.test(String(err.message))) {
      const authInfo = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);
      CardService.newAuthorizationException()
        .setAuthorizationUrl(authInfo.getAuthorizationUrl())
        .setResourceDisplayName('Job Opportunity Triage')
        .throwException();
    }
    console.error('onGmailMessageOpen failed:', err.stack || err);
    const errorCard = CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('Evaluation Error'))
      .addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText(String(err.message || err))))
      .build();
    return finishCardResponse_(errorCard, isButtonAction);
  }
}

function handleDraftReply(e) {
  try {
    GmailApp.setCurrentMessageAccessToken(e.gmail.accessToken);
    const message = GmailApp.getMessageById(e.parameters.messageId);
    const opp = JSON.parse(e.parameters.oppJson);
    const replyType = (e.parameters && e.parameters.replyType) || 'interested';
    const cfg = getConfig();
    const resume = getActiveResume();

    const replyText = draftReplyWithLlm(
      { subject: message.getSubject(), body: extractReadableBody_(message) },
      opp,
      resume.text,
      cfg.candidateProfile,
      replyType
    );
    const draft = message.createDraftReply(replyText);

    return CardService.newComposeActionResponseBuilder()
      .setGmailDraft(draft)
      .build();
  } catch (err) {
    console.error('handleDraftReply failed:', err.stack || err);
    throw err;
  }
}

function extractReadableBody_(message) {
  const plain = (message.getPlainBody() || '').trim();
  if (plain.length >= 80) {
    return plain;
  }
  const html = message.getBody() || '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSetupRequiredCard_() {
  return CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Setup Required'))
    .addSection(
      CardService.newCardSection()
        .addWidget(CardService.newTextParagraph().setText('Configure your BYO-LLM provider, API key, and active resume in Settings to start triaging emails.'))
        .addWidget(CardService.newTextButton()
          .setText('Open Settings')
          .setOnClickAction(CardService.newAction().setFunctionName('onCommonHomepage')))
    )
    .build();
}

function finishCardResponse_(card, isButtonAction) {
  if (isButtonAction) {
    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().updateCard(card))
      .build();
  }
  return card;
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseMissingSkills_(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || /^(none|none identified|n\/a|not listed|unknown)$/i.test(trimmed)) {
    return [];
  }
  const seen = {};
  const skills = [];
  trimmed.split(/[,;\n•]+/).forEach(function (part) {
    const cleaned = part
      .trim()
      .replace(/^[-*]\s+/, '')
      .replace(/^and\s+/i, '')
      .trim();
    if (!cleaned || /^(none|none identified|n\/a|not listed|unknown)$/i.test(cleaned)) {
      return;
    }
    const key = cleaned.toLowerCase();
    if (!seen[key]) {
      seen[key] = true;
      skills.push(cleaned);
    }
  });
  return skills;
}

function buildYoutubeTutorialUrl_(skill) {
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(skill + ' tutorial');
}