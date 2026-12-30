// V22 Full A–Z Audit — adaptive recommendations, reliable transactions,
// activity history, undo, goals and runtime diagnostics.
const V22_TX_LEASE_KEY = 'spark-v24-transaction-lease';
const V22_RUNTIME_KEY = 'spark-v24-runtime-health';
const V22_LEGACY_RUNTIME_KEY = 'spark-v22-runtime-health';
const V22_UNDO_KEY = 'spark-v24-undo';
const V22_TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
const V22_LEASE_MS = 2500;
const V22_HISTORY_LIMIT = 180;
let v22TxBusy = false;
let v22LastTransaction = { ok: true, at: Date.now(), label: 'startup', message: '' };

function v22Clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function v22SafeJsonParse(raw, fallback = null) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

function v22EnsureState(candidate = state) {
  let changed = false;
  const set = (key, value) => { if (JSON.stringify(candidate[key]) !== JSON.stringify(value)) { candidate[key] = value; changed = true; } };
  if (!['auto','momentum','focus','recovery','winddown'].includes(candidate.adaptiveMode)) set('adaptiveMode', 'auto');
  if (!['low','normal','high'].includes(candidate.energy)) set('energy', 'normal');
  if (candidate.adaptiveEnabled !== false && candidate.adaptiveEnabled !== true) set('adaptiveEnabled', true);
  if (candidate.celebrate !== false && candidate.celebrate !== true) set('celebrate', true);
  const focusDuration = [5,15,25,45].includes(Number(candidate.focusDuration)) ? Number(candidate.focusDuration) : 5;
  set('focusDuration', focusDuration);
  const tinyActions = Array.isArray(candidate.tinyActions) ? candidate.tinyActions.filter(row => row && typeof row === 'object').map(row => ({ id:String(row.id||''), cue:String(row.cue||'').trim().slice(0,80), action:String(row.action||'').trim().slice(0,120), createdAt:Math.max(0,Number(row.createdAt)||0) })).filter(row => row.id && row.cue && row.action).slice(-12) : [];
  set('tinyActions', tinyActions);
  const g = candidate.goals && typeof candidate.goals === 'object' && !Array.isArray(candidate.goals) ? candidate.goals : {};
  const goals = {
    wins: Math.max(1, Math.min(50, Math.round(Number(g.wins) || 7))),
    focus: Math.max(1, Math.min(30, Math.round(Number(g.focus) || 5))),
    reset: Math.max(1, Math.min(120, Math.round(Number(g.reset) || 5))),
    mood: Math.max(1, Math.min(7, Math.round(Number(g.mood) || 5)))
  };
  set('goals', goals);
  const history = Array.isArray(candidate.activityHistory)
    ? candidate.activityHistory.filter(row => row && typeof row === 'object' && ['quick','focus','reset','mood'].includes(row.type))
      .map(row => ({
        id: String(row.id || ''), type: row.type, label: String(row.label || '').slice(0,80),
        at: Math.max(0, Number(row.at) || 0), xp: Math.max(0, Math.round(Number(row.xp) || 0)),
        coins: Math.max(0, Math.round(Number(row.coins) || 0)),
        feedback: row.feedback == null ? null : ([-1,0,1].includes(Number(row.feedback)) ? Number(row.feedback) : null),
        ratedAt: Math.max(0, Number(row.ratedAt) || 0),
        energy: ['low','normal','high'].includes(row.energy) ? row.energy : '',
        mode: ['auto','momentum','focus','recovery','winddown'].includes(row.mode) ? row.mode : '',
        timeBucket: ['morning','day','evening','night'].includes(row.timeBucket) ? row.timeBucket : '',
        duration: Math.max(0, Math.round(Number(row.duration) || 0)),
        source: String(row.source || '').slice(0,40)
      })).filter(row => row.id && row.at).slice(-V22_HISTORY_LIMIT)
    : [];
  set('activityHistory', history);
  return changed;
}

// Extend the integrity layer without replacing its proven V18 checks.
const v22BaseSmartRepairState = smartRepairState;
smartRepairState = function(candidate = state, options = {}) {
  const base = v22BaseSmartRepairState(candidate, options) || { repairs: 0, details: [] };
  const before = JSON.stringify({
    adaptiveMode: candidate?.adaptiveMode, energy: candidate?.energy, adaptiveEnabled: candidate?.adaptiveEnabled,
    celebrate: candidate?.celebrate, goals: candidate?.goals, activityHistory: candidate?.activityHistory
  });
  v22EnsureState(candidate);
  const after = JSON.stringify({
    adaptiveMode: candidate?.adaptiveMode, energy: candidate?.energy, adaptiveEnabled: candidate?.adaptiveEnabled,
    celebrate: candidate?.celebrate, goals: candidate?.goals, activityHistory: candidate?.activityHistory
  });
  if (before !== after) {
    base.repairs = Math.max(0, Number(base.repairs) || 0) + 1;
    base.details = [...(base.details || []), 'repaired V25 guidance state'].slice(0,24);
    smartIntegritySnapshot = { checkedAt: Date.now(), repairs: base.repairs, details: base.details };
  }
  return base;
};

function v22LoadRuntimeStats() {
  let parsed = {};
  try {
    const raw = localStorage.getItem(V22_RUNTIME_KEY) || localStorage.getItem(V22_LEGACY_RUNTIME_KEY);
    parsed = v22SafeJsonParse(raw, {}) || {};
  } catch {
    parsed = {};
  }
  return {
    commits: Math.max(0, Number(parsed?.commits) || 0),
    rollbacks: Math.max(0, Number(parsed?.rollbacks) || 0),
    conflicts: Math.max(0, Number(parsed?.conflicts) || 0),
    lastCommitAt: Math.max(0, Number(parsed?.lastCommitAt) || 0)
  };
}
let v22RuntimeStats = v22LoadRuntimeStats();
function v22SaveRuntimeStats() { try { localStorage.setItem(V22_RUNTIME_KEY, JSON.stringify(v22RuntimeStats)); } catch {} }

function v22ReadLease() { try { return v22SafeJsonParse(localStorage.getItem(V22_TX_LEASE_KEY), null); } catch { return null; } }
function v22AcquireLease(label = 'transaction') {
  const now = Date.now();
  try {
    const existing = v22ReadLease();
    if (existing && existing.owner !== V22_TAB_ID && Number(existing.expiresAt) > now) return false;
    const lease = { owner: V22_TAB_ID, label: String(label).slice(0,80), nonce: Math.random().toString(36).slice(2), expiresAt: now + V22_LEASE_MS };
    localStorage.setItem(V22_TX_LEASE_KEY, JSON.stringify(lease));
    const confirmed = v22ReadLease();
    return confirmed?.owner === V22_TAB_ID && confirmed?.nonce === lease.nonce;
  } catch {
    // If localStorage itself is unavailable, save() will reject the commit through its health flag.
    return true;
  }
}
function v22ReleaseLease() {
  try {
    const lease = v22ReadLease();
    if (lease?.owner === V22_TAB_ID) localStorage.removeItem(V22_TX_LEASE_KEY);
  } catch {}
}

// V42 removed automatic cross-tab state replacement. A save conflict now requires
// explicit export/reload so in-progress changes are never silently discarded.

function v22StateChecksum(candidate = state) { return stateChecksum32(JSON.stringify(candidate)); }
function v22ClearUndo() { try { sessionStorage.removeItem(V22_UNDO_KEY); } catch {} }
function v22StoreUndo(beforeState, afterState, entry) {
  try {
    sessionStorage.setItem(V22_UNDO_KEY, JSON.stringify({
      beforeState, afterChecksum: v22StateChecksum(afterState), historyId: entry.id,
      label: entry.label, createdAt: Date.now()
    }));
  } catch {}
}
function v22ReadUndo() { try { return v22SafeJsonParse(sessionStorage.getItem(V22_UNDO_KEY), null); } catch { return null; } }
function v22UndoAvailable() {
  const undo = v22ReadUndo();
  if (!undo?.beforeState || !undo.afterChecksum || Date.now() - Number(undo.createdAt || 0) > 15 * 60 * 1000) return false;
  const last = state.activityHistory?.[state.activityHistory.length - 1];
  return last?.id === undo.historyId && v22StateChecksum(state) === undo.afterChecksum;
}

function v22RunTransaction(label, mutate, { clearUndo = true, meaningful = false } = {}) {
  if (v22TxBusy) {
    v22RuntimeStats.conflicts += 1; v22SaveRuntimeStats();
    v22LastTransaction = { ok: false, at: Date.now(), label, message: 'Another transaction is already running.' };
    toast('One action at a time — try again.');
    return { ok: false, error: 'busy' };
  }
  if (!v22AcquireLease(label)) {
    v22RuntimeStats.conflicts += 1; v22SaveRuntimeStats();
    v22LastTransaction = { ok: false, at: Date.now(), label, message: 'Another SPARK tab is saving.' };
    toast('Another SPARK tab is saving. Try again in a moment.');
    return { ok: false, error: 'lease' };
  }
  v22TxBusy = true;
  // V42: never replace this tab's in-memory state with another tab's save
  // just before a user action. The older auto-sync could discard unsaved UI work.
  let differentPrimary = primaryStorageHealth.concurrentChange;
  try { differentPrimary ||= localStorage.getItem(STORAGE_KEY) !== expectedPrimaryRaw; }
  catch { differentPrimary = true; }
  if (differentPrimary) {
    primaryStorageHealth.concurrentChange = true;
    primaryStorageHealth.lastError = 'Another tab changed SPARK data (or browser storage is unavailable). Export this tab or reload the newer save.';
    if (typeof sparkShowConcurrentWarning === 'function') sparkShowConcurrentWarning();
    v22RuntimeStats.conflicts += 1; v22SaveRuntimeStats();
    v22LastTransaction = {ok:false,at:Date.now(),label,message:primaryStorageHealth.lastError};
    v22TxBusy = false;
    v22ReleaseLease();
    return {ok:false,error:'external-update'};
  }
  const before = v22Clone(state);
  try {
    const result = mutate?.(state) || {};
    smartRepairState(state, { silent: true });
    // Confirm our lease again just before the primary write.
    const lease = v22ReadLease();
    if (lease && lease.owner !== V22_TAB_ID && Number(lease.expiresAt) > Date.now()) throw new Error('Write lease changed before commit.');
    primaryStorageHealth.localStorageAvailable = true;
    const committed = save({ reason: `v23:${label}` });
    if (!committed || !primaryStorageHealth.localStorageAvailable) throw new Error(primaryStorageHealth.lastError || 'Primary save failed.');
    v22RuntimeStats.commits += 1;
    v22RuntimeStats.lastCommitAt = Date.now();
    v22SaveRuntimeStats();
    v22LastTransaction = { ok: true, at: Date.now(), label, message: '' };
    if (clearUndo && !meaningful) v22ClearUndo();
    return { ok: true, result, before, after: v22Clone(state) };
  } catch (error) {
    state = normalizeState({ ...freshState(), ...before });
    v22EnsureState(state);
    v22RuntimeStats.rollbacks += 1; v22SaveRuntimeStats();
    v22LastTransaction = { ok: false, at: Date.now(), label, message: String(error?.message || error) };
    // No extra save here: the failed transaction must not write over another tab.
    // The in-memory rollback is kept local; persistence was either not attempted
    // or explicitly reported as failed by save().
    toast('That action could not be saved. Your previous in-memory state was restored.');
    return { ok: false, error };
  } finally {
    v22TxBusy = false;
    v22ReleaseLease();
  }
}

function v22AppendHistory(type, label, xp, coins, meta = {}) {
  const now = new Date();
  const entry = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,
    type, label: String(label || type).slice(0,80), at: Date.now(),
    xp: Math.max(0, Math.round(Number(xp) || 0)), coins: Math.max(0, Math.round(Number(coins) || 0)),
    feedback: null, ratedAt: 0,
    energy: ['low','normal','high'].includes(state.energy) ? state.energy : 'normal',
    mode: ['auto','momentum','focus','recovery','winddown'].includes(state.adaptiveMode) ? state.adaptiveMode : 'auto',
    timeBucket: typeof v25TimeBucket === 'function' ? v25TimeBucket(now) : (now.getHours() < 6 ? 'night' : now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'day' : now.getHours() < 22 ? 'evening' : 'night'),
    duration: Math.max(0, Math.round(Number(meta.duration) || 0)),
    source: String(meta.source || '').slice(0,40)
  };
  state.activityHistory.push(entry);
  state.activityHistory = state.activityHistory.slice(-V22_HISTORY_LIMIT);
  return entry;
}

function v22AddXpCoinsNoSave(xp, coins) {
  const xpValue = Math.max(0, Math.round(Number(xp) || 0));
  const coinValue = Math.max(0, Math.round(Number(coins) || 0));
  const key = localDateKey();
  state.coins += coinValue;
  state.xp += xpValue;
  if (xpValue) {
    state.dailyXp[key] = Math.max(0, Number(state.dailyXp[key]) || 0) + xpValue;
    const stats = todayStats(true);
    stats.xp = Math.max(0, Number(stats.xp) || 0) + xpValue;
  }
  return { xp: xpValue, coins: coinValue };
}

function v22UnlockAchievementsNoSave() {
  const unlocked = [];
  achievements.forEach(a => {
    if (!a.test(state) || state.achievementUnlocks[a.id]) return;
    state.achievementUnlocks[a.id] = Date.now();
    state.coins += a.rewardCoins;
    unlocked.push(a);
  });
  return unlocked;
}

function commitMeaningfulActionV22({ type, label, xp = 0, coins = 0, anchor = null, mutate = null, meta = {}, quiet = false } = {}) {
  if (!['quick','focus','reset','mood'].includes(type)) return { ok: false, error: 'invalid-type' };
  const effects = { streak: null, comeback: false, perfect: false, level: null, achievements: [], entry: null };
  const tx = v22RunTransaction(`action:${type}`, () => {
    const key = localDateKey();
    const beforeLevel = levelInfo()[0];
    const alreadyActive = state.activeDays.includes(key);
    mutate?.(state);

    if (!alreadyActive) {
      const missed = typeof missedFullDaysBeforeToday === 'function' ? missedFullDaysBeforeToday() : 0;
      if (missed >= 2 && !state.comebackClaims[key]) {
        state.comebackClaims[key] = true;
        v22AddXpCoinsNoSave(20, 35);
        effects.comeback = true;
      }
      markActiveDay();
    }

    const baseReward = v22AddXpCoinsNoSave(xp, coins);

    if (!alreadyActive && !state.streakCelebratedDates[key]) {
      const days = streak();
      let streakCoins = Math.min(60, 5 + days * 2);
      const milestones = [3,7,14,30];
      if (milestones.includes(days) && !state.streakMilestonesClaimed[String(days)]) {
        const extra = days <= 7 ? days * 10 : Math.min(200, days * 6);
        state.streakMilestonesClaimed[String(days)] = true;
        streakCoins += extra;
      }
      state.streakCelebratedDates[key] = days;
      state.coins += streakCoins;
      effects.streak = { days, coins: streakCoins };
    }

    if (balancedDayCount() >= 4 && !state.balancedDays[key]) {
      state.balancedDays[key] = true;
      v22AddXpCoinsNoSave(30, 60);
      effects.perfect = true;
    }

    effects.achievements = v22UnlockAchievementsNoSave();
    const afterLevel = levelInfo()[0];
    if (afterLevel > beforeLevel) {
      const reward = 50 + afterLevel * 10;
      state.coins += reward;
      effects.level = { level: afterLevel, coins: reward };
    }
    effects.entry = v22AppendHistory(type, label, baseReward.xp, baseReward.coins, meta);
    return effects;
  }, { meaningful: true, clearUndo: false });

  if (!tx.ok) return tx;
  v22StoreUndo(tx.before, tx.after, effects.entry);
  if (typeof noteSmartAction === 'function') noteSmartAction(type);
  if (typeof noteBackupActivity === 'function') noteBackupActivity(type);
  render();
  if (currentView === 'rewards') renderRewardCenter({ forceLists: true });
  if (quiet) return tx;
  showRewardBurst({ xp, coins, label, anchor });
  // V25: grant every reward, but show at most one major ceremony per action.
  const majorRewards = [];
  if (effects.level) majorRewards.push({ priority:5, run:() => showLevelReward(effects.level.level, effects.level.coins), label:`Level ${effects.level.level}` });
  if (effects.achievements.length) majorRewards.push({ priority:4, run:() => { achievementCeremonyQueue.push(effects.achievements[0]); playNextAchievementCeremony(); }, label:effects.achievements[0].name });
  if (effects.perfect) majorRewards.push({ priority:3, run:() => showCeremony($('#balancedDayCeremony'), 2200), label:'Balanced Day' });
  if (effects.comeback) majorRewards.push({ priority:2, run:() => showCeremony($('#comebackCeremony'), 2200), label:'Comeback' });
  if (effects.streak?.days >= 2) majorRewards.push({ priority:1, run:() => showStreakCeremony(effects.streak.days, effects.streak.coins), label:`${effects.streak.days}-day streak` });
  majorRewards.sort((a,b) => b.priority-a.priority);
  if (state.celebrate !== false && majorRewards[0]) setTimeout(() => majorRewards[0].run(), 260);
  const hiddenBonusCount = Math.max(0, majorRewards.length - 1) + Math.max(0, effects.achievements.length - 1);
  if (hiddenBonusCount) setTimeout(() => toast(`+${hiddenBonusCount} more reward${hiddenBonusCount === 1 ? '' : 's'} added quietly`), 650);
  if (typeof v25QueueFeedback === 'function' && effects.entry) v25QueueFeedback(effects.entry.id);
  haptic([8,28,8]);
  return tx;
}

function v22GrantPassiveRewardAtomic({ xp = 0, coins = 0, label = 'Reward', anchor = null, reason = 'reward', mutate = null, showBurst = true } = {}) {
  const effects = { level: null, achievements: [] };
  const tx = v22RunTransaction(reason, () => {
    const beforeLevel = levelInfo()[0];
    mutate?.(state);
    v22AddXpCoinsNoSave(xp, coins);
    effects.achievements = v22UnlockAchievementsNoSave();
    const afterLevel = levelInfo()[0];
    if (afterLevel > beforeLevel) {
      const reward = 50 + afterLevel * 10;
      state.coins += reward;
      effects.level = { level: afterLevel, coins: reward };
    }
    return effects;
  });
  if (!tx.ok) return tx;
  render();
  if (showBurst) showRewardBurst({ xp, coins, label, anchor });
  // V25: passive claims also show at most one major overlay. Chest callers own
  // their chest ceremony, so level/achievement overlays stay quiet for that event.
  const chestOwnsCeremony = reason === 'daily-chest' || reason === 'weekly-chest';
  const passiveMajors = [];
  if (effects.level) passiveMajors.push({ priority:2, run:() => showLevelReward(effects.level.level, effects.level.coins), label:`Level ${effects.level.level}` });
  if (effects.achievements.length) passiveMajors.push({ priority:1, run:() => { achievementCeremonyQueue.push(effects.achievements[0]); playNextAchievementCeremony(); }, label:effects.achievements[0].name });
  passiveMajors.sort((a,b) => b.priority-a.priority);
  if (!chestOwnsCeremony && state.celebrate !== false && passiveMajors[0]) setTimeout(() => passiveMajors[0].run(), 220);
  const quietPassiveCount = Math.max(0, passiveMajors.length - (chestOwnsCeremony ? 0 : 1)) + Math.max(0, effects.achievements.length - 1);
  if (quietPassiveCount) setTimeout(() => toast(`+${quietPassiveCount} extra reward${quietPassiveCount === 1 ? '' : 's'} added quietly`), 600);
  return tx;
}

// Replace passive reward helpers with one-save versions.
grantPassiveReward = function({ xp = 0, coins = 0, label = 'Reward', anchor = null, reason = 'passive-reward', showBurst = true } = {}) {
  const tx = v22GrantPassiveRewardAtomic({ xp, coins, label, anchor, reason, showBurst });
  return tx.ok ? { xp: Math.max(0, Math.round(Number(xp)||0)), coins: Math.max(0, Math.round(Number(coins)||0)), levelCoins: tx.result?.level?.coins || 0 } : { xp:0, coins:0, levelCoins:0 };
};

// Daily / weekly claims are explicit and atomic. Chests stay available until tapped.
claimMission = function(id, anchor) {
  const mission = getDailyMissions().find(m => m.id === id);
  if (!mission) return;
  if (missionProgress(mission) < mission.target) return toast('Finish the mission first');
  const claims = missionClaimsToday();
  if (claims[id]) return;
  const tx = v22GrantPassiveRewardAtomic({
    xp: mission.xp, coins: mission.coins, label: mission.name, anchor, reason: 'daily-mission-claim',
    mutate: () => { missionClaimsToday(true)[id] = true; }
  });
  if (tx.ok) { successTone(); celebrate(18); renderRewardCenter({ forceLists: true }); }
};

checkDailyMissionBonus = function() { renderRewardCenter({ forceLists: currentView === 'rewards' }); };
function v22ClaimDailyChest(anchor = $('#dailyBonusCard')) {
  const key = localDateKey();
  if (state.dailyBonuses[key]) return;
  if (claimedMissionCount() < getDailyMissions().length) return toast('Claim all Daily Missions first.');
  const tx = v22GrantPassiveRewardAtomic({ xp:25, coins:50, label:'Daily chest', anchor, reason:'daily-chest', showBurst:false, mutate:() => { state.dailyBonuses[key] = true; } });
  if (tx.ok) { showRewardBurst({ xp:25, coins:50, label:'Daily chest', anchor }); showDailyBonusCeremony(); celebrate(70); successTone(); renderRewardCenter({ forceLists:true }); }
}

claimWeeklyMission = function(id, anchor) {
  const mission = WEEKLY_MISSIONS.find(m => m.id === id);
  if (!mission) return;
  if (weeklyProgress(mission) < mission.target) return toast('Finish the weekly challenge first');
  const claims = weeklyClaimsThisWeek();
  if (claims[id]) return;
  const tx = v22GrantPassiveRewardAtomic({
    xp: mission.xp, coins: mission.coins, label: mission.name, anchor, reason:'weekly-mission-claim',
    mutate: () => { weeklyClaimsThisWeek(true)[id] = true; }
  });
  if (tx.ok) { successTone(); celebrate(24); renderRewardCenter({ forceLists:true }); }
};
checkWeeklyBonus = function() { renderRewardCenter({ forceLists: currentView === 'rewards' }); };
function v22ClaimWeeklyChest(anchor = $('#weeklyBonusCard')) {
  const key = weekKey();
  if (state.weeklyBonuses[key]) return;
  if (weeklyClaimedCount() < WEEKLY_MISSIONS.length) return toast('Claim every Weekly Challenge first.');
  const tx = v22GrantPassiveRewardAtomic({ xp:100, coins:180, label:'Weekly chest', anchor, reason:'weekly-chest', showBurst:false, mutate:() => { state.weeklyBonuses[key] = true; } });
  if (tx.ok) { showRewardBurst({ xp:100, coins:180, label:'Weekly chest', anchor }); showCeremony($('#weeklyBonusCeremony'), 2300); celebrate(90); successTone(); renderRewardCenter({ forceLists:true }); }
}

// Balanced Day is already committed inside a meaningful action transaction.
checkBalancedDayBonus = function() {};

// Store actions now use the same lease + rollback guard.
purchaseOrEquipStoreItem = function(id, anchor) {
  const item = storeItem(id);
  if (!item) return;
  const wasOwned = state.ownedItems.includes(id);
  const wasEquipped = isEquipped(item);
  if (!wasOwned && state.coins < item.price) {
    toast(`Need ${item.price - state.coins} more coins`);
    return;
  }
  const tx = v22RunTransaction(`store:${id}`, () => {
    if (isEquipped(item)) { state.equipped[item.type] = ''; return { unequipped: true, purchased: false }; }
    let purchased = false;
    if (!state.ownedItems.includes(id)) {
      state.coins -= item.price;
      state.ownedItems.push(id);
      purchased = true;
    }
    state.equipped[item.type] = id;
    return { equipped: true, purchased };
  });
  if (!tx.ok) return;
  applyStoreCosmetics(); renderStore(); renderCoinBalance();
  if (tx.result?.unequipped) toast(`${item.name} unequipped`);
  else if (tx.result?.purchased) { toast(`${item.name} purchased & equipped`); showRewardBurst({ label:'Unlocked', anchor }); }
  else toast(`${item.name} equipped`);
};

// Celebration preference is independent from interface motion.
const v22BaseCelebrate = celebrate;
celebrate = function(count = 42) { if (state.celebrate === false) return; return v22BaseCelebrate(count); };
const v22BaseShowLevelReward = showLevelReward;
showLevelReward = function(level, coins = 0) { if (state.celebrate === false) return; return v22BaseShowLevelReward(level, coins); };
const v22BaseShowCeremony = showCeremony;
showCeremony = function(node, duration = 1800, done = null) {
  if (state.celebrate === false) { done?.(); return; }
  return v22BaseShowCeremony(node, duration, done);
};
const v22BasePlayNextAchievementCeremony = playNextAchievementCeremony;
playNextAchievementCeremony = function() {
  if (state.celebrate === false) {
    achievementCeremonyQueue.length = 0;
    achievementCeremonyBusy = false;
    return;
  }
  return v22BasePlayNextAchievementCeremony();
};

function v22ModeProfile(now = new Date()) {
  if (state.adaptiveEnabled === false) return { selected:'off', effective:'balanced', label:'Adaptive off', reason:'Recommendations use only unfinished progress and your weekly goals.' };
  const selected = state.adaptiveMode || 'auto';
  if (selected !== 'auto') {
    const labels = { momentum:'Momentum', focus:'Deep Focus', recovery:'Recovery', winddown:'Wind-down' };
    const descriptions = {
      momentum:'Manual mode: favor the smallest action that creates momentum.',
      focus:'Manual mode: prioritize focused work without changing your missions.',
      recovery:'Manual mode: favor breathing and mood before demanding work.',
      winddown:'Manual mode: favor a calm check-in and reset for the evening.'
    };
    return { selected, effective:selected, label:labels[selected], reason:descriptions[selected] };
  }
  const hour = now.getHours();
  const energy = state.energy || 'normal';
  let effective = 'momentum';
  if (hour >= 21 || hour < 6) effective = 'winddown';
  else if (energy === 'low') effective = 'recovery';
  else if (hour >= 10 && hour < 17) effective = 'focus';
  else if (energy === 'high' && hour >= 7 && hour < 20) effective = hour >= 10 && hour < 18 ? 'focus' : 'momentum';
  const labels = { momentum:'Momentum', focus:'Deep Focus', recovery:'Recovery', winddown:'Wind-down' };
  return {
    selected:'auto', effective, label:`Auto → ${labels[effective]}`,
    reason: `Auto selected ${labels[effective]} from ${energy} energy and the current time. Your missions stay unchanged.`
  };
}

function v22ActionDefs() {
  return {
    quick:{ icon:'⚡', title:'Do a Quick Win', reason:'The fastest way to create momentum.' },
    focus:{ icon:'◎', title:'Start a Focus Sprint', reason:'A focus sprint matched to your chosen duration can move the day forward.' },
    reset:{ icon:'🍃', title:'Take a Breathing Reset', reason:'Lower the noise before your next move.' },
    mood:{ icon:'🙂', title:'Check in with your mood', reason:'Notice your state before choosing what comes next.' }
  };
}

getSmartNextMove = function(now = new Date()) {
  const defs = v22ActionDefs();
  const scores = Object.fromEntries(Object.keys(defs).map(key => [key, { key, score: 40, reasons: [] }]));
  const daily = getDailyMissions(now);
  daily.forEach(m => {
    const key = m.field === 'wins' ? 'quick' : m.field === 'focusSessions' ? 'focus' : m.field === 'resetSeconds' ? 'reset' : m.field === 'moodCheckins' ? 'mood' : '';
    if (!key || missionProgress(m) >= m.target) return;
    scores[key].score += 22; scores[key].reasons.push(`Advances today’s ${m.name} mission.`);
    const step = m.field === 'resetSeconds' ? Math.min(30, Number(state.breathDuration)||30) : 1;
    if (missionProgress(m) + step >= m.target) { scores[key].score += 10; scores[key].reasons.unshift('Can finish a Daily Mission now.'); }
  });
  WEEKLY_MISSIONS.forEach(m => {
    const key = m.field === 'wins' ? 'quick' : m.field === 'focusSessions' ? 'focus' : m.field === 'resetSeconds' ? 'reset' : 'mood';
    if (weeklyProgress(m) < m.target) { scores[key].score += 6; scores[key].reasons.push(`Moves ${m.name} forward this week.`); }
  });

  const t = todayStats();
  const missing = { quick:t.wins<1, focus:t.focusSessions<1, reset:t.resetSeconds<30, mood:t.moodCheckins<1 };
  const missingKeys = Object.keys(missing).filter(k => missing[k]);
  missingKeys.forEach(k => { scores[k].score += 13; scores[k].reasons.push('Fills a missing Balanced Day category.'); });
  if (missingKeys.length === 1) { scores[missingKeys[0]].score += 24; scores[missingKeys[0]].reasons.unshift('Completes your Balanced Day.'); }

  const ws = weeklyStats();
  const goalMap = { quick:['wins',ws.wins], focus:['focus',ws.focusSessions], reset:['reset',Math.floor(ws.resetSeconds/60)], mood:['mood',ws.moodCheckins] };
  Object.entries(goalMap).forEach(([key,[goalKey,value]]) => {
    const target = Math.max(1, Number(state.goals?.[goalKey]) || 1);
    if (value < target) { const gap = 1 - Math.min(1, value/target); scores[key].score += Math.round(4 + gap*8); scores[key].reasons.push(`Helps your weekly ${goalKey} goal.`); }
  });

  const profile = v22ModeProfile(now);
  if (state.adaptiveEnabled !== false) {
    const bias = {
      momentum:{ quick:28, focus:5, reset:2, mood:2 },
      focus:{ quick:4, focus:31, reset:0, mood:0 },
      recovery:{ quick:1, focus:-18, reset:31, mood:20 },
      winddown:{ quick:-2, focus:-24, reset:23, mood:29 }
    }[profile.effective] || {quick:0,focus:0,reset:0,mood:0};
    Object.entries(bias).forEach(([k,v]) => { scores[k].score += v; });
    const preferred = Object.entries(bias).sort((a,b)=>b[1]-a[1])[0]?.[0];
    if (preferred && scores[preferred]) scores[preferred].reasons.unshift(`${profile.label} currently favors this action.`);
  }

  const recent = (state.activityHistory || []).slice(-3).reverse();
  recent.forEach((row,index) => { if (scores[row.type]) scores[row.type].score -= index === 0 ? 13 : 5; });
  if (t.moodCheckins >= 1 && profile.effective !== 'winddown') scores.mood.score -= 10;
  if (!state.activeDays.includes(localDateKey(now))) { scores.quick.score += 8; scores.quick.reasons.push('Starts today with the smallest clean step.'); }

  const ranked = Object.values(scores).sort((a,b)=>b.score-a.score || a.key.localeCompare(b.key));
  const best = ranked[0];
  const second = ranked[1];
  const separation = Math.max(0, best.score - second.score);
  const fit = Math.max(70, Math.min(99, Math.round(80 + Math.min(19, separation * .8))));
  return { ...defs[best.key], key:best.key, score:best.score, fit, reason:best.reasons[0] || defs[best.key].reason, ranked, profile };
};

function v22MaxStreak() {
  const days = [...new Set((state.activeDays || []).filter(isValidLocalDateKey))].sort();
  if (!days.length) return 0;
  let max = 1, run = 1;
  for (let i=1;i<days.length;i++) {
    const diff = localDateOrdinal(days[i]) - localDateOrdinal(days[i-1]);
    run = diff === 1 ? run + 1 : 1;
    max = Math.max(max, run);
  }
  return max;
}

function v22ProfileStats() {
  const cutoff = Date.now() - 28*86400000;
  const history = (state.activityHistory || []).filter(x => x.at >= cutoff);
  const counts = { quick:0, focus:0, reset:0, mood:0 };
  history.forEach(x => { if (counts[x.type] != null) counts[x.type] += 1; });
  const total = history.length;
  const active28 = (state.activeDays || []).filter(k => new Date(`${k}T12:00:00`).getTime() >= cutoff).length;
  const adherence = Math.min(100, Math.round(active28 / 28 * 100));
  const difficulty = adherence >= 70 && total >= 24 ? 'Stretch' : adherence < 25 && total < 8 ? 'Light' : 'Balanced';
  return { counts, total, active28, adherence, difficulty };
}

function v22RenderIntelligence() {
  const profile = v22ModeProfile();
  $('#adaptiveModeLabel') && ($('#adaptiveModeLabel').textContent = profile.label);
  $('#adaptiveModeDetail') && ($('#adaptiveModeDetail').textContent = profile.reason);
  if (currentView !== 'insights') return;
  const pstats = v22ProfileStats();
  $('#insightModeTitle') && ($('#insightModeTitle').textContent = profile.selected === 'off' ? 'Guided mode is off' : profile.label);
  $('#insightModeText') && ($('#insightModeText').textContent = profile.selected === 'off' ? 'Your goals still guide suggestions. To use mode and energy, turn on guided recommendations in Settings.' : profile.reason);
  $('#adaptiveConfidence') && ($('#adaptiveConfidence').textContent = state.adaptiveEnabled === false ? 'Off' : profile.selected === 'auto' ? 'Automatic' : 'Manual');
  $('#adaptiveDifficultyBadge') && ($('#adaptiveDifficultyBadge').textContent = pstats.difficulty);
  $('#adaptiveProfileNote') && ($('#adaptiveProfileNote').textContent = pstats.total ? `Based on ${pstats.total} actions across the last 28 days. This is an activity summary, not a validated psychological score; missions do not move.` : 'Start using SPARK and your 28-day pattern will appear here.');
  $('#engineHealthLabel') && ($('#engineHealthLabel').textContent = v22LastTransaction.label === 'startup' ? 'No save attempted this session' : (v22LastTransaction.ok ? 'Last change saved' : 'Last change not saved'));
  $('#engineHealthDot')?.classList.toggle('warn', !v22LastTransaction.ok);

  $$('.adaptive-mode-select').forEach(select => { if (select.value !== state.adaptiveMode) select.value = state.adaptiveMode; select.disabled = state.adaptiveEnabled === false; });
  $$('button[data-adaptive-mode]').forEach(btn => { const active = btn.dataset.adaptiveMode === state.adaptiveMode; btn.setAttribute('aria-pressed', String(active)); btn.classList.toggle('active', active); btn.disabled = state.adaptiveEnabled === false; });
  $$('button[data-energy]').forEach(btn => { const active = btn.dataset.energy === state.energy; btn.setAttribute('aria-pressed', String(active)); btn.classList.toggle('active', active); });

  const pg = $('#adaptiveProfileGrid');
  if (pg) pg.innerHTML = [
    ['⚡','Quick wins',pstats.counts.quick], ['◎','Focus',pstats.counts.focus], ['🍃','Resets',pstats.counts.reset], ['🙂','Mood',pstats.counts.mood]
  ].map(([i,l,v]) => `<div><span>${sparkUiIcon(i)}</span><b>${v}</b><small>${l}</small></div>`).join('');

  const ws = weeklyStats();
  const weekXp = Math.max(0, Number(ws.xp)||0);
  const reviewStats = $('#weeklyReviewStats');
  if (reviewStats) reviewStats.innerHTML = [
    ['⚡',ws.wins,'wins'],['◎',ws.focusSessions,'focus'],['🍃',`${Math.floor(ws.resetSeconds/60)}m`,'reset'],['🙂',ws.moodCheckins,'mood']
  ].map(([i,v,l]) => `<div><span>${sparkUiIcon(i)}</span><b>${v}</b><small>${l}</small></div>`).join('');
  const weekTotal = ws.wins + ws.focusSessions + ws.moodCheckins + Math.floor(ws.resetSeconds/30);
  $('#weeklyReviewTrend') && ($('#weeklyReviewTrend').textContent = weekTotal >= 12 ? 'Strong' : weekTotal >= 5 ? 'Building' : 'Starting');
  const bestType = [['Quick Wins',ws.wins],['Focus',ws.focusSessions],['Mood',ws.moodCheckins],['Reset',Math.floor(ws.resetSeconds/60)]].sort((a,b)=>b[1]-a[1])[0];
  $('#weeklyReviewInsight') && ($('#weeklyReviewInsight').textContent = weekTotal ? `${bestType[0]} led your week. ${weekXp} XP earned so far — keep the next step small and repeatable.` : 'Complete a few actions and SPARK will surface a useful weekly pattern.');

  const goals = state.goals;
  [['goalWins','wins'],['goalFocus','focus'],['goalReset','reset'],['goalMood','mood']].forEach(([id,key]) => { const el=$(`#${id}`); if (el && document.activeElement !== el) el.value = goals[key]; });
  const gp = { wins:ws.wins, focus:ws.focusSessions, reset:Math.floor(ws.resetSeconds/60), mood:ws.moodCheckins };
  [['goalWinsProgress','wins'],['goalFocusProgress','focus'],['goalResetProgress','reset'],['goalMoodProgress','mood']].forEach(([id,key]) => { const el=$(`#${id}`); if(el) el.textContent=`${gp[key]}/${goals[key]}`; });
  const overall = Math.round(Object.keys(gp).reduce((sum,key)=>sum + Math.min(1,gp[key]/Math.max(1,goals[key])),0)/4*100);
  $('#goalsOverall') && ($('#goalsOverall').textContent = `${overall}%`);

  const pb = $('#personalBestsGrid');
  if (pb) {
    const bestXp = Math.max(0, ...Object.values(state.dailyXp || {}).map(v=>Number(v)||0));
    pb.innerHTML = [
      ['🔥',v22MaxStreak(),'best streak'],['⭐',bestXp,'best XP day'],['🌟',Object.keys(state.balancedDays||{}).length,'balanced days'],['◎',state.focusSessions,'focus sprints']
    ].map(([i,v,l])=>`<div><span>${sparkUiIcon(i)}</span><b>${v}</b><small>${l}</small></div>`).join('');
  }
  v22RenderActivityHistory();
}

const v22ActivityDateFormatter = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
function v22RenderActivityHistory() {
  const list = $('#activityHistory');
  if (list) {
    const rows = (state.activityHistory || []).slice(-8).reverse();
    list.innerHTML = rows.length ? rows.map(row => {
      const icons = {quick:'⚡',focus:'◎',reset:'🍃',mood:'🙂'};
      const date = new Date(row.at);
      const time = Number.isFinite(date.getTime()) ? v22ActivityDateFormatter.format(date) : 'Date unavailable';
      const xp = Math.max(0, Math.min(1000000000, Number(row.xp) || 0));
      const coins = Math.max(0, Math.min(1000000000, Number(row.coins) || 0));
      return `<div class="activity-row"><span>${sparkUiIcon(icons[row.type]||'✦')}</span><div><b>${v25EscapeHtml(row.label)}</b><small>${time}</small></div><em>+${xp} XP · +${coins} coins</em></div>`;
    }).join('') : '<div class="empty-state"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-spark"></use></svg></span><b>No activity yet</b><small>Your completed actions will appear here.</small></div>';
  }
  const undo = $('#undoLastAction');
  if (undo) { undo.disabled = !v22UndoAvailable(); undo.title = undo.disabled ? 'Undo is available only immediately after your latest action.' : 'Restore the state from before your latest action.'; }
}

function v22SaveGoals() {
  const next = {
    wins: Number($('#goalWins')?.value), focus: Number($('#goalFocus')?.value),
    reset: Number($('#goalReset')?.value), mood: Number($('#goalMood')?.value)
  };
  const tx = v22RunTransaction('save-goals', () => { state.goals = next; v22EnsureState(state); });
  if (tx.ok) { render(); toast('Weekly goals saved.'); }
}

function v22UndoLastAction() {
  const undo = v22ReadUndo();
  if (!v22UndoAvailable()) { v22ClearUndo(); v22RenderActivityHistory(); return toast('Undo is no longer available.'); }
  const tx = v22RunTransaction('undo-last-action', () => {
    state = normalizeState({ ...freshState(), ...v22Clone(undo.beforeState) });
    v22EnsureState(state);
  }, { clearUndo:false });
  if (!tx.ok) return;
  v22ClearUndo();
  // Undo reverses one meaningful action, so the external-backup reminder should
  // not keep counting an action the user explicitly removed.
  try {
    if (typeof backupMeta === 'object' && backupMeta && Number(backupMeta.actionCount) > 0) {
      backupMeta.actionCount = Math.max(0, Number(backupMeta.actionCount) - 1);
      if (typeof saveBackupMeta === 'function') saveBackupMeta();
    }
  } catch {}
  if (typeof resetActionRuntimeFromState === 'function') resetActionRuntimeFromState();
  if (typeof applyStoreCosmetics === 'function') applyStoreCosmetics();
  render();
  if (typeof createAutoSnapshot === 'function') createAutoSnapshot('after undo', true);
  toast(`Undid ${undo.label}.`);
}

async function v22RunDiagnostics({ announce = true } = {}) {
  const checks = [];
  let primaryOk = false;
  try { primaryOk = Boolean(validateIncomingPrimary(localStorage.getItem(STORAGE_KEY))); } catch {}
  checks.push(['Primary save', primaryOk, primaryOk ? 'Checksum verified' : 'Missing or invalid']);
  let idbOk = false;
  try { const db = await openDataSafetyDb(); idbOk = Boolean(db); } catch {}
  checks.push(['Recovery storage', idbOk, idbOk ? 'IndexedDB ready' : 'Unavailable']);
  checks.push(['Transactions', !v22TxBusy, v22TxBusy ? 'Busy' : `${v22RuntimeStats.commits} safe commits`]);
  const timerOk = !(focusTimerId && !focusDeadline) && !(breathTimerId && !breathDeadline) && !(quickTimerId && !quickDeadline);
  checks.push(['Timer watchdog', timerOk, timerOk ? 'Runtime timers coherent' : 'Timer state repaired']);
  if (!timerOk) {
    if (focusTimerId && !focusDeadline) pauseFocus();
    if (breathTimerId && !breathDeadline) stopBreath(false,{resetCounter:true});
    if (quickTimerId && !quickDeadline) stopQuickTimer();
  }
  const repair = smartRepairState(state,{silent:true});
  if (repair.repairs) save({skipRepair:true, reason:'v23-diagnostics-repair'});
  checks.push(['State integrity', repair.repairs === 0, repair.repairs ? `${repair.repairs} issue(s) repaired` : 'No inconsistencies found']);
  const score = Math.round(checks.filter(x=>x[1]).length/checks.length*100);
  const grid = $('#systemDiagnosticsGrid');
  if (grid) grid.innerHTML = checks.map(([name,ok,detail])=>`<div class="diagnostic-row ${ok?'ok':'warn'}"><span role="img" aria-label="${ok?'Passed':'Needs attention'}">${sparkUiIcon(ok?'check':'alert')}</span><div><b>${name}</b><small>${detail}</small></div></div>`).join('');
  $('#systemHealthScore') && ($('#systemHealthScore').textContent = `${score}%`);
  $('#reliabilityHealthStatus') && ($('#reliabilityHealthStatus').textContent = score === 100 ? 'Healthy' : 'Recovered');
  $('#reliabilityHealthDetail') && ($('#reliabilityHealthDetail').textContent = `${v22RuntimeStats.commits} commits · ${v22RuntimeStats.rollbacks} rollbacks · ${v22RuntimeStats.conflicts} conflicts`);
  if (announce) toast(score === 100 ? 'Full diagnostics passed.' : `Diagnostics completed at ${score}%.`);
  render();
  return { score, checks };
}

// Bonus buttons are manual fallback/claim affordances.
$('#dailyBonusCard')?.addEventListener('click', () => v22ClaimDailyChest());
$('#weeklyBonusCard')?.addEventListener('click', () => v22ClaimWeeklyChest());
$('#saveGoals')?.addEventListener('click', v22SaveGoals);
$('#undoLastAction')?.addEventListener('click', v22UndoLastAction);
$('#runFullDiagnostics')?.addEventListener('click', () => v22RunDiagnostics());

$$('.adaptive-mode-select').forEach(select => select.addEventListener('change', event => {
  const value = event.target.value;
  if (!['auto','momentum','focus','recovery','winddown'].includes(value)) return;
  const tx = v22RunTransaction('adaptive-mode', () => { state.adaptiveMode = value; });
  if (tx.ok) { render(); toast(value === 'auto' ? 'Auto mode enabled.' : `${event.target.options[event.target.selectedIndex].text} mode selected.`); }
}));
$$('button[data-adaptive-mode]').forEach(btn => btn.addEventListener('click', () => {
  const value = btn.dataset.adaptiveMode;
  if (!['auto','momentum','focus','recovery','winddown'].includes(value)) return;
  const tx = v22RunTransaction('adaptive-mode', () => { state.adaptiveMode = value; });
  if (tx.ok) { render(); toast(`${btn.textContent.trim()} mode selected.`); }
}));
$$('button[data-energy]').forEach(btn => btn.addEventListener('click', () => {
  const value = btn.dataset.energy;
  if (!['low','normal','high'].includes(value)) return;
  const tx = v22RunTransaction('energy', () => { state.energy = value; });
  if (tx.ok) { render(); toast(`Energy set to ${value}.`); }
}));

$('#settingCelebrations')?.addEventListener('change', event => {
  const tx = v22RunTransaction('setting-celebrations', () => { state.celebrate = event.target.checked; });
  if (tx.ok) { render(); toast(event.target.checked ? 'Celebrations enabled' : 'Celebrations disabled'); }
});
$('#settingAdaptive')?.addEventListener('change', event => {
  const tx = v22RunTransaction('setting-adaptive', () => { state.adaptiveEnabled = event.target.checked; });
  if (tx.ok) { render(); toast(event.target.checked ? 'Adaptive recommendations enabled.' : 'Adaptive recommendations disabled.'); }
});

// Upgrade the base render in one place so every state change keeps V22 UI coherent.
const v22BaseRender = render;
render = function() {
  v22BaseRender();
  v22EnsureState(state);
  if ($('#settingCelebrations')) $('#settingCelebrations').checked = state.celebrate !== false;
  if ($('#settingAdaptive')) $('#settingAdaptive').checked = state.adaptiveEnabled !== false;
  document.body.dataset.adaptiveMode = state.adaptiveEnabled === false ? 'off' : state.adaptiveMode;
  document.body.dataset.energy = state.energy;
  v22RenderIntelligence();
  const dailyCard = $('#dailyBonusCard');
  if (dailyCard) {
    const claimed = claimedMissionCount(); const done = Boolean(state.dailyBonuses[localDateKey()]);
    dailyCard.disabled = done || claimed < getDailyMissions().length;
    dailyCard.classList.toggle('claimed', done); dailyCard.classList.toggle('unlocked', !done && claimed === getDailyMissions().length);
    $('#dailyBonusHint') && ($('#dailyBonusHint').textContent = done ? 'Claimed' : claimed === getDailyMissions().length ? 'Ready — claim +50 coins · +25 XP' : 'Claim all 3 missions');
  }
  const weeklyCard = $('#weeklyBonusCard');
  if (weeklyCard) {
    const claimed = weeklyClaimedCount(); const done = Boolean(state.weeklyBonuses[weekKey()]);
    weeklyCard.disabled = done || claimed < WEEKLY_MISSIONS.length;
    weeklyCard.classList.toggle('claimed', done); weeklyCard.classList.toggle('unlocked', !done && claimed === WEEKLY_MISSIONS.length);
    $('#weeklyBonusHint') && ($('#weeklyBonusHint').textContent = done ? 'Claimed' : claimed === WEEKLY_MISSIONS.length ? 'Ready — claim +180 coins · +100 XP' : 'Claim every weekly challenge');
  }
};

const v22BaseShowView = showView;
showView = function(name) {
  v22BaseShowView(name);
  if (name === 'insights') v22RenderIntelligence();
  $$('.topbar .nav-link, .mobile-nav .nav-link').forEach(btn => btn.removeAttribute('aria-current'));
  const group = mobileNavigationGroupFor(name);
  $$('.topbar .nav-link, .mobile-nav .nav-link').forEach(btn => { if (btn.dataset.view === group) btn.setAttribute('aria-current','page'); });
};

// Prevent Space from controlling a timer while a form control/button is focused.
document.addEventListener('keydown', event => {
  if (event.key !== ' ') return;
  const tag = event.target?.tagName?.toLowerCase();
  if (['button','input','select','textarea','a'].includes(tag) || event.target?.isContentEditable) return;
}, { capture:true });

v22EnsureState(state);

// Ensure every direct reward-center refresh keeps chest affordances correct.
const v22BaseRenderRewardCenter = renderRewardCenter;
function v22SyncBonusButtons() {
  const dailyCard = $('#dailyBonusCard');
  if (dailyCard) {
    const count = claimedMissionCount();
    const total = getDailyMissions().length;
    const done = Boolean(state.dailyBonuses[localDateKey()]);
    dailyCard.disabled = done || count < total;
    dailyCard.classList.toggle('claimed', done);
    dailyCard.classList.toggle('unlocked', !done && count === total);
    $('#dailyBonusHint') && ($('#dailyBonusHint').textContent = done ? 'Claimed' : count === total ? 'Ready — claim +50 coins · +25 XP' : `Claim all ${total} missions`);
  }
  const weeklyCard = $('#weeklyBonusCard');
  if (weeklyCard) {
    const count = weeklyClaimedCount();
    const total = WEEKLY_MISSIONS.length;
    const done = Boolean(state.weeklyBonuses[weekKey()]);
    weeklyCard.disabled = done || count < total;
    weeklyCard.classList.toggle('claimed', done);
    weeklyCard.classList.toggle('unlocked', !done && count === total);
    $('#weeklyBonusHint') && ($('#weeklyBonusHint').textContent = done ? 'Claimed' : count === total ? 'Ready — claim +180 coins · +100 XP' : 'Claim every weekly challenge');
  }
}
renderRewardCenter = function(options = {}) {
  v22BaseRenderRewardCenter(options);
  v22SyncBonusButtons();
};

// Navigation groups added after V18.
const v22BaseDesktopNavigationGroupFor = desktopNavigationGroupFor;
desktopNavigationGroupFor = function(name) {
  if (name === 'insights') return 'explore';
  return v22BaseDesktopNavigationGroupFor(name);
};
const v22BaseMobileNavigationGroupFor = mobileNavigationGroupFor;
mobileNavigationGroupFor = function(name) {
  if (name === 'insights') return 'explore';
  return v22BaseMobileNavigationGroupFor(name);
};

// Keep non-persisted action runtime in sync after a newer tab is accepted,
// without interrupting a timer currently running in this tab.
const v22BaseAcceptIncomingPrimary = acceptIncomingPrimary;
acceptIncomingPrimary = function(raw) {
  const accepted = v22BaseAcceptIncomingPrimary(raw);
  if (!accepted) return false;
  if (!focusTimerId) {
    selectedSoundscape = ['Music','Ambient','Forest'].includes(state.focusSoundscape) ? state.focusSoundscape : 'Music';
    syncSoundscapeButtons();
  }
  if (!breathInProgress()) {
    breathSeconds = [30,60,120,300].includes(Number(state.breathDuration)) ? Number(state.breathDuration) : 30;
    breathRemaining = breathSeconds;
    updateBreathDurationUI();
  }
  return true;
};

// Reset also invalidates a session-level undo record.
$('#resetAll')?.addEventListener('click', () => setTimeout(v22ClearUndo, 0));

// Final normalized state is persisted once after all V22 schema extensions are loaded.
if (v22EnsureState(state) || primaryStorageHealth.sourceWasLegacy || primaryStorageHealth.sourceKey !== STORAGE_KEY) {
  save({ reason:'v25-schema-migration', skipSnapshot:true });
}
