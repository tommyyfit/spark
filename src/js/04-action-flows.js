let lastQuickTitle = '';
let quickCategory = 'all';
let quickPaused = false;

function formatTimerSeconds(total) {
  const value = Math.max(0, Math.ceil(Number(total) || 0));
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// ---------------- Quick Win ----------------
function chooseQuick() {
  const categoryPool = quickCategory === 'mine'
    ? (state.customQuickWins || []).map(title => [title, 'Take this at your own pace.', 15, 'mine'])
    : quickWins.filter(item => quickCategory === 'all' || item[3] === quickCategory);
  const isMine = quickCategory === 'mine';
  $('#quickCustomPanel').hidden = !isMine;
  renderCustomQuickWins();
  if (!categoryPool.length) {
    stopQuickTimer(); quick = null; quickSeconds = 0; quickPaused = false;
    $('#quickTitle').textContent = 'Create your first quick win';
    $('#quickText').textContent = 'Add a small action that works for you.';
    $('#completeQuick').disabled = true; $('#shuffleQuick').disabled = true; $('#pauseQuick').disabled = true;
    $('#pauseQuick').textContent = 'Pause timer'; updateQuick();
    const dialog = $('#quickWinDialog'); if (!dialog.open) dialog.showModal();
    return;
  }
  $('#completeQuick').disabled = false; $('#shuffleQuick').disabled = false;
  const pool = categoryPool.length > 1 ? categoryPool.filter(item => item[0] !== lastQuickTitle) : categoryPool;
  quick = pool[Math.floor(Math.random() * pool.length)] || quickWins[0];
  lastQuickTitle = quick[0];
  quickSeconds = 60;
  quickPaused = false;
  quickDeadline = Date.now() + 60000;
  const pauseButton = $('#pauseQuick');
  if (pauseButton) { pauseButton.disabled = false; pauseButton.textContent = 'Pause timer'; }
  $('#quickTitle').textContent = quick[0];
  $('#quickText').textContent = quick[1];
  updateQuick();
  const dialog = $('#quickWinDialog');
  if (!dialog.open) dialog.showModal();
  clearInterval(quickTimerId);
  quickTimerId = setInterval(tickQuick, 200);
  tone(520, .03);
}

function tickQuick() {
  if (!quickDeadline) return;
  const nextSeconds = Math.max(0, Math.ceil((quickDeadline - Date.now()) / 1000));
  if (nextSeconds !== quickSeconds) { quickSeconds = nextSeconds; updateQuick(); }
  if (quickSeconds <= 0) {
    clearInterval(quickTimerId);
    quickTimerId = null;
    quickDeadline = null;
    quickPaused = false;
    if ($('#pauseQuick')) { $('#pauseQuick').disabled = true; $('#pauseQuick').textContent = 'Timer finished'; }
    toast('Timer finished — finish when ready');
  }
}

function updateQuick() {
  const s = Math.max(0, quickSeconds);
  $('#quickTimer').textContent = formatTimerSeconds(s);
  $('#quickTimer').setAttribute('aria-label', `${s} seconds remaining`);
  const ring = $('#quickRing');
  ring.style.strokeDasharray = CIRC;
  ring.style.strokeDashoffset = CIRC * (1 - Math.min(60, s) / 60);
}

function stopQuickTimer() {
  clearInterval(quickTimerId);
  quickTimerId = null;
  quickDeadline = null;
}

$('#homeQuickWin').addEventListener('click', chooseQuick);
$('#dashQuickWin').addEventListener('click', chooseQuick);
$('#shuffleQuick').addEventListener('click', chooseQuick);
$$('[data-quick-category]').forEach(button => button.addEventListener('click', () => {
  quickCategory = button.dataset.quickCategory;
  $$('[data-quick-category]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  chooseQuick();
}));
function renderCustomQuickWins() {
  const list = $('#quickCustomList'); if (!list) return;
  list.replaceChildren();
  (state.customQuickWins || []).forEach((label, index) => {
    const item = document.createElement('li');
    const title = document.createElement('span'); title.textContent = label;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${label}`); remove.dataset.customQuickRemove = String(index);
    item.append(title, remove); list.append(item);
  });
}
$('#quickCustomForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const input = $('#quickCustomInput'); const label = input.value.trim().replace(/\s+/g, ' ').slice(0,60);
  if (!label) return toast('Write a small action first.');
  if ((state.customQuickWins || []).length >= 12) return toast('Keep up to 12 personal quick wins.');
  if ((state.customQuickWins || []).some(item => item.toLocaleLowerCase() === label.toLocaleLowerCase())) return toast('That quick win is already in your list.');
  const tx = v22RunTransaction('custom-quick-add', () => { state.customQuickWins.push(label); });
  if (!tx?.ok) return;
  input.value = ''; chooseQuick(); toast('Personal quick win saved.');
});
$('#quickCustomList')?.addEventListener('click', event => {
  const button = event.target.closest('[data-custom-quick-remove]'); if (!button) return;
  const index = Number(button.dataset.customQuickRemove); const label = state.customQuickWins[index];
  if (!label || !confirm(`Remove “${label}” from your personal quick wins?`)) return;
  const tx = v22RunTransaction('custom-quick-remove', () => { state.customQuickWins.splice(index, 1); });
  if (tx?.ok) { chooseQuick(); toast('Personal quick win removed.'); }
});

$('#pauseQuick')?.addEventListener('click', () => {
  if (!quick || quickSeconds <= 0) return;
  if (!quickPaused) {
    tickQuick();
    if (quickSeconds <= 0) return;
    clearInterval(quickTimerId);
    quickTimerId = null;
    quickDeadline = null;
    quickPaused = true;
    $('#pauseQuick').textContent = 'Resume timer';
  } else {
    quickPaused = false;
    quickDeadline = Date.now() + quickSeconds * 1000;
    quickTimerId = setInterval(tickQuick, 200);
    $('#pauseQuick').textContent = 'Pause timer';
  }
});
$('#completeQuick').addEventListener('click', () => {
  if (!quick) return;
  const completed = quick;
  quick = null; // lock immediately against double-click reward races
  const tx = typeof commitMeaningfulActionV22 === 'function'
    ? commitMeaningfulActionV22({
        type:'quick', label:`Quick Win · ${completed[0]}`, xp:completed[2], coins:10, anchor:$('#completeQuick'),
        mutate:() => { state.wins++; recordDaily('wins', 1, { saveNow:false }); }
      })
    : null;
  if (!tx || tx.ok !== false) {
    if (!tx) {
      state.wins++;
      recordDaily('wins', 1);
      awardAction({ xp: completed[2], coins: 10, label: `Quick Win · ${completed[0]}`, anchor: $('#completeQuick'), meaningful: true, actionType: 'quick' });
    }
    celebrate();
    successTone();
    haptic([10, 45, 14]);
    $('#quickWinDialog').close();
    stopQuickTimer();
  } else {
    quick = completed;
  }
});

$$('[data-close]').forEach(btn => btn.addEventListener('click', () => {
  const dialog = $(`#${btn.dataset.close}`);
  dialog?.close();
  if (btn.dataset.close === 'quickWinDialog') stopQuickTimer();
}));

$('#quickWinDialog').addEventListener('close', () => {
  if (quickTimerId) stopQuickTimer();
});

// ---------------- Focus Sprint ----------------
let focusCompletionResetId = null;

function focusTotalSeconds() {
  return Math.max(1, Number(state.focusDuration) || 5) * 60;
}

function focusReward(minutes) {
  const table = { 5:[35,18], 15:[50,24], 25:[65,30], 45:[85,40] };
  const [xp, coins] = table[minutes] || table[5];
  return { xp, coins };
}

function syncFocusDurationUI() {
  $$('.focus-duration').forEach(btn => {
    const active = Number(btn.dataset.minutes) === Number(state.focusDuration);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.disabled = Boolean(focusTimerId || focusCompleting);
  });
}

function renderFocusClock() {
  const remaining = Math.max(0, Math.ceil(Number(focusSeconds) || 0));
  const total = focusTotalSeconds();
  const pct = Math.round(((total - remaining) / total) * 100);
  $('#focusTimer').textContent = formatTimerSeconds(remaining);
  $('#focusTimer').setAttribute('aria-label', `${Math.floor(remaining / 60)} minutes ${remaining % 60} seconds remaining`);
  $('#focusProgress').style.width = `${Math.max(0, Math.min(100, pct))}%`;
  $('#focusProgressTrack')?.setAttribute('aria-valuenow', String(Math.max(0, Math.min(100, pct))));
}

// Re-sync all focus controls on startup, restore, reset, or selection changes.
// A running timer changes only its clock and progress indicator.
function updateFocus() {
  renderFocusClock();
  syncFocusDurationUI();
}

function setFocusRunningUI(running, statusText = '') {
  $('#startFocus').innerHTML = sparkUiIcon(running ? 'pause' : 'play');
  $('#startFocus').setAttribute('aria-label', running ? 'Pause focus sprint' : (focusSeconds < focusTotalSeconds() ? 'Resume focus sprint' : 'Start focus sprint'));
  $('#startFocus').classList.toggle('is-running', running);
  $('#view-focus').classList.toggle('focus-running', running);
  if (statusText) $('#focusStatus').textContent = statusText;
  syncFocusDurationUI();
}

function pauseFocus({ announce = false, reason = 'Paused. Resume when ready.' } = {}) {
  if (!focusTimerId) return false;
  // Pausing (manually, on navigation, or on hiding) must never finish a
  // sprint when the deadline passed before its last scheduled tick.
  if (focusDeadline !== null) {
    focusSeconds = Math.max(1, Math.min(focusSeconds, Math.ceil((focusDeadline - Date.now()) / 1000)));
  }
  clearInterval(focusTimerId);
  focusTimerId = null;
  focusDeadline = null;
  stopFocusAudio();
  renderFocusClock();
  setFocusRunningUI(false, reason);
  if (announce) toast('Focus paused while you switched screens.');
  return true;
}

function resetFocusRuntime({ announce = false } = {}) {
  clearTimeout(focusCompletionResetId);
  focusCompletionResetId = null;
  focusCompleting = false;
  $('#startFocus').disabled = false;
  clearInterval(focusTimerId);
  focusTimerId = null;
  focusDeadline = null;
  stopFocusAudio();
  focusSeconds = focusTotalSeconds();
  updateFocus();
  setFocusRunningUI(false, `${state.focusDuration}-minute sprint ready.`);
  if (announce) toast('Focus sprint reset.');
}

function tickFocus() {
  if (!focusDeadline || focusCompleting) return;
  if (document.hidden) {
    pauseFocus({ reason: 'Paused while this tab was in the background. Continue when ready.' });
    return;
  }
  const nextSeconds = Math.max(0, Math.ceil((focusDeadline - Date.now()) / 1000));
  if (nextSeconds !== focusSeconds) { focusSeconds = nextSeconds; renderFocusClock(); }
  if (focusSeconds > 0) return;

  const completedMinutes = Math.max(1, Number(state.focusDuration) || 5);
  const reward = focusReward(completedMinutes);
  focusCompleting = true;
  clearInterval(focusTimerId);
  focusTimerId = null;
  focusDeadline = null;
  stopFocusAudio();

  focusSeconds = focusTotalSeconds();
  updateFocus();
  $('#startFocus').disabled = true;
  $('#startFocus').innerHTML = sparkUiIcon('check');
  $('#startFocus').setAttribute('aria-label', 'Focus sprint completed');
  $('#startFocus').classList.remove('is-running');
  $('#view-focus').classList.remove('focus-running');
  $('#focusStatus').textContent = `${completedMinutes}-minute focus sprint complete.`;

  const tx = typeof commitMeaningfulActionV22 === 'function'
    ? commitMeaningfulActionV22({
        type:'focus', label:`Focus · ${completedMinutes} min`, xp:reward.xp, coins:reward.coins, anchor:$('#startFocus'),
        meta:{ duration:completedMinutes, source:'focus-sprint' },
        mutate:() => { state.focusMinutes += completedMinutes; state.focusSessions++; recordDaily('focusSessions', 1, { saveNow:false }); }
      })
    : null;
  if (!tx) {
    state.focusMinutes += completedMinutes;
    state.focusSessions++;
    recordDaily('focusSessions', 1);
    awardAction({ xp: reward.xp, coins: reward.coins, label: `Focus · ${completedMinutes} min`, anchor: $('#startFocus'), meaningful: true, actionType: 'focus' });
  }
  if (tx?.ok === false) {
    focusCompleting = false;
    $('#startFocus').disabled = false;
    focusSeconds = focusTotalSeconds();
    setFocusRunningUI(false, 'Could not save safely. Timer reset — try again.');
    updateFocus();
    return;
  }
  haptic([12, 45, 12]);
  celebrate(24);
  successTone();

  focusCompletionResetId = setTimeout(() => {
    focusCompletionResetId = null;
    focusCompleting = false;
    $('#startFocus').disabled = false;
    focusSeconds = focusTotalSeconds();
    setFocusRunningUI(false, `${state.focusDuration}-minute sprint ready.`);
    updateFocus();
  }, 700);
}

$('#startFocus').addEventListener('click', () => {
  if (focusCompleting) return;
  if (focusTimerId) {
    pauseFocus();
    return;
  }
  focusDeadline = Date.now() + focusSeconds * 1000;
  haptic(7);
  focusTimerId = setInterval(tickFocus, 250);
  setFocusRunningUI(true, `Stay with one thing for ${state.focusDuration} minutes.`);
  startFocusAudio();
  tickFocus();
});

$$('.focus-duration').forEach(btn => btn.addEventListener('click', () => {
  if (focusTimerId || focusCompleting) return toast('Pause or reset the current sprint before changing duration.');
  const next = Number(btn.dataset.minutes);
  if (![5,15,25,45].includes(next)) return;
  const tx = commitStateMutation('focus-duration', () => { state.focusDuration = next; });
  if (!tx.ok) return toast('Could not save that focus duration safely.');
  focusSeconds = next * 60;
  updateFocus();
  setFocusRunningUI(false, `${next}-minute sprint ready.`);
}));

$('#resetFocus').addEventListener('click', () => resetFocusRuntime({ announce: focusSeconds !== focusTotalSeconds() || Boolean(focusTimerId) }));

function syncSoundscapeButtons() {
  $$('.soundscape').forEach(btn => {
    const active = btn.dataset.soundscape === selectedSoundscape;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

$$('.soundscape').forEach(btn => btn.addEventListener('click', () => {
  const next = btn.dataset.soundscape;
  if (!['Music','Ambient','Forest'].includes(next)) return;
  const tx = commitStateMutation('focus-soundscape', () => { state.focusSoundscape = next; });
  if (!tx.ok) { selectedSoundscape = state.focusSoundscape; syncSoundscapeButtons(); return toast('Could not save that soundscape safely.'); }
  selectedSoundscape = next;
  syncSoundscapeButtons();
  tone(selectedSoundscape === 'Forest' ? 360 : selectedSoundscape === 'Ambient' ? 460 : 560, .018);
  if (focusTimerId) { stopFocusAudio(); startFocusAudio(); }
  toast(state.sound ? 'Soundscape selected' : 'Soundscape selected. Sound is off.');
}));

// ---------------- Breathing Reset ----------------
const quietLakeToggle = $('#quietLakeToggle');
const quietLakeMotion = matchMedia('(prefers-reduced-motion: reduce)');
let quietLakeAnimation = null;

function stopQuietLake() {
  quietLakeAnimation?.remove();
  quietLakeAnimation = null;
  quietLakeToggle.dataset.playing = 'false';
  quietLakeToggle.querySelector('span').textContent = 'Play scene';
}

function updateQuietLakeMotion() {
  const motionAllowed = state.motion && !quietLakeMotion.matches;
  $('#view-reset .breath-guide').textContent = motionAllowed
    ? 'Breathe in as the ring grows, then out as it gets smaller. Your own pace is fine.'
    : 'Follow the words to breathe in and out, or go at your own pace.';
  if (!motionAllowed) stopQuietLake();
  quietLakeToggle.hidden = !motionAllowed;
}

quietLakeToggle.addEventListener('click', () => {
  const status = $('#quietLakeStatus');
  status.hidden = true;
  if (quietLakeAnimation) {
    stopQuietLake();
    return;
  }
  if (!state.motion || quietLakeMotion.matches) return;
  const animation = new Image();
  quietLakeAnimation = animation;
  animation.alt = '';
  animation.className = 'quiet-lake-animation';
  animation.hidden = true;
  animation.addEventListener('load', () => { animation.hidden = false; }, { once: true });
  animation.addEventListener('error', () => {
    if (quietLakeAnimation !== animation) return;
    stopQuietLake();
    status.hidden = false;
    status.textContent = 'The moving scene could not load. The still image is available.';
  }, { once: true });
  $('.quiet-lake-media').append(animation);
  quietLakeToggle.dataset.playing = 'true';
  quietLakeToggle.querySelector('span').textContent = 'Stop scene';
  animation.src = 'assets/quiet-lake.gif';
});
quietLakeMotion.addEventListener('change', updateQuietLakeMotion);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopQuietLake();
});

// Paused time is held only in memory. An unfinished reset never writes a session.
let breathPausedMs = null;
let breathCuesEnabled = false;
function breathInProgress() { return breathTimerId !== null || breathPausedMs !== null; }
function syncBreathCues() {
  const button = $('#breathCues');
  if (!state.sound) breathCuesEnabled = false;
  button.disabled = !state.sound;
  button.setAttribute('aria-pressed', String(breathCuesEnabled));
  button.textContent = breathCuesEnabled ? 'Sound cues: on' : 'Sound cues: off';
  $('#breathCueHelp').textContent = state.sound ? 'Optional soft taps mark each change.' : 'For optional taps, turn on app sound in Settings.';
}
$('#breathCues').addEventListener('click', () => {
  breathCuesEnabled = state.sound && !breathCuesEnabled;
  syncBreathCues();
  if (breathCuesEnabled) try { tone(420, .012, .12); } catch { /* Silent fallback. */ }
});

function updateBreathDurationUI() {
  $$('.duration').forEach(btn => {
    const active = Number(btn.dataset.seconds) === breathSeconds;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.disabled = breathInProgress();
  });
  if (!breathInProgress()) {
    $('#breathCount').textContent = breathSeconds < 60
      ? `${breathSeconds} seconds`
      : `${breathSeconds / 60} minute${breathSeconds > 60 ? 's' : ''}`;
  }
}

$$('.duration').forEach(btn => btn.addEventListener('click', () => {
  if (breathInProgress()) return;
  const next = Number(btn.dataset.seconds);
  if (![30,60,120,300].includes(next)) return;
  const tx = commitStateMutation('breath-duration', () => { state.breathDuration = next; });
  if (!tx.ok) return toast('Could not save that duration safely.');
  breathSeconds = next;
  breathRemaining = next;
  updateBreathDurationUI();
}));

function setBreathPhase(inhale) {
  const orb = $('#breathOrb');
  if (orb.dataset.phase === String(inhale)) return;
  orb.dataset.phase = String(inhale);
  $('#breathPhase').textContent = inhale ? 'Breathe in' : 'Breathe out';
  $('#breathHint').textContent = inhale ? 'Let the air come in gently.' : 'Let the air out without pushing.';
  if (state.sound && breathCuesEnabled && !document.hidden) {
    try { tone(inhale ? 460 : 330, .012, .14); } catch { /* A missing audio device never stops a reset. */ }
  }
}

function stopBreath(completed = false, { resetCounter = false } = {}) {
  clearInterval(breathTimerId);
  breathTimerId = null;
  breathDeadline = null;
  breathPausedMs = null;
  const orb = $('#breathOrb');
  orb.classList.remove('breathing');
  orb.dataset.state = completed ? 'complete' : 'ready';
  orb.style.removeProperty('--breath-offset');
  $('#endBreathing').hidden = true;
  delete $('#breathOrb').dataset.phase;
  $('#breathPhase').textContent = completed ? 'Complete' : 'Ready';
  $('#breathHint').textContent = completed ? 'Return to your own pace.' : 'No need to hold your breath.';
  $('#startBreathing').textContent = 'Start reset';
  if (resetCounter) breathRemaining = breathSeconds;
  updateBreathDurationUI();
  if (typeof v24UpdateMobileContext === 'function') v24UpdateMobileContext();
}

function cancelBreathForNavigation({ announce = false } = {}) {
  if (!breathInProgress()) return false;
  stopBreath(false, { resetCounter: true });
  if (announce) toast('Breathing reset stopped when you switched screens.');
  return true;
}

function pauseBreath() {
  if (breathTimerId === null || breathDeadline === null) return;
  breathPausedMs = Math.max(0, breathDeadline - Date.now());
  clearInterval(breathTimerId);
  breathTimerId = null;
  breathDeadline = null;
  breathRemaining = Math.ceil(breathPausedMs / 1000);
  $('#breathCount').textContent = `${breathRemaining}s`;
  $('#breathOrb').dataset.state = 'paused';
  $('#breathPhase').textContent = 'Paused';
  $('#breathHint').textContent = 'Breathe at your own pace.';
  $('#startBreathing').textContent = 'Resume reset';
  if (typeof v24UpdateMobileContext === 'function') v24UpdateMobileContext();
}
$('#endBreathing').addEventListener('click', () => {
  stopBreath(false, { resetCounter: true });
  $('#breathPhase').textContent = 'Stopped';
  $('#breathHint').textContent = 'No session was saved.';
  $('#startBreathing').focus();
});
$('#startBreathing').addEventListener('click', () => {
  if (breathTimerId !== null) { pauseBreath(); return; }
  const timeLeft = breathPausedMs ?? breathSeconds * 1000;
  breathPausedMs = null;
  breathRemaining = Math.ceil(timeLeft / 1000);
  breathDeadline = Date.now() + timeLeft;
  $('#startBreathing').textContent = 'Pause reset';
  $('#endBreathing').hidden = false;
  const orb = $('#breathOrb');
  delete orb.dataset.phase;
  orb.style.setProperty('--breath-offset', `${timeLeft - breathSeconds * 1000}ms`);
  orb.dataset.state = 'running';
  orb.classList.add('breathing');
  const tickBreath = () => {
    if (!breathDeadline) return;
    if (document.hidden) { pauseBreath(); return; }
    const millisecondsLeft = Math.max(0, breathDeadline - Date.now());
    const nextRemaining = Math.ceil(millisecondsLeft / 1000);
    if (nextRemaining !== breathRemaining) { breathRemaining = nextRemaining; $('#breathCount').textContent = `${breathRemaining}s`; }
    if (breathRemaining > 0) {
      const elapsed = Math.max(0, breathSeconds * 1000 - millisecondsLeft);
      setBreathPhase(Math.floor(elapsed / 5000) % 2 === 0);
      return;
    }
    const completedSeconds = breathSeconds;
    stopBreath(true);
    const rewardXp = Math.round(15 + Math.sqrt(completedSeconds) * 2);
    const rewardCoins = Math.round(8 + Math.sqrt(completedSeconds) * .9);
    const tx = typeof commitMeaningfulActionV22 === 'function'
      ? commitMeaningfulActionV22({
          type:'reset', label:`Reset · ${completedSeconds < 60 ? completedSeconds + 's' : completedSeconds / 60 + 'm'}`, xp:rewardXp, coins:rewardCoins, anchor:$('#breathOrb'),
          meta:{ duration:completedSeconds, source:'breathing-reset' }, quiet:true,
          mutate:() => { state.resetSeconds += completedSeconds; recordDaily('resetSeconds', completedSeconds, { saveNow:false }); }
        })
      : null;
    if (!tx) {
      state.resetSeconds += completedSeconds;
      recordDaily('resetSeconds', completedSeconds);
      awardAction({ xp: rewardXp, coins: rewardCoins, label: `Reset · ${completedSeconds < 60 ? completedSeconds + 's' : completedSeconds / 60 + 'm'}`, anchor: $('#breathOrb'), meaningful: true, actionType: 'reset' });
    }
    if (tx?.ok === false) {
      $('#breathPhase').textContent = 'Save failed';
      $('#breathHint').textContent = 'Your reset was not counted. Try again safely.';
      breathRemaining = breathSeconds;
      updateBreathDurationUI();
      return;
    }
    $('#breathCount').textContent = 'Complete';
  };
  $('#breathCount').textContent = `${breathRemaining}s`;
  breathTimerId = setInterval(tickBreath, 250);
  updateBreathDurationUI();
  if (typeof v24UpdateMobileContext === 'function') v24UpdateMobileContext();
  tickBreath();
});

// ---------------- Mood Check-in ----------------
function moodEntryToday() {
  const entry = state.moodEntries?.[localDateKey()];
  return entry && typeof entry === 'object' ? entry : null;
}

function updateMoodSelectionUI() {
  $$('.mood-options button').forEach(btn => {
    const active = Number(btn.dataset.mood) === selectedMood;
    btn.classList.toggle('selected', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  $('#saveMood').disabled = !selectedMood;
}

function openMoodDialog() {
  const entry = moodEntryToday();
  selectedMood = entry ? Number(entry.mood) : null;
  $('#moodNote').value = entry?.note || '';
  $('#moodCount').textContent = `${$('#moodNote').value.length}/200`;
  $('#saveMood').textContent = entry ? 'Update today’s check-in' : 'Save check-in';
  $('#moodResponse').textContent = entry ? 'You already checked in today — update it anytime.' : 'It’s okay to feel whatever you feel.';
  const clearNote = $('#sparkClearMoodNote');
  if (clearNote) clearNote.hidden = !entry?.note;
  updateMoodSelectionUI();
  const dialog = $('#moodDialog');
  if (!dialog.open) dialog.showModal();
}

$('#openMood').addEventListener('click', openMoodDialog);
document.querySelectorAll('[data-checkin]').forEach(button => button.addEventListener('click', openMoodDialog));
// Privacy choice: clear today's saved text without changing the mood or earned progress.
// Existing exports and historical recovery points remain separate copies.
$('#sparkClearMoodNote')?.addEventListener('click', () => {
  const key = localDateKey();
  if (!state.moodEntries?.[key]?.note) return;
  if (!confirm('Clear this saved note? Your mood score stays. Older recovery copies and downloaded backups may still contain the earlier note.')) return;
  const tx = commitStateMutation('mood-note-clear', current => {
    if (current.moodEntries?.[key]) current.moodEntries[key] = { ...current.moodEntries[key], note:'', updatedAt:Date.now() };
  });
  if (!tx?.ok) { $('#moodResponse').textContent = 'Could not clear the note; your saved data was not intentionally changed.'; return; }
  $('#moodNote').value = '';
  $('#moodCount').textContent = '0/200';
  $('#sparkClearMoodNote').hidden = true;
  $('#moodResponse').textContent = 'Note cleared from the current save. The mood check-in remains.';
  render();
});
$$('.mood-options button').forEach(btn => btn.addEventListener('click', () => {
  selectedMood = Number(btn.dataset.mood);
  updateMoodSelectionUI();
  haptic(5);
  const responses = {
    1: 'It is okay to need support. Get help connects you to people you can talk to.',
    2: 'You can slow down, take a break or reach out to someone.',
    3: 'Neutral is a perfectly good starting point.',
    4: 'Nice — use that energy for one meaningful action.',
    5: 'Take a moment to enjoy that feeling.'
  };
  $('#moodResponse').textContent = responses[selectedMood];
  tone(380 + selectedMood * 45, .018);
}));

$('#moodNote').addEventListener('input', e => {
  $('#moodCount').textContent = `${e.target.value.length}/200`;
});

$('#saveMood').addEventListener('click', () => {
  if (!selectedMood) return;
  const key = localDateKey();
  const existing = moodEntryToday();
  const note = $('#moodNote').value.trim().slice(0, 200);
  if (existing) {
    const tx = typeof v22RunTransaction === 'function'
      ? v22RunTransaction('mood-update', () => { state.moodEntries[key] = { mood:selectedMood, note, updatedAt:Date.now() }; })
      : null;
    if (!tx) { state.moodEntries[key] = { mood:selectedMood, note, updatedAt:Date.now() }; save({ reason:'mood-update' }); }
    if (tx?.ok === false) return;
    render();
    $('#moodDialog').close();
    toast('Today’s mood check-in updated.');
  } else {
    const tx = typeof commitMeaningfulActionV22 === 'function'
      ? commitMeaningfulActionV22({
          type:'mood', label:'Mood check-in', xp:10, coins:5, anchor:$('#saveMood'),
          mutate:() => {
            state.moodEntries[key] = { mood:selectedMood, note, updatedAt:Date.now() };
            state.moodCheckins++;
            recordDaily('moodCheckins', 1, { saveNow:false });
          }
        })
      : null;
    if (!tx) {
      state.moodEntries[key] = { mood:selectedMood, note, updatedAt:Date.now() };
      state.moodCheckins++;
      recordDaily('moodCheckins', 1);
      awardAction({ xp:10, coins:5, label:'Mood check-in', anchor:$('#saveMood'), meaningful:true, actionType:'mood' });
    }
    if (tx?.ok === false) return;
    $('#moodDialog').close();
    celebrate(16);
    haptic([8, 35, 8]);
  }

  selectedMood = null;
  $('#saveMood').disabled = true;
  $('#moodNote').value = '';
  $('#moodCount').textContent = '0/200';
  $('#moodResponse').textContent = 'It’s okay to feel whatever you feel.';
  $$('.mood-options button').forEach(x => { x.classList.remove('selected'); x.setAttribute('aria-pressed','false'); });
});

// Public lifecycle hook used by navigation and restore/reset flows.
function resetActionRuntimeFromState() {
  stopQuickTimer();
  quick = null;
  resetFocusRuntime();
  breathSeconds = [30,60,120,300].includes(Number(state.breathDuration)) ? Number(state.breathDuration) : 30;
  breathRemaining = breathSeconds;
  stopBreath(false, { resetCounter: true });
  selectedSoundscape = ['Music','Ambient','Forest'].includes(state.focusSoundscape) ? state.focusSoundscape : 'Music';
  syncSoundscapeButtons();
  updateBreathDurationUI();
}
