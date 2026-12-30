// SPARK V40 guardrails. Plain JSON is checked before untrusted state reaches renderers.
// Limits protect from accidental corruption or crafted deeply nested backups; checksums
// only detect accidental changes and are NOT cryptographic authentication.
// A single browser validator now protects startup, local saves, imports and snapshots.
function v40ValidateStateTree(candidate) { return sparkValidateStateTree(candidate); }
const v40EarlierValidateExternalBackup = validateExternalBackup;
validateExternalBackup = function(envelope) {
  const earlier = v40EarlierValidateExternalBackup(envelope);
  if (!earlier.ok) return earlier;
  return v40ValidateStateTree(envelope.state);
};
// Harden snapshots as well as external backups, including legacy snapshots.
const v40EarlierValidateSnapshot = validateSnapshot;
validateSnapshot = function(snapshot) {
  return v40EarlierValidateSnapshot(snapshot) && v40ValidateStateTree(snapshot.state).ok;
};

(() => {
  const warning = document.getElementById('sparkStorageWarning');
  const download = document.getElementById('sparkExportCorrupt');
  const recover = document.getElementById('sparkResetCorrupt');
  if (!warning || !download || !recover || !primaryStorageHealth.currentKeyCorrupt) return;
  const recoveredEarlier = Boolean(primaryStorageHealth.sourceKey);
  warning.hidden = false;
  const explanation = warning.querySelector('p');
  if (recoveredEarlier) {
    explanation.textContent = 'The latest save is unreadable. An earlier valid copy was loaded, but automatic saving is paused. Save the unreadable original before deciding whether to continue from the earlier copy.';
    recover.textContent = 'Continue from earlier copy';
  }
  download.addEventListener('click', () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = `spark-unreadable-original-${localDateKey()}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url),1200);
  });
  recover.addEventListener('click', () => {
    const message = recoveredEarlier
      ? 'Continue from the earlier valid save? The unreadable original will first be preserved in this browser. Some of your most recent changes may be missing.'
      : 'Start a new local state? The unreadable original will first be preserved in this browser. You can export it above.';
    if (!confirm(message)) return;
    let raw;
    let preservationKey;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) throw new Error('Unreadable original is missing.');
      preservationKey = `spark-v41-unreadable-original-${Date.now()}`;
      localStorage.setItem(preservationKey,raw);
      if (localStorage.getItem(preservationKey) !== raw) throw new Error('Recovery copy verification failed.');
      // Another tab may have changed the primary while the user was confirming.
      // Never delete a different value, even if it is also unreadable.
      if ((expectedPrimaryRaw !== null && raw !== expectedPrimaryRaw) || localStorage.getItem(STORAGE_KEY) !== raw) {
        primaryStorageHealth.concurrentChange = true;
        throw new Error('Primary save changed during recovery.');
      }
      localStorage.removeItem(STORAGE_KEY);
      expectedPrimaryRaw = null;
      primaryStorageHealth.currentKeyCorrupt = false;
      if (!save({skipPrevious:true,reason:'user-approved recovery of unreadable primary'})) {
        // The preserved copy above is verified. Do NOT write the old primary
        // back: a second tab may have committed newer data during recovery.
        primaryStorageHealth.currentKeyCorrupt = true;
        primaryStorageHealth.concurrentChange = true;
        throw new Error('Recovery save was not verified; preserved original remains available.');
      }
      warning.hidden = true;
      toast(recoveredEarlier ? 'Earlier valid copy restored. Unreadable original was preserved separately.' : 'New local state created. Unreadable original was preserved separately.');
    } catch {
      primaryStorageHealth.currentKeyCorrupt = true;
      explanation.textContent = 'Recovery was not safely completed. Automatic saving stays paused. Your preserved original remains available in this browser. Export your data and reload before retrying.';
    }
  });
})();

// Active guided sessions do not silently finish or earn rewards when the tab is backgrounded.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (typeof pauseFocus === 'function' && focusTimerId) pauseFocus({reason:'Paused while this tab was in the background. Continue when ready.'});
  if (typeof cancelBreathForNavigation === 'function' && breathTimerId) cancelBreathForNavigation({announce:false});
  if (typeof tickQuick === 'function' && quickTimerId && typeof document.getElementById('pauseQuick')?.click === 'function') document.getElementById('pauseQuick').click();
});
