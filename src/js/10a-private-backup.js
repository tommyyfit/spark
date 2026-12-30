// Password-protected portable backups, version 1. The inner document is the
// existing .sparkbackup payload; local saves and recovery snapshots are unchanged.
const sparkFileLock = (() => {
  const format = 'SPARK_LOCKED_BACKUP', version = 1, iterations = 600000;
  const maxBytes = MAX_EXTERNAL_BACKUP_BYTES, tagBytes = 16;
  const maxEncoded = 4 * Math.ceil((maxBytes + tagBytes) / 3);
  const maxFile = maxEncoded + 1024;
  const aad = () => new TextEncoder().encode('SPARK_LOCKED_BACKUP:1:PBKDF2-SHA256:600000:AES-256-GCM');
  const available = () => !!(globalThis.isSecureContext && globalThis.crypto?.subtle);
  function to64(bytes) {
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 0x4000) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 0x4000)));
    return btoa(chunks.join(''));
  }
  function from64(value, maxLength) {
    if (typeof value !== 'string' || value.length > maxLength || !value.length ||
        value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error('Invalid encoded data');
    const decoded = atob(value), out = new Uint8Array(decoded.length);
    for (let i = 0; i < out.length; i++) out[i] = decoded.charCodeAt(i);
    return out;
  }
  function fields(box) {
    if (!box || box.format !== format || box.version !== version || box.kdf !== 'PBKDF2-SHA256' ||
        box.iterations !== iterations || box.cipher !== 'AES-256-GCM' || Object.keys(box).length !== 8)
      throw new Error('Unsupported password-protected backup');
    const salt = from64(box.salt, 24), iv = from64(box.iv, 16);
    const bytes = from64(box.data, maxEncoded);
    if (salt.length !== 16 || iv.length !== 12 || bytes.length <= tagBytes || bytes.length > maxBytes + tagBytes)
      throw new Error('Invalid password-protected backup size');
    return {salt, iv, bytes};
  }
  async function key(password, salt, usage) {
    if (!available() || typeof password !== 'string' || !password.length || password.length > 256)
      throw new Error('Password protection is unavailable');
    const raw = new TextEncoder().encode(password);
    try {
      const material = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
      return await crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations, hash:'SHA-256'}, material,
        {name:'AES-GCM', length:256}, false, [usage]);
    } finally { raw.fill(0); }
  }
  async function seal(envelope, password) {
    if (!available() || typeof password !== 'string' || password.length < 12 || password.length > 256)
      throw new Error('Use a password of 12 to 256 characters.');
    const clear = new TextEncoder().encode(JSON.stringify(envelope));
    try {
      if (!clear.length || clear.length > maxBytes) throw new Error('Too large');
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const secret = await key(password, salt, 'encrypt');
      const bytes = await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128,additionalData:aad()}, secret, clear);
      return {format, version, kdf:'PBKDF2-SHA256', iterations, cipher:'AES-256-GCM', salt:to64(salt), iv:to64(iv), data:to64(new Uint8Array(bytes))};
    } finally { clear.fill(0); }
  }
  async function unseal(parsed, password) {
    const secret = await key(password, parsed.salt, 'decrypt');
    const raw = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:parsed.iv,tagLength:128,additionalData:aad()}, secret, parsed.bytes));
    try { return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(raw)); }
    finally { raw.fill(0); }
  }
  return Object.freeze({format, available, maxFile, fields, seal, unseal});
})();

// No password or key is written to app state, browser storage, logs, or the file.
function sparkBackupChoice(unlock = null) {
  const d = $('#backupPasswordDialog');
  if (!d || d.open) return Promise.resolve(null);
  const form = $('#backupPasswordForm'), opt = $('#backupProtect'), a = $('#backupPassword'), b = $('#backupPasswordAgain');
  const msg = $('#backupChoiceStatus'), submit = $('#backupChoiceSubmit'), protectedFields = $('#backupPasswordFields');
  const importing = typeof unlock === 'function', canProtect = sparkFileLock.available();
  if (importing && !canProtect) { toast('Open SPARK in a browser with HTTPS to unlock this file. Your data is unchanged.'); return Promise.resolve(null); }
  form.reset();
  $('#backupChoiceTitle').textContent = importing ? 'Unlock your backup' : 'Save a backup';
  $('#backupChoiceIntro').textContent = importing ? 'Enter the password you chose for this file. Nothing changes until you confirm the restore.' :
    'Take your journal, check-ins and progress with you. Save the file somewhere other than this browser.';
  $('#backupProtectOption').hidden = importing;
  $('#backupConfirmRow').hidden = importing;
  opt.disabled = !canProtect;
  opt.checked = importing || canProtect;
  a.autocomplete = importing ? 'current-password' : 'new-password';
  submit.textContent = importing ? 'Unlock file' : 'Download backup';
  msg.textContent = ''; submit.disabled = false;
  function refresh() {
    protectedFields.hidden = !opt.checked;
    a.required = opt.checked; a.minLength = importing ? 1 : 12;
    b.required = opt.checked && !importing;
    if (!opt.checked) { a.value = ''; b.value = ''; }
    $('#backupChoiceHelp').textContent = importing ? 'SPARK cannot recover a lost password.' : opt.checked ?
      'Use at least 12 characters. Save your password separately. SPARK cannot reset it. Only this file is encrypted, not your browser data.' :
      (canProtect ? '' : 'Password protection needs HTTPS and a supported browser. ') + 'Without a password, anyone with this file can read your journal and progress.';
  }
  refresh(); opt.onchange = refresh;
  let result = null, busy = false;
  return new Promise(resolve => {
    d.addEventListener('close', () => {
      a.value = ''; b.value = ''; opt.onchange = null; form.onsubmit = null;
      resolve(result);
    }, {once:true});
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      if (opt.checked && !importing && a.value !== b.value) {
        msg.textContent = 'The passwords do not match. Type the same password in both boxes.'; b.focus(); return;
      }
      if (!importing) { result = {password:opt.checked ? a.value : null}; d.close(); return; }
      busy = true; submit.disabled = true; msg.textContent = 'Unlocking…';
      try {
        const envelope = await unlock(a.value);
        if (d.open && taskToken === d._sparkBackupTask) { result = {envelope}; d.close(); }
      } catch {
        if (d.open && taskToken === d._sparkBackupTask) {
          msg.textContent = 'The password is incorrect or the file was changed. Your data has not been restored.';
          a.value = ''; a.focus();
        }
      } finally {
        if (taskToken === d._sparkBackupTask) { busy = false; submit.disabled = false; }
      }
    };
    const taskToken = Symbol();
    d._sparkBackupTask = taskToken;
    d.showModal();
    (importing ? a : (opt.disabled ? submit : opt)).focus();
  });
}
