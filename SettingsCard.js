function onCommonHomepage() { return buildSettingsCard_('common'); }
function onDocsHomepage() { return buildSettingsCard_('docs'); }

function buildSettingsCard_(host) {
  const cfg = getConfig();
  const maskedKey = cfg.apiKey ? 'Saved: ••••' + cfg.apiKey.slice(-4) : 'Not set';

  const providerSelect = CardService.newSelectionInput()
    .setType(CardService.SelectionInputType.DROPDOWN)
    .setTitle('LLM Provider')
    .setFieldName('provider')
    .addItem('Google Gemini', 'gemini', cfg.provider === 'gemini')
    .addItem('OpenAI', 'openai', cfg.provider === 'openai')
    .addItem('Anthropic Claude', 'anthropic', cfg.provider === 'anthropic')
    .addItem('OpenRouter / Custom OpenAI URL', 'custom', cfg.provider === 'custom');

  const section = CardService.newCardSection()
    .setHeader('BYO-LLM & Workspace Settings')
    .addWidget(providerSelect)
    .addWidget(CardService.newTextInput().setFieldName('model').setTitle('Model Name').setValue(cfg.model))
    .addWidget(CardService.newTextInput().setFieldName('apiKey').setTitle('API Key (' + maskedKey + ')').setHint('Leave blank to keep existing key'))
    .addWidget(CardService.newTextInput().setFieldName('baseUrl').setTitle('Custom Base URL (Optional)').setValue(cfg.baseUrl))
    .addWidget(
      CardService.newTextInput()
        .setFieldName('activeResumeText')
        .setTitle('Active Resume (' + (cfg.activeResumeTitle || 'Not set') + ')')
        .setHint('Paste resume text here, or bind a Google Doc from the Docs sidebar')
        .setMultiline(true)
        .setValue(cfg.activeResumeText)
    )
    .addWidget(
      CardService.newTextInput()
        .setFieldName('candidateProfile')
        .setTitle('Candidate Profile')
        .setHint('Location, compensation floor, work arrangement, and core skills')
        .setMultiline(true)
        .setValue(cfg.candidateProfile)
    )
    .addWidget(
      CardService.newButtonSet()
        .addButton(CardService.newTextButton()
          .setText('Save Settings')
          .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
          .setOnClickAction(CardService.newAction().setFunctionName('handleSaveSettings')))
        .addButton(CardService.newTextButton()
          .setText('Test LLM')
          .setOnClickAction(CardService.newAction().setFunctionName('handleTestLlm')))
    );

  const card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Job Opportunity Triage'))
    .addSection(section);

  if (host === 'docs') {
    card.addSection(
      CardService.newCardSection()
        .setHeader('Google Docs Resume Action')
        .addWidget(CardService.newTextButton()
          .setText('Bind Current Doc as Active Resume')
          .setOnClickAction(CardService.newAction().setFunctionName('handleBindCurrentDoc')))
    );
  }

  card.addSection(
    CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText('Strictly Consulting LLC'))
  );

  return card.build();
}

function handleSaveSettings(e) {
  const f = e.formInput;
  const cfg = getConfig();
  const updates = {
    provider: f.provider,
    model: f.model,
    apiKey: f.apiKey,
    baseUrl: f.baseUrl,
    activeResumeText: f.activeResumeText,
    candidateProfile: f.candidateProfile
  };
  if (f.activeResumeText && f.activeResumeText.trim() && !cfg.activeResumeTitle) {
    updates.activeResumeTitle = 'Pasted Resume';
  }
  saveConfig(updates);
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText('Settings saved.'))
    .build();
}

function handleTestLlm() {
  try {
    const cfg = getConfig();
    console.log('Testing provider=' + cfg.provider + ', model=' + cfg.model);
    const sample = evaluateEmailWithLlm(
      {
        from: 'jane@acme.com',
        replyTo: 'jane@acme.com',
        date: new Date().toISOString(),
        subject: 'Senior Software & AI Architect - Remote - $175k',
        body: 'Hi Alex, hiring a Senior Software & AI Architect (TypeScript, Python, Cloud). Remote, $175k/yr FTE.'
      },
      'Alex Candidate — Principal Software & AI Architect with experience in TypeScript, Python, Cloud, and Distributed Systems.',
      cfg.candidateProfile
    );

    const summary = sample.length
      ? 'Parsed ' + sample.length + ' role(s): ' + sample[0].jobMatchPercent + '% match — ' + sample[0].shouldIApply
      : 'Connected, but 0 roles returned.';

    const card = CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('LLM Connection Passed'))
      .addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText(summary)))
      .build();

    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().pushCard(card))
      .build();
  } catch (err) {
    console.error('handleTestLlm failed:', err.stack || err);
    const errCard = CardService.newCardBuilder()
      .setHeader(CardService.newCardHeader().setTitle('LLM Connection Failed'))
      .addSection(CardService.newCardSection().addWidget(CardService.newTextParagraph().setText(String(err.message || err))))
      .build();

    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().pushCard(errCard))
      .build();
  }
}

function handleBindCurrentDoc() {
  const doc = DocumentApp.getActiveDocument();
  saveConfig({
    activeResumeTitle: doc.getName(),
    activeResumeText: doc.getBody().getText()
  });
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText('Saved active resume: ' + doc.getName()))
    .build();
}