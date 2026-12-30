// V41 — validate persisted and imported JSON BEFORE it reaches state normalization or renderers.
// Keep format v1 and unknown safe legacy fields intact: this is a compatibility guard, not a migration.
// Keep shared fields compatible with the legacy validator in lib/backup-validator.mjs.
function sparkValidateStateTree(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return {ok:false,reason:'State must be an object.'};
  const stack = [{value:candidate,depth:0}];
  let nodes = 0;
  const forbidden = new Set(['__proto__','prototype','constructor']);
  while (stack.length) {
    const {value,depth} = stack.pop();
    if (++nodes > 60000) return {ok:false,reason:'Too many stored values.'};
    if (value === null || typeof value === 'boolean') continue;
    if (typeof value === 'string') { if (value.length > 200000) return {ok:false,reason:'Oversized text field.'}; continue; }
    if (typeof value === 'number') { if (!Number.isFinite(value)) return {ok:false,reason:'Invalid numeric value.'}; continue; }
    if (typeof value !== 'object' || depth >= 18) return {ok:false,reason:'Unsupported or overly nested value.'};
    if (Array.isArray(value)) {
      if (value.length > 10000) return {ok:false,reason:'Oversized list.'};
      for (const item of value) stack.push({value:item,depth:depth+1});
    } else {
      if (![Object.prototype,null].includes(Object.getPrototypeOf(value))) return {ok:false,reason:'Unsafe object shape.'};
      const entries = Object.entries(value);
      if (entries.length > 4000) return {ok:false,reason:'Oversized object.'};
      for (const [key,item] of entries) {
        if (key.length > 150 || forbidden.has(key)) return {ok:false,reason:'Unsafe stored key.'};
        stack.push({value:item,depth:depth+1});
      }
    }
  }
  for (const key of ['xp','coins','wins','focusMinutes','focusSessions','resetSeconds','moodCheckins']) {
    if (Object.hasOwn(candidate,key) && (typeof candidate[key] !== 'number' || !Number.isFinite(candidate[key]) || candidate[key] < 0 || candidate[key] > 1e12)) return {ok:false,reason:`Invalid ${key} field.`};
  }
  for (const key of ['activityHistory','tinyActions','activeDays','ownedItems','customQuickWins','dashboardLayout','dashboardHidden']) {
    if (Object.hasOwn(candidate,key) && !Array.isArray(candidate[key])) return {ok:false,reason:`Invalid ${key} list.`};
  }
  for (const key of ['moodEntries','dailyXp','dailyStats','missionClaims','dailyBonuses','achievementUnlocks','goals','equipped']) {
    if (Object.hasOwn(candidate,key) && (!candidate[key] || typeof candidate[key] !== 'object' || Array.isArray(candidate[key]))) return {ok:false,reason:`Invalid ${key} object.`};
  }
  if (Object.hasOwn(candidate, 'journalEntries')) {
    const ids = new Set();
    const moods = new Set(['', 'calm', 'okay', 'tired', 'stressed', 'other']);
    const entries = candidate.journalEntries;
    if (!Array.isArray(entries) || entries.length > 500) return {ok:false,reason:'Invalid journal list.'};
    for (const entry of entries) {
      if (!entry || typeof entry.id !== 'string' || !entry.id || entry.id.length > 100 ||
          ids.has(entry.id) || !moods.has(entry.mood) || typeof entry.text !== 'string' ||
          entry.text.length > 2000 || !Number.isFinite(entry.at) || entry.at <= 0 ||
          entry.at > 8640000000000000) return {ok:false,reason:'Invalid or duplicate journal entry.'};
      ids.add(entry.id);
    }
  }
  return {ok:true};
}
