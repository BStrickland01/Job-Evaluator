function getActiveResume() {
  const cache = CacheService.getUserCache();
  const cached = cache.get('ACTIVE_RESUME_CACHE');
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {}
  }

  const cfg = getConfig();
  let result = null;

  if (cfg.activeResumeDocId) {
    try {
      const doc = DocumentApp.openById(cfg.activeResumeDocId);
      result = { id: doc.getId(), title: doc.getName(), text: doc.getBody().getText() };
    } catch (err) {
      console.warn('Pinned resume ID inaccessible, falling back to folder search:', err);
    }
  }

  if (!result) {
    let files;
    if (cfg.resumeFolderId) {
      const folder = DriveApp.getFolderById(cfg.resumeFolderId);
      files = folder.getFilesByType(MimeType.GOOGLE_DOCS);
    } else {
      files = DriveApp.searchFiles(
        "mimeType = 'application/vnd.google-apps.document' and title contains 'Resume' and trashed = false"
      );
    }

    let newestFile = null;
    let newestTime = 0;
    while (files.hasNext()) {
      const file = files.next();
      if (file.isTrashed()) continue;
      const updated = file.getLastUpdated().getTime();
      if (updated > newestTime) {
        newestTime = updated;
        newestFile = file;
      }
    }

    if (!newestFile) {
      throw new Error('No Google Doc resume found. Convert your .docx resume via File > Save as Google Docs.');
    }

    const doc = DocumentApp.openById(newestFile.getId());
    result = { id: doc.getId(), title: doc.getName(), text: doc.getBody().getText() };
  }

  try {
    cache.put('ACTIVE_RESUME_CACHE', JSON.stringify(result), 21600);
  } catch (e) {}

  return result;
}