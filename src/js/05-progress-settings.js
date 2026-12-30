function renderWeek() {
  const row = $('#weekRow');
  row.innerHTML = '';
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const active = new Set(state.activeDays);
  const now = new Date();
  const dayIndex = (now.getDay() + 6) % 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayIndex);
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const done = active.has(localDateKey(d));
    const isToday = localDateKey(d) === localDateKey(now);
    const isFuture = d.getTime() > new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const el = document.createElement('div');
    el.className = `week-day ${done ? 'done' : ''} ${isToday ? 'today' : ''} ${isFuture ? 'future' : ''}`.trim();
    const marker = done ? sparkUiIcon('check') : isToday ? '•' : isFuture ? '' : '·';
    el.innerHTML = `<div class="week-dot">${marker}</div><small>${labels[i]}</small>`;
    if (isToday) el.setAttribute('aria-current', 'date');
    row.appendChild(el);
  }
  $('#streakNote').textContent = streak() >= 7 ? 'Perfect week!' : streak() ? 'Keep it alive' : 'Start today';
}

function renderChart() {
  const chart = $('#barChart');
  chart.innerHTML = '';
  const points = [];
  let total = 0;
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const value = Math.max(0, Number(state.dailyXp[localDateKey(d)]) || 0);
    points.push({ d, value });
    total += value;
  }
  const maxValue = Math.max(1, ...points.map(p => p.value));
  const scale = Math.max(120, Math.ceil(maxValue / 25) * 25);
  points.forEach(({ d, value }) => {
    const height = value > 0 ? Math.max(3, Math.min(100, (value / scale) * 100)) : 0;
    const el = document.createElement('div');
    el.className = 'bar';
    el.title = `${value} XP`;
    el.innerHTML = `<div class="bar-track"><div class="bar-fill" style="height:${height}%"></div></div><small>${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]}</small>`;
    chart.appendChild(el);
  });
  $('#chartTotal').textContent = `${total} XP`;
}

function renderAchievements(filter = 'all') {
  const list = $('#achievementList');
  list.innerHTML = '';
  achievements.forEach(a => {
    const unlocked = Boolean(state.achievementUnlocks?.[a.id]) || a.test(state);
    if (filter === 'unlocked' && !unlocked) return;
    if (filter === 'locked' && unlocked) return;
    const el = document.createElement('article');
    el.className = `achievement panel ${unlocked ? '' : 'locked'}`;
    el.innerHTML = `<span class="achievement-icon">${sparkUiIcon(a.icon)}</span><div><b>${a.name}</b><small>${a.desc}</small></div><span class="achievement-meta">${unlocked ? `+${a.rewardCoins} coins` : a.progress(state)}</span><span class="achievement-status" role="img" aria-label="${unlocked ? 'Unlocked' : 'Locked'}">${sparkUiIcon(unlocked ? 'check' : 'lock')}</span>`;
    list.appendChild(el);
  });
}

$('#newQuote').addEventListener('click', () => {
  const current = $('#dashQuote').textContent;
  const choices = quotes.filter(q => q !== current);
  const next = choices[Math.floor(Math.random() * choices.length)] || quotes[0];
  $('#dashQuote').animate([{ opacity: .2, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 220 });
  $('#dashQuote').textContent = next;
});

function commitSettingMutation(label, mutate) {
  const tx = commitStateMutation(label, mutate);
  if (!tx.ok) {
    render();
    toast('Could not save that setting safely.');
    return false;
  }
  return true;
}

$('#focusAudioToggle').addEventListener('click', () => $('#soundToggle').click());
$('#soundToggle').addEventListener('click', () => {
  const next = !state.sound;
  if (!commitSettingMutation('setting-sound', () => { state.sound = next; })) return;
  render();
  if (!state.sound) stopFocusAudio();
  else { tone(610, .025); if (focusTimerId) startFocusAudio(); }
});
$('#settingSound').addEventListener('change', e => {
  const next = Boolean(e.target.checked);
  if (!commitSettingMutation('setting-sound', () => { state.sound = next; })) return;
  render();
  if (!state.sound) stopFocusAudio(); else if (focusTimerId) startFocusAudio();
});
$('#settingQuotes').addEventListener('change', e => {
  const next = Boolean(e.target.checked);
  if (commitSettingMutation('setting-quotes', () => { state.quotes = next; })) render();
});
$('#settingNotifications').addEventListener('change', e => {
  const next = Boolean(e.target.checked);
  if (!commitSettingMutation('setting-nudges', () => { state.notifications = next; })) return;
  render();
  toast(next ? 'In-app nudges enabled' : 'In-app nudges disabled');
});
$('#settingGentleMode')?.addEventListener('change', e => {
  const next = Boolean(e.target.checked);
  if (!commitSettingMutation('setting-gentle-mode', () => { state.gentleMode = next; })) return;
  render();
  toast(next ? 'Gentle Mode on. Your progress is still saved.' : 'Full progress display restored.');
});
$('#settingMotion')?.addEventListener('change', e => {
  const next = Boolean(e.target.checked);
  if (!commitSettingMutation('setting-motion', () => { state.motion = next; })) return;
  render();
  resetPointerMotion();
  toast(next ? 'Motion effects enabled' : 'Motion effects disabled');
});
$$('.theme-swatch').forEach(btn => btn.addEventListener('click', () => {
  const next = btn.dataset.theme;
  if (!['aurora','sunset','forest','ocean'].includes(next)) return;
  const ok = commitSettingMutation('setting-theme', () => {
    state.theme = next;
    // Built-in themes and Store themes share one visual slot.
    if (state.equipped?.theme) state.equipped.theme = '';
  });
  if (!ok) return;
  applyStoreCosmetics?.();
  render();
  toast(`${btn.textContent.trim()} theme applied`);
}));

$('#aboutSpark')?.addEventListener('click', () => typeof openAboutSparkDialog === 'function' ? openAboutSparkDialog() : toast('SPARK v__SPARK_VERSION__ · Your Space'));

$('#resetAll').addEventListener('click', async () => {
  if (!confirm('Reset your journal, settings and all progress? A local recovery snapshot will remain. Drafts and downloaded files are separate.')) return;
  if (!await createAutoSnapshot('before progress reset', true)) return toast('Reset cancelled. Could not make a local recovery copy.');
  const tx = typeof v22RunTransaction === 'function'
    ? v22RunTransaction('progress-reset', () => { state = freshState(); })
    : commitStateMutation('progress-reset', () => { state = freshState(); });
  if (!tx.ok) return toast('Reset was cancelled because SPARK could not save safely.');
  if (typeof resetActionRuntimeFromState === 'function') resetActionRuntimeFromState();
  if (typeof resetBackupUsageBaseline === 'function') resetBackupUsageBaseline({ externalBackedUp: false });
  if (typeof resetSmartMeta === 'function') resetSmartMeta();
  if (typeof v22ClearUndo === 'function') v22ClearUndo();
  applyStoreCosmetics?.();
  render();
  toast('Fresh start. New momentum.');
});

$$('.achievement-filters button').forEach(btn => btn.addEventListener('click', () => {
  achievementFilter = btn.dataset.filter;
  $$('.achievement-filters button').forEach(x => {
    const active = x === btn;
    x.classList.toggle('active', active);
    x.setAttribute('aria-pressed', String(active));
  });
  renderAchievements(achievementFilter);
}));

function showLevelReward(level, coins = 0) {
  const node = $('#levelReward');
  if (!node || state.celebrate === false) return;
  const start = () => {
    $('#levelRewardNumber').textContent = level;
    if ($('#levelRewardCoins')) $('#levelRewardCoins').textContent = `+${coins} coins`;
    node.classList.remove('show');
    node.setAttribute('aria-hidden', 'false');
    void node.offsetWidth;
    node.classList.add('show');
    triggerRewardFlash();
  };
  const finish = () => { node.classList.remove('show'); node.setAttribute('aria-hidden', 'true'); };
  if (typeof enqueueRewardOverlay === 'function') enqueueRewardOverlay(start, 1700, finish);
  else { start(); clearTimeout(node._motionTimer); node._motionTimer = setTimeout(finish, 1700); }
}

function triggerRewardFlash() {
  if (state.celebrate === false || !state.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const glint = $('.motion-glint');
  if (!glint?.animate) return;
  glint.animate([
    { opacity: 0, transform: 'translateX(-62%) rotate(2deg)' },
    { opacity: .15, offset: .24 },
    { opacity: 0, transform: 'translateX(68%) rotate(2deg)' }
  ], { duration: 700, easing: 'cubic-bezier(.2,.75,.2,1)' });
}
