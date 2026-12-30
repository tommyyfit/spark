// ===== V12: Reward Store + Daily/Weekly Challenge Pass =====
const STORE_ITEMS = [
  { id:'theme-nebula', type:'theme', icon:'🌌', name:'Nebula Pulse', desc:'Deep violet + electric cyan premium palette.', price:180, effect:'nebula' },
  { id:'theme-solar', type:'theme', icon:'🌅', name:'Solar Bloom', desc:'Warm gold, coral and magenta accents.', price:220, effect:'solar' },
  { id:'theme-frost', type:'theme', icon:'❄️', name:'Frost Signal', desc:'Icy blue glass with crisp highlights.', price:240, effect:'frost' },
  { id:'scene-starfall', type:'scenery', icon:'✨', name:'Starfall', desc:'A drifting field of quiet stars.', price:200, effect:'starfall' },
  { id:'scene-aurora', type:'scenery', icon:'🌈', name:'Aurora Haze', desc:'Slow northern-light ribbons over the app.', price:250, effect:'aurora-haze' },
  { id:'scene-golden', type:'scenery', icon:'🌤️', name:'Golden Mist', desc:'Warm atmospheric glow and soft haze.', price:250, effect:'golden-mist' },
  { id:'badge-bolt', type:'badge', icon:'⚡', name:'Momentum Bolt', desc:'A bright bolt beside your profile.', price:120, effect:'⚡' },
  { id:'badge-lotus', type:'badge', icon:'🪷', name:'Zen Lotus', desc:'A calm badge for reset-focused days.', price:140, effect:'🪷' },
  { id:'badge-crown', type:'badge', icon:'👑', name:'Spark Crown', desc:'A premium crown for dedicated momentum.', price:260, effect:'👑' },
  { id:'frame-neon', type:'frame', icon:'💠', name:'Neon Frame', desc:'Electric violet/cyan profile ring.', price:160, effect:'neon' },
  { id:'frame-gold', type:'frame', icon:'🟡', name:'Golden Frame', desc:'Warm achievement-style profile ring.', price:260, effect:'gold' },
  { id:'frame-cosmic', type:'frame', icon:'🪐', name:'Cosmic Frame', desc:'Animated cosmic profile aura.', price:320, effect:'cosmic' }
];

const WEEKLY_MISSIONS = [
  { id:'weekly-wins', icon:'⚡', name:'Momentum Builder', desc:'Complete 5 Quick Wins this week', field:'wins', target:5, coins:70, xp:35 },
  { id:'weekly-focus', icon:'🎯', name:'Deep Work', desc:'Finish 3 Focus Sprints this week', field:'focusSessions', target:3, coins:90, xp:50 },
  { id:'weekly-reset', icon:'🍃', name:'Reset Ritual', desc:'Accumulate 3 minutes of resets', field:'resetSeconds', target:180, coins:75, xp:40 },
  { id:'weekly-mood', icon:'🙂', name:'Self Check', desc:'Save 4 Mood Check-ins this week', field:'moodCheckins', target:4, coins:60, xp:30 }
];

function weekStart(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - mondayOffset);
  return d;
}
function weekKey(date = new Date()) { return localDateKey(weekStart(date)); }

let weeklyStatsCacheKey = '';
let weeklyStatsCacheValue = null;
function weeklyStats(date = new Date()) {
  const start = weekStart(date);
  const cacheKey = `${localDateKey(start)}:${stateRevision}`;
  if (weeklyStatsCacheKey === cacheKey && weeklyStatsCacheValue) return weeklyStatsCacheValue;
  const totals = { wins:0, focusSessions:0, moodCheckins:0, resetSeconds:0, xp:0 };
  for (let i=0;i<7;i++) {
    const d = new Date(start);
    d.setDate(start.getDate()+i);
    const row = state.dailyStats[localDateKey(d)];
    if (!row) continue;
    totals.wins += Math.max(0, Number(row.wins) || 0);
    totals.focusSessions += Math.max(0, Number(row.focusSessions) || 0);
    totals.moodCheckins += Math.max(0, Number(row.moodCheckins) || 0);
    totals.resetSeconds += Math.max(0, Number(row.resetSeconds) || 0);
    totals.xp += Math.max(0, Number(row.xp) || 0);
  }
  weeklyStatsCacheKey = cacheKey;
  weeklyStatsCacheValue = totals;
  return totals;
}
function weeklyProgress(mission) {
  const value = Math.max(0, Number(weeklyStats()[mission.field]) || 0);
  return Math.min(mission.target, value);
}
function weeklyClaimsThisWeek(create = false) {
  const key = weekKey();
  const existing = state.weeklyMissionClaims[key];
  if (existing && typeof existing === 'object' && !Array.isArray(existing)) return existing;
  if (!create) return {};
  state.weeklyMissionClaims[key] = {};
  return state.weeklyMissionClaims[key];
}
function weeklyClaimedCount() {
  const claims = weeklyClaimsThisWeek();
  return WEEKLY_MISSIONS.filter(m => claims[m.id]).length;
}
function claimWeeklyMission(id, anchor) {
  const mission = WEEKLY_MISSIONS.find(m => m.id === id);
  if (!mission) return;
  const claims = weeklyClaimsThisWeek(true);
  if (claims[id]) return;
  if (weeklyProgress(mission) < mission.target) return toast('Finish the weekly challenge first');
  claims[id] = true;
  grantPassiveReward({ xp:mission.xp, coins:mission.coins, label:mission.name, anchor, reason:'weekly-mission-claim' });
  successTone();
  celebrate(28);
  checkWeeklyBonus();
}
function checkWeeklyBonus() {
  const key = weekKey();
  if (weeklyClaimedCount() < WEEKLY_MISSIONS.length || state.weeklyBonuses[key]) return;
  state.weeklyBonuses[key] = true;
  grantPassiveReward({ xp:100, coins:180, label:'Weekly chest', reason:'weekly-chest' });
  showCeremony($('#weeklyBonusCeremony'), 2300);
  celebrate(110);
  successTone();
  haptic([18,45,18,45,25,60,30]);
  render();
}

function balancedDayCount() {
  const s = todayStats();
  return [s.wins >= 1, s.focusSessions >= 1, s.resetSeconds >= 30, s.moodCheckins >= 1].filter(Boolean).length;
}
function checkBalancedDayBonus() {
  const key = localDateKey();
  if (state.balancedDays[key] || balancedDayCount() < 4) return;
  state.balancedDays[key] = true;
  grantPassiveReward({ xp:30, coins:60, label:'Balanced Day', reason:'balanced-day', showBurst:false });
  setTimeout(() => {
    showRewardBurst({ xp:30, coins:60, label:'Balanced Day' });
    showCeremony($('#balancedDayCeremony'), 2200);
    celebrate(90);
    successTone();
    haptic([12,35,12,35,18]);
  }, 260);
}

function missedFullDaysBeforeToday() {
  const todayOrdinal = localDateOrdinal(new Date());
  const priorOrdinal = (state.activeDays || [])
    .map(localDateOrdinal)
    .filter(day => Number.isFinite(day) && day < todayOrdinal)
    .sort((a,b) => b-a)[0];
  if (!Number.isFinite(priorOrdinal)) return 0;
  return Math.max(0, todayOrdinal - priorOrdinal - 1);
}
function maybeAwardComeback(key) {
  if (state.comebackClaims[key] || state.activeDays.includes(key)) return;
  const missed = missedFullDaysBeforeToday();
  if (missed < 2) return;
  state.comebackClaims[key] = true;
  state.coins += 35;
  state.xp += 20;
  state.dailyXp[key] = (state.dailyXp[key] || 0) + 20;
  todayStats(true).xp += 20;
  save();
  setTimeout(() => {
    showRewardBurst({ xp:20, coins:35, label:'Comeback reward' });
    showCeremony($('#comebackCeremony'), 2200);
    celebrate(55);
    successTone();
  }, 500);
}

function renderWeeklyMissions() {
  const list = $('#weeklyMissionList');
  if (!list) return;
  const claims = weeklyClaimsThisWeek();
  list.innerHTML = '';
  WEEKLY_MISSIONS.forEach(mission => {
    const progress = weeklyProgress(mission);
    const complete = progress >= mission.target;
    const claimed = Boolean(claims[mission.id]);
    const pct = Math.round(progress / mission.target * 100);
    const displayProgress = mission.field === 'resetSeconds'
      ? `${Math.floor(progress/60)}:${String(progress%60).padStart(2,'0')} / 3:00`
      : `${progress}/${mission.target}`;
    const row = document.createElement('article');
    row.className = `daily-mission weekly-mission ${complete ? 'complete' : ''} ${claimed ? 'claimed' : ''}`;
    row.innerHTML = `<span class="mission-icon">${sparkUiIcon(mission.icon)}</span><div class="mission-copy"><b>${mission.name}</b><small>${mission.desc}</small><div class="mission-track"><i style="width:${pct}%"></i></div></div><div class="mission-value"><strong>${displayProgress}</strong><small>+${mission.coins} coins · +${mission.xp} XP</small></div><button class="mission-claim" data-weekly-claim="${mission.id}" aria-label="${claimed ? 'Claimed' : complete ? 'Claim reward for' : 'Progress for'} ${mission.name}" ${complete && !claimed ? '' : 'disabled'}>${claimed ? 'Claimed' : complete ? 'Claim' : `${pct}%`}</button>`;
    list.appendChild(row);
  });
  $$('[data-weekly-claim]', list).forEach(btn => btn.addEventListener('click', () => claimWeeklyMission(btn.dataset.weeklyClaim, btn)));
}
function updateWeeklyResetCountdown() {
  const node = $('#weeklyResetCountdown');
  if (!node) return;
  const now = new Date();
  const next = weekStart(now);
  next.setDate(next.getDate()+7);
  const ms = Math.max(0, next-now);
  const d = Math.floor(ms/86400000);
  const h = Math.floor((ms%86400000)/3600000);
  node.textContent = `resets in ${d}d ${h}h`;
}

function renderRewardCenter({ forceLists = false } = {}) {
  renderCoinBalance();
  const rewardVisible = currentView === 'rewards' || forceLists;
  if (rewardVisible) {
    renderDailyMissions();
    renderWeeklyMissions();
  }

  const claimed = claimedMissionCount();
  const complete = getDailyMissions().filter(m => missionProgress(m) >= m.target).length;
  if ($('#dashMissionStatus')) $('#dashMissionStatus').textContent = `${complete} / 3 complete`;
  if ($('#dailyRingValue')) $('#dailyRingValue').textContent = `${claimed}/3`;
  if ($('#dailyRing')) {
    $('#dailyRing').style.setProperty('--daily-progress', `${claimed / 3 * 360}deg`);
    $('#dailyRing').setAttribute('aria-valuenow', String(claimed));
  }
  if ($('#dailyBonusProgress')) $('#dailyBonusProgress').textContent = `${claimed}/3`;
  if ($('#dailyBonusCard')) $('#dailyBonusCard').classList.toggle('unlocked', claimed === 3);

  const balanced = balancedDayCount();
  if ($('#balancedDayProgress')) $('#balancedDayProgress').textContent = `${balanced}/4`;
  if ($('#balancedDayCard')) $('#balancedDayCard').classList.toggle('unlocked', Boolean(state.balancedDays[localDateKey()]));

  const weeklyClaimed = weeklyClaimedCount();
  if ($('#weeklyBonusProgress')) $('#weeklyBonusProgress').textContent = `${weeklyClaimed}/${WEEKLY_MISSIONS.length}`;
  if ($('#weeklyBonusCard')) $('#weeklyBonusCard').classList.toggle('unlocked', Boolean(state.weeklyBonuses[weekKey()]));

  updateMissionResetCountdown();
  updateWeeklyResetCountdown();
}

function storeItem(id) { return STORE_ITEMS.find(x => x.id === id); }
function isEquipped(item) { return state.equipped[item.type] === item.id; }

function applyStoreCosmetics() {
  const themeItem = storeItem(state.equipped.theme);
  const sceneryItem = storeItem(state.equipped.scenery);
  const badgeItem = storeItem(state.equipped.badge);
  const frameItem = storeItem(state.equipped.frame);
  if (themeItem) document.body.dataset.premiumTheme = themeItem.effect; else delete document.body.dataset.premiumTheme;
  if (sceneryItem) document.body.dataset.scenery = sceneryItem.effect; else delete document.body.dataset.scenery;

  const avatar = $('.avatar');
  if (avatar) {
    avatar.classList.remove('store-frame-neon','store-frame-gold','store-frame-cosmic');
    if (frameItem) avatar.classList.add(`store-frame-${frameItem.effect}`);
    let badge = $('.avatar-badge', avatar);
    if (badgeItem) {
      if (!badge) { badge = document.createElement('i'); badge.className='avatar-badge'; avatar.appendChild(badge); }
      badge.innerHTML = sparkUiIcon(badgeItem.effect);
      badge.setAttribute('role','img');
      badge.setAttribute('aria-label',badgeItem.name);
    } else badge?.remove();
  }
}

function purchaseOrEquipStoreItem(id, anchor) {
  const item = storeItem(id);
  if (!item) return;
  if (isEquipped(item)) {
    state.equipped[item.type] = '';
    save({ reason: 'store-equip' }); renderStore(); applyStoreCosmetics(); renderCoinBalance();
    toast(`${item.name} unequipped`);
    return;
  }
  if (!state.ownedItems.includes(id)) {
    if (state.coins < item.price) {
      haptic(20);
      return toast(`Need ${item.price - state.coins} more coins`);
    }
    state.coins -= item.price;
    state.ownedItems.push(id);
    celebrate(35);
    successTone();
    haptic([10,30,10]);
    showRewardBurst({ label:'Unlocked', anchor });
  }
  state.equipped[item.type] = id;
  save({ reason: 'store-purchase' });
  applyStoreCosmetics();
  renderStore();
  renderCoinBalance();
  toast(`${item.name} equipped`);
}

function renderStore() {
  const grid = $('#storeGrid');
  if (!grid) { applyStoreCosmetics(); return; }
  const items = STORE_ITEMS.filter(item => storeFilter === 'all' || item.type === storeFilter);
  grid.innerHTML = items.map(item => {
    const owned = state.ownedItems.includes(item.id);
    const equipped = isEquipped(item);
    return `<article class="store-item ${owned ? 'owned' : ''} ${equipped ? 'equipped' : ''}" data-store-type="${item.type}">
      <div class="store-preview preview-${item.effect}"><span>${sparkUiIcon(item.icon)}</span><em>${item.type}</em></div>
      <div class="store-copy"><b>${item.name}</b><small>${item.desc}</small></div>
      <div class="store-price">${owned ? (equipped ? 'Equipped' : 'Owned') : `${item.price} coins`}</div>
      <button class="store-action" data-store-buy="${item.id}" aria-label="${equipped ? 'Unequip' : owned ? 'Equip' : 'Unlock'} ${item.name}">${equipped ? 'Unequip' : owned ? 'Equip' : 'Unlock'}</button>
    </article>`;
  }).join('');
  $$('[data-store-buy]', grid).forEach(btn => btn.addEventListener('click', () => purchaseOrEquipStoreItem(btn.dataset.storeBuy, btn)));
  if ($('#collectionCount')) $('#collectionCount').textContent = `${state.ownedItems.length}/${STORE_ITEMS.length}`;
  const loadout = $('#equippedLoadout');
  if (loadout) {
    const builtinThemeName = ({ aurora:'Aurora', sunset:'Sunset', forest:'Forest', ocean:'Ocean' })[state.theme] || 'Aurora';
    const defaults = {
      theme:   { name: builtinThemeName, icon:'🎨', effect:`builtin-${state.theme || 'aurora'}` },
      scenery: { name:'Default scenery', icon:'🏔️', effect:`scene-${state.theme || 'aurora'}` },
      badge:   { name:'No badge', icon:'✦', effect:'badge-default' },
      frame:   { name:'Default frame', icon:'◇', effect:'frame-default' }
    };
    loadout.innerHTML = ['theme','scenery','badge','frame'].map(type => {
      const item = storeItem(state.equipped[type]);
      const meta = item ? { name:item.name, icon:item.icon, effect:item.effect } : defaults[type];
      return `<div class="loadout-slot loadout-${type}" data-loadout-effect="${meta.effect}">
        <span class="loadout-preview preview-${meta.effect}" aria-hidden="true"><i>${sparkUiIcon(meta.icon)}</i></span>
        <p><b>${type[0].toUpperCase()+type.slice(1)}</b><small>${meta.name}</small></p>
      </div>`;
    }).join('');
  }
  renderCoinBalance();
  applyStoreCosmetics();
}

$$('.reward-tab[data-reward-tab]').forEach(btn => btn.addEventListener('click', () => {
  rewardTab = btn.dataset.rewardTab;
  $$('.reward-tab[data-reward-tab]').forEach(x => {
    const active = x === btn;
    x.classList.toggle('active', active);
    x.setAttribute('aria-selected', String(active));
    x.tabIndex = active ? 0 : -1;
  });
  const dailyPanel = $('#rewardDailyPanel');
  const weeklyPanel = $('#rewardWeeklyPanel');
  dailyPanel?.classList.toggle('active', rewardTab === 'daily');
  weeklyPanel?.classList.toggle('active', rewardTab === 'weekly');
  if (dailyPanel) dailyPanel.hidden = rewardTab !== 'daily';
  if (weeklyPanel) weeklyPanel.hidden = rewardTab !== 'weekly';
}));

$$('.store-filter').forEach(btn => btn.addEventListener('click', () => {
  storeFilter = btn.dataset.storeFilter;
  $$('.store-filter').forEach(x => { const active = x === btn; x.classList.toggle('active', active); x.setAttribute('aria-pressed', String(active)); });
  renderStore();
}));

// Keep weekly UI fresh while the app is open.
setInterval(updateWeeklyResetCountdown, 60000);
