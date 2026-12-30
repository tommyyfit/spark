// V16 Smart Engine: deterministic recommendations, self-healing state, rollover and cross-tab convergence.
const SMART_META_KEY = 'spark-v25-smart-meta';
const LEGACY_SMART_META_KEYS = ['spark-v24-smart-meta','spark-v23-smart-meta','spark-v22-smart-meta','spark-v21-smart-meta','spark-v20-smart-meta','spark-v19-smart-meta','spark-v18-smart-meta','spark-v17-smart-meta','spark-v16-smart-meta'];
const SMART_ROLLOVER_MS = 30_000;
const VALID_STATE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let smartMeta = loadSmartMeta();
let smartIntegritySnapshot = { checkedAt: Date.now(), repairs: 0, details: [] };
let smartDateKey = localDateKey();
let smartWeekKey = typeof weekKey === 'function' ? weekKey() : '';
let smartRolloverTimer = null;

function smartMetaDefaults() {
  return {
    schemaVersion: 1,
    lastActionType: '',
    lastActionAt: 0,
    actionCounts: { quick: 0, focus: 0, reset: 0, mood: 0 },
    lastIntegrityRepairs: 0,
    lastIntegrityAt: 0
  };
}

function loadSmartMeta() {
  const fallback = smartMetaDefaults();
  try {
    let raw = localStorage.getItem(SMART_META_KEY);
    if (!raw) {
      for (const legacyKey of LEGACY_SMART_META_KEYS) {
        raw = localStorage.getItem(legacyKey);
        if (raw) break;
      }
    }
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      actionCounts: { ...fallback.actionCounts, ...(parsed?.actionCounts || {}) }
    };
  } catch {
    return fallback;
  }
}

function saveSmartMeta() {
  try { localStorage.setItem(SMART_META_KEY, JSON.stringify(smartMeta)); } catch { /* in-memory fallback */ }
}

function resetSmartMeta() {
  smartMeta = smartMetaDefaults();
  saveSmartMeta();
  renderSmartNextMove();
}

function noteSmartAction(actionType) {
  const key = ['quick', 'focus', 'reset', 'mood'].includes(actionType) ? actionType : '';
  if (!key) return;
  smartMeta.lastActionType = key;
  smartMeta.lastActionAt = Date.now();
  smartMeta.actionCounts[key] = Math.max(0, Number(smartMeta.actionCounts[key]) || 0) + 1;
  saveSmartMeta();
  renderSmartNextMove();
}

function isValidLocalDateKey(value) {
  if (typeof value !== 'string' || !VALID_STATE_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function repairNumber(value, max = 1_000_000_000) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(max, Math.max(0, Math.round(num)));
}

function smartRepairState(candidate = state, { silent = false } = {}) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return { repairs: 0, details: [] };
  let repairs = 0;
  const details = [];
  const fix = (label, apply) => { repairs += 1; details.push(label); apply(); };
  const setIfChanged = (obj, key, next, label) => {
    const prev = obj[key];
    const same = Array.isArray(next)
      ? Array.isArray(prev) && JSON.stringify(prev) === JSON.stringify(next)
      : (typeof next === 'object' && next !== null)
        ? prev && typeof prev === 'object' && JSON.stringify(prev) === JSON.stringify(next)
        : Object.is(prev, next);
    if (!same) fix(label, () => { obj[key] = next; });
  };

  ['xp','wins','focusMinutes','focusSessions','moodCheckins','resetSeconds','coins'].forEach(key => {
    const next = repairNumber(candidate[key]);
    if (candidate[key] !== next) fix(`normalized ${key}`, () => { candidate[key] = next; });
  });

  ['sound','quotes','notifications','celebrate','motion'].forEach(key => {
    const next = candidate[key] !== false;
    if (candidate[key] !== next) fix(`normalized ${key}`, () => { candidate[key] = next; });
  });

  const themes = ['aurora','sunset','forest','ocean'];
  if (!themes.includes(candidate.theme)) fix('restored valid theme', () => { candidate.theme = 'aurora'; });
  if (!['Music','Ambient','Forest'].includes(candidate.focusSoundscape)) fix('restored focus soundscape', () => { candidate.focusSoundscape = 'Music'; });
  if (![30,60,120,300].includes(Number(candidate.breathDuration))) fix('restored breathing duration', () => { candidate.breathDuration = 30; });
  else candidate.breathDuration = Number(candidate.breathDuration);

  const activeDays = Array.isArray(candidate.activeDays)
    ? [...new Set(candidate.activeDays.filter(isValidLocalDateKey))].sort().slice(-730)
    : [];
  setIfChanged(candidate, 'activeDays', activeDays, 'repaired active-day history');

  const normalizedDailyXp = {};
  if (candidate.dailyXp && typeof candidate.dailyXp === 'object' && !Array.isArray(candidate.dailyXp)) {
    Object.entries(candidate.dailyXp).forEach(([key, value]) => {
      if (!isValidLocalDateKey(key)) return;
      normalizedDailyXp[key] = repairNumber(value);
    });
  }
  setIfChanged(candidate, 'dailyXp', normalizedDailyXp, 'repaired daily XP history');

  const normalizedStats = {};
  if (candidate.dailyStats && typeof candidate.dailyStats === 'object' && !Array.isArray(candidate.dailyStats)) {
    Object.entries(candidate.dailyStats).forEach(([key, row]) => {
      if (!isValidLocalDateKey(key) || !row || typeof row !== 'object' || Array.isArray(row)) return;
      normalizedStats[key] = {
        wins: repairNumber(row.wins),
        focusSessions: repairNumber(row.focusSessions),
        moodCheckins: repairNumber(row.moodCheckins),
        resetSeconds: repairNumber(row.resetSeconds),
        xp: repairNumber(row.xp)
      };
    });
  }
  setIfChanged(candidate, 'dailyStats', normalizedStats, 'repaired daily statistics');

  const normalizedMoodEntries = {};
  if (candidate.moodEntries && typeof candidate.moodEntries === 'object' && !Array.isArray(candidate.moodEntries)) {
    Object.entries(candidate.moodEntries).forEach(([key, entry]) => {
      if (!isValidLocalDateKey(key) || !entry || typeof entry !== 'object' || Array.isArray(entry)) return;
      const rawMood = Number(entry.mood);
      if (!Number.isFinite(rawMood) || rawMood < 1 || rawMood > 5) return;
      const mood = Math.round(rawMood);
      normalizedMoodEntries[key] = {
        mood,
        note: String(entry.note || '').slice(0, 200),
        updatedAt: repairNumber(entry.updatedAt, Number.MAX_SAFE_INTEGER) || 0
      };
      if (!normalizedStats[key]) normalizedStats[key] = { wins:0, focusSessions:0, moodCheckins:0, resetSeconds:0, xp:0 };
      normalizedStats[key].moodCheckins = Math.max(1, normalizedStats[key].moodCheckins);
    });
  }
  setIfChanged(candidate, 'moodEntries', normalizedMoodEntries, 'repaired mood check-in history');
  setIfChanged(candidate, 'dailyStats', normalizedStats, 'aligned mood history with daily statistics');

  const dailyMissionIds = new Set(typeof dailyMissionCatalog === 'function' ? dailyMissionCatalog().map(m => m.id) : []);
  const normalizeDateBoolMap = (value, allowedIds = null) => {
    const out = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    Object.entries(value).forEach(([dateKey, row]) => {
      if (!isValidLocalDateKey(dateKey)) return;
      if (!allowedIds) {
        if (row) out[dateKey] = true;
        return;
      }
      if (!row || typeof row !== 'object' || Array.isArray(row)) return;
      const cleaned = {};
      Object.entries(row).forEach(([id, claimed]) => { if (allowedIds.has(id) && claimed) cleaned[id] = true; });
      if (Object.keys(cleaned).length) out[dateKey] = cleaned;
    });
    return out;
  };

  setIfChanged(candidate, 'missionClaims', normalizeDateBoolMap(candidate.missionClaims, dailyMissionIds), 'repaired daily mission claims');
  setIfChanged(candidate, 'dailyBonuses', normalizeDateBoolMap(candidate.dailyBonuses), 'repaired daily bonus history');
  setIfChanged(candidate, 'balancedDays', normalizeDateBoolMap(candidate.balancedDays || candidate.perfectDays), 'repaired Balanced Day history');
  if ('perfectDays' in candidate) delete candidate.perfectDays;
  setIfChanged(candidate, 'comebackClaims', normalizeDateBoolMap(candidate.comebackClaims), 'repaired comeback history');

  const achievementIds = new Set(achievements.map(a => a.id));
  const achievementUnlocks = {};
  if (candidate.achievementUnlocks && typeof candidate.achievementUnlocks === 'object' && !Array.isArray(candidate.achievementUnlocks)) {
    Object.entries(candidate.achievementUnlocks).forEach(([id, value]) => {
      if (!achievementIds.has(id) || !value) return;
      achievementUnlocks[id] = value === true ? true : repairNumber(value, Number.MAX_SAFE_INTEGER) || true;
    });
  }
  setIfChanged(candidate, 'achievementUnlocks', achievementUnlocks, 'repaired achievement history');

  const streakCelebratedDates = {};
  if (candidate.streakCelebratedDates && typeof candidate.streakCelebratedDates === 'object' && !Array.isArray(candidate.streakCelebratedDates)) {
    Object.entries(candidate.streakCelebratedDates).forEach(([key, value]) => {
      if (isValidLocalDateKey(key)) streakCelebratedDates[key] = repairNumber(value, 10000);
    });
  }
  setIfChanged(candidate, 'streakCelebratedDates', streakCelebratedDates, 'repaired streak celebration history');

  const streakMilestonesClaimed = {};
  if (candidate.streakMilestonesClaimed && typeof candidate.streakMilestonesClaimed === 'object' && !Array.isArray(candidate.streakMilestonesClaimed)) {
    ['3','7','14','30'].forEach(key => { if (candidate.streakMilestonesClaimed[key]) streakMilestonesClaimed[key] = true; });
  }
  setIfChanged(candidate, 'streakMilestonesClaimed', streakMilestonesClaimed, 'repaired streak milestone history');

  const weeklyIds = new Set(typeof WEEKLY_MISSIONS !== 'undefined' ? WEEKLY_MISSIONS.map(m => m.id) : []);
  setIfChanged(candidate, 'weeklyMissionClaims', normalizeDateBoolMap(candidate.weeklyMissionClaims, weeklyIds), 'repaired weekly mission claims');
  setIfChanged(candidate, 'weeklyBonuses', normalizeDateBoolMap(candidate.weeklyBonuses), 'repaired weekly bonus history');

  const validItems = new Map(typeof STORE_ITEMS !== 'undefined' ? STORE_ITEMS.map(item => [item.id, item]) : []);
  const owned = Array.isArray(candidate.ownedItems)
    ? [...new Set(candidate.ownedItems.filter(id => validItems.has(id)))]
    : [];
  const equipped = { theme:'', scenery:'', badge:'', frame:'' };
  if (candidate.equipped && typeof candidate.equipped === 'object' && !Array.isArray(candidate.equipped)) {
    Object.keys(equipped).forEach(type => {
      const id = candidate.equipped[type];
      const item = validItems.get(id);
      if (item && item.type === type) {
        equipped[type] = id;
        if (!owned.includes(id)) owned.push(id);
      }
    });
  }
  setIfChanged(candidate, 'ownedItems', owned, 'repaired Store ownership');
  setIfChanged(candidate, 'equipped', equipped, 'repaired Store equipment');

  const historyTotals = Object.values(normalizedStats).reduce((totals, row) => {
    totals.wins += row.wins;
    totals.focusSessions += row.focusSessions;
    totals.moodCheckins += row.moodCheckins;
    totals.resetSeconds += row.resetSeconds;
    return totals;
  }, { wins:0, focusSessions:0, moodCheckins:0, resetSeconds:0 });
  const knownXp = Object.values(normalizedDailyXp).reduce((sum, value) => sum + value, 0);
  const lowerBounds = {
    wins: historyTotals.wins,
    focusSessions: historyTotals.focusSessions,
    moodCheckins: Math.max(historyTotals.moodCheckins, Object.keys(normalizedMoodEntries).length),
    resetSeconds: historyTotals.resetSeconds,
    xp: knownXp,
    focusMinutes: Math.max(historyTotals.focusSessions * 5, candidate.focusSessions * 5)
  };
  Object.entries(lowerBounds).forEach(([key, min]) => {
    if (candidate[key] < min) fix(`restored ${key} from history`, () => { candidate[key] = min; });
  });

  smartIntegritySnapshot = { checkedAt: Date.now(), repairs, details: details.slice(0, 24) };
  smartMeta.lastIntegrityRepairs = repairs;
  smartMeta.lastIntegrityAt = smartIntegritySnapshot.checkedAt;
  saveSmartMeta();
  updateSmartIntegrityUI();
  if (!silent && repairs) toast(`Smart Integrity repaired ${repairs} issue${repairs === 1 ? '' : 's'}.`);
  return smartIntegritySnapshot;
}

function updateSmartIntegrityUI() {
  const status = $('#smartIntegrityStatus');
  const detail = $('#smartIntegrityDetail');
  if (!status || !detail) return;
  if (smartIntegritySnapshot.repairs > 0) {
    status.textContent = `Repaired ${smartIntegritySnapshot.repairs}`;
    detail.textContent = 'State normalized and saved safely.';
  } else {
    status.textContent = 'Healthy';
    detail.textContent = 'State validation and repair guard is active.';
  }
}

function runIntegrityCheck() {
  let result = { repairs: 0, details: [] };
  if (typeof v22RunTransaction === 'function') {
    const tx = v22RunTransaction('integrity-check', () => { result = smartRepairState(state, { silent: true }); }, { clearUndo: false });
    if (!tx.ok) return result;
  } else {
    result = smartRepairState(state, { silent: true });
    save({ skipRepair: true, reason: 'manual-integrity-check' });
  }
  render();
  updateBackupStatus?.();
  toast(result.repairs ? `Integrity check repaired ${result.repairs} issue${result.repairs === 1 ? '' : 's'}.` : 'Integrity check passed. Everything looks healthy.');
  return result;
}

function smartActionDefinitions() {
  return {
    quick: { icon:'⚡', title:'Do a Quick Win', view:'quick', field:'wins', weekly:'wins', reason:'Fast momentum with almost no friction.' },
    focus: { icon:'◎', title:'Start a Focus Sprint', view:'focus', field:'focusSessions', weekly:'focusSessions', reason:'A focused sprint matched to your selected duration can move the day forward.' },
    reset: { icon:'🍃', title:'Take a Breathing Reset', view:'reset', field:'resetSeconds', weekly:'resetSeconds', reason:'Lower the noise before your next move.' },
    mood: { icon:'🙂', title:'Check in with your mood', view:'mood', field:'moodCheckins', weekly:'moodCheckins', reason:'Notice how you feel before deciding what is next.' }
  };
}

function getSmartNextMove(now = new Date()) {
  const defs = smartActionDefinitions();
  const scores = Object.fromEntries(Object.keys(defs).map(key => [key, { key, score: 36, reasons: [] }]));
  const today = todayStats();
  const daily = getDailyMissions(now);
  const weekly = typeof WEEKLY_MISSIONS !== 'undefined' ? WEEKLY_MISSIONS : [];

  daily.forEach(mission => {
    const actionKey = mission.field === 'wins' ? 'quick' : mission.field === 'focusSessions' ? 'focus' : mission.field === 'resetSeconds' ? 'reset' : mission.field === 'moodCheckins' ? 'mood' : '';
    if (!actionKey) return;
    const progress = missionProgress(mission);
    if (progress >= mission.target) return;
    scores[actionKey].score += 24;
    scores[actionKey].reasons.push(`Advances today’s ${mission.name} mission.`);
    const increment = mission.field === 'resetSeconds' ? 30 : 1;
    if (progress + increment >= mission.target) {
      scores[actionKey].score += 10;
      scores[actionKey].reasons.unshift(`Can finish a Daily Mission now.`);
    }
  });

  weekly.forEach(mission => {
    const actionKey = mission.field === 'wins' ? 'quick' : mission.field === 'focusSessions' ? 'focus' : mission.field === 'resetSeconds' ? 'reset' : mission.field === 'moodCheckins' ? 'mood' : '';
    if (!actionKey || weeklyProgress(mission) >= mission.target) return;
    scores[actionKey].score += 8;
    scores[actionKey].reasons.push(`Moves this week’s ${mission.name} forward.`);
  });

  const perfectFlags = {
    quick: today.wins >= 1,
    focus: today.focusSessions >= 1,
    reset: today.resetSeconds >= 30,
    mood: today.moodCheckins >= 1
  };
  const missingPerfect = Object.keys(perfectFlags).filter(key => !perfectFlags[key]);
  missingPerfect.forEach(key => {
    scores[key].score += 16;
    scores[key].reasons.push('Fills a missing Balanced Day category.');
  });
  if (missingPerfect.length === 1) {
    const key = missingPerfect[0];
    scores[key].score += 25;
    scores[key].reasons.unshift('Completes your Balanced Day.');
  }

  if (!state.activeDays.includes(localDateKey(now))) {
    scores.quick.score += 10;
    scores.quick.reasons.push('Starts today’s momentum with the smallest step.');
  }

  if (smartMeta.lastActionType && scores[smartMeta.lastActionType]) {
    const age = Date.now() - Number(smartMeta.lastActionAt || 0);
    if (age < 3 * 60 * 60 * 1000) scores[smartMeta.lastActionType].score -= 11;
  }

  const hour = now.getHours();
  if (hour < 10) { scores.quick.score += 5; scores.focus.score += 4; }
  else if (hour >= 12 && hour < 17) { scores.focus.score += 7; }
  else if (hour >= 20) { scores.reset.score += 8; scores.mood.score += 6; }

  const ranked = Object.values(scores).sort((a,b) => b.score - a.score || a.key.localeCompare(b.key));
  const best = ranked[0];
  const def = defs[best.key];
  const fit = Math.max(68, Math.min(99, Math.round(58 + best.score * .42)));
  return { ...def, key: best.key, score: best.score, fit, reason: best.reasons[0] || def.reason, ranked };
}

function renderSmartNextMove() {
  const card = $('#smartNextAction');
  if (!card) return;
  const next = getSmartNextMove();
  card.dataset.action = next.key;
  $('#smartNextIcon').innerHTML = sparkUiIcon(next.icon);
  $('#smartNextTitle').textContent = next.title;
  $('#smartNextReason').textContent = next.reason;
  $('#smartNextScore').textContent = `${next.fit}%`;
  card.setAttribute('aria-label', `${next.title}. ${next.reason}`);
}

function activateSmartNextMove() {
  const action = $('#smartNextAction')?.dataset.action || getSmartNextMove().key;
  if (action === 'quick') return chooseQuick();
  if (action === 'focus') return showView('focus');
  if (action === 'reset') return showView('reset');
  if (action === 'mood') return typeof openMoodDialog === 'function' ? openMoodDialog() : $('#moodDialog')?.showModal();
}

function smartCheckRollover(now = new Date()) {
  const nextDateKey = localDateKey(now);
  const nextWeekKey = weekKey(now);
  const changed = nextDateKey !== smartDateKey || nextWeekKey !== smartWeekKey;
  if (!changed) return false;
  smartDateKey = nextDateKey;
  smartWeekKey = nextWeekKey;
  smartRepairState(state, { silent: true });
  render();
  if (currentView === 'rewards') renderRewardCenter({ forceLists: true });
  if (currentView === 'store') renderStore();
  return true;
}

function validateIncomingPrimary(raw) {
  return typeof validatePrimaryEnvelopeRaw === 'function' ? validatePrimaryEnvelopeRaw(raw) : null;
}

// V43.5: the storage event must never replace an open tab's in-memory state.
// Users may be typing into unsaved forms or running a session. Require an
// explicit export/reload decision rather than silently adopting another tab's
// state (or repairing it and accidentally writing back from this stale tab).
function acceptIncomingPrimary(raw) {
  if (raw === expectedPrimaryRaw) return false;
  const incoming = raw ? validateIncomingPrimary(raw) : null;
  primaryStorageHealth.concurrentChange = true;
  primaryStorageHealth.lastError = incoming
    ? 'SPARK data changed in another tab. Export this tab before loading the latest saved state.'
    : 'SPARK data was deleted or became unreadable in another tab. Export this tab before reloading.';
  if (typeof sparkShowConcurrentWarning === 'function') sparkShowConcurrentWarning();
  // Never claim acceptance; historical wrappers must not mutate UI/session state.
  return false;
}

$('#smartNextAction')?.addEventListener('click', activateSmartNextMove);
$('#runIntegrityCheck')?.addEventListener('click', runIntegrityCheck);

window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY) acceptIncomingPrimary(event.newValue);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') smartCheckRollover();
});

smartRolloverTimer = setInterval(() => smartCheckRollover(), SMART_ROLLOVER_MS);
smartRepairState(state, { silent: true });
renderSmartNextMove();
