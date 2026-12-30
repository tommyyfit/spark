// The V28/V30 compatibility modules retain their own historical labels; this module owns current public metadata.
(() => {
  const version = '__SPARK_VERSION__';
  const label = `v${version} · Your Space`;
  const aboutVersion = document.querySelector('.about-version-row b');
  if (aboutVersion) aboutVersion.textContent = label;
  const aboutIntro = document.querySelector('.about-dialog-head p');
  if (aboutIntro) aboutIntro.textContent = 'SPARK brings mindfulness, small meaningful actions, focused work, recovery and personal progress into one calm workspace.';
  const aboutEyebrow = document.querySelector('.about-dialog-head .eyebrow');
  if (aboutEyebrow) aboutEyebrow.textContent = `SPARK v${version}`;
  const originalBackupEnvelope = buildBackupEnvelope;
  buildBackupEnvelope = function(...args) {
    const backup = originalBackupEnvelope(...args);
    backup.appVersion = version;
    return backup;
  };
})();
