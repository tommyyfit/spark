function dailyMissionCatalog() {
  return [
    { id: 'quick-1', icon: '⚡', name: 'Instant Momentum', desc: 'Complete 1 Quick Win', field: 'wins', target: 1, coins: 18, xp: 10 },
    { id: 'quick-2', icon: '⚡', name: 'Double Spark', desc: 'Complete 2 Quick Wins', field: 'wins', target: 2, coins: 28, xp: 15 },
    { id: 'focus-1', icon: '🎯', name: 'Focus Five', desc: 'Finish 1 Focus Sprint', field: 'focusSessions', target: 1, coins: 30, xp: 20 },
    { id: 'reset-30', icon: '🍃', name: 'Calm Reset', desc: 'Breathe for 30 seconds', field: 'resetSeconds', target: 30, coins: 18, xp: 10 },
    { id: 'mood-1', icon: '🙂', name: 'Check In', desc: 'Save 1 Mood Check-in', field: 'moodCheckins', target: 1, coins: 15, xp: 10 }
  ];
}

function getDailyMissions(date = new Date()) {
  const catalog = dailyMissionCatalog();
  const day = date.getFullYear() * 372 + (date.getMonth() + 1) * 31 + date.getDate();
  const first = catalog[day % 2];
  const second = catalog[2 + (day % 3)];
  const thirdPool = [catalog[3], catalog[4], catalog[2]];
  let third = thirdPool[(day + 1) % thirdPool.length];
  if (third.id === second.id) third = thirdPool[(day + 2) % thirdPool.length];
  return [first, second, third];
}

function missionProgress(mission) {
  const stats = todayStats();
  return Math.min(mission.target, Math.max(0, Number(stats[mission.field]) || 0));
}

function missionClaimsToday(create = false) {
  const key = localDateKey();
  const existing = state.missionClaims[key];
  if (existing && typeof existing === 'object' && !Array.isArray(existing)) return existing;
  if (!create) return {};
  state.missionClaims[key] = {};
  return state.missionClaims[key];
}

function claimedMissionCount() {
  const claims = missionClaimsToday();
  return getDailyMissions().filter(m => claims[m.id]).length;
}

function grantPassiveReward({ xp = 0, coins = 0, label = 'Reward', anchor = null, reason = 'passive-reward', showBurst = true } = {}) {
  const xpValue = Math.max(0, Math.round(Number(xp) || 0));
  const coinValue = Math.max(0, Math.round(Number(coins) || 0));
  if (!xpValue && !coinValue) return { xp: 0, coins: 0, levelCoins: 0 };

  const key = localDateKey();
  const previousLevel = levelInfo()[0];
  state.coins += coinValue;
  if (xpValue) {
    state.xp += xpValue;
    state.dailyXp[key] = Math.max(0, Number(state.dailyXp[key]) || 0) + xpValue;
    todayStats(true).xp = Math.max(0, Number(todayStats(true).xp) || 0) + xpValue;
  }

  const newLevel = levelInfo()[0];
  let levelCoins = 0;
  if (newLevel > previousLevel) {
    levelCoins = 50 + newLevel * 10;
    state.coins += levelCoins;
  }

  // Claim flag + coins + XP + possible level reward are committed in one primary save.
  save({ reason });
  renderCoinBalance();
  render();
  if (showBurst) showRewardBurst({ xp: xpValue, coins: coinValue, label, anchor });
  if (newLevel > previousLevel) {
    showLevelReward(newLevel, levelCoins);
    celebrate(70);
    successTone();
    haptic([12,45,12,45,18]);
  }
  return { xp: xpValue, coins: coinValue, levelCoins };
}

function claimMission(id, anchor) {
  const mission = getDailyMissions().find(m => m.id === id);
  if (!mission) return;
  const claims = missionClaimsToday(true);
  if (claims[id]) return;
  if (missionProgress(mission) < mission.target) return toast('Finish the mission first');
  claims[id] = true;
  grantPassiveReward({ xp: mission.xp, coins: mission.coins, label: mission.name, anchor, reason: 'daily-mission-claim' });
  successTone();
  celebrate(18);
  checkDailyMissionBonus();
}

function checkDailyMissionBonus() {
  const key = localDateKey();
  if (claimedMissionCount() < 3 || state.dailyBonuses[key]) return;

  // Commit the reward before any animation. Reloading during the ceremony can no longer lose it.
  state.dailyBonuses[key] = true;
  grantPassiveReward({ xp: 25, coins: 50, label: 'Daily chest', reason: 'daily-chest', showBurst: false });
  renderRewardCenter();

  setTimeout(() => {
    showRewardBurst({ xp: 25, coins: 50, label: 'Daily chest' });
    showDailyBonusCeremony();
    celebrate(80);
    successTone();
    haptic([15, 45, 15, 45, 25]);
  }, 220);
}

function renderDailyMissions() {
  const list = $('#dailyMissionList');
  if (!list) return;
  const claims = missionClaimsToday();
  list.innerHTML = '';
  getDailyMissions().forEach(mission => {
    const progress = missionProgress(mission);
    const complete = progress >= mission.target;
    const claimed = Boolean(claims[mission.id]);
    const row = document.createElement('article');
    row.className = `daily-mission ${complete ? 'complete' : ''} ${claimed ? 'claimed' : ''}`;
    const pct = Math.round((progress / mission.target) * 100);
    row.innerHTML = `<span class="mission-icon">${sparkUiIcon(mission.icon)}</span><div class="mission-copy"><b>${mission.name}</b><small>${mission.desc}</small><div class="mission-track"><i style="width:${pct}%"></i></div></div><div class="mission-value"><strong>${progress}/${mission.target}</strong><small>+${mission.coins} coins · +${mission.xp} XP</small></div><button class="mission-claim" data-mission-claim="${mission.id}" ${complete && !claimed ? '' : 'disabled'}>${claimed ? 'Claimed' : complete ? 'Claim' : `${pct}%`}</button>`;
    list.appendChild(row);
  });
  $$('[data-mission-claim]', list).forEach(btn => btn.addEventListener('click', () => claimMission(btn.dataset.missionClaim, btn)));
}

function renderCoinBalance() {
  ['headerCoins','dashCoins','rewardCoins','storeCoins'].forEach(id => {
    const node = $(`#${id}`);
    if (node) node.textContent = state.coins.toLocaleString();
  });
}

function updateMissionResetCountdown() {
  const node = $('#missionResetCountdown');
  if (!node) return;
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const ms = Math.max(0, midnight - now);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  node.textContent = `resets in ${h}h ${String(m).padStart(2,'0')}m`;
}

function seedAchievementUnlocks() {
  let changed = false;
  achievements.forEach(a => {
    if (a.test(state) && !state.achievementUnlocks[a.id]) { state.achievementUnlocks[a.id] = true; changed = true; }
  });
  if (changed) save();
}

function checkNewAchievements() {
  achievements.forEach(a => {
    if (!a.test(state) || state.achievementUnlocks[a.id]) return;
    state.achievementUnlocks[a.id] = Date.now();
    addCoins(a.rewardCoins, a.name, { silent: true });
    save();
    achievementCeremonyQueue.push(a);
  });
  playNextAchievementCeremony();
}

function playNextAchievementCeremony() {
  if (achievementCeremonyBusy || !achievementCeremonyQueue.length) return;
  achievementCeremonyBusy = true;
  const a = achievementCeremonyQueue.shift();
  $('#ceremonyAchievementIcon').innerHTML = sparkUiIcon(a.icon);
  $('#ceremonyAchievementName').textContent = a.name;
  $('#ceremonyAchievementDesc').textContent = a.desc;
  $('.achievement-ceremony .ceremony-reward span').textContent = `+${a.rewardCoins}`;
  showCeremony($('#achievementCeremony'), 1900, () => {
    achievementCeremonyBusy = false;
    playNextAchievementCeremony();
  });
  celebrate(65);
  successTone();
  haptic([12, 38, 12, 38, 18]);
}

function showCeremony(node, duration = 1800, done = null) {
  if (state.gentleMode) return done?.();
  if (!node) return done?.();
  const run = () => {
    node.setAttribute('aria-hidden','false');
    node.classList.remove('show');
    void node.offsetWidth;
    node.classList.add('show');
  };
  const finish = () => {
    node.classList.remove('show');
    node.setAttribute('aria-hidden','true');
    done?.();
  };
  if (typeof enqueueRewardOverlay === 'function') return enqueueRewardOverlay(run, duration, finish);
  run();
  clearTimeout(node._hideTimer);
  node._hideTimer = setTimeout(finish, duration);
}

function showStreakCeremony(days, coins) {
  $('#streakCeremonyDays').textContent = days;
  $('#streakCeremonyCoins').textContent = `+${coins}`;
  showCeremony($('#streakCeremony'), 1750);
  celebrate(days >= 7 ? 80 : 45);
}

function showDailyBonusCeremony() {
  showCeremony($('#dailyBonusCeremony'), 2100);
}

function markActiveDay() {
  const key = localDateKey();
  if (!state.activeDays.includes(key)) state.activeDays.push(key);
  state.activeDays = [...new Set(state.activeDays)].slice(-730);
}

function addXp(amount, prefix = 'Momentum +', options = {}) {
  const value = Math.max(0, Math.round(Number(amount) || 0));
  if (!value) return;
  const key = localDateKey();
  const previousLevel = levelInfo()[0];
  const meaningful = options.meaningful === true;
  const alreadyActiveToday = state.activeDays.includes(key);

  // Only real actions (Quick / Focus / Reset / first Mood check-in) can extend a streak.
  // Claiming a mission, chest or achievement may grant XP, but must never fake activity.
  if (meaningful && !alreadyActiveToday && typeof maybeAwardComeback === 'function') maybeAwardComeback(key);
  if (meaningful) markActiveDay();

  state.xp += value;
  state.dailyXp[key] = Math.max(0, Number(state.dailyXp[key]) || 0) + value;
  const stats = todayStats(true);
  stats.xp = Math.max(0, Number(stats.xp) || 0) + value;
  save({ reason: meaningful ? 'meaningful-xp' : 'reward-xp' });
  render();

  const newLevel = levelInfo()[0];
  if (meaningful && !alreadyActiveToday) {
    const s = streak();
    const streakCoins = Math.min(60, 5 + s * 2);
    if (!state.streakCelebratedDates[key]) {
      state.streakCelebratedDates[key] = s;
      let totalStreakCoins = streakCoins;
      const milestoneDays = [3, 7, 14, 30];
      if (milestoneDays.includes(s) && !state.streakMilestonesClaimed[String(s)]) {
        const milestoneCoins = s <= 7 ? s * 10 : Math.min(200, s * 6);
        state.streakMilestonesClaimed[String(s)] = true;
        totalStreakCoins += milestoneCoins;
      }
      addCoins(totalStreakCoins, 'Streak reward', { silent: true });
      save({ reason: 'streak-reward' });
      if (s >= 2) setTimeout(() => showStreakCeremony(s, totalStreakCoins), 180);
      else if (!options.silent) showRewardBurst({ coins: totalStreakCoins, label: 'Daily spark' });
    }
  }

  if (newLevel > previousLevel) {
    const levelCoins = 50 + newLevel * 10;
    addCoins(levelCoins, `Level ${newLevel}`, { silent: true });
    if (!options.silent) toast(`Level ${newLevel} unlocked`);
    showLevelReward(newLevel, levelCoins);
    celebrate(70);
    successTone();
    haptic([12, 45, 12, 45, 18]);
  } else if (!options.silent && prefix) {
    toast(`${prefix}${value} XP`);
  }
}

function levelInfo(xp = state.xp) {
  const value = Math.max(0, Number(xp) || 0);
  const fixed = [0, 100, 250, 500, 900, 1400, 2000, 2800, 3800, 5000];
  for (let i = 0; i < fixed.length - 1; i++) {
    if (value < fixed[i + 1]) return [i + 1, fixed[i], fixed[i + 1]];
  }

  // Level 10 starts at 5,000 XP. Requirements then grow gradually forever.
  let level = 10;
  let min = 5000;
  let requirement = 1500;
  let max = min + requirement;
  while (value >= max && level < 10000) {
    min = max;
    level += 1;
    requirement += 300;
    max = min + requirement;
  }
  return [level, min, max];
}

function streak() {
  if (!state.activeDays.length) return 0;
  const active = new Set(state.activeDays);
  const today = new Date();
  const todayKey = localDateKey(today);
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  let cursor;
  if (active.has(todayKey)) cursor = today;
  else if (active.has(localDateKey(yesterday))) cursor = yesterday;
  else return 0;
  let count = 0;
  for (let i = 0; i < 730; i++) {
    if (!active.has(localDateKey(cursor))) break;
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}
