// V26 Premium Plus — sound/haptics, adaptive home, completion summaries,
// progress storytelling, personal environments, focus ambient modes,
// and a weekly review layer.

const V26_DEFAULTS = {
  haptics: false,
  environment: 'midnight-glass',
  focusAmbient: 'glow',
  soundDesign: false,
  weeklyReviewSeen: {},
  weeklyReviewPlans: {},
  weeklyReviewAutoprompted: {}
};

function v26EnsureStateShape({ persist = false } = {}) {
  let changed = false;
  Object.entries(V26_DEFAULTS).forEach(([key, value]) => {
    if (state[key] == null || typeof state[key] !== typeof value || Array.isArray(value) !== Array.isArray(state[key])) {
      state[key] = typeof value === 'object' && value ? JSON.parse(JSON.stringify(value)) : value;
      changed = true;
    }
  });
  if (!['deep-space','midnight-glass','arctic','sunset','pure-black'].includes(state.environment)) {
    state.environment = 'midnight-glass'; changed = true;
  }
  if (!['glow','rain','brown','minimal'].includes(state.focusAmbient)) {
    state.focusAmbient = 'glow'; changed = true;
  }
  if (changed && persist) save({ reason: 'v26-migrate', skipSnapshot: true });
  return changed;
}

v26EnsureStateShape({ persist: true });

const v26Escape = v25EscapeHtml || (v => String(v || '').replace(/[&<>'"]/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;', "'":'&#39;','"':'&quot;' }[ch])));

const v26BaseHaptic = haptic;
haptic = function(pattern = 8) {
  if (state?.haptics === false) return;
  return v26BaseHaptic(pattern);
};

function v26Tone(freq = 440, volume = .013, duration = .06, type = 'sine') {
  if (!state.sound || state.soundDesign === false) return;
  const ctx = getAudioContext?.();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration + .01);
}

function v26ClickTone(kind = 'soft') {
  if (!state.sound || state.soundDesign === false) return;
  if (kind === 'nav') {
    v26Tone(620, .012, .05, 'triangle');
  } else if (kind === 'primary') {
    v26Tone(540, .014, .05, 'sine');
    setTimeout(() => v26Tone(760, .008, .04, 'sine'), 35);
  } else {
    v26Tone(460, .009, .045, 'sine');
  }
}

function v26SuccessChime(kind = 'action') {
  if (!state.sound || state.soundDesign === false) return;
  const map = kind === 'focus'
    ? [392, 523, 659]
    : kind === 'reset'
      ? [330, 440, 587]
      : kind === 'mood'
        ? [349, 440, 554]
        : [523, 659, 880];
  map.forEach((f, i) => setTimeout(() => v26Tone(f, .022 - i * .003, .11, i === 0 ? 'triangle' : 'sine'), i * 80));
}

document.addEventListener('click', event => {
  const btn = event.target.closest('button, .nav-link');
  if (!btn) return;
  if (btn.dataset.close || btn.id === 'startFocus' || btn.id === 'startBreathing') return;
  if (btn.matches('.primary, .play-btn, .settings-action, .theme-swatch, [data-v26-environment], [data-v26-ambient]')) v26ClickTone('primary');
  else if (btn.matches('.nav-link, .mobile-nav button, .desktop-nav button')) v26ClickTone('nav');
  else v26ClickTone('soft');
}, { passive: true, capture: true });

function v26InjectUI() {
  if (!$('#v26AdaptiveHomeCard')) {
    $('.hero-actions')?.insertAdjacentHTML('afterend', `
      <article id="v26AdaptiveHomeCard" class="v26-adaptive-home-card glass-card">
        <div class="v26-adaptive-home-top"><span class="eyebrow"><i></i> BEST RIGHT NOW</span><span id="v26AdaptiveModePill" class="v26-mode-pill">Auto</span></div>
        <div class="v26-adaptive-home-main">
          <div><h3 id="v26AdaptiveActionTitle">One clean next move</h3><p id="v26AdaptiveActionReason">SPARK will adapt this suggestion through the day.</p></div>
          <button id="v26AdaptiveActionButton" class="primary compact" type="button">Start</button>
        </div>
      </article>
    `);
    $('#v26AdaptiveActionButton')?.addEventListener('click', () => activateSmartNextMove?.());
  }

  const settingsCard = $('.settings-card');
  if (settingsCard && !$('#v26EnvironmentChooser')) {
    const themeRow = $('.theme-row', settingsCard);
    themeRow?.insertAdjacentHTML('afterend', `
      <div id="v26EnvironmentChooser" class="v26-environment-block">
        <div class="v26-section-label">Environment</div>
        <div class="v26-environment-grid" role="group" aria-label="Environment">
          <button type="button" class="v26-environment-chip" data-v26-environment="deep-space"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-spark"></use></svg></span><b>Deep Space</b><small>Cosmic blue glow</small></button>
          <button type="button" class="v26-environment-chip" data-v26-environment="midnight-glass"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-moon"></use></svg></span><b>Midnight Glass</b><small>Deep green</small></button>
          <button type="button" class="v26-environment-chip" data-v26-environment="arctic"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-snow"></use></svg></span><b>Arctic</b><small>Cool blue</small></button>
          <button type="button" class="v26-environment-chip" data-v26-environment="sunset"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-sun"></use></svg></span><b>Sunset</b><small>Warm coral haze</small></button>
          <button type="button" class="v26-environment-chip" data-v26-environment="pure-black"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-moon"></use></svg></span><b>Pure Black</b><small>Minimal contrast mode</small></button>
        </div>
      </div>
    `);
    const soundRow = $('#settingSound')?.closest('.setting-row');
    soundRow?.insertAdjacentHTML('afterend', `
      <div class="setting-row v26-setting-row"><div><b>Haptic Feedback</b><small>Light vibration on progress and completion</small></div><label class="switch"><input id="settingHaptics" type="checkbox" checked aria-label="Haptic feedback"><span></span></label></div>
      <div class="setting-row v26-setting-row"><div><b>Interface sounds</b><small>Play a tone when you press a button</small></div><label class="switch"><input id="settingSoundDesign" type="checkbox" checked aria-label="Interface micro sounds"><span></span></label></div>
    `);
  }

  if (!$('#v26StoryPanel')) {
    const host = $('.progress-lower-grid');
    host?.insertAdjacentHTML('afterend', `
      <article id="v26StoryPanel" class="panel v26-story-panel" aria-labelledby="v26StoryTitle">
        <div class="section-title"><div><span class="eyebrow">REFLECTION</span><h3 id="v26StoryTitle">Your weekly story</h3></div></div>
        <div id="v26StoryCards" class="v26-story-cards"></div>
      </article>
    `);
    $('#v26OpenWeeklyReview')?.addEventListener('click', () => v26OpenWeeklyReview(false));
    $('.progress-top-actions')?.insertAdjacentHTML('afterbegin', `<button class="progress-achievements" id="v26OpenWeeklyReviewTop" type="button">Weekly Review <span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-right"></use></svg></span></button>`);
    $('#v26OpenWeeklyReviewTop')?.addEventListener('click', () => v26OpenWeeklyReview(false));
  }

  if (!$('#v26CompletionCard')) {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="v26CompletionCard" class="v26-completion-card" aria-live="polite" aria-hidden="true">
        <div class="v26-completion-sheen"></div>
        <span id="v26CompletionKicker" class="v26-completion-kicker">SESSION COMPLETE</span>
        <h3 id="v26CompletionTitle">25 min focused</h3>
        <p id="v26CompletionMeta">+30 XP · +65 coins</p>
        <div class="v26-completion-stats">
          <span id="v26CompletionStreak"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-flame"></use></svg> Streak alive</span>
          <span id="v26CompletionMomentum"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-bolt"></use></svg> Momentum 72%</span>
        </div>
      </div>
    `);
  }

  if (!$('#v26WeeklyReviewDialog')) {
    document.body.insertAdjacentHTML('beforeend', `
      <dialog id="v26WeeklyReviewDialog" class="modal-card info-dialog v26-weekly-dialog" aria-labelledby="v26WeeklyReviewTitle">
        <button class="modal-close" data-close="v26WeeklyReviewDialog" aria-label="Close Weekly Review"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-close"></use></svg></button>
        <div class="info-dialog-head"><span class="eyebrow">WEEKLY SPARK REVIEW</span><h2 id="v26WeeklyReviewTitle">Your week in momentum</h2><p id="v26WeeklyReviewSubtitle">A short review of what worked and what to improve next.</p></div>
        <div class="v26-weekly-overview">
          <div><small>Momentum</small><b id="v26WeeklyMomentumScore">0%</b></div>
          <div><small>Strongest</small><b id="v26WeeklyStrongest">—</b></div>
          <div><small>Next focus</small><b id="v26WeeklyNextFocus">—</b></div>
        </div>
        <div id="v26WeeklyHighlights" class="v26-weekly-highlights"></div>
        <label class="v26-weekly-plan"><span>One thing to emphasize next week</span><textarea id="v26WeeklyPlanInput" maxlength="140" placeholder="Example: Protect 25 minutes of focus before noon."></textarea></label>
        <div class="v26-weekly-actions"><button id="v26SaveWeeklyPlan" class="primary" type="button">Save review</button><button id="v26CloseWeeklyReview" class="ghost" type="button">Close</button></div>
      </dialog>
    `);
    $('#v26SaveWeeklyPlan')?.addEventListener('click', v26SaveWeeklyReview);
    $('#v26CloseWeeklyReview')?.addEventListener('click', () => $('#v26WeeklyReviewDialog')?.close());
    $('#v26WeeklyReviewDialog .modal-close')?.addEventListener('click', () => $('#v26WeeklyReviewDialog')?.close());
  }

  if (!$('#v26AmbientPanel')) {
    $('.focus-actions')?.insertAdjacentHTML('afterend', `
      <div id="v26AmbientPanel" class="v26-ambient-panel" role="group" aria-label="Focus ambient mode">
        <span>Ambient mode</span>
        <div class="v26-ambient-options">
          <button type="button" data-v26-ambient="glow">Glow</button>
          <button type="button" data-v26-ambient="rain">Rain</button>
          <button type="button" data-v26-ambient="brown">Brown noise</button>
          <button type="button" data-v26-ambient="minimal">Minimal</button>
        </div>
      </div>
    `);
  }

  $$('#v26EnvironmentChooser [data-v26-environment]').forEach(btn => {
    if (btn.dataset.v26Bound === 'true') return;
    btn.dataset.v26Bound = 'true';
    btn.addEventListener('click', () => {
      const value = btn.dataset.v26Environment;
      const tx = commitStateMutation('v26-environment', () => { state.environment = value; });
      if (tx?.ok === false) return toast('Could not save that environment.');
      v26ApplyEnvironment();
      v26RenderEnvironmentUI();
      toast(`${btn.querySelector('b')?.textContent || 'Environment'} applied`);
    });
  });

  $$('#v26AmbientPanel [data-v26-ambient]').forEach(btn => {
    if (btn.dataset.v26Bound === 'true') return;
    btn.dataset.v26Bound = 'true';
    btn.addEventListener('click', () => {
      const value = btn.dataset.v26Ambient;
      const tx = commitStateMutation('v26-focus-ambient', () => { state.focusAmbient = value; });
      if (tx?.ok === false) return toast('Could not save that focus ambient mode.');
      v26RenderAmbientUI();
      if (focusTimerId) { stopFocusAudio(); startFocusAudio(); }
      toast(`${btn.textContent.trim()} ambient mode selected`);
    });
  });

  const hapticsToggle = $('#settingHaptics');
  if (hapticsToggle && hapticsToggle.dataset.v26Bound !== 'true') {
    hapticsToggle.dataset.v26Bound = 'true';
    hapticsToggle.addEventListener('change', event => {
      const next = Boolean(event.target.checked);
      const tx = commitStateMutation('v26-haptics', () => { state.haptics = next; });
      if (tx?.ok === false) return render();
      render();
      if (next) v26BaseHaptic(8);
    });
  }
  const soundDesignToggle = $('#settingSoundDesign');
  if (soundDesignToggle && soundDesignToggle.dataset.v26Bound !== 'true') {
    soundDesignToggle.dataset.v26Bound = 'true';
    soundDesignToggle.addEventListener('change', event => {
      const next = Boolean(event.target.checked);
      const tx = commitStateMutation('v26-sound-design', () => { state.soundDesign = next; });
      if (tx?.ok === false) return render();
      render();
      if (next) v26ClickTone('primary');
    });
  }
}

function v26ApplyEnvironment() {
  document.body.dataset.environment = state.environment || 'midnight-glass';
}

function v26RenderEnvironmentUI() {
  $$('#v26EnvironmentChooser [data-v26-environment]').forEach(btn => {
    const active = btn.dataset.v26Environment === state.environment;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  if ($('#settingHaptics')) $('#settingHaptics').checked = state.haptics !== false;
  if ($('#settingSoundDesign')) $('#settingSoundDesign').checked = state.soundDesign !== false;
}

function v26RenderAmbientUI() {
  const view = $('#view-focus');
  if (view) view.dataset.v26Ambient = state.focusAmbient || 'glow';
  $$('#v26AmbientPanel [data-v26-ambient]').forEach(btn => {
    const active = btn.dataset.v26Ambient === state.focusAmbient;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function v26AdaptiveHomeContent() {
  const next = getSmartNextMove?.() || { key: 'quick', title: 'Do a Quick Win', reason: 'Start with one small action.', profile: { label: 'Momentum', effective: 'momentum' } };
  const profile = next.profile || v22ModeProfile?.() || { label:'Momentum', effective:'momentum' };
  const variants = {
    focus: {
      hero: 'Protect one focused block.',
      body: 'Your best progress often comes from one clean sprint with fewer tabs, fewer decisions and a clear next step.'
    },
    recovery: {
      hero: 'Stabilize your state first.',
      body: 'When energy is low, the smartest move is often a reset or a tiny action — not forcing deep work.'
    },
    winddown: {
      hero: 'Close the day calmly.',
      body: 'Use SPARK to lower the noise, reflect briefly and end the day with a cleaner nervous system.'
    },
    momentum: {
      hero: 'Build momentum with one clean move.',
      body: 'A tiny action done now beats a perfect plan later. Let the day open with visible progress.'
    }
  };
  return { next, profile, variant: variants[profile.effective] || variants.momentum };
}

function v26RenderAdaptiveHome() {
  const hero = $('#view-home .hero-content');
  if (!hero) return;
  const { next, profile, variant } = v26AdaptiveHomeContent();
  const h1 = $('h1', hero);
  const p = $('p', hero);
  if (h1) h1.innerHTML = `${variant.hero}<br><span>${next.title.replace(/^Start\s/i, '')}</span>`;
  if (p) p.innerHTML = `${variant.body}<br><span class="v26-home-sub">Recommended now: <b>${next.title}</b>.</span>`;
  if ($('#v26AdaptiveActionTitle')) $('#v26AdaptiveActionTitle').textContent = next.title;
  if ($('#v26AdaptiveActionReason')) $('#v26AdaptiveActionReason').textContent = next.reason;
  if ($('#v26AdaptiveModePill')) $('#v26AdaptiveModePill').textContent = profile.label;
  if ($('#homeAbout')) $('#homeAbout').textContent = `Current mode: ${profile.label}. ${next.reason}`;
}

function v26HistoryForLastDays(days = 7, offsetDays = 0) {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  end.setDate(end.getDate() - offsetDays);
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  start.setHours(0, 0, 0, 0);
  return (state.activityHistory || []).filter(row => row.at >= start.getTime() && row.at <= end.getTime());
}

function v26ProgressStoryData() {
  const thisWeek = v25WeeklyMomentum?.() || { score: 0, dimensions: { wins:0, focus:0, reset:0, mood:0 } };
  const prevWeekDate = new Date(); prevWeekDate.setDate(prevWeekDate.getDate() - 7);
  const prevWeek = v25WeeklyMomentum?.(prevWeekDate) || { score: 0, dimensions: { wins:0, focus:0, reset:0, mood:0 } };
  const thisHistory = v26HistoryForLastDays(7, 0);
  const prevHistory = v26HistoryForLastDays(7, 7);
  const focusMins = thisHistory.filter(row => row.type === 'focus').reduce((sum, row) => sum + Math.max(0, Number(row.duration) || 0), 0);
  const prevFocusMins = prevHistory.filter(row => row.type === 'focus').reduce((sum, row) => sum + Math.max(0, Number(row.duration) || 0), 0);
  const buckets = { morning:0, day:0, evening:0, night:0 };
  thisHistory.forEach(row => { if (buckets[row.timeBucket] != null) buckets[row.timeBucket] += 1; });
  const bestBucket = Object.entries(buckets).sort((a,b)=>b[1]-a[1])[0] || ['day',0];
  const positiveRates = {};
  thisHistory.forEach(row => {
    if (!positiveRates[row.type]) positiveRates[row.type] = { good:0, total:0 };
    if (row.feedback != null) {
      positiveRates[row.type].total += 1;
      if (row.feedback > 0) positiveRates[row.type].good += 1;
    }
  });
  const bestRated = Object.entries(positiveRates)
    .filter(([,v]) => v.total)
    .map(([key,v]) => [key, Math.round(v.good / v.total * 100)])
    .sort((a,b)=>b[1]-a[1])[0] || null;
  const labels = { wins: 'Quick Wins', focus: 'Focus', reset: 'Reset', mood: 'Mood' };
  const dimensionMap = { wins:'Quick Wins', focus:'Focus', reset:'Reset', mood:'Mood' };
  const strongest = Object.entries(thisWeek.dimensions || {}).sort((a,b)=>b[1]-a[1])[0] || ['focus',0];
  const gap = Object.entries(thisWeek.dimensions || {}).sort((a,b)=>a[1]-b[1])[0] || ['reset',0];
  if (!thisHistory.length && !prevHistory.length && !thisWeek.score && !prevWeek.score) {
    return {
      headline: 'Your story starts when you choose.',
      cards: [
        { icon: '◷', title: 'Your own pace', body: 'There is no activity recorded in the last 14 days.' },
        { icon: '✦', title: 'A gentle beginning', body: 'Choose a practice whenever it feels right.' }
      ],
      strongest: 'No activity yet',
      nextFocus: 'Choose what feels useful',
      score: thisWeek.score
    };
  }
  return {
    headline: thisWeek.score === prevWeek.score ? 'Your momentum score is unchanged from last week.' : thisWeek.score > prevWeek.score ? `Momentum is up ${thisWeek.score - prevWeek.score} points vs last week.` : `Momentum is down ${prevWeek.score - thisWeek.score} points vs last week.`,
    cards: [
      {
        icon: '◎',
        title: 'Focus trend',
        body: focusMins === prevFocusMins ? 'Your recorded focus time is unchanged from last week.' : focusMins > prevFocusMins
          ? `You focused ${focusMins - prevFocusMins} minutes more than last week.`
          : `You focused ${prevFocusMins - focusMins} minutes less than last week.`
      },
      {
        icon: '◷',
        title: 'Best time window',
        body: bestBucket[1] ? `Your strongest window was ${bestBucket[0]} with ${bestBucket[1]} action${bestBucket[1] === 1 ? '' : 's'}.` : 'Complete a few actions and SPARK will show your strongest time window.'
      },
      {
        icon: '✦',
        title: 'What is working',
        body: bestRated ? `${labels[bestRated[0]] || bestRated[0]} got the best feedback at ${bestRated[1]}% positive.` : strongest[1] > 0 ? `${dimensionMap[strongest[0]]} is your strongest category this week.` : 'No activity has been recorded this week.'
      },
      {
        icon: '→',
        title: 'Best next lever',
        body: `${dimensionMap[gap[0]]} is your biggest gap at ${Math.round((gap[1] || 0) * 100)}% of goal.`
      }
    ],
    strongest: dimensionMap[strongest[0]],
    nextFocus: dimensionMap[gap[0]],
    score: thisWeek.score
  };
}

function v26RenderStoryPanel() {
  const panel = $('#v26StoryPanel');
  const list = $('#v26StoryCards');
  if (!panel || !list) return;
  const story = v26ProgressStoryData();
  panel.hidden = story.strongest === 'No activity yet' || state.gentleMode === true;
  $('#v26StoryTitle').textContent = story.headline;
  list.innerHTML = story.cards.map(card => `
    <article class="v26-story-card glass-card">
      <span>${sparkUiIcon(card.icon)}</span>
      <div><b>${v26Escape(card.title)}</b><p>${v26Escape(card.body)}</p></div>
    </article>
  `).join('');
}

function v26BuildWeeklyReview() {
  if (state.gentleMode === true) {
    const stats = weeklyStats();
    const recorded = [];
    if (stats.wins > 0) recorded.push(`${stats.wins} small action${stats.wins===1?'':'s'} recorded.`);
    if (stats.focusSessions > 0) recorded.push(`${stats.focusSessions} focus session${stats.focusSessions===1?'':'s'} recorded.`);
    if (stats.resetSeconds > 0) recorded.push(stats.resetSeconds < 60 ? `${stats.resetSeconds} seconds of breathing reset recorded.` : `${Math.floor(stats.resetSeconds/60)} minute${Math.floor(stats.resetSeconds/60)===1?'':'s'} of breathing reset recorded.`);
    if (stats.moodCheckins > 0) recorded.push(`${stats.moodCheckins} mood check-in${stats.moodCheckins===1?'':'s'} recorded.`);
    return {
      score:null, strongest:null, weakest:null,
      highlights: [...(recorded.length ? recorded : ['No detailed activity or check-ins recorded for this week.']), 'What would you like to make room for next week?'],
      suggestedPlan:''
    };
  }
  const story = v26ProgressStoryData();
  const thisWeek = v25WeeklyMomentum?.() || { score: 0, dimensions: { wins:0, focus:0, reset:0, mood:0 }, stats:{} };
  const dims = thisWeek.dimensions || {};
  const strongest = Object.entries(dims).sort((a,b)=>b[1]-a[1])[0] || ['focus', 0];
  const weakest = Object.entries(dims).sort((a,b)=>a[1]-b[1])[0] || ['reset', 0];
  const nameMap = { wins: 'Quick Wins', focus: 'Focus', reset: 'Reset', mood: 'Mood' };
  if (!Object.values(dims).some(value => value > 0)) {
    return {
      score: thisWeek.score,
      strongest: 'No activity yet',
      weakest: 'Your choice',
      highlights: ['No activity recorded for this week.', 'Choose a practice whenever it feels helpful.'],
      suggestedPlan: ''
    };
  }
  return {
    score: thisWeek.score,
    strongest: nameMap[strongest[0]],
    weakest: nameMap[weakest[0]],
    highlights: [
      `This week you reached <b>${thisWeek.score}%</b> of your combined momentum target.`,
      `${nameMap[strongest[0]]} was strongest at <b>${Math.round((strongest[1] || 0) * 100)}%</b> of goal.`,
      `${nameMap[weakest[0]]} has the biggest upside at <b>${Math.round((weakest[1] || 0) * 100)}%</b> of goal.`,
      story.cards[0]?.body || 'Protect one small improvement next week.'
    ],
    suggestedPlan: weakest[0] === 'focus'
      ? 'Protect one 25-minute focus block before noon.'
      : weakest[0] === 'reset'
        ? 'Use one 2-minute reset before your hardest task.'
        : weakest[0] === 'mood'
          ? 'Do a short mood check before the evening.'
          : 'Use one Quick Win early in the day to start momentum.'
  };
}

function v26OpenWeeklyReview(auto = false) {
  const dialog = $('#v26WeeklyReviewDialog');
  if (!dialog) return;
  const review = v26BuildWeeklyReview();
  const gentle = state.gentleMode === true;
  const overview = dialog.querySelector('.v26-weekly-overview');
  if (overview) overview.hidden = gentle || review.strongest === 'No activity yet';
  $('#v26WeeklyReviewTitle').textContent = gentle ? 'A moment to reflect' : 'Your week in momentum';
  $('#v26WeeklyMomentumScore').textContent = review.score === null || review.strongest === 'No activity yet' ? 'Not scored' : `${review.score}%`;
  $('#v26WeeklyStrongest').textContent = review.strongest || '';
  $('#v26WeeklyNextFocus').textContent = review.weakest || '';
  $('#v26WeeklyReviewSubtitle').textContent = gentle ? 'Notice what you recorded, without a score or a ranking.' : auto ? 'SPARK prepared your weekly check-in automatically.' : 'A short review of what worked and what to improve next.';
  $('#v26WeeklyPlanInput').placeholder = gentle ? 'Optional: a moment you would like to make room for.' : 'Example: Protect 25 minutes of focus before noon.';
  $('#v26WeeklyHighlights').innerHTML = review.highlights.map(text => `<article class="v26-weekly-highlight">${text}</article>`).join('');
  const key = weekKey();
  $('#v26WeeklyPlanInput').value = state.weeklyReviewPlans?.[key] || review.suggestedPlan;
  if (!dialog.open) dialog.showModal();
}

function v26SaveWeeklyReview() {
  const key = weekKey();
  const plan = String($('#v26WeeklyPlanInput')?.value || '').trim().slice(0, 140);
  const tx = commitStateMutation('v26-weekly-review', () => {
    state.weeklyReviewSeen[key] = Date.now();
    state.weeklyReviewPlans[key] = plan;
  });
  if (tx?.ok === false) return toast('Could not save your weekly review.');
  $('#v26WeeklyReviewDialog')?.close();
  render();
  toast('Weekly Review saved');
}

function v26MaybePromptWeeklyReview(viewName = currentView) {
  const key = weekKey();
  if (!['dashboard', 'progress'].includes(viewName)) return;
  if ((state.activityHistory || []).length < 4) return;
  if (state.weeklyReviewSeen?.[key] || state.weeklyReviewAutoprompted?.[key]) return;
  state.weeklyReviewAutoprompted[key] = Date.now();
  save({ reason: 'v26-review-prompt', skipSnapshot: true, skipPrevious: true });
  setTimeout(() => v26OpenWeeklyReview(true), 260);
}

function v26ShowCompletionCard(payload = {}) {
  const node = $('#v26CompletionCard');
  if (!node) return;
  const type = payload.type || 'action';
  const labels = { quick: 'QUICK WIN COMPLETE', focus: 'FOCUS COMPLETE', reset: 'RESET COMPLETE', mood: 'CHECK-IN SAVED' };
  const titles = {
    quick: payload.label || 'Quick Win done',
    focus: payload.duration ? `${payload.duration} min focused` : (payload.label || 'Focus complete'),
    reset: payload.duration ? (payload.duration < 60 ? `${payload.duration}s reset complete` : `${Math.round(payload.duration / 60)} min reset complete`) : (payload.label || 'Reset complete'),
    mood: 'Mood check-in saved'
  };
  $('#v26CompletionKicker').textContent = labels[type] || 'ACTION COMPLETE';
  $('#v26CompletionTitle').textContent = titles[type] || payload.label || 'Action complete';
  $('#v26CompletionMeta').textContent = `+${payload.xp || 0} XP · +${payload.coins || 0} coins`;
  $('#v26CompletionStreak').innerHTML = sparkUiIcon('flame'); $('#v26CompletionStreak').append(document.createTextNode(` ${streak() >= 2 ? `${streak()} day streak` : 'Streak alive'}`));
  $('#v26CompletionMomentum').innerHTML = sparkUiIcon('bolt'); $('#v26CompletionMomentum').append(document.createTextNode(` Momentum ${v25WeeklyMomentum?.().score || 0}%`));
  const start = () => {
    node.classList.remove('show');
    node.setAttribute('aria-hidden', 'false');
    void node.offsetWidth;
    node.classList.add('show');
  };
  const finish = () => {
    node.classList.remove('show');
    node.setAttribute('aria-hidden', 'true');
  };
  enqueueRewardOverlay?.(start, 1850, finish);
  v26SuccessChime(type);
}

const v26BaseCommitMeaningfulAction = commitMeaningfulActionV22;
commitMeaningfulActionV22 = function(options = {}) {
  const result = v26BaseCommitMeaningfulAction(options);
  if (!state.gentleMode && result?.ok !== false) {
    const last = state.activityHistory?.[state.activityHistory.length - 1];
    setTimeout(() => v26ShowCompletionCard({
      type: options.type,
      label: options.label,
      xp: options.xp,
      coins: options.coins,
      duration: last?.duration || options?.meta?.duration || 0
    }), 90);
  }
  return result;
};

const v26BaseSetFocusRunningUI = setFocusRunningUI;
setFocusRunningUI = function(running, statusText = '') {
  v26BaseSetFocusRunningUI(running, statusText);
  $('#view-focus')?.classList.toggle('v26-minimal-active', Boolean(running && state.focusAmbient === 'minimal'));
};

const v26BaseStartFocusAudio = startFocusAudio;
startFocusAudio = function() {
  if (['rain', 'brown'].includes(state.focusAmbient)) {
    stopFocusAudio();
    const ctx = getAudioContext?.();
    if (!ctx || !focusTimerId) return;
    const master = ctx.createGain();
    master.gain.value = state.focusAmbient === 'rain' ? .045 : .035;
    master.connect(ctx.destination);
    focusAudioNodes.push(master);
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      if (state.focusAmbient === 'brown') {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      } else {
        data[i] = white * 0.45 + Math.sin(i / 130) * 0.02;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = state.focusAmbient === 'brown' ? 'lowpass' : 'bandpass';
    filter.frequency.value = state.focusAmbient === 'brown' ? 260 : 1200;
    filter.Q.value = state.focusAmbient === 'brown' ? 0.6 : 0.25;
    const gain = ctx.createGain();
    gain.gain.value = state.focusAmbient === 'brown' ? 0.12 : 0.09;
    src.connect(filter).connect(gain).connect(master);
    src.start();
    focusAudioNodes.push(src, filter, gain);
    return;
  }
  return v26BaseStartFocusAudio();
};

const v26BaseRender = render;
render = function() {
  v26EnsureStateShape();
  v26BaseRender();
  v26InjectUI();
  v26ApplyEnvironment();
  v26RenderEnvironmentUI();
  v26RenderAmbientUI();
  v26RenderAdaptiveHome();
  v26RenderStoryPanel();
};

const v26BaseShowView = showView;
showView = function(name) {
  v26BaseShowView(name);
  if (name === 'home') v26RenderAdaptiveHome();
  if (name === 'progress') v26RenderStoryPanel();
  v26MaybePromptWeeklyReview(name);
};

v26InjectUI();
v26ApplyEnvironment();
v26RenderEnvironmentUI();
v26RenderAmbientUI();
v26RenderAdaptiveHome();
v26RenderStoryPanel();
