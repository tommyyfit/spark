// Read-only summary of existing data. No health score, inference, or new tracking.
function renderGentleWeek() {
  const metrics = document.getElementById('sparkWeekMetrics');
  const moods = document.getElementById('sparkWeekMoods');
  if (!metrics || !moods) return;
  const days = [];
  for (let n = 6; n >= 0; n--) {
    const day = new Date(); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() - n);
    const key = localDateKey(day); const stats = state.dailyStats?.[key] || {};
    const mood = Number(state.moodEntries?.[key]?.mood) || 0;
    days.push({ date: day, stats, mood });
  }
  const total = key => days.reduce((sum, item) => sum + Math.max(0, Number(item.stats[key]) || 0), 0);
  const rows = [[total('wins'), 'quick wins'], [total('focusSessions'), 'focus sessions'], [Math.floor(total('resetSeconds') / 60), 'reset minutes'], [days.filter(day => day.mood >= 1 && day.mood <= 5).length, 'mood check-ins']];
  metrics.replaceChildren(...rows.map(([value, label]) => {
    const item = document.createElement('div'); const number = document.createElement('b'); const caption = document.createElement('small');
    number.textContent = String(value); caption.textContent = label; item.append(number, caption); return item;
  }));
  const labels = { 1: 'Sad', 2: 'Stressed', 3: 'Okay', 4: 'Good', 5: 'Amazing' };
  const fmt = new Intl.DateTimeFormat(undefined, { weekday:'short', month:'short', day:'numeric' });
  moods.replaceChildren(...days.map(({date,mood}) => {
    const cell = document.createElement('div'); const day = document.createElement('span'); const value = document.createElement('b');
    day.textContent = fmt.format(date); value.textContent = labels[mood] || 'Not logged';
    cell.className = mood >= 1 && mood <= 5 ? 'has-entry' : 'no-entry'; cell.append(day,value); return cell;
  }));
}
