function render() {
  const [lv, min, max] = levelInfo();
  const pct = Math.max(0, Math.min(100, ((state.xp - min) / Math.max(1, max - min)) * 100));
  const s = streak();

  $('#dashStreak').textContent = s;
  $('#dashLevel').textContent = `Level ${lv}`;
  $('#dashXpText').textContent = `${state.xp} / ${max} XP`;
  $('#dashXpBar').style.width = `${pct}%`;
  const levelTrack = $('#levelTrack');
  if (levelTrack) { levelTrack.setAttribute('aria-valuenow', String(Math.round(pct))); levelTrack.setAttribute('aria-valuetext', `${state.xp} of ${max} XP`); }
  $('#dashWins').textContent = state.wins;
  $('#dashFocus').textContent = state.focusMinutes;
  $('#dashMood').textContent = state.moodCheckins;

  $('#progressStreak').textContent = s;
  $('#progressLevel').textContent = lv;
  $('#progressXp').textContent = `${state.xp} / ${max} XP`;
  $('#progressWins').textContent = state.wins;
  $('#progressFocus').textContent = state.focusSessions;
  $('#progressMood').textContent = state.moodCheckins;
  $('#progressReset').textContent = Math.floor(state.resetSeconds / 60);

  const sound = $('#soundToggle');
  sound.setAttribute('aria-pressed', String(state.sound));
  sound.querySelector('use').setAttribute('href', state.sound ? '#spark-icon-volume' : '#spark-icon-mute');
  $('#settingSound').checked = state.sound;
  $('#focusAudioToggle').textContent = state.sound ? 'Sound on' : 'Sound off';
  $('#focusAudioToggle').setAttribute('aria-pressed', String(state.sound));
  $('#settingQuotes').checked = state.quotes;
  $('#settingNotifications').checked = state.notifications;
  if ($('#settingMotion')) $('#settingMotion').checked = state.motion;
  document.body.classList.toggle('motion-pass', state.motion);
  updateQuietLakeMotion();
  syncBreathCues();
  document.body.classList.toggle('spark-gentle-mode', state.gentleMode === true);
  if ($('#settingGentleMode')) $('#settingGentleMode').checked = state.gentleMode === true;
  $('#dashQuote').style.visibility = state.quotes ? 'visible' : 'hidden';
  document.body.dataset.theme = state.theme;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.content = state.theme === 'forest' ? '#071916' : state.theme === 'ocean' ? '#07172a' : state.theme === 'sunset' ? '#160d20' : '#08101f';

  $$('.theme-swatch').forEach(btn => {
    const active = btn.dataset.theme === state.theme;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (currentView === 'progress') { renderWeek(); renderChart(); renderGentleWeek(); }
  if (currentView === 'achievements') renderAchievements(achievementFilter);
  renderRewardCenter();
  if (typeof renderSmartNextMove === 'function') renderSmartNextMove();
}

function applyMotionStagger(root = document) {
  const selectors = ['.metric', '.achievement', '.setting-row', '.settings-action'];
  selectors.forEach(sel => $$(sel, root).forEach((el, i) => el.style.setProperty('--stagger', i)));
}

function replayMotionEnter(target) {
  if (!state.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  target.classList.remove('motion-enter');
  void target.offsetWidth;
  target.classList.add('motion-enter');
  setTimeout(() => target.classList.remove('motion-enter'), 320);
  const topbar = $('#topbar');
  if (topbar && (currentView === 'home' || currentView === 'dashboard')) {
    topbar.classList.remove('motion-enter');
    void topbar.offsetWidth;
    topbar.classList.add('motion-enter');
    setTimeout(() => topbar.classList.remove('motion-enter'), 220);
  }
}

function desktopNavigationGroupFor(name) {
  if (['focus', 'reset', 'insights', 'rewards', 'store'].includes(name)) return 'explore';
  if (name === 'achievements') return 'progress';
  return name;
}

function mobileNavigationGroupFor(name) {
  if (['focus', 'reset', 'insights', 'rewards', 'store'].includes(name)) return 'explore';
  if (name === 'achievements') return 'progress';
  return name;
}

function showView(name) {
  const target = $(`#view-${name}`);
  if (!target) return;
  const previousView = currentView;

  // Hidden timers were one of the most confusing V16 behaviours.
  // Leaving a timed ritual now pauses/stops it instead of rewarding in the background.
  if (previousView === 'focus' && name !== 'focus' && typeof pauseFocus === 'function') pauseFocus({ announce: true });
  if (previousView === 'reset' && name !== 'reset') {
    cancelBreathForNavigation({ announce: true });
    stopQuietLake();
  }

  currentView = name;
  $$('.view').forEach(v => v.classList.toggle('active', v === target));
  const desktopGroup = desktopNavigationGroupFor(name);
  const mobileGroup = mobileNavigationGroupFor(name);
  $$('.topbar .nav-link').forEach(btn => {
    const active = btn.dataset.view === desktopGroup || (name === 'rewards' && btn.dataset.view === 'rewards') || (name === 'store' && btn.dataset.view === 'rewards');
    btn.classList.toggle('active', active);
  });
  $$('.mobile-nav .nav-link').forEach(btn => {
    const active = btn.dataset.view === mobileGroup;
    btn.classList.toggle('active', active);
  });
  $('#topbar')?.classList.toggle('home-mode', name === 'home');
  document.body.dataset.view = name;
  if (typeof updateViewAccessibility === 'function') updateViewAccessibility(name);
  if (name === 'rewards' && typeof renderRewardCenter === 'function') renderRewardCenter({ forceLists: true });
  if (name === 'store' && typeof renderStore === 'function') renderStore();
  if (name === 'progress') { renderWeek(); renderChart(); renderGentleWeek(); }
  if (name === 'achievements') renderAchievements(achievementFilter);
  if (name === 'dashboard' && typeof renderSmartNextMove === 'function') renderSmartNextMove();
  applyMotionStagger(target);
  replayMotionEnter(target);
  window.scrollTo({ top: 0, behavior: state.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
}

$$('.nav-link').forEach(btn => btn.addEventListener('click', () => showView(btn.dataset.view)));
$$('.scroll-link').forEach(btn => btn.addEventListener('click', () => {
  showView('home');
  setTimeout(() => document.getElementById(btn.dataset.target)?.scrollIntoView({ behavior: state.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto', block: 'center' }), 80);
}));
