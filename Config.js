const DEFAULT_CANDIDATE_PROFILE = [
  'Base Location: City, State (Metro Area).',
  'Compensation Floor: $150,000/year FTE or $75/hour Contract.',
  'Work Arrangement: Remote, or Hybrid/Onsite within local metro.',
  'Core Stack: Senior Software Engineer / Architect — list your primary languages, frameworks, cloud platforms, and specialties here.'
].join('\n');

const RESUME_CHUNK_SIZE_ = 2500;
const RESUME_MAX_CHARS_ = 8000;
const BRANDING_FOOTER_IMAGE_URL_ = 'https://raw.githubusercontent.com/BStrickland01/Job-Evaluator/main/assets/footer-banner.png?v=2';
const BRANDING_FOOTER_LINK_URL_ = 'https://strictlyconsulting.net';

function addBrandingFooter_(card) {
  card.addSection(
    CardService.newCardSection()
      .addWidget(
        CardService.newImage()
          .setImageUrl(BRANDING_FOOTER_IMAGE_URL_)
          .setAltText('Powered by: Strictly Consulting LLC')
          .setOpenLink(
            CardService.newOpenLink()
              .setUrl(BRANDING_FOOTER_LINK_URL_)
              .setOpenAs(CardService.OpenAs.FULL_SIZE)
          )
      )
  );
  return card;
}

function getConfig() {
  const props = PropertiesService.getUserProperties();
  return {
    provider: props.getProperty('LLM_PROVIDER') || 'gemini',
    model: props.getProperty('LLM_MODEL') || 'gemini-3.5-flash-lite',
    apiKey: props.getProperty('LLM_API_KEY') || '',
    baseUrl: props.getProperty('LLM_BASE_URL') || '',
    activeResumeTitle: props.getProperty('ACTIVE_RESUME_TITLE') || '',
    activeResumeText: loadResumeText_(props),
    candidateProfile: props.getProperty('CANDIDATE_PROFILE') || DEFAULT_CANDIDATE_PROFILE
  };
}

function saveConfig(updates) {
  const props = PropertiesService.getUserProperties();
  if (updates.provider !== undefined) props.setProperty('LLM_PROVIDER', updates.provider.trim());
  if (updates.model !== undefined) props.setProperty('LLM_MODEL', updates.model.trim());
  if (updates.apiKey && updates.apiKey.trim()) props.setProperty('LLM_API_KEY', updates.apiKey.trim());
  if (updates.baseUrl !== undefined) props.setProperty('LLM_BASE_URL', updates.baseUrl.trim());
  if (updates.activeResumeTitle !== undefined) {
    props.setProperty('ACTIVE_RESUME_TITLE', updates.activeResumeTitle.trim());
  }
  if (updates.activeResumeText !== undefined) {
    saveResumeText_(props, updates.activeResumeText);
  }
  if (updates.candidateProfile !== undefined) {
    props.setProperty('CANDIDATE_PROFILE', updates.candidateProfile.trim());
  }
  CacheService.getUserCache().remove('ACTIVE_RESUME_CACHE');
}

function loadResumeText_(props) {
  const count = Number(props.getProperty('ACTIVE_RESUME_CHUNK_COUNT') || 0);
  if (!count) return '';
  const chunks = [];
  for (let i = 0; i < count; i++) {
    chunks.push(props.getProperty('ACTIVE_RESUME_CHUNK_' + i) || '');
  }
  return chunks.join('');
}

function saveResumeText_(props, rawText) {
  const prevCount = Number(props.getProperty('ACTIVE_RESUME_CHUNK_COUNT') || 0);
  const compacted = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, RESUME_MAX_CHARS_);

  if (!compacted) {
    props.deleteProperty('ACTIVE_RESUME_CHUNK_COUNT');
    for (let i = 0; i < prevCount; i++) {
      props.deleteProperty('ACTIVE_RESUME_CHUNK_' + i);
    }
    return;
  }

  const chunks = [];
  for (let i = 0; i < compacted.length; i += RESUME_CHUNK_SIZE_) {
    chunks.push(compacted.slice(i, i + RESUME_CHUNK_SIZE_));
  }

  chunks.forEach(function (chunk, idx) {
    props.setProperty('ACTIVE_RESUME_CHUNK_' + idx, chunk);
  });
  props.setProperty('ACTIVE_RESUME_CHUNK_COUNT', String(chunks.length));

  for (let i = chunks.length; i < prevCount; i++) {
    props.deleteProperty('ACTIVE_RESUME_CHUNK_' + i);
  }
}
