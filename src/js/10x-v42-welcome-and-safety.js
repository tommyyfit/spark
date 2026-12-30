// V42 progressive first-use help and cross-tab collision recovery.
// No network calls. No temporary recommendation choices or feedback are stored.
function sparkShowConcurrentWarning() {
  const banner = document.getElementById('sparkTabWarning');
  if (banner) banner.hidden = false;
}
function sparkClearConcurrentWarning() {
  if (!primaryStorageHealth.concurrentChange) {
    const banner = document.getElementById('sparkTabWarning');
    if (banner) banner.hidden = true;
  }
}
(() => {
  const banner = document.getElementById('sparkTabWarning');
  const exportCurrent = document.getElementById('sparkTabExport');
  const reload = document.getElementById('sparkTabReload');
  if (banner && exportCurrent && reload) {
    // src/js/09-smart-engine.js owns the single storage-event conflict observer.
    // Do not add another listener that might automatically import remote state.
    exportCurrent.addEventListener('click', () => {
      try {
        const backup = buildBackupEnvelope();
        const verified = validateExternalBackup(backup);
        if (!verified.ok) throw new Error('This tab contains invalid data; backup was not generated.');
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type:'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `spark-v43-5-unsaved-tab-${localDateKey()}.sparkbackup`;
        document.body.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (error) {
        const p = banner.querySelector('p');
        if (p) p.textContent = 'Could not export this tab. Do not reload until your data is recovered. ' + String(error?.message || '');
      }
    });
    reload.addEventListener('click', () => {
      if (confirm('Reload the latest save from storage? Unsaved changes in this tab will be lost unless you exported them.')) location.reload();
    });
  }

})();
