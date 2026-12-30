// Display-only: no new history, no reading or interpreting journal text.
function sparkWeekSnapshot(current, today = new Date()) {
  const end = new Date(today); end.setHours(12, 0, 0, 0);
  const days = Array.from({length:7}, (_, index) => {
    const date = new Date(end); date.setDate(date.getDate() - 6 + index);
    const key = localDateKey(date);
    const score = current.moodEntries?.[key]?.mood;
    return {date, stats:current.dailyStats?.[key] || {}, mood:Number.isInteger(score) && score >= 1 && score <= 5 ? score : null};
  });
  const sum = key => days.reduce((total, {stats}) => total + (Number.isFinite(stats[key]) && stats[key] > 0 ? stats[key] : 0), 0);
  const wins=sum('wins'), focus=sum('focusSessions'), reset=sum('resetSeconds'), checkins=days.filter(day=>day.mood!==null).length;
  const rows=[];
  if (wins) rows.push([wins, wins===1?'quick win':'quick wins']);
  if (focus) rows.push([focus, focus===1?'focus session':'focus sessions']);
  if (reset) rows.push(reset<60 ? [reset, reset===1?'second of reset':'seconds of reset'] : [Math.floor(reset/60), Math.floor(reset/60)===1?'reset minute':'reset minutes']);
  if (checkins) rows.push([checkins, checkins===1?'mood check-in':'mood check-ins']);
  const prompt = rows.length > 1 ? 'Is there a moment from these days you would like to repeat?'
    : focus ? 'What helped you make space to focus?'
    : reset ? 'Was there a pause you would like to take again?'
    : checkins ? 'What would you like to remember about one of these days?'
    : wins ? 'Which small action would you like to try again?'
    : 'What would you like to make room for next week?';
  return {days, rows, checkins, prompt};
}

function renderGentleWeek() {
  const metrics=document.getElementById('sparkWeekMetrics'), moods=document.getElementById('sparkWeekMoods');
  if (!metrics || !moods) return;
  const {days,rows,checkins,prompt} = sparkWeekSnapshot(state);
  const range = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
  document.getElementById('sparkWeekDates').textContent = (range.formatRange ? range.formatRange(days[0].date, days[6].date) : [range.format(days[0].date),range.format(days[6].date)].join(' to '));
  document.getElementById('sparkWeekSummary').textContent = rows.length
    ? 'A look at the moments you recorded in this browser.'
    : days.some(day => sparkDayDisplayStatus(state,localDateKey(day.date)).recorded)
      ? 'Some activity is recorded, but detailed session totals and check-ins are unavailable for these dates.'
      : 'No activities or check-ins saved yet. You can check in whenever you like.';
  document.getElementById('sparkWeekPrompt').textContent = prompt;
  metrics.hidden = !rows.length;
  metrics.replaceChildren(...rows.map(([value,label])=>{
    const item=document.createElement('div'), number=document.createElement('b'), caption=document.createElement('small');
    number.textContent=String(value); caption.textContent=label; item.append(number,caption); return item;
  }));
  const labels={1:'Sad',2:'Stressed',3:'Okay',4:'Good',5:'Amazing'};
  const fmt=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'});
  moods.replaceChildren(...days.filter(day=>day.mood!==null).map(({date,mood})=>{
    const cell=document.createElement('div'), day=document.createElement('span'), value=document.createElement('b');
    day.textContent=fmt.format(date); value.textContent=labels[mood]; cell.className='has-entry'; cell.append(day,value); return cell;
  }));
  moods.hidden = !checkins;
  document.getElementById('sparkWeekMoodNote').textContent = checkins
    ? 'Only days you checked in are shown. There is no score.'
    : rows.length ? 'No mood check-ins saved for these dates.' : '';
}
