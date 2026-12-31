(() => {
  const room = document.querySelector('#view-dashboard .pause-room');
  const layout = room?.querySelector('.daily-layout');
  if (!layout || document.getElementById('nowPicker')) return;

  const moods = [
    ['Tense', 'Slow your breathing down', 'Watch a few natural breaths. No counting needed.', '[data-pause-practice="breath"]'],
    ['Worried', 'Park the worry', 'Sort out what needs you now and what can wait.', '[data-spark-tool="worry"]'],
    ['Low', 'Find one small step', 'Something tiny that still counts.', '[data-spark-tool="low"]'],
    ['Scattered', 'Pick one thing', 'Set a short timer and give it your attention.', '[data-view="focus"]'],
    ['Hard on myself', 'Go easier on you', 'Try saying it the way you’d say it to a friend.', '[data-pause-practice="kind"]'],
    ['Full head', 'Write it out', 'Put it on the page so you can stop holding it.', '[data-journal-open]']
  ];

  const box = document.createElement('section');
  box.id = 'nowPicker';
  box.className = 'now-picker';
  box.setAttribute('aria-labelledby', 'nowTitle');
  box.innerHTML = `<h4 id="nowTitle">How are you right now?</h4><p class="now-note">Choose what feels closest. Your choice is not saved.</p>
    <div class="now-chips" role="group" aria-labelledby="nowTitle">${moods.map((m, i) =>
      `<button type="button" aria-pressed="false" data-now="${i}">${m[0]}</button>`).join('')}</div>
    <div class="now-result" hidden><div role="status" aria-live="polite" aria-atomic="true"><b></b><p></p></div>
      <button type="button" class="now-go">Open tool</button></div>`;
  layout.after(box);

  const result = box.querySelector('.now-result');
  let target = null;
  box.addEventListener('click', event => {
    const chip = event.target.closest('[data-now]');
    if (chip) {
      const open = chip.getAttribute('aria-pressed') !== 'true';
      box.querySelectorAll('[data-now]').forEach(c => c.setAttribute('aria-pressed', String(open && c === chip)));
      const [, title, text, selector] = moods[chip.dataset.now];
      result.hidden = !open;
      result.querySelector('b').textContent = title;
      result.querySelector('p').textContent = text;
      target = open ? selector : null;
      return;
    }
    // Reuse the app's own controls so sessions, safety checks and history behave as before.
    if (event.target.closest('.now-go') && target && !result.hidden) {
      const control = room.querySelector(target);
      if (!control) return;
      // Let the existing tool focus its own opener when it closes.
      const details = control.closest('details');
      if (details) details.open = true;
      control.click();
    }
  });

  // Headline follows the time of day. Nothing is stored.
  const title = document.getElementById('pauseRoomTitle');
  const setTitle = () => {
    const h = new Date().getHours();
    const [a, b] = h < 5 ? ['Still up?', 'Take it slow.'] : h < 12 ? ['Good morning.', 'Start gently.']
      : h < 18 ? ['Take a breather', 'mid-day.'] : ['Good evening.', 'Let the day settle.'];
    title?.replaceChildren(a, document.createElement('br'), b);
  };
  setTitle();
  window.addEventListener('focus', setTitle);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTitle(); });
})();
