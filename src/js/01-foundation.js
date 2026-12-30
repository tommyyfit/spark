const SIMPLE_ID_SELECTOR = /^#[A-Za-z][\w:.-]*$/;
const $ = (s, root = document) => root === document && typeof s === 'string' && SIMPLE_ID_SELECTOR.test(s) ? document.getElementById(s.slice(1)) : root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const STORAGE_KEY = 'spark-v25-science-intelligence';
const PREVIOUS_STORAGE_KEY = 'spark-v25-previous-primary';
const LEGACY_KEYS = ['spark-v24-apple-glass','spark-v23-final','spark-v22-full-audit','spark-v21-adaptive-modes','spark-v20-maximum-polish','spark-v19-intelligence-reliability','spark-v18-full-canvas','spark-v17-quality-rework','spark-v16-stability-smart','spark-v15-data-safety','spark-v14-architecture-a11y','spark-v13-clean-live','spark-v12-store-challenges','spark-v11-rewards','spark-v10-motion','spark-v9','spark-v8','spark-v7','spark-v6','spark-v2'];
const CIRC = 2 * Math.PI * 58;

// One registry for Settings, recovery/repair, diagnostics and the current loadout.
const SPARK_THEMES = Object.freeze({aurora:'Aurora', sunset:'Sunset', forest:'Forest',
  ocean:'Ocean', iris:'Iris', graphite:'Graphite'});
const isSparkTheme = value => typeof value === 'string' && Object.hasOwn(SPARK_THEMES, value);

const PRIMARY_FORMAT = 'SPARK_PRIMARY';
const PRIMARY_FORMAT_VERSION = 1;

function stateChecksum32(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a32-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function primaryEnvelope(value, revision = stateRevision, savedAt = Date.now()) {
  const stateJson = JSON.stringify(value);
  return {
    format: PRIMARY_FORMAT,
    formatVersion: PRIMARY_FORMAT_VERSION,
    revision: Math.max(0, Number(revision) || 0),
    savedAt: Math.max(0, Number(savedAt) || Date.now()),
    checksum: stateChecksum32(stateJson),
    state: value
  };
}

function validatePrimaryEnvelopeRaw(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.format !== PRIMARY_FORMAT || Number(parsed.formatVersion) !== PRIMARY_FORMAT_VERSION) return null;
    if (!sparkValidateStateTree(parsed.state).ok) return null;
    const actualChecksum = stateChecksum32(JSON.stringify(parsed.state));
    if (actualChecksum !== parsed.checksum) return null;
    return parsed;
  } catch {
    return null;
  }
}

const localDateKey = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

function localDateOrdinal(value = new Date()) {
  const key = value instanceof Date ? localDateKey(value) : String(value || '');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return NaN;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const utc = Date.UTC(y, m - 1, d);
  const probe = new Date(utc);
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return NaN;
  return Math.floor(utc / 86400000);
}

const defaults = {
  xp: 0,
  wins: 0,
  focusMinutes: 0,
  focusSessions: 0,
  moodCheckins: 0,
  moodEntries: {},
  resetSeconds: 0,
  activeDays: [],
  dailyXp: {},
  dailyStats: {},
  coins: 0,
  missionClaims: {},
  dailyBonuses: {},
  achievementUnlocks: {},
  streakCelebratedDates: {},
  streakMilestonesClaimed: {},
  weeklyMissionClaims: {},
  weeklyBonuses: {},
  balancedDays: {},
  comebackClaims: {},
  ownedItems: [],
  equipped: { theme: '', scenery: '', badge: '', frame: '' },
  sound: false,
  quotes: true,
  notifications: false,
  celebrate: false,
  gentleMode: true,
  motion: true,
  focusSoundscape: 'Music',
  focusDuration: 5,
  breathDuration: 30,
  adaptiveEnabled: true,
  adaptiveMode: 'auto',
  energy: 'normal',
  goals: { wins: 7, focus: 5, reset: 5, mood: 5 },
  activityHistory: [],
  tinyActions: [],
  onboardingDone: false,
  dashboardLayout: ['smart','plan','momentum','adaptive','actions','summary'],
  dashboardHidden: [],
  theme: 'aurora'
};

const quickWins = [
  ['Move in a way that feels good', 'Try a gentle stretch or a few comfortable movements.', 15, 'move'],
  ['Take a short walk', 'Walk for a moment indoors or outside, if you can.', 15, 'move'],
  ['Relax your shoulders', 'Unclench your jaw and gently roll your shoulders.', 15, 'move'],
  ['Drink some water', 'Take a few sips if you are thirsty.', 15, 'care'],
  ['Take a moment by a window', 'Notice the light or something outside.', 15, 'care'],
  ['Check in with yourself', 'Ask: what would make the next hour a little easier?', 15, 'care'],
  ['Put one thing back', 'Pick one small item and return it to its place.', 15, 'focus'],
  ['Write one next step', 'Choose one specific action you can start when ready.', 20, 'focus'],
  ['Clear a little space', 'Move one distraction away from your workspace.', 15, 'focus'],
  ['Open the thing you need', 'Open the document or tool for your next task.', 20, 'focus'],
  ['Reach out to someone', 'If it feels right, send a short message to someone you care about.', 20, 'care'],
  ['Stand or change position', 'Change your posture gently, in a way that is comfortable for you.', 15, 'move']
];

const quotes = [
  'Progress feels good — and you’re doing great.',
  'Small wins create big momentum.',
  'Action first. Motivation often follows.',
  'You only need one clean next move.',
  'One focused block can change your whole momentum.'
];

const achievements = [
  { id: 'first-step', icon: '🏆', name: 'First Step', desc: 'Complete your first quick win', rewardCoins: 50, progress: s => `${Math.min(s.wins, 1)} / 1`, test: s => s.wins >= 1 },
  { id: 'focus-pro', icon: '◎', name: 'Focus Pro', desc: 'Complete 5 focus sessions', rewardCoins: 75, progress: s => `${Math.min(s.focusSessions, 5)} / 5`, test: s => s.focusSessions >= 5 },
  { id: 'week-warrior', icon: '🔥', name: 'Week Warrior', desc: 'Maintain a 7 day streak', rewardCoins: 120, progress: () => `${Math.min(streak(), 7)} / 7`, test: () => streak() >= 7 },
  { id: 'mood-master', icon: '💗', name: 'Mood Master', desc: 'Check in with your mood 5 times', rewardCoins: 60, progress: s => `${Math.min(s.moodCheckins, 5)} / 5`, test: s => s.moodCheckins >= 5 },
  { id: 'momentum-legend', icon: '⚡', name: 'Momentum Legend', desc: 'Complete 50 quick wins', rewardCoins: 250, progress: s => `${Math.min(s.wins, 50)} / 50`, test: s => s.wins >= 50 },
  { id: 'zen-mind', icon: '🧘', name: 'Zen Mind', desc: 'Total 5 hours of reset time', rewardCoins: 200, progress: s => `${Math.min(Math.floor(s.resetSeconds / 60), 300)} / 300 min`, test: s => s.resetSeconds >= 18000 }
];

let stateRevision = 0;
let lastSavedAt = 0;
// V42: exact previously observed primary, including legacy/bare JSON.
// The compare is best-effort: localStorage offers no atomic compare-and-swap.
let expectedPrimaryRaw = null;

const primaryStorageHealth = {
  currentKeyPresent: false,
  currentKeyCorrupt: false,
  sourceKey: null,
  sourceWasLegacy: false,
  localStorageAvailable: true,
  lastError: '',
  usedPreviousPrimary: false,
  verifiedWriteAt: 0,
  concurrentChange: false
};

function freshState() {
  return {
    ...defaults,
    activeDays: [],
    dailyXp: {},
    dailyStats: {},
    moodEntries: {},
    missionClaims: {},
    dailyBonuses: {},
    achievementUnlocks: {},
    streakCelebratedDates: {},
    streakMilestonesClaimed: {},
    weeklyMissionClaims: {},
    weeklyBonuses: {},
    balancedDays: {},
    comebackClaims: {},
    ownedItems: [],
    equipped: { theme: '', scenery: '', badge: '', frame: '' },
    goals: { wins: 7, focus: 5, reset: 5, mood: 5 },
    activityHistory: [],
    tinyActions: [],
    customQuickWins: [],
    onboardingDone: false,
    dashboardLayout: ['smart','plan','momentum','adaptive','actions','summary'],
    dashboardHidden: []
  };
}

function loadState() {
  const keys = [STORAGE_KEY, PREVIOUS_STORAGE_KEY, ...LEGACY_KEYS];
  let currentWasCorrupt = false;

  for (const key of keys) {
    let raw = null;
    try {
      raw = localStorage.getItem(key);
      if (key === STORAGE_KEY) { primaryStorageHealth.currentKeyPresent = Boolean(raw); expectedPrimaryRaw = raw; }
    } catch (error) {
      primaryStorageHealth.localStorageAvailable = false;
      primaryStorageHealth.lastError = String(error?.message || error);
      return freshState();
    }

    if (!raw) continue;

    try {
      if (raw.length > 6 * 1024 * 1024) throw new Error('Stored state exceeds safe size limit.');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Stored state is not an object.');

      let candidate = parsed;
      if (parsed.format === PRIMARY_FORMAT) {
        const validated = validatePrimaryEnvelopeRaw(raw);
        if (!validated) throw new Error('Primary save integrity check failed.');
        stateRevision = Math.max(0, Number(validated.revision) || 0);
        lastSavedAt = Math.max(0, Number(validated.savedAt) || 0);
        candidate = validated.state;
      }

      const check = sparkValidateStateTree(candidate);
      if (!check.ok) throw new Error(`Stored data failed validation: ${check.reason}`);

      primaryStorageHealth.sourceKey = key;
      primaryStorageHealth.sourceWasLegacy = key !== STORAGE_KEY;
      primaryStorageHealth.usedPreviousPrimary = key === PREVIOUS_STORAGE_KEY;
      primaryStorageHealth.currentKeyCorrupt = currentWasCorrupt;
      return normalizeState({ ...defaults, ...candidate });
    } catch (error) {
      if (key === STORAGE_KEY) {
        currentWasCorrupt = true;
        primaryStorageHealth.currentKeyCorrupt = true;
        primaryStorageHealth.lastError = String(error?.message || error);
      }
    }
  }

  primaryStorageHealth.currentKeyCorrupt = currentWasCorrupt;
  return freshState();
}

function normalizeState(s) {
  s.activeDays = Array.isArray(s.activeDays) ? [...new Set(s.activeDays)].slice(-730) : [];
  s.dailyXp = s.dailyXp && typeof s.dailyXp === 'object' ? s.dailyXp : {};
  s.dailyStats = s.dailyStats && typeof s.dailyStats === 'object' ? s.dailyStats : {};
  s.moodEntries = s.moodEntries && typeof s.moodEntries === 'object' && !Array.isArray(s.moodEntries) ? s.moodEntries : {};
  s.missionClaims = s.missionClaims && typeof s.missionClaims === 'object' ? s.missionClaims : {};
  s.dailyBonuses = s.dailyBonuses && typeof s.dailyBonuses === 'object' ? s.dailyBonuses : {};
  s.achievementUnlocks = s.achievementUnlocks && typeof s.achievementUnlocks === 'object' ? s.achievementUnlocks : {};
  if (s.achievementUnlocks['dopamine-legend'] && !s.achievementUnlocks['momentum-legend']) s.achievementUnlocks['momentum-legend'] = s.achievementUnlocks['dopamine-legend'];
  delete s.achievementUnlocks['dopamine-legend'];
  s.streakCelebratedDates = s.streakCelebratedDates && typeof s.streakCelebratedDates === 'object' ? s.streakCelebratedDates : {};
  s.streakMilestonesClaimed = s.streakMilestonesClaimed && typeof s.streakMilestonesClaimed === 'object' ? s.streakMilestonesClaimed : {};
  s.weeklyMissionClaims = s.weeklyMissionClaims && typeof s.weeklyMissionClaims === 'object' ? s.weeklyMissionClaims : {};
  s.weeklyBonuses = s.weeklyBonuses && typeof s.weeklyBonuses === 'object' ? s.weeklyBonuses : {};
  const legacyPerfectDays = s.perfectDays && typeof s.perfectDays === 'object' && !Array.isArray(s.perfectDays) ? s.perfectDays : {};
  const currentBalancedDays = s.balancedDays && typeof s.balancedDays === 'object' && !Array.isArray(s.balancedDays) ? s.balancedDays : {};
  s.balancedDays = { ...legacyPerfectDays, ...currentBalancedDays };
  delete s.perfectDays;
  s.comebackClaims = s.comebackClaims && typeof s.comebackClaims === 'object' ? s.comebackClaims : {};
  s.ownedItems = Array.isArray(s.ownedItems) ? [...new Set(s.ownedItems)] : [];
  s.equipped = s.equipped && typeof s.equipped === 'object' ? { theme:'', scenery:'', badge:'', frame:'', ...s.equipped } : { theme:'', scenery:'', badge:'', frame:'' };
  s.coins = Math.max(0, Number(s.coins) || 0);
  s.xp = Math.max(0, Number(s.xp) || 0);
  s.wins = Math.max(0, Number(s.wins) || 0);
  s.focusMinutes = Math.max(0, Number(s.focusMinutes) || 0);
  s.focusSessions = Math.max(0, Number(s.focusSessions) || 0);
  s.moodCheckins = Math.max(0, Number(s.moodCheckins) || 0);
  s.resetSeconds = Math.max(0, Number(s.resetSeconds) || 0);
  if (!isSparkTheme(s.theme)) s.theme = 'aurora';
  if (!['Music', 'Ambient', 'Forest'].includes(s.focusSoundscape)) s.focusSoundscape = 'Music';
  s.focusDuration = [5, 15, 25, 45].includes(Number(s.focusDuration)) ? Number(s.focusDuration) : 5;
  s.breathDuration = [30, 60, 120, 300].includes(Number(s.breathDuration)) ? Number(s.breathDuration) : 30;
  s.motion = s.motion !== false;
  s.gentleMode = s.gentleMode !== false;
  s.celebrate = s.celebrate !== false;
  s.adaptiveEnabled = s.adaptiveEnabled !== false;
  if (!['auto','momentum','focus','recovery','winddown'].includes(s.adaptiveMode)) s.adaptiveMode = 'auto';
  if (!['low','normal','high'].includes(s.energy)) s.energy = 'normal';
  const rawGoals = s.goals && typeof s.goals === 'object' && !Array.isArray(s.goals) ? s.goals : {};
  s.goals = {
    wins: Math.max(1, Math.min(50, Math.round(Number(rawGoals.wins) || 7))),
    focus: Math.max(1, Math.min(30, Math.round(Number(rawGoals.focus) || 5))),
    reset: Math.max(1, Math.min(120, Math.round(Number(rawGoals.reset) || 5))),
    mood: Math.max(1, Math.min(7, Math.round(Number(rawGoals.mood) || 5)))
  };
  s.activityHistory = Array.isArray(s.activityHistory) ? s.activityHistory.filter(x => x && typeof x === 'object').slice(-180) : [];
  s.tinyActions = Array.isArray(s.tinyActions) ? s.tinyActions.filter(x => x && typeof x === 'object').map(x => ({ id:String(x.id||''), cue:String(x.cue||'').trim().slice(0,80), action:String(x.action||'').trim().slice(0,120), createdAt:Math.max(0,Number(x.createdAt)||0) })).filter(x => x.id && x.cue && x.action).slice(-12) : [];
  s.customQuickWins = Array.isArray(s.customQuickWins) ? [...new Set(s.customQuickWins.filter(x => typeof x === 'string').map(x => x.trim().slice(0,60)).filter(Boolean))].slice(0,12) : [];
  s.onboardingDone = s.onboardingDone === true;
  const validDashboardSections = ['smart','plan','momentum','adaptive','actions','summary'];
  const layout = Array.isArray(s.dashboardLayout) ? s.dashboardLayout.filter(x => validDashboardSections.includes(x)) : [];
  s.dashboardLayout = [...new Set([...layout, ...validDashboardSections])].slice(0, validDashboardSections.length);
  s.dashboardHidden = Array.isArray(s.dashboardHidden) ? [...new Set(s.dashboardHidden.filter(x => validDashboardSections.includes(x)))].slice(0,4) : [];
  return s;
}

let state = loadState();
let currentView = 'home';
let achievementFilter = 'all';
let quick = null;
let quickSeconds = 60;
let quickTimerId = null;
let quickDeadline = null;
let focusSeconds = Math.max(1, Number(state.focusDuration) || 5) * 60;
let focusTimerId = null;
let focusDeadline = null;
let focusCompleting = false;
let breathSeconds = state.breathDuration;
let breathRemaining = state.breathDuration;
let breathTimerId = null;
let breathDeadline = null;
let selectedMood = null;
let audioCtx = null;
let selectedSoundscape = state.focusSoundscape;
let focusAudioNodes = [];
let achievementCeremonyQueue = [];
let achievementCeremonyBusy = false;
let missionResetTimer = null;
let rewardTab = 'daily';
let storeFilter = 'all';

function save(options = {}) {
  // A corrupt sole copy must never be silently replaced by a default state.
  // Recovery is an explicit user action handled by the V40 recovery banner.
  if (primaryStorageHealth.currentKeyCorrupt) {
    primaryStorageHealth.lastError = 'Original save is unreadable. Automatic overwrite blocked.';
    return false;
  }
  // Check the conflict flag *before* normalizing the in-memory state.
  // When another tab changed storage, even repair would modify an unsaved draft.
  if (primaryStorageHealth.concurrentChange) {
    primaryStorageHealth.lastError = 'Another browser tab changed this save. Export this tab before reloading the latest data.';
    if (typeof sparkShowConcurrentWarning === 'function') sparkShowConcurrentWarning();
    return false;
  }
  // Validation, repair and serialization may throw (e.g. unexpected cyclic data).
  // Never let a malformed in-memory draft crash a user action or reach storage.
  let serialized;
  const nextRevision = options.preserveRevision ? stateRevision : stateRevision + 1;
  const nextSavedAt = Date.now();
  try {
    if (typeof smartRepairState === 'function' && !options.skipRepair) smartRepairState(state, { silent: true });
    if (!sparkValidateStateTree(state).ok) {
      primaryStorageHealth.lastError = 'Current state failed validation and was not saved.';
      return false;
    }
    serialized = JSON.stringify(primaryEnvelope(state, nextRevision, nextSavedAt));
    if (typeof serialized !== 'string') throw new Error('State serialization returned no data.');
  } catch (error) {
    primaryStorageHealth.lastError = 'Could not prepare a safe save: ' + String(error?.message || error);
    return false;
  }

  let previousRaw = null;
  let attemptedPrimaryWrite = false;
  try {
    previousRaw = localStorage.getItem(STORAGE_KEY);
    if (previousRaw !== expectedPrimaryRaw) {
      primaryStorageHealth.concurrentChange = true;
      primaryStorageHealth.lastError = 'Another browser tab changed this save. Reload or export this tab before continuing.';
      if (typeof sparkShowConcurrentWarning === 'function') sparkShowConcurrentWarning();
      return false;
    }
    const previousValid = validatePrimaryEnvelopeRaw(previousRaw);
    if (!options.skipPrevious && previousValid) {
      try { localStorage.setItem(PREVIOUS_STORAGE_KEY, previousRaw); } catch { /* best-effort fallback copy */ }
    }

    localStorage.setItem(STORAGE_KEY, serialized);
    attemptedPrimaryWrite = true;
    const verifyRaw = localStorage.getItem(STORAGE_KEY);
    const verified = validatePrimaryEnvelopeRaw(verifyRaw);
    // Compare the entire serialized envelope. Two tabs can use the same revision
    // and millisecond timestamp while writing different content; checking only
    // revision + timestamp could falsely report that our data was committed.
    if (verifyRaw !== serialized || !verified || verified.revision !== nextRevision || verified.savedAt !== nextSavedAt) {
      throw new Error('Primary save verification failed; another tab may have changed the save.');
    }

    stateRevision = nextRevision;
    lastSavedAt = nextSavedAt;
    expectedPrimaryRaw = serialized;
    primaryStorageHealth.concurrentChange = false;
    if (typeof sparkClearConcurrentWarning === 'function') sparkClearConcurrentWarning();
    primaryStorageHealth.currentKeyPresent = true;
    primaryStorageHealth.currentKeyCorrupt = false;
    primaryStorageHealth.sourceKey = STORAGE_KEY;
    primaryStorageHealth.sourceWasLegacy = false;
    primaryStorageHealth.usedPreviousPrimary = false;
    primaryStorageHealth.localStorageAvailable = true;
    primaryStorageHealth.lastError = '';
    primaryStorageHealth.verifiedWriteAt = nextSavedAt;
  } catch (error) {
    // A failed post-write verification has an ambiguous commit outcome. Never
    // roll back with a second localStorage write: another tab may have committed
    // newer data between our verification and that rollback. Freeze this tab's
    // saves and preserve its in-memory draft for explicit export/recovery.
    if (attemptedPrimaryWrite) {
      primaryStorageHealth.concurrentChange = true;
      if (typeof sparkShowConcurrentWarning === 'function') sparkShowConcurrentWarning();
    }
    primaryStorageHealth.lastError = String(error?.message || error);
    // A failed write may indicate unavailable storage; a post-write mismatch
    // instead means an ambiguous concurrent commit, not a storage outage.
    if (!attemptedPrimaryWrite) primaryStorageHealth.localStorageAvailable = false;
    return false;
  }

  if (!options.skipSnapshot && typeof scheduleAutoSnapshot === 'function') {
    scheduleAutoSnapshot(options.reason || 'state-change');
  }
  return true;
}


function commitStateMutation(label, mutate, options = {}) {
  if (typeof v22RunTransaction === 'function') return v22RunTransaction(label, mutate, options);
  const before = JSON.parse(JSON.stringify(state));
  try {
    mutate?.(state);
    if (!save({ reason: options.reason || label })) throw new Error(primaryStorageHealth.lastError || 'Save failed.');
    return { ok: true, before, after: JSON.parse(JSON.stringify(state)) };
  } catch (error) {
    state = normalizeState({ ...freshState(), ...before });
    return { ok: false, error };
  }
}

function haptic(pattern = 8) {
  try { if ('vibrate' in navigator) navigator.vibrate(pattern); } catch { /* optional feedback */ }
}

function dailyStatsFor(key = localDateKey(), create = false) {
  const existing = state.dailyStats[key];
  if (existing && typeof existing === 'object' && !Array.isArray(existing)) return existing;
  const empty = { wins: 0, focusSessions: 0, moodCheckins: 0, resetSeconds: 0, xp: 0 };
  if (!create) return empty;
  state.dailyStats[key] = empty;
  return state.dailyStats[key];
}

function todayStats(create = false) {
  return dailyStatsFor(localDateKey(), create);
}

function recordDaily(field, amount = 1, { saveNow = true } = {}) {
  const stats = todayStats(true);
  stats[field] = Math.max(0, Number(stats[field]) || 0) + amount;
  if (saveNow) save({ reason: `daily-${field}` });
}

function addCoins(amount, label = 'Reward', options = {}) {
  const value = Math.max(0, Math.round(Number(amount) || 0));
  if (!value) return;
  state.coins += value;
  save();
  renderCoinBalance();
  if (!options.silent) showRewardBurst({ coins: value, label, anchor: options.anchor });
}

function showRewardBurst({ xp = 0, coins = 0, label = '', anchor = null } = {}) {
  const layer = $('#rewardBurstLayer');
  if (!layer || (!xp && !coins && !label)) return;
  const burst = document.createElement('div');
  burst.className = 'reward-burst';
  const rect = anchor?.getBoundingClientRect?.();
  if (rect) {
    burst.style.setProperty('--burst-x', `${Math.min(innerWidth - 90, Math.max(90, rect.left + rect.width / 2))}px`);
    burst.style.setProperty('--burst-y', `${Math.min(innerHeight - 90, Math.max(90, rect.top + rect.height / 2))}px`);
  }
  const amount = document.createElement('strong'); amount.textContent = xp ? `+${xp} XP` : ''; burst.append(amount);
  if (coins) { const coinLabel = document.createElement('span'); coinLabel.textContent = `+${coins} coins`; burst.append(coinLabel); }
  if (label) { const caption = document.createElement('small'); caption.textContent = String(label); burst.append(caption); }
  layer.appendChild(burst);
  if (state.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let i = 0; i < Math.min(9, 3 + Math.ceil((xp + coins) / 25)); i++) {
      const spark = document.createElement('i');
      spark.style.setProperty('--sx', `${(Math.random() - .5) * 120}px`);
      spark.style.setProperty('--sy', `${-35 - Math.random() * 90}px`);
      burst.appendChild(spark);
    }
  }
  setTimeout(() => burst.remove(), 1500);
}

function awardAction({ xp = 0, coins = 0, label = 'Momentum', anchor = null, meaningful = false, actionType = '' } = {}) {
  if (coins) addCoins(coins, label, { silent: true });
  if (xp) addXp(xp, '', { silent: true, meaningful });
  showRewardBurst({ xp, coins, label, anchor });
  checkNewAchievements();
  if (typeof checkBalancedDayBonus === 'function') checkBalancedDayBonus();
  if (meaningful) {
    if (typeof noteSmartAction === 'function') noteSmartAction(actionType || label);
    if (typeof noteBackupActivity === 'function') noteBackupActivity(actionType || label);
  }
  if (typeof renderRewardCenter === 'function') renderRewardCenter();
  haptic([8, 28, 8]);
}
