// SPARK V25 — science & intelligence pass.
// Transparent rule-based guidance + conservative feedback learning,
// normalized momentum metrics and user-defined implementation intentions.
const V25_FEEDBACK_MIN_RATINGS = 3;
const V25_FEEDBACK_LOOKBACK_MS = 28 * 86400000;
let v25PendingFeedbackId = '';
let v25FeedbackTimer = null;

function v25HasRating(value) {
  return value !== null && value !== undefined && [-1,0,1].includes(Number(value));
}

function v25TimeBucket(date = new Date()) {
  const hour = date.getHours();
  if (hour < 6) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 18) return 'day';
  if (hour < 22) return 'evening';
  return 'night';
}

let v25RatedHistoryCache = new Map();
function v25RatedHistory(actionType = '') {
  const cacheKey = `${stateRevision}:${localDateKey()}:${actionType}`;
  if (v25RatedHistoryCache.has(cacheKey)) return v25RatedHistoryCache.get(cacheKey);
  if (v25RatedHistoryCache.size > 12) v25RatedHistoryCache.clear();
  const cutoff = Date.now() - V25_FEEDBACK_LOOKBACK_MS;
  const rows = (state.activityHistory || []).filter(row =>
    row && row.at >= cutoff && (!actionType || row.type === actionType) && v25HasRating(row.feedback)
  );
  v25RatedHistoryCache.set(cacheKey, rows);
  return rows;
}

function v25FeedbackFitFor(actionType, now = new Date()) {
  const rows = v25RatedHistory(actionType);
  if (rows.length < V25_FEEDBACK_MIN_RATINGS) return { count:rows.length, adjustment:0, mean:0 };
  const energy = ['low','normal','high'].includes(state.energy) ? state.energy : 'normal';
  const bucket = v25TimeBucket(now);
  let weighted = 0;
  let totalWeight = 0;
  rows.forEach(row => {
    let weight = 1;
    if (row.energy === energy) weight += .45;
    if (row.timeBucket === bucket) weight += .35;
    if (row.mode === state.adaptiveMode) weight += .20;
    weighted += Number(row.feedback) * weight;
    totalWeight += weight;
  });
  // Neutral prior prevents a few ratings from dominating the explicit rules.
  const mean = weighted / (totalWeight + 4);
  const adjustment = Math.max(-10, Math.min(10, Math.round(mean * 12)));
  return { count:rows.length, adjustment, mean };
}

const v25BaseGetSmartNextMove = getSmartNextMove;
getSmartNextMove = function(now = new Date()) {
  const base = v25BaseGetSmartNextMove(now);
  if (state.adaptiveEnabled === false || !Array.isArray(base.ranked)) return base;
  const defs = typeof v22ActionDefs === 'function' ? v22ActionDefs() : {
    quick:{icon:'⚡',title:'Do a Quick Win',reason:'Start with a small action.'},
    focus:{icon:'◎',title:'Start a Focus Sprint',reason:'Protect a block of focused time.'},
    reset:{icon:'🍃',title:'Take a Breathing Reset',reason:'Use slow breathing to lower the noise.'},
    mood:{icon:'🙂',title:'Check in with your mood',reason:'Notice your current state.'}
  };
  const ranked = base.ranked.map(row => {
    const copy = { ...row, reasons:[...(row.reasons || [])] };
    const fit = v25FeedbackFitFor(copy.key, now);
    copy.score += fit.adjustment;
    copy.feedbackCount = fit.count;
    copy.feedbackAdjustment = fit.adjustment;
    if (fit.adjustment >= 3) copy.reasons.unshift(`Your recent ratings slightly favor ${defs[copy.key]?.title || copy.key}.`);
    else if (fit.adjustment <= -3) copy.reasons.push('Recent ratings reduce this action’s fit a little.');
    return copy;
  }).sort((a,b) => b.score-a.score || a.key.localeCompare(b.key));
  const best = ranked[0];
  const second = ranked[1];
  const separation = Math.max(0, best.score - second.score);
  const priority = separation >= 18 ? 'HIGH' : separation >= 8 ? 'CLEAR' : 'EVEN';
  return {
    ...base,
    ...(defs[best.key] || {}),
    key:best.key,
    score:best.score,
    ranked,
    priority,
    fit:priority,
    reason:best.reasons[0] || defs[best.key]?.reason || base.reason,
    feedbackCount:best.feedbackCount || 0,
    feedbackAdjustment:best.feedbackAdjustment || 0
  };
};

function v25QueueFeedback(entryId) {
  if (state.gentleMode) return;
  const row = (state.activityHistory || []).find(item => item.id === entryId);
  if (!row || v25HasRating(row.feedback)) return;
  v25PendingFeedbackId = entryId;
  clearTimeout(v25FeedbackTimer);
  v25FeedbackTimer = setTimeout(() => v25OpenFeedback(entryId), 900);
}

function v25OpenFeedback(entryId = v25PendingFeedbackId) {
  if (state.gentleMode) return;
  const row = (state.activityHistory || []).find(item => item.id === entryId);
  if (!row || v25HasRating(row.feedback)) return;
  const dialog = $('#feedbackDialog');
  if (!dialog) return;
  const blocking = $$('dialog[open]').find(node => node !== dialog);
  if (blocking) {
    v25FeedbackTimer = setTimeout(() => v25OpenFeedback(entryId), 650);
    return;
  }
  v25PendingFeedbackId = entryId;
  if ($('#feedbackActionLabel')) $('#feedbackActionLabel').textContent = `${row.label}. Your optional rating only adds a small adjustment after at least ${V25_FEEDBACK_MIN_RATINGS} ratings for this action type.`;
  if (!dialog.open) dialog.showModal();
}

function v25SaveFeedback(value) {
  if (!v25HasRating(value) || !v25PendingFeedbackId) return;
  const id = v25PendingFeedbackId;
  const tx = typeof v22RunTransaction === 'function'
    ? v22RunTransaction('v25-feedback', () => {
        const row = (state.activityHistory || []).find(item => item.id === id);
        if (!row) throw new Error('Feedback target no longer exists.');
        row.feedback = Number(value);
        row.ratedAt = Date.now();
      }, { clearUndo:false })
    : commitStateMutation('v25-feedback', () => {
        const row = (state.activityHistory || []).find(item => item.id === id);
        if (row) { row.feedback = Number(value); row.ratedAt = Date.now(); }
      });
  if (tx?.ok === false) return;
  v25PendingFeedbackId = '';
  $('#feedbackDialog')?.close();
  render();
  toast('Feedback saved — future suggestions can use it gently.');
}

$$('[data-feedback]').forEach(btn => btn.addEventListener('click', () => v25SaveFeedback(Number(btn.dataset.feedback))));
$('#skipFeedback')?.addEventListener('click', () => { v25PendingFeedbackId = ''; $('#feedbackDialog')?.close(); });
$('#feedbackDialog')?.addEventListener('close', () => { v25PendingFeedbackId = ''; });

function v25WeeklyMomentum(date = new Date()) {
  const ws = weeklyStats(date);
  const goals = state.goals || { wins:7, focus:5, reset:5, mood:5 };
  const raw = {
    wins: ws.wins / Math.max(1, Number(goals.wins) || 1),
    focus: ws.focusSessions / Math.max(1, Number(goals.focus) || 1),
    reset: (ws.resetSeconds / 60) / Math.max(1, Number(goals.reset) || 1),
    mood: ws.moodCheckins / Math.max(1, Number(goals.mood) || 1)
  };
  const dimensions = Object.fromEntries(Object.entries(raw).map(([key,value]) => [key, Math.max(0, Math.min(1, value))]));
  const score = Math.round(Object.values(dimensions).reduce((sum,value) => sum + value, 0) / 4 * 100);
  return { score, dimensions, raw, stats:ws };
}

function v25DailyMomentum(key) {
  const row = state.dailyStats?.[key] || {};
  const goals = state.goals || { wins:7, focus:5, reset:5, mood:5 };
  const perDay = {
    wins: Math.max(1/7, Number(goals.wins || 7) / 7),
    focus: Math.max(1/7, Number(goals.focus || 5) / 7),
    reset: Math.max(1/7, Number(goals.reset || 5) / 7),
    mood: Math.max(1/7, Number(goals.mood || 5) / 7)
  };
  const dims = [
    (Number(row.wins)||0) / perDay.wins,
    (Number(row.focusSessions)||0) / perDay.focus,
    ((Number(row.resetSeconds)||0)/60) / perDay.reset,
    (Number(row.moodCheckins)||0) / perDay.mood
  ].map(value => Math.max(0, Math.min(1, value)));
  return Math.round(dims.reduce((a,b)=>a+b,0) / dims.length * 100);
}

// The progress chart is a behavior score now, not recycled XP.
renderChart = function() {
  const chart = $('#barChart'); if (!chart) return;
  const gentle = state.gentleMode === true;
  const points=[];
  for (let i=6;i>=0;i--) {
    const d = new Date(); d.setDate(d.getDate()-i);
    const key=localDateKey(d), evidence=sparkDayDisplayStatus(state,key);
    points.push({d,...evidence,value:evidence.scored?v25DailyMomentum(key):null});
  }
  const recorded=points.filter(p=>p.recorded), scored=points.filter(p=>p.scored);
  const hasData=gentle?recorded.length>0:scored.length>0;
  const panel=chart.closest('.chart-panel'), group=chart.closest('.progress-lower-grid');
  if(panel) panel.hidden=!hasData;
  if(group) group.hidden=gentle&&!hasData;
  chart.replaceChildren();
  if($('#progressChartTitle')) $('#progressChartTitle').textContent=gentle?'Days with recorded activity':'Last 7 days';
  if($('#chartTotal')) $('#chartTotal').textContent=hasData?(gentle?`${recorded.length} of 7 days`:`${Math.round(scored.reduce((s,p)=>s+p.value,0)/scored.length)}% avg · ${scored.length} scored day${scored.length===1?'':'s'}`):'';
  if(!hasData)return;
  for(const point of points){
    const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][point.d.getDay()];
    const description=gentle?(point.recorded?'Activity recorded':'No entry'):point.scored?`${point.value}% momentum — normalized to your weekly goals`:point.recorded?'Entry recorded, no score available':'No entry';
    const el=document.createElement('div'); el.className='bar'+(point.recorded?' has-entry':'');
    el.setAttribute('role','img'); el.setAttribute('aria-label',`${day}: ${description}`); el.title=`${day}: ${description}`;
    el.innerHTML=`<div class="bar-track" aria-hidden="true"><div class="bar-fill" style="height:${gentle?(point.recorded?100:0):point.value??0}%"></div></div><small aria-hidden="true">${day}</small>`;
    chart.appendChild(el);
  }
};

function v25RenderScienceLayer() {
  if (currentView !== 'insights') return;
  const weekly = v25WeeklyMomentum();
  if ($('#weeklyReviewTrend')) $('#weeklyReviewTrend').textContent = `${weekly.score}%`;
  if ($('#goalsOverall')) $('#goalsOverall').textContent = `${weekly.score}%`;
  const labels = { wins:'Quick Wins', focus:'Focus', reset:'Reset', mood:'Mood' };
  const entries = Object.entries(weekly.dimensions);
  const strongest = [...entries].sort((a,b)=>b[1]-a[1])[0];
  const gap = [...entries].sort((a,b)=>a[1]-b[1])[0];
  if ($('#weeklyReviewInsight')) {
    $('#weeklyReviewInsight').textContent = weekly.score
      ? `Momentum Score is the equal-weight average of four goal-normalized areas. ${labels[strongest[0]]}: ${Math.round(strongest[1]*100)}% · biggest remaining gap: ${labels[gap[0]]} ${Math.round(gap[1]*100)}%. XP is not included.`
      : 'Momentum Score averages Quick Wins, Focus, Reset and Mood against your own weekly targets. XP and coins are excluded.';
  }
  const rated = v25RatedHistory();
  const recent = (state.activityHistory || []).filter(row => row.at >= Date.now()-V25_FEEDBACK_LOOKBACK_MS);
  if ($('#adaptiveProfileNote')) $('#adaptiveProfileNote').textContent = `${recent.length} actions in the last 28 days · ${rated.length} rated. Rules drive suggestions; feedback can add only a small ±10-point adjustment after ${V25_FEEDBACK_MIN_RATINGS}+ ratings per action type.`;
  if ($('#adaptiveDifficultyBadge')) $('#adaptiveDifficultyBadge').textContent = rated.length ? `${rated.length} rated` : 'No ratings yet';
  if ($('#adaptiveConfidence')) $('#adaptiveConfidence').textContent = state.adaptiveEnabled === false ? 'Off' : rated.length >= V25_FEEDBACK_MIN_RATINGS ? 'Rules + feedback' : 'Rule-based';
  if ($('#insightModeText')) $('#insightModeText').textContent = `${v22ModeProfile().reason} Feedback never overrides your goals or manual mode; it only nudges ties and close calls after enough ratings.`;
  v25RenderFeedbackHistory();
}

function v25RenderFeedbackHistory() {
  const list = $('#activityHistory');
  if (!list) return;
  $$('[data-v25-feedback-badge]', list).forEach(node => node.remove());
  const rows = (state.activityHistory || []).slice(-8).reverse();
  $$('.activity-row', list).forEach((node,index) => {
    const row = rows[index];
    if (!row) return;
    const badge = document.createElement('span');
    badge.dataset.v25FeedbackBadge = 'true';
    badge.className = 'v25-feedback-badge';
    const feedback = row.feedback === 1 ? ['thumb-up','Helpful'] : row.feedback === 0 ? ['minus','Neutral'] : row.feedback === -1 ? ['thumb-down','Not helpful'] : null;
    if (feedback) {
      badge.innerHTML = sparkUiIcon(feedback[0]);
      badge.setAttribute('role','img'); badge.setAttribute('aria-label',feedback[1]); badge.title = feedback[1];
    } else badge.textContent = 'unrated';
    node.appendChild(badge);
  });
}

function v25RenderTinyActions() {
  const list = $('#tinyActionList');
  if (!list) return;
  const rows = state.tinyActions || [];
  list.innerHTML = rows.length ? rows.map(row => `<article class="tiny-action-item" data-tiny-id="${v25EscapeHtml(row.id)}"><div><small>AFTER I</small><b>${v25EscapeHtml(row.cue)}</b><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-right"></use></svg> ${v25EscapeHtml(row.action)}</span></div><div><button type="button" data-tiny-do="${v25EscapeHtml(row.id)}">Do it</button><button type="button" data-tiny-delete="${v25EscapeHtml(row.id)}" aria-label="Delete Tiny Action"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-close"></use></svg></button></div></article>`).join('') : '<div class="empty-state"><span><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-right"></use></svg></span><b>No Tiny Actions yet</b><small>Add one concrete cue and one tiny next step.</small></div>';
}

function v25EscapeHtml(value='') {
  return String(value).replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
}

function v25OpenTinyActions() {
  v25RenderTinyActions();
  const dialog = $('#tinyActionsDialog');
  if (dialog && !dialog.open) dialog.showModal();
}
$('#openTinyActions')?.addEventListener('click', v25OpenTinyActions);

$('#tinyActionForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const cue = String($('#tinyCue')?.value || '').trim().slice(0,80);
  const action = String($('#tinyAction')?.value || '').trim().slice(0,120);
  if (!cue || !action) return toast('Add both the cue and the tiny action.');
  if ((state.tinyActions || []).length >= 12) return toast('Keep up to 12 Tiny Actions — delete one first.');
  const row = { id:`tiny-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`, cue, action, createdAt:Date.now() };
  const tx = typeof v22RunTransaction === 'function'
    ? v22RunTransaction('v25-tiny-add', () => { state.tinyActions.push(row); v22EnsureState(state); })
    : commitStateMutation('v25-tiny-add', () => state.tinyActions.push(row));
  if (tx?.ok === false) return;
  $('#tinyCue').value = ''; $('#tinyAction').value = '';
  v25RenderTinyActions();
  toast('Tiny Action saved. →');
});

$('#tinyActionList')?.addEventListener('click', event => {
  const remove = event.target.closest('[data-tiny-delete]');
  if (remove) {
    const id = remove.dataset.tinyDelete;
    const tx = typeof v22RunTransaction === 'function'
      ? v22RunTransaction('v25-tiny-delete', () => { state.tinyActions = state.tinyActions.filter(row => row.id !== id); })
      : commitStateMutation('v25-tiny-delete', () => { state.tinyActions = state.tinyActions.filter(row => row.id !== id); });
    if (tx?.ok !== false) { v25RenderTinyActions(); toast('Tiny Action removed.'); }
    return;
  }
  const doBtn = event.target.closest('[data-tiny-do]');
  if (!doBtn) return;
  const row = (state.tinyActions || []).find(item => item.id === doBtn.dataset.tinyDo);
  if (!row) return;
  $('#tinyActionsDialog')?.close();
  const tx = typeof commitMeaningfulActionV22 === 'function' ? commitMeaningfulActionV22({
    type:'quick', label:`Tiny · ${row.action}`.slice(0,80), xp:20, coins:10, anchor:$('#openTinyActions'),
    meta:{ source:'tiny-action' },
    mutate:() => { state.wins++; recordDaily('wins',1,{saveNow:false}); }
  }) : null;
  if (!tx) {
    state.wins++; recordDaily('wins',1); awardAction({xp:20,coins:10,label:'Tiny Action',anchor:$('#openTinyActions'),meaningful:true,actionType:'quick'});
  }
  if (tx?.ok !== false) { celebrate(18); successTone(); toast(`Done: ${row.action}`); }
});

// Ensure the V25 layer wins after every existing render wrapper.
const v25BaseRender = render;
render = function() {
  v25BaseRender();
  v25RenderScienceLayer();
};

const v25BaseShowView = showView;
showView = function(name) {
  v25BaseShowView(name);
  if (name === 'insights') v25RenderScienceLayer();
};

// Initial normalization/migration from V24 field names and new V25 fields.
if (typeof v22EnsureState === 'function') v22EnsureState(state);
if (typeof updateFocus === 'function') { focusSeconds = Math.max(1, Number(state.focusDuration)||5) * 60; updateFocus(); }
v25RenderScienceLayer();
