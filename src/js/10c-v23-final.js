// V23 Final Reliability — deterministic coaching, clearer recommendations and final guards.
const V23_VERSION = 'V25 Science & Guidance';

function v23PreferredAction(profile, today = todayStats()) {
  if (!profile || profile.selected === 'off') return '';
  if (profile.effective === 'momentum') return 'quick';
  if (profile.effective === 'focus') return 'focus';
  if (profile.effective === 'recovery') {
    if ((Number(today.resetSeconds) || 0) < 30) return 'reset';
    if ((Number(today.moodCheckins) || 0) < 1) return 'mood';
    return 'reset';
  }
  if (profile.effective === 'winddown') {
    if ((Number(today.moodCheckins) || 0) < 1) return 'mood';
    return 'reset';
  }
  return '';
}

v22ModeProfile = function(now = new Date()) {
  if (state.adaptiveEnabled === false) {
    return {
      selected: 'off', effective: 'balanced', label: 'Adaptive off',
      reason: 'Recommendations use unfinished progress and weekly goals only. Mode and energy are paused.'
    };
  }

  const selected = ['auto','momentum','focus','recovery','winddown'].includes(state.adaptiveMode) ? state.adaptiveMode : 'auto';
  const labels = { momentum:'Momentum', focus:'Deep Focus', recovery:'Recovery', winddown:'Wind-down' };
  if (selected !== 'auto') {
    const descriptions = {
      momentum: 'Manual mode stays on Quick Wins until you change it.',
      focus: 'Manual mode keeps Focus Sprint as the primary next move.',
      recovery: 'Manual mode prioritizes a Reset, then Mood, without changing missions.',
      winddown: 'Manual mode prioritizes Mood, then Reset, and avoids Focus pressure.'
    };
    return { selected, effective:selected, label:labels[selected], reason:descriptions[selected] };
  }

  const hour = now.getHours();
  const energy = ['low','normal','high'].includes(state.energy) ? state.energy : 'normal';
  let effective;
  if (hour >= 21 || hour < 6) effective = 'winddown';
  else if (energy === 'low') effective = 'recovery';
  else if (energy === 'high' && hour >= 7 && hour < 20) effective = 'focus';
  else if (hour >= 9 && hour < 17) effective = 'focus';
  else effective = 'momentum';

  return {
    selected:'auto', effective, label:`Auto → ${labels[effective]}`,
    reason:`Auto chose ${labels[effective]} from ${energy} energy and this time of day. Today’s missions never change.`
  };
};

getSmartNextMove = function(now = new Date()) {
  const defs = v22ActionDefs();
  const scores = Object.fromEntries(Object.keys(defs).map(key => [key, { key, score:40, reasons:[] }]));
  const daily = getDailyMissions(now);

  daily.forEach(m => {
    const key = m.field === 'wins' ? 'quick' : m.field === 'focusSessions' ? 'focus' : m.field === 'resetSeconds' ? 'reset' : m.field === 'moodCheckins' ? 'mood' : '';
    if (!key || missionProgress(m) >= m.target) return;
    scores[key].score += 22;
    scores[key].reasons.push(`Advances today’s ${m.name} mission.`);
    const step = m.field === 'resetSeconds' ? Math.max(1, Math.min(120, Number(state.breathDuration) || 30)) : 1;
    if (missionProgress(m) + step >= m.target) {
      scores[key].score += 11;
      scores[key].reasons.unshift('Can finish a Daily Mission now.');
    }
  });

  WEEKLY_MISSIONS.forEach(m => {
    const key = m.field === 'wins' ? 'quick' : m.field === 'focusSessions' ? 'focus' : m.field === 'resetSeconds' ? 'reset' : 'mood';
    if (weeklyProgress(m) < m.target) {
      scores[key].score += 6;
      scores[key].reasons.push(`Moves ${m.name} forward this week.`);
    }
  });

  const t = todayStats();
  const missing = { quick:t.wins<1, focus:t.focusSessions<1, reset:t.resetSeconds<30, mood:t.moodCheckins<1 };
  const missingKeys = Object.keys(missing).filter(k => missing[k]);
  missingKeys.forEach(k => {
    scores[k].score += 12;
    scores[k].reasons.push('Fills a missing Balanced Day category.');
  });
  if (missingKeys.length === 1) {
    scores[missingKeys[0]].score += 24;
    scores[missingKeys[0]].reasons.unshift('Completes your Balanced Day.');
  }

  const ws = weeklyStats();
  const goalMap = { quick:['wins',ws.wins], focus:['focus',ws.focusSessions], reset:['reset',Math.floor(ws.resetSeconds/60)], mood:['mood',ws.moodCheckins] };
  Object.entries(goalMap).forEach(([key,[goalKey,value]]) => {
    const target = Math.max(1, Number(state.goals?.[goalKey]) || 1);
    if (value < target) {
      const gap = 1 - Math.min(1, value / target);
      scores[key].score += Math.round(4 + gap * 8);
      scores[key].reasons.push(`Helps your weekly ${goalKey} goal.`);
    }
  });

  const profile = v22ModeProfile(now);
  const manual = profile.selected !== 'auto' && profile.selected !== 'off';
  const preferred = v23PreferredAction(profile, t);

  if (state.adaptiveEnabled !== false) {
    const autoBias = {
      momentum:{quick:23,focus:4,reset:2,mood:1},
      focus:{quick:3,focus:25,reset:0,mood:0},
      recovery:{quick:0,focus:-20,reset:26,mood:17},
      winddown:{quick:-4,focus:-30,reset:22,mood:27}
    }[profile.effective] || {quick:0,focus:0,reset:0,mood:0};
    const manualBias = {
      momentum:{quick:44,focus:0,reset:0,mood:0},
      focus:{quick:0,focus:48,reset:-4,mood:-4},
      recovery:{quick:-3,focus:-34,reset:44,mood:30},
      winddown:{quick:-8,focus:-42,reset:34,mood:46}
    }[profile.effective] || autoBias;
    const bias = manual ? manualBias : autoBias;
    Object.entries(bias).forEach(([key,value]) => { scores[key].score += value; });
    if (preferred && scores[preferred]) scores[preferred].reasons.unshift(`${profile.label} prioritizes this action.`);
  }

  // Avoid monotonous Auto suggestions, but never fight a manual mode the user explicitly chose.
  const recent = (state.activityHistory || []).slice(-3).reverse();
  recent.forEach((row,index) => {
    if (!scores[row.type]) return;
    if (manual && row.type === preferred) return;
    scores[row.type].score -= index === 0 ? 12 : 4;
  });

  if (t.moodCheckins >= 1 && profile.effective !== 'winddown' && !(manual && preferred === 'mood')) scores.mood.score -= 10;
  if (!state.activeDays.includes(localDateKey(now))) {
    scores.quick.score += 7;
    scores.quick.reasons.push('Starts today with the smallest clean step.');
  }

  // Manual means manual: the selected mode must not quietly lose to unrelated heuristics.
  if (manual && preferred && scores[preferred]) {
    const otherMax = Math.max(...Object.entries(scores).filter(([key]) => key !== preferred).map(([,row]) => row.score));
    if (scores[preferred].score <= otherMax) scores[preferred].score = otherMax + 12;
  }

  const ranked = Object.values(scores).sort((a,b) => b.score-a.score || a.key.localeCompare(b.key));
  const best = ranked[0];
  const second = ranked[1];
  const separation = Math.max(0, best.score - second.score);
  const priority = separation >= 18 ? 'HIGH' : separation >= 8 ? 'CLEAR' : 'EVEN';
  return {
    ...defs[best.key], key:best.key, score:best.score, fit:priority,
    priority, reason:best.reasons[0] || defs[best.key].reason, ranked, profile
  };
};

renderSmartNextMove = function() {
  const card = $('#smartNextAction');
  if (!card) return;
  const next = getSmartNextMove();
  card.dataset.action = next.key;
  card.dataset.priority = String(next.priority || 'EVEN').toLowerCase();
  $('#smartNextIcon').innerHTML = sparkUiIcon(next.icon);
  $('#smartNextTitle').textContent = next.title;
  $('#smartNextReason').textContent = next.reason;
  $('#smartNextScore').textContent = next.priority || 'EVEN';
  const scoreLabel = $('#smartNextScoreLabel');
  if (scoreLabel) scoreLabel.textContent = 'priority';
  card.setAttribute('aria-label', `${next.title}. ${next.reason}. ${next.priority || 'Even'} priority.`);
};

const v23BaseRenderIntelligence = v22RenderIntelligence;
v22RenderIntelligence = function() {
  v23BaseRenderIntelligence();
  const adaptiveOn = state.adaptiveEnabled !== false;
  $$('button[data-energy]').forEach(btn => {
    btn.disabled = !adaptiveOn;
    btn.setAttribute('aria-disabled', String(!adaptiveOn));
    btn.title = adaptiveOn ? 'Set your current energy level.' : 'Enable Adaptive Recommendations to use energy.';
  });
  $$('.energy-check').forEach(group => group.classList.toggle('is-disabled', !adaptiveOn));
  const dock = $('.adaptive-dock');
  if (dock) dock.classList.toggle('adaptive-disabled', !adaptiveOn);
};

const v23BaseProfileStats = v22ProfileStats;
v22ProfileStats = function() {
  const base = v23BaseProfileStats();
  const today = localDateOrdinal(new Date());
  const earliest = today - 27;
  const active28 = new Set((state.activeDays || [])
    .map(localDateOrdinal)
    .filter(day => Number.isFinite(day) && day >= earliest && day <= today)).size;
  const adherence = Math.min(100, Math.round(active28 / 28 * 100));
  return { ...base, active28, adherence, difficulty: adherence >= 70 && base.total >= 24 ? 'Strong' : adherence < 25 && base.total < 8 ? 'Starting' : 'Building' };
};

// Surface the immediate fallback copy in diagnostics instead of silently hiding it.
const v23BaseDiagnostics = v22RunDiagnostics;
v22RunDiagnostics = async function(options = {}) {
  const result = await v23BaseDiagnostics({ ...options, announce:false });
  const previousOk = (() => {
    try { return Boolean(validatePrimaryEnvelopeRaw(localStorage.getItem(PREVIOUS_STORAGE_KEY))); } catch { return false; }
  })();
  const grid = $('#systemDiagnosticsGrid');
  if (grid) {
    const row = document.createElement('div');
    row.className = `diagnostic-row ${previousOk ? 'ok' : 'warn'}`;
    row.innerHTML = `<span role="img" aria-label="${previousOk?'Passed':'Needs attention'}">${sparkUiIcon(previousOk?'check':'alert')}</span><div><b>Previous save fallback</b><small>${previousOk ? 'Verified fallback copy ready' : 'Created after the next verified save'}</small></div>`;
    grid.append(row);
  }
  if (options.announce !== false) toast(result.score === 100 ? 'Full diagnostics passed.' : `Diagnostics completed at ${result.score}%.`);
  return { ...result, previousPrimary: previousOk };
};

// Refresh the final V23 coaching state after all overrides are installed.
v22EnsureState(state);
renderSmartNextMove();
