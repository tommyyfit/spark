// Read-only seven-day rhythm; shares the reflection's own dates and recorded-day rules.
function renderSparkWeekRhythm(days, recorded) {
  const strip = document.getElementById('sparkWeekRhythm');
  const start = document.getElementById('sparkWeekStart');
  if (!strip || !start) return;
  const day = new Intl.DateTimeFormat(undefined, {weekday:'short'});
  const full = new Intl.DateTimeFormat(undefined, {weekday:'long', month:'short', day:'numeric'});
  const signature = days.map(({date}, i) => localDateKey(date) + ':' + Number(recorded[i])).join('|');
  if (strip.dataset.rendered !== signature) {
    strip.replaceChildren(...days.map(({date}, i) => {
      const item = document.createElement('li');
      const on = recorded[i];
      item.className = on ? 'on' : '';
      item.setAttribute('aria-label', `${full.format(date)}: ${on ? 'activity recorded' : 'nothing recorded'}${i===6 ? ', today' : ''}`);
      if (i===6) item.setAttribute('aria-current','date');
      const label = document.createElement('span');
      label.textContent = day.format(date);
      const mark = document.createElement('span');
      mark.className = 'week-rhythm-mark';
      mark.setAttribute('aria-hidden','true');
      item.append(label, mark);
      return item;
    }));
    strip.dataset.rendered = signature;
  }
  start.hidden = recorded.some(Boolean);
}
(() => {
  const summary = document.getElementById('sparkWeekSummary');
  if (!summary || document.getElementById('sparkWeekRhythm')) return;
  const strip = document.createElement('ol');
  strip.id = 'sparkWeekRhythm';
  strip.className = 'week-rhythm';
  strip.setAttribute('aria-label', 'Activity in the last seven days');
  const start = document.createElement('button');
  start.id = 'sparkWeekStart';
  start.type = 'button';
  start.className = 'week-start';
  start.textContent = 'Start a 1-minute pause';
  start.hidden = true;
  start.addEventListener('click', () => {
    // Navigate before launching so close/focus returns to a visible Today control.
    showView('dashboard');
    document.getElementById('pauseRoomStart')?.click();
  });
  summary.after(strip, start);
})();
