// SPARK V30 — compact, backup-safe long-term learning memory.
// Stores weekly aggregates in the already verified primary state. No account, network,
// cookies, or new storage permission is used. The recent action journal remains unchanged.
const V30_MEMORY_VERSION = 1;
const V30_MEMORY_WEEKS = 54;
const V30_MEMORY_MAX_ADJUSTMENT = 4;
const V30_ACTION_TYPES = ['quick', 'focus', 'reset', 'mood'];
const V30_TIME_BUCKETS = ['morning', 'day', 'evening', 'night'];
const V30_ENERGY_LEVELS = ['low', 'normal', 'high'];

function v30BlankTypeStats() {
  return { actions: 0, ratings: 0, sum: 0, helped: 0, neutral: 0, notHelped: 0,
    byTime: Object.fromEntries(V30_TIME_BUCKETS.map(key => [key, { ratings: 0, sum: 0 }])),
    byEnergy: Object.fromEntries(V30_ENERGY_LEVELS.map(key => [key, { ratings: 0, sum: 0 }])) };
}

function v30BlankWeek() {
  return { actions: Object.fromEntries(V30_ACTION_TYPES.map(key => [key, 0])),
    types: Object.fromEntries(V30_ACTION_TYPES.map(key => [key, v30BlankTypeStats()])), lastAt: 0 };
}

function v30Number(value, max = 1000000000) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(max, Math.round(parsed))) : 0;
}

function v30NormalizeTypeStats(source = {}) {
  const out = v30BlankTypeStats();
  out.actions = v30Number(source.actions);
  out.ratings = v30Number(source.ratings);
  out.sum = Math.max(-out.ratings, Math.min(out.ratings, Number(source.sum) || 0));
  out.helped = v30Number(source.helped);
  out.neutral = v30Number(source.neutral);
  out.notHelped = v30Number(source.notHelped);
  for (const key of V30_TIME_BUCKETS) {
    const row = source.byTime?.[key] || {};
    out.byTime[key] = { ratings: v30Number(row.ratings), sum: Number.isFinite(Number(row.sum)) ? Number(row.sum) : 0 };
  }
  for (const key of V30_ENERGY_LEVELS) {
    const row = source.byEnergy?.[key] || {};
    out.byEnergy[key] = { ratings: v30Number(row.ratings), sum: Number.isFinite(Number(row.sum)) ? Number(row.sum) : 0 };
  }
  return out;
}

function v30NormalizeMemory(source) {
  const weeks = {};
  if (source?.version === V30_MEMORY_VERSION && source.weeks && typeof source.weeks === 'object' && !Array.isArray(source.weeks)) {
    Object.entries(source.weeks).forEach(([key, raw]) => {
      if (!isValidLocalDateKey(key) || !raw || typeof raw !== 'object' || Array.isArray(raw)) return;
      const week = v30BlankWeek();
      for (const type of V30_ACTION_TYPES) {
        week.actions[type] = v30Number(raw.actions?.[type]);
        week.types[type] = v30NormalizeTypeStats(raw.types?.[type]);
        // Keep action totals and per-type totals aligned after partial/older imports.
        week.actions[type] = Math.max(week.actions[type], week.types[type].actions);
        week.types[type].actions = week.actions[type];
      }
      week.lastAt = v30Number(raw.lastAt, Number.MAX_SAFE_INTEGER);
      weeks[key] = week;
    });
  }
  return { version: V30_MEMORY_VERSION, weeks };
}

function v30WeekKeyFor(timestamp) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return '';
  return localDateKey(weekStart(date));
}

function v30GetWeek(key, create = true) {
  if (!state.v30Memory || state.v30Memory.version !== V30_MEMORY_VERSION) state.v30Memory = v30NormalizeMemory(state.v30Memory);
  let week = state.v30Memory.weeks[key];
  if (!week && create) week = state.v30Memory.weeks[key] = v30BlankWeek();
  return week || null;
}

function v30TrimMemory(now = Date.now()) {
  const keys = Object.keys(state.v30Memory.weeks).sort();
  const cutoff = now - V30_MEMORY_WEEKS * 7 * 86400000;
  keys.forEach(key => {
    if (new Date(`${key}T12:00:00`).getTime() < cutoff) delete state.v30Memory.weeks[key];
  });
  const remaining = Object.keys(state.v30Memory.weeks).sort();
  for (const key of remaining.slice(0, Math.max(0, remaining.length - V30_MEMORY_WEEKS))) delete state.v30Memory.weeks[key];
}

function v30RecordAction(entry) {
  if (!entry || !V30_ACTION_TYPES.includes(entry.type) || !Number.isFinite(Number(entry.at))) return;
  const key = v30WeekKeyFor(Number(entry.at));
  if (!key) return;
  const week = v30GetWeek(key);
  week.actions[entry.type] = v30Number(week.actions[entry.type]) + 1;
  week.types[entry.type].actions = week.actions[entry.type];
  week.lastAt = Math.max(week.lastAt, Number(entry.at));
  v30TrimMemory();
}

function v30RecordRating(entry, rating) {
  if (!entry || !V30_ACTION_TYPES.includes(entry.type) || ![-1, 0, 1].includes(Number(rating))) return;
  const key = v30WeekKeyFor(Number(entry.at));
  if (!key) return;
  const week = v30GetWeek(key);
  const stats = week.types[entry.type];
  const value = Number(rating);
  stats.ratings += 1;
  stats.sum += value;
  if (value > 0) stats.helped += 1;
  else if (value < 0) stats.notHelped += 1;
  else stats.neutral += 1;
  if (V30_TIME_BUCKETS.includes(entry.timeBucket)) {
    stats.byTime[entry.timeBucket].ratings += 1;
    stats.byTime[entry.timeBucket].sum += value;
  }
  if (V30_ENERGY_LEVELS.includes(entry.energy)) {
    stats.byEnergy[entry.energy].ratings += 1;
    stats.byEnergy[entry.energy].sum += value;
  }
  week.lastAt = Math.max(week.lastAt, Number(entry.at) || 0);
  v30TrimMemory();
}

function v30SeedMemoryFromRecentHistory() {
  // One-time, backup-safe migration. V28 retained at most 180 detailed entries;
  // those entries seed the new aggregates, and future activity will extend them.
  if (state.v30Memory?.version === V30_MEMORY_VERSION) return false;
  const memory = { version: V30_MEMORY_VERSION, weeks: {} };
  const prior = state.v30Memory;
  if (prior?.version === V30_MEMORY_VERSION) return false;
  state.v30Memory = memory;
  (Array.isArray(state.activityHistory) ? state.activityHistory : []).forEach(entry => {
    if (!entry || !V30_ACTION_TYPES.includes(entry.type) || !Number.isFinite(Number(entry.at))) return;
    v30RecordAction(entry);
    if (entry.feedback !== null && entry.feedback !== undefined && [-1, 0, 1].includes(Number(entry.feedback))) {
      v30RecordRating(entry, Number(entry.feedback));
    }
  });
  return true;
}

function v30MigrateMemoryIfNeeded() {
  if (!v30SeedMemoryFromRecentHistory()) return false;
  // Persist the summary through the established transaction path. If storage is
  // temporarily unavailable, the in-memory ledger remains available for the next save.
  if (typeof v30BaseRunTransaction === 'function') {
    v30BaseRunTransaction('v30-memory-migration', () => {}, { clearUndo: true });
  }
  return true;
}

function v30WeightedMemory(now = new Date()) {
  if (state.v30Memory?.version !== V30_MEMORY_VERSION) v30MigrateMemoryIfNeeded();
  state.v30Memory = v30NormalizeMemory(state.v30Memory);
  const beforeTrim = Object.keys(state.v30Memory.weeks).length;
  v30TrimMemory(now.getTime());
  if (Object.keys(state.v30Memory.weeks).length < beforeTrim && typeof v30BaseRunTransaction === 'function') {
    // Expire old summaries on return too, then persist the cleanup with normal
    // cross-tab checks and checksum verification.
    v30BaseRunTransaction('v30-memory-expiry', () => v30TrimMemory(now.getTime()), { clearUndo: true });
  }
  const totals = Object.fromEntries(V30_ACTION_TYPES.map(type => [type, { actions: 0, ratings: 0, sum: 0, helped: 0, neutral: 0, notHelped: 0, byTime: {}, byEnergy: {} }]));
  const cutoff = now.getTime() - V30_MEMORY_WEEKS * 7 * 86400000;
  Object.entries(state.v30Memory?.weeks || {}).forEach(([key, week]) => {
    const start = new Date(`${key}T12:00:00`);
    if (!Number.isFinite(start.getTime()) || start.getTime() < cutoff) return;
    const ageDays = Math.max(0, (now.getTime() - start.getTime()) / 86400000);
    const weight = Math.pow(0.5, ageDays / 120); // 120-day half-life: durable, but not permanent.
    V30_ACTION_TYPES.forEach(type => {
      const source = week.types[type] || {};
      const target = totals[type];
      target.actions += v30Number(week.actions?.[type]) * weight;
      target.ratings += v30Number(source.ratings) * weight;
      target.sum += (Number(source.sum) || 0) * weight;
      target.helped += v30Number(source.helped) * weight;
      target.neutral += v30Number(source.neutral) * weight;
      target.notHelped += v30Number(source.notHelped) * weight;
      V30_TIME_BUCKETS.forEach(bucket => {
        const row = source.byTime?.[bucket] || {};
        const acc = target.byTime[bucket] || (target.byTime[bucket] = { ratings: 0, sum: 0 });
        acc.ratings += v30Number(row.ratings) * weight;
        acc.sum += (Number(row.sum) || 0) * weight;
      });
      V30_ENERGY_LEVELS.forEach(level => {
        const row = source.byEnergy?.[level] || {};
        const acc = target.byEnergy[level] || (target.byEnergy[level] = { ratings: 0, sum: 0 });
        acc.ratings += v30Number(row.ratings) * weight;
        acc.sum += (Number(row.sum) || 0) * weight;
      });
    });
  });
  return totals;
}

function v30MemoryFit(type, now = new Date()) {
  const stats = v30WeightedMemory(now)[type];
  if (!stats || stats.ratings < 4) return { adjustment: 0, count: Math.round(stats?.ratings || 0) };
  const bucket = typeof v25TimeBucket === 'function' ? v25TimeBucket(now) : '';
  const energy = V30_ENERGY_LEVELS.includes(state.energy) ? state.energy : 'normal';
  const timeStats = stats.byTime[bucket];
  const energyStats = stats.byEnergy[energy];
  let weightedSum = stats.sum;
  let weightedCount = stats.ratings;
  if (timeStats?.ratings >= 2) { weightedSum += timeStats.sum * 0.25; weightedCount += timeStats.ratings * 0.25; }
  if (energyStats?.ratings >= 2) { weightedSum += energyStats.sum * 0.25; weightedCount += energyStats.ratings * 0.25; }
  const confidence = weightedCount / (weightedCount + 8);
  const adjustment = Math.max(-V30_MEMORY_MAX_ADJUSTMENT, Math.min(V30_MEMORY_MAX_ADJUSTMENT,
    Math.round((weightedSum / (weightedCount + 6)) * V30_MEMORY_MAX_ADJUSTMENT * 2 * confidence)));
  return { adjustment, count: Math.round(stats.ratings), mean: weightedSum / Math.max(1, weightedCount) };
}

const v30BaseAppendHistory = v22AppendHistory;
v22AppendHistory = function(type, label, xp, coins, meta = {}) {
  const entry = v30BaseAppendHistory(type, label, xp, coins, meta);
  v30RecordAction(entry);
  return entry;
};

// Put the feedback summary inside the same verified transaction as its source rating.
const v30BaseRunTransaction = v22RunTransaction;
v22RunTransaction = function(label, mutate, options) {
  if (label !== 'v25-feedback') return v30BaseRunTransaction(label, mutate, options);
  return v30BaseRunTransaction(label, () => {
    const result = mutate?.();
    const row = (state.activityHistory || []).find(item => item.id === v25PendingFeedbackId);
    if (row && [-1, 0, 1].includes(Number(row.feedback))) v30RecordRating(row, Number(row.feedback));
    return result;
  }, options);
};

function v30RenderMemory() {
  const statsNode = $('#v30MemoryStats');
  const insightNode = $('#v30MemoryInsight');
  if (!statsNode || !insightNode) return;
  const totals = v30WeightedMemory();
  const actions = Object.values(state.v30Memory?.weeks || {}).reduce((sum, week) => sum + V30_ACTION_TYPES.reduce((rowSum, type) => rowSum + v30Number(week.actions?.[type]), 0), 0);
  const ratings = Object.values(state.v30Memory?.weeks || {}).reduce((sum, week) => sum + V30_ACTION_TYPES.reduce((rowSum, type) => rowSum + v30Number(week.types?.[type]?.ratings), 0), 0);
  const labels = { quick: 'Quick Wins', focus: 'Focus', reset: 'Resets', mood: 'Check-ins' };
  const best = V30_ACTION_TYPES.map(type => ({ type, ...totals[type] }))
    .filter(row => row.ratings >= 3)
    .sort((a, b) => b.sum / Math.max(1, b.ratings) - a.sum / Math.max(1, a.ratings) || b.ratings - a.ratings)[0];
  const strongestRoutine = Object.entries(totals).flatMap(([type, row]) =>
    Object.entries(row.byTime).map(([bucket, value]) => ({ type, bucket, ...value }))
  ).filter(row => row.ratings >= 3).sort((a, b) => b.sum / Math.max(1, b.ratings) - a.sum / Math.max(1, a.ratings))[0];
  const data = [
    ['Actions remembered', Math.round(actions).toLocaleString()],
    ['Useful ratings', Math.round(ratings).toLocaleString()],
    ['Memory window', `${V30_MEMORY_WEEKS} weeks`]
  ];
  statsNode.replaceChildren(...data.map(([label, value]) => {
    const item = document.createElement('div');
    const number = document.createElement('b'); number.textContent = value;
    const caption = document.createElement('small'); caption.textContent = label;
    item.append(number, caption); return item;
  }));
  if (!ratings) insightNode.textContent = actions >= 8
    ? 'Activity is saved. Add an optional “Did this help?” rating after an action to teach SPARK what works for you.'
    : 'As you use SPARK and optionally rate actions, it will learn gently. You can skip every rating.';
  else if (best && strongestRoutine) {
    const time = { morning: 'mornings', day: 'during the day', evening: 'evenings', night: 'at night' }[strongestRoutine.bucket];
    insightNode.textContent = `Your ratings currently favor ${labels[best.type].toLowerCase()}. ${labels[strongestRoutine.type]} tend to feel more useful ${time}. This is a soft pattern, not a rule.`;
  } else if (best) insightNode.textContent = `Your ratings currently favor ${labels[best.type].toLowerCase()}. A few more ratings can reveal when that pattern holds.`;
  else insightNode.textContent = 'SPARK is collecting optional feedback. It needs a few examples before showing a pattern.';
}

const v30BaseGetSmartNextMove = getSmartNextMove;
getSmartNextMove = function(now = new Date()) {
  const base = v30BaseGetSmartNextMove(now);
  if (state.adaptiveEnabled === false || !Array.isArray(base.ranked)) return base;
  const ranked = base.ranked.map(row => {
    const memory = v30MemoryFit(row.key, now);
    return { ...row, score: row.score + memory.adjustment, memoryAdjustment: memory.adjustment, memoryRatings: memory.count };
  }).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const best = ranked[0];
  const definitions = typeof v22ActionDefs === 'function' ? v22ActionDefs() : {};
  const definition = definitions[best.key] || {};
  return { ...base, ...definition, key: best.key, score: best.score, ranked,
    reason: best.memoryAdjustment >= 2 ? 'Your longer-term ratings gently support this action.' : (best.reasons?.[0] || definition.reason || base.reason),
    memoryAdjustment: best.memoryAdjustment, memoryRatings: best.memoryRatings };
};

// Import V28 history into weekly summaries once, then keep it in the same reliable state envelope.
v30MigrateMemoryIfNeeded();

const v30BaseRenderScience = v25RenderScienceLayer;
v25RenderScienceLayer = function() { v30BaseRenderScience(); v30RenderMemory(); };

// V28 performs its historical release-label fix during startup; V30 owns the final visible copy.
function v30FixReleaseLabels() {
  const aboutVersion = $('.about-version-row b');
  if (aboutVersion) aboutVersion.textContent = 'V30 Clean';
  $$('.eyebrow').forEach(node => { if (/^SPARK V2\d$/.test(node.textContent.trim())) node.textContent = 'SPARK V30'; });
  $$('.v24-onboarding-slide small').forEach(node => { if (/^WELCOME TO V2\d$/.test(node.textContent.trim())) node.textContent = 'WELCOME TO V30'; });
  $$('.v24-onboarding-slide p, .info-dialog p').forEach(node => {
    if (/SPARK V2[0-9]/.test(node.textContent) && !node.querySelector('*')) node.textContent = node.textContent.replace(/SPARK V2[0-9]/g, 'SPARK V30');
  });
}
v30FixReleaseLabels();

const v30BaseBackupEnvelope = buildBackupEnvelope;
buildBackupEnvelope = function() { const backup = v30BaseBackupEnvelope(); backup.appVersion = 'V30 Clean'; return backup; };
v30RenderMemory();
