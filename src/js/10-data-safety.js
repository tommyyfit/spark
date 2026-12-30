// V16 data-safety layer: primary localStorage + IndexedDB snapshots + external recovery files.
const DATA_SAFETY_DB = 'spark-data-safety-v1';
const DATA_SAFETY_DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const BACKUP_META_KEY = 'spark-v24-backup-meta';
const LEGACY_BACKUP_META_KEYS = ['spark-v23-backup-meta','spark-v22-backup-meta','spark-v21-backup-meta','spark-v20-backup-meta','spark-v19-backup-meta','spark-v18-backup-meta','spark-v17-backup-meta','spark-v16-backup-meta','spark-v15-backup-meta'];
const BACKUP_FORMAT = 'SPARK_BACKUP';
const BACKUP_FORMAT_VERSION = 1;
const MAX_SNAPSHOTS = 10;
const AUTO_SNAPSHOT_MIN_MS = 45_000;
const WARNING_ACTIONS = 25;
const WARNING_ACTIVE_DAYS = 7;
const WARNING_COOLDOWN_MS = 48 * 60 * 60 * 1000;
const MAX_EXTERNAL_BACKUP_BYTES = 5 * 1024 * 1024;

let dataSafetyDbPromise = null;
let autoSnapshotTimer = null;
let snapshotQueue = Promise.resolve();
let backupStatusRenderToken = 0;
let backupMeta = loadBackupMeta();

function backupMetaDefaults() {
  const now = Date.now();
  return {
    schemaVersion: 1,
    baselineAt: now,
    actionCount: 0,
    actionsAtExternalBackup: 0,
    activeDaysAtExternalBackup: [],
    lastExternalBackupAt: null,
    lastSnapshotAt: null,
    lastReminderAt: null,
    lastReminderLevel: '',
    externalBackupCount: 0
  };
}

function loadBackupMeta() {
  const fallback = backupMetaDefaults();
  try {
    let raw = localStorage.getItem(BACKUP_META_KEY);
    let sourceKey = BACKUP_META_KEY;
    if (!raw) {
      for (const legacyKey of LEGACY_BACKUP_META_KEYS) {
        raw = localStorage.getItem(legacyKey);
        if (raw) { sourceKey = legacyKey; break; }
      }
    }
    if (!raw) {
      localStorage.setItem(BACKUP_META_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw);
    const normalized = {
      ...fallback,
      ...parsed,
      actionCount: Math.max(0, Number(parsed.actionCount) || 0),
      actionsAtExternalBackup: Math.max(0, Number(parsed.actionsAtExternalBackup) || 0),
      activeDaysAtExternalBackup: Array.isArray(parsed.activeDaysAtExternalBackup)
        ? [...new Set(parsed.activeDaysAtExternalBackup.filter(isValidLocalDateKey))].sort().slice(-730)
        : []
    };
    if (sourceKey !== BACKUP_META_KEY) localStorage.setItem(BACKUP_META_KEY, JSON.stringify(normalized));
    return normalized;
  } catch {
    return fallback;
  }
}

function saveBackupMeta() {
  try { localStorage.setItem(BACKUP_META_KEY, JSON.stringify(backupMeta)); } catch { /* in-memory fallback */ }
}

function checksumText(text) { return stateChecksum32(text); }

function cloneState(value = state) {
  return JSON.parse(JSON.stringify(value));
}

function stateSummary(value = state) {
  return {
    xp: Math.max(0, Number(value.xp) || 0),
    coins: Math.max(0, Number(value.coins) || 0),
    wins: Math.max(0, Number(value.wins) || 0),
    focusSessions: Math.max(0, Number(value.focusSessions) || 0),
    activeDays: Array.isArray(value.activeDays) ? value.activeDays.length : 0
  };
}

function formatBackupTime(timestamp) {
  if (timestamp == null) return 'Unknown time';
  const instant = new Date(timestamp);
  if (!Number.isFinite(instant.getTime())) return 'Unknown time';
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(instant);
  } catch {
    return instant.toLocaleString();
  }
}

function openDataSafetyDb() {
  if (dataSafetyDbPromise) return dataSafetyDbPromise;
  dataSafetyDbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { dataSafetyDbPromise = null; return reject(new Error('IndexedDB is unavailable.')); }
    const request = indexedDB.open(DATA_SAFETY_DB, DATA_SAFETY_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        const store = db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => { dataSafetyDbPromise = null; };
      db.onversionchange = () => { try { db.close(); } catch {} dataSafetyDbPromise = null; };
      resolve(db);
    };
    request.onerror = () => { dataSafetyDbPromise = null; reject(request.error || new Error('Could not open IndexedDB.')); };
    request.onblocked = () => { dataSafetyDbPromise = null; reject(new Error('IndexedDB open was blocked.')); };
  });
  return dataSafetyDbPromise;
}

async function idbRequest(mode, operation) {
  const db = await openDataSafetyDb();
  return new Promise((resolve, reject) => {
    let settled = false;
    let requestResult;
    let tx;
    try {
      tx = db.transaction(SNAPSHOT_STORE, mode);
      const store = tx.objectStore(SNAPSHOT_STORE);
      const request = operation(store);
      request.onsuccess = () => { requestResult = request.result; };
      request.onerror = () => { if (!settled) { settled = true; reject(request.error || new Error('IndexedDB request failed.')); } };
      tx.oncomplete = () => { if (!settled) { settled = true; resolve(requestResult); } };
      tx.onerror = () => { if (!settled) { settled = true; reject(tx.error || new Error('IndexedDB transaction failed.')); } };
      tx.onabort = () => { if (!settled) { settled = true; reject(tx.error || new Error('IndexedDB transaction aborted.')); } };
    } catch (error) {
      if (!settled) { settled = true; reject(error); }
    }
  });
}

async function listSnapshots() {
  try {
    const rows = await idbRequest('readonly', store => store.getAll());
    return (rows || []).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

async function getSnapshot(id) {
  try { return await idbRequest('readonly', store => store.get(Number(id))); }
  catch { return null; }
}

async function trimSnapshots() {
  const rows = await listSnapshots();
  const overflow = rows.slice(MAX_SNAPSHOTS);
  for (const row of overflow) {
    try { await idbRequest('readwrite', store => store.delete(row.id)); } catch { /* best effort */ }
  }
}

function validateSnapshot(row) {
  if (!row || !sparkValidateStateTree(row.state).ok) return false;
  const serialized = JSON.stringify(row.state);
  return row.checksum === checksumText(serialized);
}

function captureSnapshotRecord(reason) {
  const capturedState = cloneState();
  const serialized = JSON.stringify(capturedState);
  return {
    createdAt: Date.now(),
    reason: String(reason || 'auto').slice(0, 80),
    checksum: checksumText(serialized),
    bytes: new Blob([serialized]).size,
    summary: stateSummary(capturedState),
    state: capturedState
  };
}

function createAutoSnapshot(reason = 'auto', force = false, verify = false) {
  const record = captureSnapshotRecord(reason);
  snapshotQueue = snapshotQueue.then(async () => {
    const now = Date.now();
    if (!force && backupMeta.lastSnapshotAt && now - backupMeta.lastSnapshotAt < AUTO_SNAPSHOT_MIN_MS) return false;
    try {
      const key = await idbRequest('readwrite', store => store.add(record));
      if (verify) {
        const saved = await getSnapshot(key);
        if (!validateSnapshot(saved) || saved.checksum !== record.checksum) return false;
      }
      backupMeta.lastSnapshotAt = record.createdAt;
      saveBackupMeta();
      await trimSnapshots();
      updateBackupStatus();
      return true;
    } catch {
      updateBackupStatus();
      return false;
    }
  });
  return snapshotQueue;
}

function scheduleAutoSnapshot(reason = 'state-change') {
  clearTimeout(autoSnapshotTimer);
  autoSnapshotTimer = setTimeout(() => {
    createAutoSnapshot(reason, false);
  }, 900);
}

function actionsSinceExternalBackup() {
  return Math.max(0, backupMeta.actionCount - backupMeta.actionsAtExternalBackup);
}

function activeDaysSinceExternalBackup() {
  const current = new Set(Array.isArray(state.activeDays) ? state.activeDays : []);
  const baseline = new Set(Array.isArray(backupMeta.activeDaysAtExternalBackup) ? backupMeta.activeDaysAtExternalBackup : []);
  if (baseline.size) return [...current].filter(day => !baseline.has(day)).length;

  // Legacy metadata fallback until the next external backup establishes an exact set baseline.
  const anchor = Number(backupMeta.lastExternalBackupAt || backupMeta.baselineAt || Date.now());
  const anchorKey = localDateKey(new Date(anchor));
  return [...current].filter(day => day > anchorKey).length;
}

function backupRequirement() {
  const actions = actionsSinceExternalBackup();
  const activeDays = activeDaysSinceExternalBackup();
  if (actions >= WARNING_ACTIONS || activeDays >= WARNING_ACTIVE_DAYS) return 'warning';
  return 'none';
}

function noteBackupActivity(label = 'activity') {
  backupMeta.actionCount += 1;
  saveBackupMeta();
  createAutoSnapshot(`action: ${label}`, true);
  setTimeout(() => checkBackupReminder(), 500);
}

function resetBackupUsageBaseline({ externalBackedUp = false } = {}) {
  backupMeta.baselineAt = Date.now();
  backupMeta.actionCount = 0;
  backupMeta.actionsAtExternalBackup = 0;
  backupMeta.activeDaysAtExternalBackup = [...new Set(state.activeDays || [])];
  backupMeta.lastExternalBackupAt = externalBackedUp ? Date.now() : null;
  backupMeta.lastReminderAt = null;
  backupMeta.lastReminderLevel = '';
  saveBackupMeta();
  updateBackupStatus();
}

function backupHealthLabel(localOk, concurrent = false) {
  if (concurrent) return 'Another tab has a newer save · Review before saving';
  if (!localOk) return 'Browser save needs attention';
  if (backupRequirement() === 'warning') return 'Saved in this browser · New backup recommended';
  return 'Saved in this browser';
}

async function updateBackupStatus() {
  const token = ++backupStatusRenderToken;
  const snapshots = await listSnapshots();
  if (token !== backupStatusRenderToken) return;

  const validSnapshots = snapshots.filter(validateSnapshot);
  const latest = validSnapshots[0];
  const concurrent = primaryStorageHealth.concurrentChange === true;
  const localOk = primaryStorageHealth.localStorageAvailable && !primaryStorageHealth.currentKeyCorrupt && !concurrent;

  const summary = $('#backupSettingsSummary');
  if (summary) {
    summary.textContent = backupHealthLabel(localOk, concurrent);
  }

  // The baseline is recorded after an export OR a restore from file. It
  // cannot prove there is still a downloaded file or identify its creation date.
  const recordedAt = Number(backupMeta.lastExternalBackupAt);
  const knownFile = Number.isFinite(recordedAt) && recordedAt > 0 && !Number.isNaN(new Date(recordedAt).getTime());
  const fileActivity = knownFile ? formatBackupTime(recordedAt) : null;
  const fileSummary = $('#backupSettingsFile');
  if (fileSummary) fileSummary.textContent = fileActivity
    ? `Last file export or restore: ${fileActivity}`
    : 'No backup file recorded for this save.';

  const shield = $('#backupSettingsShield');
  if (shield) {
    const level = localOk ? backupRequirement() : 'warning';
    shield.querySelector('use').setAttribute('href', level !== 'none' ? '#spark-icon-alert' : knownFile ? '#spark-icon-check' : '#spark-icon-download');
    shield.dataset.level = level;
  }

  if ($('#backupPrimaryStatus')) {
    $('#backupPrimaryStatus').textContent = localOk ? 'Saved here' : concurrent ? 'Newer save in another tab' : primaryStorageHealth.localStorageAvailable ? 'Needs recovery' : 'Unavailable';
    $('#backupPrimaryDetail').textContent = localOk
      ? 'Your current save is in this browser, not online.'
      : concurrent ? 'Reload or use the existing recovery options before making further changes.' : primaryStorageHealth.lastError || 'Primary browser storage could not be verified.';
  }

  if ($('#backupAutoStatus')) {
    $('#backupAutoStatus').textContent = latest ? `${validSnapshots.length} ${validSnapshots.length === 1 ? 'snapshot' : 'snapshots'}` : 'No verified snapshot';
    $('#backupAutoDetail').textContent = latest
      ? `Latest: ${formatBackupTime(latest.createdAt)}. Only in this browser.`
      : 'No local recovery point could be verified.';
  }

  if ($('#backupExternalStatus')) {
    $('#backupExternalStatus').textContent = fileActivity ? 'File activity recorded' : 'No file recorded';
    $('#backupExternalDetail').textContent = fileActivity
      ? `Last export or restore: ${fileActivity}. Check your folder to confirm you still have the file.`
      : 'Save a file to a separate location. A local snapshot does not create one.';
  }

  if (typeof updateSmartIntegrityUI === 'function') updateSmartIntegrityUI();
  renderSnapshotList(snapshots);
}

function renderSnapshotList(snapshots) {
  const list = $('#snapshotList');
  if (!list) return;
  if (!snapshots.length) {
    list.innerHTML = '<div class="snapshot-empty"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-gem"></use></svg></span><p><b>No snapshots available</b><small>Local recovery points appear here when the browser can save and read them.</small></p></div>';
    return;
  }

  const escapeSnapshotText = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  list.innerHTML = snapshots.map(row => {
    const valid = validateSnapshot(row);
    const summary = row.summary || {};
    const safeCount = value => Math.max(0, Math.min(1000000000, Number(value) || 0));
    return `<article class="snapshot-row ${valid ? '' : 'invalid'}">
      <span class="snapshot-dot" role="img" aria-label="${valid ? 'Verified' : 'Invalid'}">${sparkUiIcon(valid ? 'check' : 'alert')}</span>
      <div class="snapshot-copy">
        <b>${formatBackupTime(row.createdAt)}</b>
        <small>${escapeSnapshotText(row.reason || 'auto')} · ${safeCount(summary.xp)} XP · ${safeCount(summary.coins)} coins · ${Math.round(safeCount(row.bytes) / 1024)} KB</small>
      </div>
      <button class="snapshot-restore" data-restore-snapshot="${escapeSnapshotText(row.id)}" ${valid ? '' : 'disabled'} aria-label="Restore snapshot from ${formatBackupTime(row.createdAt)}">Restore</button>
    </article>`;
  }).join('');

  $$('[data-restore-snapshot]', list).forEach(button => {
    button.addEventListener('click', () => restoreSnapshot(button.dataset.restoreSnapshot));
  });
}

function stopRuntimeForRestore() {
  try { stopQuickTimer(); } catch { /* optional */ }
  try {
    clearInterval(focusTimerId);
    focusTimerId = null;
    focusDeadline = null;
    stopFocusAudio();
  } catch { /* optional */ }
  try { stopBreath(false); } catch { /* optional */ }
  quick = null;
  focusSeconds = 300;
  breathRemaining = breathSeconds;
}

function applyRecoveredState(candidate, message = 'Backup restored.') {
  if (!sparkValidateStateTree(candidate).ok) return false;
  const before = cloneState(state);
  stopRuntimeForRestore();
  state = normalizeState({ ...freshState(), ...cloneState(candidate) });
  if (typeof smartRepairState === 'function') smartRepairState(state, { silent: true });
  if (typeof resetActionRuntimeFromState === 'function') resetActionRuntimeFromState();
  const saved = save({ skipSnapshot: true, reason: 'restore' });
  if (!saved) {
    state = normalizeState({ ...freshState(), ...before });
    if (typeof resetActionRuntimeFromState === 'function') resetActionRuntimeFromState();
    render();
    applyStoreCosmetics();
    updateBackupStatus();
    toast('Restore could not be committed safely. Your previous state was kept.');
    return false;
  }
  updateQuick();
  updateFocus();
  render();
  renderRewardCenter();
  applyStoreCosmetics();
  updateBackupStatus();
  toast(message);
  return true;
}

async function restoreSnapshot(id) {
  const row = await getSnapshot(id);
  if (!validateSnapshot(row)) return toast('That snapshot failed its integrity check.');
  if (!confirm(`Restore SPARK to ${formatBackupTime(row.createdAt)}? Your current state will be snapshotted first.`)) return;

  const checkpointSaved = await createAutoSnapshot('before manual restore', true, true);
  if (!checkpointSaved) return toast('Restore stopped: a local recovery point could not be created.');
  const restored = applyRecoveredState(row.state, 'Local snapshot restored safely.');
  if (!restored) return;
  // A local snapshot is not an external recovery file. Start a fresh usage
  // baseline and correctly report that the restored state still needs export.
  resetBackupUsageBaseline({ externalBackedUp: false });
  await createAutoSnapshot('after manual restore', true);
  $('#recoveryCenterDialog')?.close();
}

function buildBackupEnvelope() {
  const exportedState = cloneState();
  const serialized = JSON.stringify(exportedState);
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    app: 'SPARK',
    appVersion: '__SPARK_VERSION__',
    exportedAt: new Date().toISOString(),
    checksum: checksumText(serialized),
    summary: stateSummary(exportedState),
    state: exportedState
  };
}

function backupFileName() {
  const d = new Date();
  const pad = value => String(value).padStart(2, '0');
  return `spark-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.sparkbackup`;
}

// A modal is rendered above the global toast. Keep export failure feedback
// inside the active reminder so retrying does not require guessing what failed.
function backupExportFeedback(message) {
  const reminder = $('#backupReminderDialog');
  const status = $('#backupReminderStatus');
  if (reminder?.open && status && !$('#recoveryCenterDialog')?.open) {
    status.hidden = false;
    status.textContent = message;
    status.scrollIntoView({block:'nearest'});
  } else toast(message);
}

async function saveBackupEnvelopeToFile(envelope) {
  const text = JSON.stringify(envelope);
  if (new Blob([text]).size > (envelope.format === sparkFileLock.format ? sparkFileLock.maxFile : MAX_EXTERNAL_BACKUP_BYTES)) {
    backupExportFeedback('This backup exceeds the file size limit. Your data has not been changed.');
    return false;
  }
  const filename = envelope.format === sparkFileLock.format ? backupFileName().replace('.sparkbackup', '-locked.sparkbackup') : backupFileName();

  if ('showSaveFilePicker' in window) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'SPARK backup', accept: { 'application/json': ['.sparkbackup'] } }]
      });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      return true;
    } catch (error) {
      if (error?.name === 'AbortError') return false;
      // A slow password operation can outlast the picker's user activation.
      // Only fall back for an unavailable picker; never hide an actual write failure.
      if (error?.name !== 'SecurityError') {
        backupExportFeedback('The file could not be saved. Check your storage or choose another folder.');
        return false;
      }
    }
  }

  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  return true;
}

async function exportExternalBackup({ closeReminder = true } = {}) {
  const notice = $('#backupReminderStatus');
  if (notice) { notice.hidden = true; notice.textContent = ''; }
  const choice = await sparkBackupChoice();
  if (!choice) return false;
  const envelope = buildBackupEnvelope();
  const baselineActions = backupMeta.actionCount;
  try {
    if (!validateExternalBackup(envelope).ok || new Blob([JSON.stringify(envelope)]).size > MAX_EXTERNAL_BACKUP_BYTES) {
      backupExportFeedback('This save could not be verified within the backup size limit. Your browser data is unchanged.');
      return false;
    }
    const output = choice.password === null ? envelope : await sparkFileLock.seal(envelope, choice.password);
    if (!await saveBackupEnvelopeToFile(output)) return false;
  } catch {
    backupExportFeedback('The backup could not be created. No unprotected copy was substituted.');
    return false;
  } finally { choice.password = null; }

  backupMeta.lastExternalBackupAt = Date.parse(envelope.exportedAt);
  backupMeta.actionsAtExternalBackup = baselineActions;
  backupMeta.activeDaysAtExternalBackup = [...new Set(envelope.state.activeDays || [])];
  backupMeta.lastReminderAt = null;
  backupMeta.lastReminderLevel = '';
  backupMeta.externalBackupCount += 1;
  saveBackupMeta();
  await createAutoSnapshot('external backup exported', true);
  updateBackupStatus();

  if (closeReminder && $('#backupReminderDialog')?.open) $('#backupReminderDialog').close();
  backupExportFeedback('Backup prepared. Check the file and keep it private.');
  return true;
}

function validateExternalBackup(envelope) {
  if (!envelope || envelope.format !== BACKUP_FORMAT) return { ok: false, reason: 'This is not a SPARK backup file.' };
  if (Number(envelope.formatVersion) !== BACKUP_FORMAT_VERSION) return { ok: false, reason: 'Unsupported backup format version.' };
  if (!envelope.state || typeof envelope.state !== 'object' || Array.isArray(envelope.state)) return { ok: false, reason: 'Backup state is missing.' };
  const actual = checksumText(JSON.stringify(envelope.state));
  if (actual !== envelope.checksum) return { ok: false, reason: 'Backup integrity check failed.' };
  return { ok: true };
}

// Keep an older open tab or a long-running file/password prompt from restoring
// across a newer save. save() also rechecks storage immediately before commit.
function restoreStillCurrent(baseline) {
  try {
    return !primaryStorageHealth.currentKeyCorrupt && !primaryStorageHealth.concurrentChange &&
      expectedPrimaryRaw === baseline && localStorage.getItem(STORAGE_KEY) === baseline;
  } catch { return false; }
}

async function importExternalBackup(file) {
  if (!file) return;
  const baseline = expectedPrimaryRaw;
  const changed = () => toast('Restore stopped: your browser save changed or is unavailable. Reopen SPARK and try again. No data was replaced.');
  if (!restoreStillCurrent(baseline)) return changed();
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > sparkFileLock.maxFile) return toast('Backup file is empty or too large to be a valid SPARK backup.');
  try {
    const text = await file.text();
    let envelope = JSON.parse(text);
    if (envelope?.format === sparkFileLock.format) {
      let parsed;
      try { parsed = sparkFileLock.fields(envelope); }
      catch { return toast('This password-protected backup is damaged or uses an unsupported format. Your data is unchanged.'); }
      const result = await sparkBackupChoice(password => sparkFileLock.unseal(parsed, password));
      if (!result) return;
      envelope = result.envelope;
    } else if (file.size > MAX_EXTERNAL_BACKUP_BYTES) {
      return toast('Backup file is too large to be a valid SPARK backup.');
    }
    const validation = validateExternalBackup(envelope);
    if (!validation.ok) return toast(validation.reason);

    if (!restoreStillCurrent(baseline)) return changed();
    const when = envelope.exportedAt ? formatBackupTime(Date.parse(envelope.exportedAt)) : 'unknown time';
    if (!confirm(`Restore this SPARK backup from ${when}? Only restore your own trusted files. This replaces your journal and all progress. Your current state will be snapshotted first.`)) return;

    const checkpointSaved = await createAutoSnapshot('before external import', true, true);
    if (!checkpointSaved) return toast('Restore stopped: a verified local recovery point could not be created. Your data is unchanged.');
    if (!restoreStillCurrent(baseline)) return changed();
    const restored = applyRecoveredState(envelope.state, 'External backup restored.');
    if (!restored) return;

    // The imported file exactly matches the newly restored state, so it also
    // becomes the new external-backup baseline for future reminder thresholds.
    backupMeta.lastExternalBackupAt = Date.now();
    backupMeta.actionsAtExternalBackup = backupMeta.actionCount;
    backupMeta.activeDaysAtExternalBackup = [...new Set(state.activeDays || [])];
    backupMeta.lastReminderAt = null;
    backupMeta.lastReminderLevel = '';
    backupMeta.externalBackupCount = Math.max(1, Number(backupMeta.externalBackupCount) || 0);
    saveBackupMeta();

    await createAutoSnapshot('after external import', true);
    updateBackupStatus();
    $('#recoveryCenterDialog')?.close();
  } catch {
    toast('Could not read that backup file.');
  }
}

function openRecoveryCenter() {
  $('#recoveryNotice').textContent = '';
  updateBackupStatus();
  const dialog = $('#recoveryCenterDialog');
  if (dialog && !dialog.open) dialog.showModal();
}

// If either the new write or its readback fails, aborting this transaction
// also rolls back the clear. Never trade a usable recovery history for none.
async function replaceSnapshotHistory(record, baseline) {
  const db = await openDataSafetyDb();
  if (!validateSnapshot(record) || !restoreStillCurrent(baseline)) throw new Error('Current save cannot be verified.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
    const store = tx.objectStore(SNAPSHOT_STORE);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Recovery history was not replaced.'));
    const abort = () => { try { tx.abort(); } catch { /* Already aborted. */ } };
    try {
      // IndexedDB executes requests in creation order, within the same transaction.
      store.clear();
      const write = store.add(record);
      write.onsuccess = () => {
        try {
          const read = store.get(write.result);
          read.onsuccess = () => {
            try {
              if (!validateSnapshot(read.result) || read.result.checksum !== record.checksum ||
                  !restoreStillCurrent(baseline)) abort();
            } catch { abort(); }
          };
        } catch { abort(); }
      };
    } catch { abort(); }
  });
}

async function clearLocalSnapshots() {
  if (!confirm('Replace all automatic local snapshots with one fresh recovery point? Your primary save and external backup files will not be deleted.')) return;
  const baseline = expectedPrimaryRaw;
  const operation = snapshotQueue.then(async () => {
    const record = captureSnapshotRecord('fresh recovery point');
    await replaceSnapshotHistory(record, baseline);
    backupMeta.lastSnapshotAt = record.createdAt;
    saveBackupMeta();
  });
  // Keep the queue usable if this particular replacement cannot commit.
  snapshotQueue = operation.catch(() => false);
  try {
    await operation;
    toast('Local snapshot history cleared. A fresh recovery point was saved and verified.');
  } catch {
    toast('Could not verify a fresh recovery point. Your snapshot history is unchanged.');
  }
  updateBackupStatus();
}

function reminderCopy(level) {
  const actions = actionsSinceExternalBackup();
  const days = activeDaysSinceExternalBackup();
  const metric = actions >= WARNING_ACTIONS ? `${actions} meaningful actions` : `${days} active days`;
  return {
    kicker: 'BACKUP RECOMMENDED',
    title: 'You have progress worth protecting',
    body: `You have built ${metric} since your last external backup. A recovery file protects you if browser data or the device is cleared.`,
    action: 'Back up now'
  };
}

function showBackupReminder(level) {
  const dialog = $('#backupReminderDialog');
  if (!dialog || document.querySelector('dialog[open]')) return;
  const copy = reminderCopy(level);
  dialog.dataset.mode = level;
  $('#backupReminderKicker').textContent = copy.kicker;
  $('#backupReminderTitle').textContent = copy.title;
  $('#backupReminderBody').textContent = copy.body;
  $('#backupReminderExport').textContent = copy.action;

  backupMeta.lastReminderAt = Date.now();
  backupMeta.lastReminderLevel = level;
  saveBackupMeta();
  dialog.showModal();
}

function checkBackupReminder({ forceDisplay = false } = {}) {
  const level = backupRequirement();
  if (level === 'none') return;

  const last = Number(backupMeta.lastReminderAt || 0);
  if (forceDisplay || !last || Date.now() - last >= WARNING_COOLDOWN_MS) showBackupReminder('warning');
}

function maybeAutoRecoverFromSnapshot() {
  return snapshotQueue.then(async () => {
    const snapshots = (await listSnapshots()).filter(validateSnapshot);
    const latest = snapshots[0];
    const primaryMissing = !primaryStorageHealth.currentKeyPresent && !primaryStorageHealth.sourceKey;
    const shouldRecover = (primaryStorageHealth.currentKeyCorrupt || primaryMissing) && !primaryStorageHealth.usedPreviousPrimary;

    if (shouldRecover && latest) {
      const restored = applyRecoveredState(latest.state, 'SPARK recovered your last valid local backup automatically.');
      if (!restored) return false;
      await createAutoSnapshot('automatic recovery', true);
      return true;
    }
    return false;
  });
}

async function initializeDataSafety() {
  try { await openDataSafetyDb(); } catch { /* Recovery center will show no local snapshot support. */ }

  const recovered = await maybeAutoRecoverFromSnapshot();

  if (!recovered && primaryStorageHealth.sourceWasLegacy) {
    save({ skipSnapshot: true, reason: 'V24 migration' });
  } else if (!recovered && !primaryStorageHealth.currentKeyPresent && !primaryStorageHealth.sourceKey) {
    // First launch still gets a real primary save even before the first user action.
    save({ skipSnapshot: true, reason: 'initial-primary-save' });
  }

  const snapshots = await listSnapshots();
  if (!snapshots.some(validateSnapshot)) await createAutoSnapshot('initial recovery point', true);

  updateBackupStatus();
  setTimeout(() => checkBackupReminder(), 1700);
}

$('#openRecoveryCenter')?.addEventListener('click', openRecoveryCenter);
$('#backupNow')?.addEventListener('click', () => exportExternalBackup({ closeReminder: false }));
$('#recoveryExport')?.addEventListener('click', () => exportExternalBackup({ closeReminder: false }));
$('#recoveryImport')?.addEventListener('click', () => $('#backupFileInput')?.click());
$('#backupFileInput')?.addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  await importExternalBackup(file);
});
$('#createSnapshotNow')?.addEventListener('click', async () => {
  const created = await createAutoSnapshot('manual snapshot', true);
  toast(created ? 'Local recovery snapshot created.' : 'Could not create a local snapshot.');
});
$('#clearSnapshots')?.addEventListener('click', clearLocalSnapshots);
{
  const reminder = $('#backupReminderDialog');
  if (reminder) {
    const labels = [['Browser save','home'],['Local recovery copies','shield'],['Separate backup file','download']];
    reminder.querySelectorAll('.backup-reminder-facts span').forEach((item, index) => {
      if (!labels[index]) return;
      const [label, icon] = labels[index];
      const symbol = item.querySelector('use');
      if (symbol) symbol.setAttribute('href', '#spark-icon-' + icon);
      const text = [...item.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
      if (text) text.nodeValue = label;
    });
    const status = document.createElement('p');
    status.id = 'backupReminderStatus';
    status.setAttribute('role','status');
    status.setAttribute('aria-live','polite');
    status.hidden = true;
    $('#backupReminderExport')?.before(status);
    reminder.addEventListener('close', () => { status.hidden = true; status.textContent = ''; });
  }
}
$('#backupReminderExport')?.addEventListener('click', () => exportExternalBackup());
$('#backupReminderLater')?.addEventListener('click', () => $('#backupReminderDialog')?.close());
sparkEnableLightDismiss($('#backupReminderDialog'));



document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') createAutoSnapshot('app backgrounded', false);
});

initializeDataSafety();
