// A voluntary, read-only suggestion. Rendering it never starts a tool or saves data.
function sparkTodayPick(current, day, temporaryEnergy) {
  const ordinary = { key: 'senses', text: 'Grounding with senses. Pick a colour and look for it in the room. No check-in needed.' };
  if (!current || current.adaptiveEnabled === false) return ordinary;
  const mood = current.moodEntries?.[day]?.mood;
  const energy = ['low', 'normal', 'high'].includes(temporaryEnergy) ? temporaryEnergy : current.energy;
  if (mood === 1) return { key: 'kind', text: 'Be kind to yourself. For today’s check-in, try saying one thing you would tell a friend.' };
  if (mood === 2) return { key: 'senses', text: 'Grounding with senses. If today feels like a lot, notice one colour or sound nearby. You can leave it at that.' };
  if (energy === 'low') return { key: 'low', text: 'Find a small step. With energy set to low, putting a glass of water within reach can be enough.' };
  if (energy === 'high') return { key: 'focus', text: 'Focus. With energy set to high, you could pick one task to begin. Opening the timer won’t start it.' };
  if (mood === 4 || mood === 5) return { key: 'senses', text: 'Grounding with senses. If something feels good today, take a moment to notice it before moving on.' };
  if (mood === 3) return { key: 'body', text: 'Relax your body. If you feel like a pause, notice where your feet meet the floor.' };
  return ordinary;
}

(() => {
  const toggle = document.getElementById('todayPickToggle');
  const panel = document.getElementById('todayPickPanel');
  const text = document.getElementById('todayPickText');
  const find = document.getElementById('todayPickFind');
  const energy = document.getElementById('sparkNeedEnergy');
  if (!toggle || !panel || !text || !find) return;
  const grid = '#view-dashboard .pause-room-grid ';
  const selectors = {
    senses: grid + '[data-pause-practice="senses"]', kind: grid + '[data-pause-practice="kind"]',
    body: grid + '[data-pause-practice="body"]', low: grid + '[data-spark-tool="low"]',
    focus: '#view-dashboard .daily-tools [data-view="focus"]'
  };
  let marked = null;
  function refresh() {
    const open = !panel.hidden;
    const pick = open ? sparkTodayPick(state, localDateKey(), energy?.value) : null;
    const next = pick ? document.querySelector(selectors[pick.key]) : null;
    if (marked !== next) {
      marked?.classList.remove('today-pick-marked');
      next?.classList.add('today-pick-marked');
      marked = next;
    }
    const message = pick?.text || '';
    if (text.textContent !== message) text.textContent = message;
    find.hidden = !marked;
  }
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    toggle.textContent = panel.hidden ? 'Quick suggestion' : 'Hide suggestion';
    refresh();
  });
  const chooser = toggle.closest?.('details');
  chooser?.addEventListener('toggle', () => {
    if (!chooser.open && !panel.hidden) {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded','false');
      toggle.textContent = 'Quick suggestion';
      refresh();
    }
  });
  // Move keyboard focus to the original action; the user decides whether to open it.
  find.addEventListener('click', () => { refresh(); marked?.focus(); });
  energy?.addEventListener('change', refresh);
  window.addEventListener('focus', refresh);
  const renderBeforeTodayPick = render;
  render = function(...args) {
    const result = renderBeforeTodayPick.apply(this, args);
    if (!panel.hidden) refresh();
    return result;
  };
  toggle.hidden = false;
})();
