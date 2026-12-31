// Display-only: no new history, no reading or interpreting journal text.
function sparkWeekSnapshot(current, today = new Date()) {
  const end = new Date(today); end.setHours(12, 0, 0, 0);
  const days = Array.from({length:7}, (_, index) => {
    const date = new Date(end); date.setDate(date.getDate() - 6 + index);
    const key = localDateKey(date);
    const score = current.moodEntries?.[key]?.mood;
    const stats = current.dailyStats?.[key] || {};
    const mood = Number.isInteger(score) && score >= 1 && score <= 5 ? score : null;
    // Old saves may retain the dated check-in count but not the mood label.
    const hasCheckin = mood !== null || (Number.isFinite(stats.moodCheckins) && stats.moodCheckins > 0);
    return {date, stats, mood, hasCheckin};
  });
  const sum = key => days.reduce((total, {stats}) => total + (Number.isFinite(stats[key]) && stats[key] > 0 ? stats[key] : 0), 0);
  const wins=sum('wins'), focus=sum('focusSessions'), reset=sum('resetSeconds'), checkins=days.filter(day=>day.hasCheckin).length;
  const missingMoods=days.filter(day=>day.hasCheckin && day.mood===null).length;
  const rows=[];
  if (wins) rows.push([wins, wins===1?'quick win':'quick wins']);
  if (focus) rows.push([focus, focus===1?'focus session':'focus sessions']);
  if (reset) {
    const mins=Math.floor(reset/60), secs=reset%60;
    if (!mins) rows.push([secs, secs===1?'second of reset':'seconds of reset']);
    else if (!secs) rows.push([mins, mins===1?'reset minute':'reset minutes']);
    else rows.push([`${mins}m ${secs}s`, 'reset time']);
  }
  if (checkins) rows.push([checkins, missingMoods ? (checkins===1?'day with a check-in':'days with a check-in') : (checkins===1?'mood check-in':'mood check-ins')]);
  const prompt = rows.length > 1 ? 'Is there a moment from these days you would like to repeat?'
    : focus ? 'What helped you make space to focus?'
    : reset ? 'Was there a pause you would like to take again?'
    : checkins ? 'What would you like to remember about one of these days?'
    : wins ? 'Which small action would you like to try again?'
    : 'What would you like to make room for next week?';
  return {days, rows, checkins, missingMoods, prompt};
}

function renderGentleWeek() {
  const metrics=document.getElementById('sparkWeekMetrics'), moods=document.getElementById('sparkWeekMoods');
  if (!metrics || !moods) return;
  const {days,rows,checkins,missingMoods,prompt} = sparkWeekSnapshot(state);
  const range = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
  document.getElementById('sparkWeekDates').textContent = (range.formatRange ? range.formatRange(days[0].date, days[6].date) : [range.format(days[0].date),range.format(days[6].date)].join(' to '));
  const historyDays = new Set((state.activityHistory || []).filter(entry => entry && Number.isFinite(entry.at)).map(entry => localDateKey(new Date(entry.at))));
  const recorded = days.map(day=>sparkDayDisplayStatus(state,localDateKey(day.date),historyDays).recorded);
  const recordedDays=recorded.filter(Boolean).length;
  if (typeof renderSparkWeekRhythm === 'function') renderSparkWeekRhythm(days, recorded);
  const summary=recordedDays===1 ? 'One day with recorded activity.' : `${recordedDays} days with recorded activity.`;
  document.getElementById('sparkWeekSummary').textContent = recordedDays
    ? (rows.length ? summary : summary + ' No session breakdown is available for these dates.')
    : 'No activity recorded for these seven days.';
  document.getElementById('sparkWeekPrompt').textContent = prompt;
  metrics.hidden = !rows.length;
  metrics.replaceChildren(...rows.map(([value,label])=>{
    const item=document.createElement('div'), number=document.createElement('b'), caption=document.createElement('small');
    if (label==='reset time') number.className='week-duration';
    number.textContent=String(value); caption.textContent=label; item.append(number,caption); return item;
  }));
  const labels={1:'Sad',2:'Stressed',3:'Okay',4:'Good',5:'Amazing'};
  const fmt=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'});
  moods.replaceChildren(...days.filter(day=>day.hasCheckin).map(({date,mood})=>{
    const cell=document.createElement('div'), day=document.createElement('span'), value=document.createElement('b');
    day.textContent=fmt.format(date); value.textContent=mood===null?'Mood not saved':labels[mood]; cell.className='has-entry'; cell.append(day,value); return cell;
  }));
  moods.hidden = !checkins;
  document.getElementById('sparkWeekMoodNote').textContent = checkins
    ? (missingMoods ? 'A check-in can be recorded without a saved mood label.' : 'These are the moods you chose. No score or average.')
    : recordedDays ? 'No mood check-ins recorded for these seven days.' : '';
}
