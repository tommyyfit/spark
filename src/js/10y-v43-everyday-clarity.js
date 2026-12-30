// Detect newer local data when an existing SPARK tab regains focus.
(() => {
  // When users return to an older open tab, show a conflict immediately rather
  // than letting an unrelated future action discover it for them.
  addEventListener('focus', () => {
    if (!primaryStorageHealth.concurrentChange && !primaryStorageHealth.currentKeyCorrupt) {
      try {
        if (localStorage.getItem(STORAGE_KEY) !== expectedPrimaryRaw) {
          primaryStorageHealth.concurrentChange = true;
          primaryStorageHealth.lastError = 'Another tab changed your data. Export this tab or reload the latest save.';
          sparkShowConcurrentWarning();
        }
      } catch { /* save() retains the fail-closed behavior for storage errors. */ }
    }
  });
})();
