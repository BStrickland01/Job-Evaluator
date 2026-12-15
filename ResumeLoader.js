function getActiveResume() {
  const cache = CacheService.getUserCache();
  const cached = cache.get('ACTIVE_RESUME_CACHE');
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {}
  }

  const cfg = getConfig();
  if (!cfg.activeResumeText) {
    throw new Error(
      'No active resume saved yet. Open your resume in Google Docs and click "Bind Current Doc as Active Resume", or paste your resume text in Add-on Settings.'
    );
  }

  const result = {
    title: cfg.activeResumeTitle || 'Saved Resume',
    text: cfg.activeResumeText
  };

  try {
    cache.put('ACTIVE_RESUME_CACHE', JSON.stringify(result), 21600);
  } catch (e) {}

  return result;
}
