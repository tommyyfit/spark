// SPARK V24 — Apple Glass / Smart-first experience.
// Adds Command Palette, Daily Plan, Stats Calendar, more themes,
// a customizable Dashboard, guided onboarding and context-aware mobile actions.
const V24_VERSION = 'V25 Science & Guidance';
const V24_DASHBOARD_KEYS = ['smart','plan','momentum','adaptive','actions','summary'];
const V24_DASHBOARD_META = {
  smart:{ icon:'✦', name:'Guided Recommendation', desc:'A transparent next move based on rules and optional feedback.' },
  plan:{ icon:'☷', name:'Daily Plan', desc:'Three clean moves for today.' },
  momentum:{ icon:'⭐', name:'Momentum & missions', desc:'Level, XP and today’s mission status.' },
  adaptive:{ icon:'☀', name:'Adaptive controls', desc:'Mode and energy controls.' },
  actions:{ icon:'⚡', name:'Action shortcuts', desc:'Quick Win, Focus, Reset and Mood.' },
  summary:{ icon:'↗', name:'Daily summary', desc:'Wins, focus, mood and quote.' }
};

// ----- More theme unlocks -----
[
  { id:'theme-midnight', type:'theme', icon:'🌙', name:'Midnight Glass', desc:'Midnight blue glass with electric moonlight.', price:280, effect:'midnight-glass' },
  { id:'theme-ember', type:'theme', icon:'🔥', name:'Ember Glass', desc:'Charcoal glass, ember orange and molten pink accents.', price:300, effect:'ember-glass' },
  { id:'theme-verdant', type:'theme', icon:'🌿', name:'Verdant Halo', desc:'Deep botanical glass with luminous green atmosphere.', price:300, effect:'verdant-glass' },
  { id:'theme-prism', type:'theme', icon:'🔮', name:'Prism Vault', desc:'Dark crystal glass with cyan, violet and magenta refractions.', price:340, effect:'prism-glass' }
].forEach(item => {
  if (!STORE_ITEMS.some(existing => existing.id === item.id)) STORE_ITEMS.push(item);
});

function v24Commit(label, mutate) {
  if (typeof v22RunTransaction === 'function') return v22RunTransaction(`v24:${label}`, mutate);
  if (typeof commitStateMutation === 'function') return commitStateMutation(`v24:${label}`, mutate);
  try { mutate(); save({ reason:`v24:${label}` }); return { ok:true }; }
  catch (error) { return { ok:false, error }; }
}

// ----- Shared action launcher -----
function v24LaunchAction(action) {
  if (action === 'quick') {
    showView('dashboard');
    setTimeout(() => typeof chooseQuick === 'function' && chooseQuick(), 30);
    return;
  }
  if (action === 'focus') { showView('focus'); return; }
  if (action === 'reset') { showView('reset'); return; }
  if (action === 'mood') {
    showView('dashboard');
    setTimeout(() => typeof openMoodDialog === 'function' && openMoodDialog(), 30);
    return;
  }
  if (action === 'smart') {
    showView('dashboard');
    setTimeout(() => $('#smartNextAction')?.click(), 30);
    return;
  }
  if (action === 'backup') {
    showView('settings');
    setTimeout(() => $('#openRecoveryCenter')?.click(), 50);
    return;
  }
  if (action === 'customize') { v24OpenDashboardCustomizer(); return; }
  if (action === 'command') { v24OpenCommandPalette(); return; }
  if (action === 'calendar') {
    showView('progress');
    setTimeout(() => $('#v24StatsCalendar')?.scrollIntoView({ behavior: state.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto', block:'center' }), 80);
    return;
  }
  showView(action);
}

// ----- Command Palette -----
const V24_COMMANDS = [
  { key:'dashboard', icon:'⚡', title:'Today', hint:'Open your Dashboard', words:'dashboard today home' },
  { key:'smart', icon:'✦', title:'Guided Next Move', hint:'Launch the current recommendation', words:'guided next recommendation guidance' },
  { key:'quick', icon:'⚡', title:'Quick Win', hint:'Start a 60-second action', words:'quick win action minute' },
  { key:'focus', icon:'◎', title:'Focus Sprint', hint:'Choose a 5, 15, 25 or 45 minute sprint', words:'focus deep work timer sprint' },
  { key:'reset', icon:'🍃', title:'Breathing Reset', hint:'Open the calm reset', words:'reset breathe breathing calm' },
  { key:'mood', icon:'🙂', title:'Mood Check-in', hint:'Check in with how you feel', words:'mood emotion check' },
  { key:'progress', icon:'↗', title:'Progress', hint:'Review your recent activity', words:'progress xp streak stats' },
  { key:'calendar', icon:'▦', title:'Stats Calendar', hint:'Open the monthly activity map', words:'calendar heatmap activity stats' },
  { key:'insights', icon:'✦', title:'Recommendation Lab', hint:'Transparent guidance, goals and feedback learning', words:'guidance recommendations feedback goals mode' },
  { key:'rewards', icon:'🎯', title:'Challenge Pass', hint:'Daily and Weekly missions', words:'reward missions quests daily weekly' },
  { key:'store', icon:'◈', title:'Reward Store', hint:'Themes, scenery, badges and frames', words:'store themes coins unlock' },
  { key:'settings', icon:'⚙', title:'Settings', hint:'Personalize SPARK', words:'settings preferences theme' },
  { key:'customize', icon:'⊞', title:'Customize Dashboard', hint:'Reorder or hide sections', words:'custom dashboard layout sections' },
  { key:'backup', icon:'🛡', title:'Data & Backup', hint:'Open Recovery Center', words:'backup recovery data export import' }
];
let v24CommandIndex = 0;

function v24FilteredCommands() {
  const q = String($('#v24CommandSearch')?.value || '').trim().toLowerCase();
  const visible = state.gentleMode ? V24_COMMANDS.filter(c => !['rewards','store'].includes(c.key)) : V24_COMMANDS;
  if (!q) return visible;
  return visible.filter(c => `${c.title} ${c.hint} ${c.words}`.toLowerCase().includes(q));
}

// Keep real DOM focus on the combobox. Arrow keys move the active option,
// not keyboard focus, and do not replace the results or their accessibility nodes.
function v24SelectCommand(index) {
  const list = $('#v24CommandList'), field = $('#v24CommandSearch');
  const rows = list.children;
  if (!rows.length) {
    v24CommandIndex = -1;
    field.removeAttribute('aria-activedescendant');
    return;
  }
  const next = Math.max(0, Math.min(index, rows.length - 1));
  const previous = list.querySelector('[aria-selected="true"]');
  const row = rows[next];
  if (previous !== row) {
    if (previous) { previous.classList.remove('selected'); previous.setAttribute('aria-selected', 'false'); }
    row.classList.add('selected');
    row.setAttribute('aria-selected', 'true');
  }
  v24CommandIndex = next;
  field.setAttribute('aria-activedescendant', row.id);
  // Only scroll the results, never the outer dialog/page or the search field.
  const region = list.getBoundingClientRect(), selected = row.getBoundingClientRect();
  if (selected.bottom > region.bottom) list.scrollTop += selected.bottom - region.bottom;
  else if (selected.top < region.top) list.scrollTop -= region.top - selected.top;
}

function v24RenderCommandPalette() {
  const list = $('#v24CommandList'), field = $('#v24CommandSearch');
  if (!list || !field) return;
  const commands = v24FilteredCommands();
  list.innerHTML = commands.map(c => `
    <button type="button" class="v24-command-row" id="spark-command-${c.key}" data-v24-command="${c.key}" role="option" aria-selected="false" tabindex="-1">
      <span>${sparkUiIcon(c.icon)}</span><div><b>${c.title}</b><small>${c.hint}</small></div><em><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-right"></use></svg></em>
    </button>`).join('');
  list.hidden = !commands.length;
  field.setAttribute('aria-expanded', String(Boolean(commands.length)));
  $('#v24CommandEmpty').textContent = commands.length ? '' : 'No command found. Try “focus”, “theme”, “backup” or “calendar”.';
  v24SelectCommand(0);
}

$('#v24CommandList')?.addEventListener('click', event => {
  const row = event.target.closest('[data-v24-command]');
  if (!row) return;
  $('#v24CommandDialog')?.close();
  v24LaunchAction(row.dataset.v24Command);
});
$('#v24CommandDialog')?.addEventListener('close', event => {
  if (event.currentTarget.open) return;
  const field = $('#v24CommandSearch');
  field.setAttribute('aria-expanded','false');
  field.removeAttribute('aria-activedescendant');
});

function v24OpenCommandPalette() {
  const dialog = $('#v24CommandDialog');
  if (!dialog) return;
  v24CommandIndex = 0;
  if (typeof openStableDialog === 'function') openStableDialog(dialog);
  else if (!dialog.open) dialog.showModal();
  const input = $('#v24CommandSearch');
  if (input) { input.value = ''; v24RenderCommandPalette(); requestAnimationFrame(() => input.focus()); }
}

$('#openCommandPalette')?.addEventListener('click', v24OpenCommandPalette);
$('#v24CommandSearch')?.addEventListener('input', () => { v24CommandIndex = 0; v24RenderCommandPalette(); });
$('#v24CommandSearch')?.addEventListener('keydown', event => {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault(); v24SelectCommand(v24CommandIndex + (event.key === 'ArrowDown' ? 1 : -1));
  } else if (event.key === 'Enter') {
    const row = $('#v24CommandList')?.children[v24CommandIndex];
    if (row) { event.preventDefault(); row.click(); }
  }
});
document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]:not(#v24CommandDialog)')) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if ($('#v24CommandDialog')?.open) $('#v24CommandDialog').close(); else v24OpenCommandPalette();
  }
});

// ----- Daily Plan -----
function v24ActionProgress(key) {
  const stats = todayStats();
  if (key === 'quick') return { done: stats.wins >= 1, value:`${Math.min(stats.wins,1)}/1` };
  if (key === 'focus') return { done: stats.focusSessions >= 1, value:`${Math.min(stats.focusSessions,1)}/1` };
  if (key === 'reset') return { done: stats.resetSeconds >= 30, value:`${Math.min(stats.resetSeconds,30)}/30s` };
  if (key === 'mood') return { done: stats.moodCheckins >= 1, value:`${Math.min(stats.moodCheckins,1)}/1` };
  return { done:false, value:'' };
}

function v24BuildDailyPlan() {
  const next = getSmartNextMove();
  const ordered = [];
  const add = key => { if (['quick','focus','reset','mood'].includes(key) && !ordered.includes(key)) ordered.push(key); };
  add(next.key);
  getDailyMissions().forEach(m => add(m.field === 'wins' ? 'quick' : m.field === 'focusSessions' ? 'focus' : m.field === 'resetSeconds' ? 'reset' : m.field === 'moodCheckins' ? 'mood' : ''));
  ['quick','focus','reset','mood'].forEach(add);
  const incomplete = ordered.filter(key => !v24ActionProgress(key).done);
  const completed = ordered.filter(key => v24ActionProgress(key).done);
  return [...incomplete, ...completed].slice(0,3);
}

function v24RenderDailyPlan() {
  const list = $('#v24DailyPlanList');
  if (!list) return;
  const defs = {
    quick:{icon:'⚡',title:'Quick Win',hint:'Create momentum in about a minute.'},
    focus:{icon:'◎',title:'Focus Sprint',hint:`${state.focusDuration || 5} focused minutes on what matters.`},
    reset:{icon:'🍃',title:'Breathing Reset',hint:'Lower the noise before your next move.'},
    mood:{icon:'🙂',title:'Mood Check-in',hint:'Notice your state and close the loop.'}
  };
  const plan = v24BuildDailyPlan();
  list.innerHTML = plan.map((key, index) => {
    const def = defs[key], progress = v24ActionProgress(key);
    return `<button class="v24-plan-item ${progress.done ? 'done' : ''}" data-v24-plan-action="${key}" type="button">
      <span class="v24-plan-number">${progress.done ? sparkUiIcon('check') : index + 1}</span><span class="v24-plan-icon">${sparkUiIcon(def.icon)}</span><span class="v24-plan-copy"><b>${def.title}</b><small>${def.hint}</small></span><span class="v24-plan-status">${progress.done ? 'Done' : progress.value}<i><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-chevron"></use></svg></i></span>
    </button>`;
  }).join('');
  $$('[data-v24-plan-action]', list).forEach(btn => btn.addEventListener('click', () => v24LaunchAction(btn.dataset.v24PlanAction)));
  const done = plan.filter(key => v24ActionProgress(key).done).length;
  if ($('#v24PlanSummary')) $('#v24PlanSummary').textContent = done === 3 ? 'Today’s three moves are complete. Keep the momentum light.' : `${done}/3 done · generated from your missions, goals and current mode.`;
}
$('#refreshDailyPlan')?.addEventListener('click', () => { v24RenderDailyPlan(); toast('Daily Plan refreshed from your current progress.'); });

// ----- Stats Calendar -----
let v24CalendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
function sparkDayDisplayStatus(current, key, historyDays) {
  const row = current.dailyStats?.[key] || {};
  const scored = ['wins','focusSessions','resetSeconds','moodCheckins'].some(field => Number(row[field]) > 0);
  const mood = current.moodEntries?.[key]?.mood;
  const recorded = scored || (Number.isInteger(mood) && mood >= 1 && mood <= 5) || Number(row.xp)>0 || Number(current.dailyXp?.[key])>0 || (historyDays ? historyDays.has(key) : (current.activityHistory || []).some(entry => entry && Number.isFinite(entry.at) && localDateKey(new Date(entry.at)) === key));
  return {recorded, scored};
}
function v24CalendarScore(key) {
  const s = state.dailyStats?.[key] || {};
  return Math.max(0, Number(s.wins)||0) + Math.max(0, Number(s.focusSessions)||0) * 2 + Math.max(0, Number(s.moodCheckins)||0) + Math.floor(Math.max(0, Number(s.resetSeconds)||0)/30) + Math.floor(Math.max(0, Number(s.xp)||0)/40);
}
// A calendar is one keyboard stop, not thirty-one. The data model is unchanged.
let v24CalendarMarkup = '';
let v24CalendarTabKey = '';
function v24RenderCalendar() {
  const grid = $('#v24StatsCalendar');
  if (!grid) return;
  const y = v24CalendarCursor.getFullYear(), m = v24CalendarCursor.getMonth();
  const first = new Date(y,m,1), days = new Date(y,m+1,0).getDate(), today = localDateKey();
  // A fresh, render-local index: history can change in place after an action,
  // restore or rollover. Never persist it or inspect personal note contents.
  const historyDays = new Set(), from = first.getTime(), until = new Date(y,m+1,1).getTime();
  for (const entry of state.activityHistory || []) {
    const at = entry?.at;
    if (Number.isFinite(at) && at >= from && at < until) historyDays.add(localDateKey(new Date(at)));
  }
  const offset = (first.getDay()+6)%7, gentle = state.gentleMode === true;
  const monthLabel = $('#v24CalendarMonth');
  if (monthLabel) {
    const text = new Intl.DateTimeFormat(undefined,{month:'long',year:'numeric'}).format(first);
    if (monthLabel.textContent !== text) monthLabel.textContent = text;
    monthLabel.setAttribute('aria-live','polite');
  }
  const shortWeekday = new Intl.DateTimeFormat(undefined,{weekday:'short'});
  const longWeekday = new Intl.DateTimeFormat(undefined,{weekday:'long'});
  const longDate = new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  const headers = Array.from({length:7},(_,i) => {
    const mondayBased = new Date(2024,0,1+i);
    return `<span role="columnheader" class="v24-calendar-weekday" aria-label="${longWeekday.format(mondayBased)}">${shortWeekday.format(mondayBased)}</span>`;
  }).join('');
  const weekCells = Array.from({length:offset},()=>'<span class="v24-calendar-day empty" aria-hidden="true"></span>');
  for (let d=1;d<=days;d++) {
    const date = new Date(y,m,d), key = localDateKey(date), score = v24CalendarScore(key);
    const level = score <= 0 ? 0 : score <= 2 ? 1 : score <= 5 ? 2 : score <= 9 ? 3 : 4;
    const xp = Math.max(0,Number(state.dailyStats?.[key]?.xp)||Number(state.dailyXp?.[key])||0);
    const evidence = sparkDayDisplayStatus(state,key,historyDays);
    // Keep an actual local record readable even after a timezone or device-clock change.
    const unavailable = key > today && !evidence.recorded, isToday = key === today;
    const displayLevel = gentle ? Number(evidence.recorded) : level;
    const description = unavailable ? 'Future date' : !evidence.recorded ? 'No entry' : gentle || !evidence.scored ? 'Activity recorded' : `Activity recorded, level ${level}, ${xp} XP`;
    const cls = `v24-calendar-day level-${displayLevel}${isToday?' today':''}${unavailable?'':' v28-tappable'}`;
    weekCells.push(`<span class="${cls}" role="gridcell" data-date="${key}" aria-colindex="${(offset+d-1)%7+1}"${isToday?' aria-current="date"':''} ${unavailable?'aria-disabled="true"':`data-v28-day="${d}" tabindex="-1" aria-haspopup="dialog"`} aria-label="${longDate.format(date)}: ${description}${unavailable?'':'. Open day history.'}"><b>${d}</b><small>${!gentle && xp ? `${xp} XP` : ''}</small></span>`);
  }
  const rows = [`<div role="row" class="calendar-week-row">${headers}</div>`];
  for (let n=0;n<weekCells.length;n+=7) rows.push(`<div role="row" class="calendar-week-row">${weekCells.slice(n,n+7).join('')}</div>`);
  const markup = rows.join('');
  // Whole-app renders previously detached focused dates even when the month had not changed.
  if (markup !== v24CalendarMarkup) {
    const wasFocused = grid.contains(document.activeElement);
    const focusedKey = wasFocused ? document.activeElement.dataset.date : '';
    grid.innerHTML = markup;
    v24CalendarMarkup = markup;
    const dates = Array.from(grid.querySelectorAll('[data-v28-day]'));
    const target = dates.find(cell=>cell.dataset.date === (focusedKey || v24CalendarTabKey))
      || dates.find(cell=>cell.dataset.date === today) || dates[0];
    if (target) {
      v24CalendarTabKey = target.dataset.date;
      target.tabIndex = 0;
      if (wasFocused) target.focus({preventScroll:true});
    }
  }
  const now = new Date();
  if ($('#v24CalendarNext')) $('#v24CalendarNext').disabled = y === now.getFullYear() && m === now.getMonth();
}
$('#v24CalendarPrev')?.addEventListener('click', () => { v24CalendarCursor = new Date(v24CalendarCursor.getFullYear(), v24CalendarCursor.getMonth()-1, 1); v24RenderCalendar(); });
$('#v24CalendarNext')?.addEventListener('click', () => { const now=new Date(); const next=new Date(v24CalendarCursor.getFullYear(), v24CalendarCursor.getMonth()+1,1); if(next <= new Date(now.getFullYear(),now.getMonth(),1)){v24CalendarCursor=next;v24RenderCalendar();} });

// ----- Custom Dashboard -----
function v24NormalizeDashboardLayout() {
  const layout = Array.isArray(state.dashboardLayout) ? state.dashboardLayout.filter(key => V24_DASHBOARD_KEYS.includes(key)) : [];
  state.dashboardLayout = [...new Set([...layout, ...V24_DASHBOARD_KEYS])].slice(0,V24_DASHBOARD_KEYS.length);
  state.dashboardHidden = Array.isArray(state.dashboardHidden) ? [...new Set(state.dashboardHidden.filter(key => V24_DASHBOARD_KEYS.includes(key) && key !== 'smart'))].slice(0,4) : [];
}
function v24ApplyDashboardLayout() {
  const dashboard = $('#view-dashboard');
  if (!dashboard) return;
  const sectionHost = $('#sparkV43MoreContent') || dashboard;
  v24NormalizeDashboardLayout();
  state.dashboardLayout.forEach(key => {
    const node = $(`[data-v24-dashboard-section="${key}"]`, dashboard);
    if (node) sectionHost.appendChild(node);
  });
  $$('[data-v24-dashboard-section]', dashboard).forEach(node => node.classList.toggle('v24-dashboard-hidden', state.dashboardHidden.includes(node.dataset.v24DashboardSection)));
}
function v24RenderDashboardEditor() {
  const editor = $('#v24DashboardEditor');
  if (!editor) return;
  v24NormalizeDashboardLayout();
  editor.innerHTML = state.dashboardLayout.map((key,index) => {
    const meta=V24_DASHBOARD_META[key], hidden=state.dashboardHidden.includes(key), locked=key==='smart';
    return `<div class="v24-dashboard-editor-row" data-v24-editor-key="${key}"><span>${sparkUiIcon(meta.icon)}</span><div><b>${meta.name}</b><small>${meta.desc}</small></div><div class="v24-editor-actions"><button type="button" data-v24-move="up" ${index===0?'disabled':''} aria-label="Move ${meta.name} up"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-arrow-up"></use></svg></button><button type="button" data-v24-move="down" ${index===state.dashboardLayout.length-1?'disabled':''} aria-label="Move ${meta.name} down"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-arrow-down"></use></svg></button><label class="v24-visibility-switch"><input type="checkbox" data-v24-visible ${hidden?'':'checked'} ${locked?'disabled':''}><span></span><em>${locked?'Pinned':'Show'}</em></label></div></div>`;
  }).join('');
}
function v24SaveDashboardMutation(label, mutate) {
  const tx=v24Commit(label,()=>{mutate();v24NormalizeDashboardLayout();});
  if(tx?.ok===false)return false;
  v24ApplyDashboardLayout();v24RenderDashboardEditor();return true;
}
function v24OpenDashboardCustomizer(){
  v24RenderDashboardEditor();
  const dialog=$('#v24DashboardDialog');
  if(typeof openStableDialog==='function')openStableDialog(dialog); else if(dialog&&!dialog.open)dialog.showModal();
}
$('#openDashboardCustomizer')?.addEventListener('click',v24OpenDashboardCustomizer);
$('#customizeDashboardSettings')?.addEventListener('click',v24OpenDashboardCustomizer);
$('#v24DashboardEditor')?.addEventListener('click',event=>{
  const btn=event.target.closest('[data-v24-move]');if(!btn)return;
  const row=btn.closest('[data-v24-editor-key]'), key=row?.dataset.v24EditorKey, index=state.dashboardLayout.indexOf(key);if(index<0)return;
  const next=btn.dataset.v24Move==='up'?index-1:index+1;if(next<0||next>=state.dashboardLayout.length)return;
  v24SaveDashboardMutation('dashboard-order',()=>{const arr=[...state.dashboardLayout];[arr[index],arr[next]]=[arr[next],arr[index]];state.dashboardLayout=arr;});
});
$('#v24DashboardEditor')?.addEventListener('change',event=>{
  if(!event.target.matches('[data-v24-visible]'))return;
  const key=event.target.closest('[data-v24-editor-key]')?.dataset.v24EditorKey;if(!key||key==='smart')return;
  v24SaveDashboardMutation('dashboard-visibility',()=>{const hidden=new Set(state.dashboardHidden);event.target.checked?hidden.delete(key):hidden.add(key);state.dashboardHidden=[...hidden];});
});
$('#v24DashboardReset')?.addEventListener('click',()=>v24SaveDashboardMutation('dashboard-reset',()=>{state.dashboardLayout=[...V24_DASHBOARD_KEYS];state.dashboardHidden=[];}));
$('#v24DashboardDone')?.addEventListener('click',()=>$('#v24DashboardDialog')?.close());

// ----- Better Onboarding -----
let v24OnboardingStep=0;
function v24SyncOnboarding(){
  $$('.v24-onboarding-slide').forEach((slide,i)=>slide.classList.toggle('active',i===v24OnboardingStep));
  if($('#v24OnboardingProgress'))$('#v24OnboardingProgress').style.width=`${(v24OnboardingStep+1)/4*100}%`;
  if($('#v24OnboardingBack'))$('#v24OnboardingBack').disabled=v24OnboardingStep===0;
  if($('#v24OnboardingNext'))$('#v24OnboardingNext').textContent=v24OnboardingStep===3?'Start Today':'Continue';
  $$('[data-v24-onboard-theme]').forEach(btn=>btn.classList.toggle('active',btn.dataset.v24OnboardTheme===state.theme));
  $$('[data-v24-onboard-energy]').forEach(btn=>btn.classList.toggle('active',btn.dataset.v24OnboardEnergy===state.energy));
}
function v24OpenOnboarding(){v24OnboardingStep=0;v24SyncOnboarding();const d=$('#v24OnboardingDialog');if(typeof openStableDialog==='function')openStableDialog(d);else if(d&&!d.open)d.showModal();}
$('#restartOnboarding')?.addEventListener('click',v24OpenOnboarding);
$('#v24OnboardingBack')?.addEventListener('click',()=>{v24OnboardingStep=Math.max(0,v24OnboardingStep-1);v24SyncOnboarding();});
$('#v24OnboardingNext')?.addEventListener('click',()=>{
  if(v24OnboardingStep<3){v24OnboardingStep+=1;v24SyncOnboarding();return;}
  const tx=v24Commit('onboarding-complete',()=>{state.onboardingDone=true;});
  if(tx?.ok===false)return;
  $('#v24OnboardingDialog')?.close();showView('dashboard');toast('SPARK is ready. Start with one clean move.');
});
$$('[data-v24-onboard-theme]').forEach(btn=>btn.addEventListener('click',()=>{
  const theme=btn.dataset.v24OnboardTheme;
  const tx=v24Commit('onboarding-theme',()=>{state.theme=theme;if(state.equipped?.theme)state.equipped.theme='';});
  if(tx?.ok===false)return;applyStoreCosmetics?.();render();v24SyncOnboarding();
}));
$$('[data-v24-onboard-energy]').forEach(btn=>btn.addEventListener('click',()=>{
  const energy=btn.dataset.v24OnboardEnergy;const tx=v24Commit('onboarding-energy',()=>{state.energy=energy;});if(tx?.ok===false)return;render();v24SyncOnboarding();
}));

// ----- Context-aware mobile action -----
function v24MobileContextConfig(view=currentView){
  const map={
    home:{icon:'⚡',label:'Start Today',hint:'Open your smart Dashboard',action:'dashboard'},
    dashboard:{icon:'✦',label:'Guided Next Move',hint:'Do the current recommended action',action:'smart'},
    focus:{icon:'◎',label:focusTimerId?'Pause Focus':'Start Focus',hint:focusTimerId?'Keep your sprint safe':`${state.focusDuration || 5} focused minutes`,action:'focus-toggle'},
    reset:{icon:'🍃',label:breathTimerId?'Pause reset':breathPausedMs!==null?'Resume reset':'Start reset',hint:'Breathing guide',action:'reset-toggle'},
    progress:{icon:'✦',label:'Open Guidance',hint:'See rules, recent activity and feedback',action:'insights'},
    insights:{icon:'✦',label:'Do Guided Move',hint:'Turn guidance into action',action:'smart'},
    achievements:{icon:'↗',label:'Back to Progress',hint:'See the bigger picture',action:'progress'},
    rewards:{icon:'◈',label:'Open Store',hint:'Spend earned momentum',action:'store'},
    store:{icon:'🎯',label:'Challenge Pass',hint:'Earn more coins',action:'rewards'},
    settings:{icon:'⌘',label:'Command Palette',hint:'Jump anywhere fast',action:'command'}
  };
  return map[view]||map.dashboard;
}
function v24UpdateMobileContext(){
  const cfg=v24MobileContextConfig();
  $('#v24MobileContextIcon')&&($('#v24MobileContextIcon').innerHTML=sparkUiIcon(cfg.icon));
  $('#v24MobileContextLabel')&&($('#v24MobileContextLabel').textContent=cfg.label);
  $('#v24MobileContextHint')&&($('#v24MobileContextHint').textContent=cfg.hint);
  $('#v24MobileContextAction')?.setAttribute('data-v24-context-action',cfg.action);
}
$('#v24MobileContextAction')?.addEventListener('click',()=>{
  const action=$('#v24MobileContextAction')?.dataset.v24ContextAction;
  if(action==='focus-toggle'){$('#startFocus')?.click();v24UpdateMobileContext();return;}
  if(action==='reset-toggle'){$('#startBreathing')?.click();v24UpdateMobileContext();return;}
  v24LaunchAction(action);
});

// ----- Store game-like polish / rarity -----
function v24RarityFor(item){if(item.price>=320)return 'legendary';if(item.price>=250)return 'epic';if(item.price>=180)return 'rare';return 'uncommon';}
function v24DecorateStore(){
  $$('#storeGrid .store-item').forEach(card=>{
    const id=$('[data-store-buy]',card)?.dataset.storeBuy,item=storeItem(id);if(!item)return;
    const rarity=v24RarityFor(item);card.dataset.rarity=rarity;
    let badge=$('.v24-rarity',card);if(!badge){badge=document.createElement('span');badge.className='v24-rarity';card.prepend(badge);}badge.textContent=rarity;
  });
  const hero=$('.store-hero');
  if(hero){let rank=$('.v24-collection-rank',hero);if(!rank){rank=document.createElement('div');rank.className='v24-collection-rank';hero.appendChild(rank);}const ratio=STORE_ITEMS.length?state.ownedItems.length/STORE_ITEMS.length:0;const label=ratio>=.75?'Legend Collector':ratio>=.45?'Curator':ratio>=.2?'Collector':'Starter';rank.innerHTML=`<span>COLLECTION RANK</span><b>${label}</b><i><em style="width:${Math.round(ratio*100)}%"></em></i>`;}
}
const v24BaseRenderStore=renderStore;
renderStore=function(){v24BaseRenderStore();v24DecorateStore();};

// ----- Feature shortcuts -----
$$('[data-v24-feature]').forEach(btn=>btn.addEventListener('click',()=>{
  $('#featuresDialog')?.close();v24LaunchAction(btn.dataset.v24Feature);
}));

// ----- V24 render/view integration -----
const v24BaseRender=render;
render=function(){
  v24BaseRender();
  if(currentView==='dashboard'){v24ApplyDashboardLayout();v24RenderDailyPlan();}
  if(currentView==='progress')v24RenderCalendar();
  if(currentView==='store')v24DecorateStore();
  v24UpdateMobileContext();
};
const v24BaseShowView=showView;
showView=function(name){
  v24BaseShowView(name);
  document.body.dataset.v24View=name;
  $('.v24-side-rail')?.classList.toggle('is-visible',name!=='home');
  $$('.v24-side-rail .nav-link').forEach(btn=>btn.classList.toggle('active',btn.dataset.view===name));
  if(name==='dashboard'){v24ApplyDashboardLayout();v24RenderDailyPlan();}
  if(name==='progress')v24RenderCalendar();
  if(name==='store')v24DecorateStore();
  v24UpdateMobileContext();
};

// Command search is transient; dashboard layout changes are saved immediately.
['v24CommandDialog','v24DashboardDialog'].forEach(id => sparkEnableLightDismiss($(`#${id}`)));

// Apply schema and bootstrap V24 UI after the base app has finished booting.
v24NormalizeDashboardLayout();
const v24DeferredBootstrap=()=>{
  // Pre-warm the first app screen only when the browser is idle, keeping Home startup light.
  if(currentView==='home'){v24ApplyDashboardLayout();v24RenderDailyPlan();}
  v24UpdateMobileContext();
  // V40: onboarding is optional in Settings; the support hub is available immediately.
};
if('requestIdleCallback' in window) requestIdleCallback(v24DeferredBootstrap,{timeout:700});
else setTimeout(v24DeferredBootstrap,350);
