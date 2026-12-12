const DEFAULT_CANDIDATE_PROFILE = [
  'Base Location: City, State (Metro Area).',
  'Compensation Floor: $150,000/year FTE or $75/hour Contract.',
  'Work Arrangement: Remote, or Hybrid/Onsite within local metro.',
  'Core Stack: Senior Software Engineer / Architect — list your primary languages, frameworks, cloud platforms, and specialties here.'
].join('\n');

function getConfig() {
  const props = PropertiesService.getUserProperties();
  return {
    provider: props.getProperty('LLM_PROVIDER') || 'gemini',
    model: props.getProperty('LLM_MODEL') || 'gemini-4-hydrogen',
    apiKey: props.getProperty('LLM_API_KEY') || '',
    baseUrl: props.getProperty('LLM_BASE_URL') || '',
    resumeFolderId: props.getProperty('RESUME_FOLDER_ID') || '',
    activeResumeDocId: props.getProperty('ACTIVE_RESUME_DOC_ID') || '',
    summarySheetId: props.getProperty('SUMMARY_SHEET_ID') || '',
    includeExtendedCols: (props.getProperty('INCLUDE_EXTENDED_COLS') || 'true') === 'true',
    candidateProfile: props.getProperty('CANDIDATE_PROFILE') || DEFAULT_CANDIDATE_PROFILE
  };
}

function saveConfig(updates) {
  const props = PropertiesService.getUserProperties();
  if (updates.provider !== undefined) props.setProperty('LLM_PROVIDER', updates.provider.trim());
  if (updates.model !== undefined) props.setProperty('LLM_MODEL', updates.model.trim());
  if (updates.apiKey && updates.apiKey.trim()) props.setProperty('LLM_API_KEY', updates.apiKey.trim());
  if (updates.baseUrl !== undefined) props.setProperty('LLM_BASE_URL', updates.baseUrl.trim());
  if (updates.resumeFolderId !== undefined) props.setProperty('RESUME_FOLDER_ID', updates.resumeFolderId.trim());
  if (updates.activeResumeDocId !== undefined) props.setProperty('ACTIVE_RESUME_DOC_ID', updates.activeResumeDocId.trim());
  if (updates.summarySheetId !== undefined) props.setProperty('SUMMARY_SHEET_ID', updates.summarySheetId.trim());
  if (updates.includeExtendedCols !== undefined) {
    props.setProperty('INCLUDE_EXTENDED_COLS', updates.includeExtendedCols ? 'true' : 'false');
  }
  if (updates.candidateProfile !== undefined) {
    props.setProperty('CANDIDATE_PROFILE', updates.candidateProfile.trim());
  }
  CacheService.getUserCache().remove('ACTIVE_RESUME_CACHE');
}