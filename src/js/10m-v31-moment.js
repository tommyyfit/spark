// SPARK V40: a deterministic and ephemeral helper. Nothing from these selectors is stored.
(() => {
  const buttons = [...document.querySelectorAll('[data-pause-choice]')];
  const result = document.getElementById('sparkPauseResult');
  const go = document.getElementById('sparkPauseGo');
  const time = document.getElementById('sparkNeedTime');
  const energy = document.getElementById('sparkNeedEnergy');
  const title = document.getElementById('sparkPauseResultTitle');
  const description = document.getElementById('sparkPauseResultText');
  const reason = document.getElementById('sparkNeedReason');
  if (![result, go, time, energy, title, description, reason].every(Boolean)) return;
  let selected = '';
  const durations = new Set([60, 180, 300, 600]);
  const needs = {
    calm: { name: 'A moment of grounding', description: 'Notice a few sights or sounds. You can keep your eyes open and stop whenever you like.', action: 'Start a mindful pause', mode: 'senses' },
    focus: { name: 'Start small', description: 'Choose just one thing to begin. A short start is useful even if you don\'t finish the task.', action: 'Open Focus', mode: 'focus' },
    unload: { name: 'Make room for one worry', description: 'Notice one looping thought and what, if anything, is in your control. Writing is optional.', action: 'Try worry parking', mode: 'worry' },
    energy: { name: 'One kind next step', description: 'Stand up or stretch if comfortable, have water if thirsty, or notice the light by a window.', action: 'Choose a little step', mode: 'step' },
    checkin: { name: 'A check-in without judgement', description: 'Your mood does not need to change. You can write a note or leave it blank.', action: 'Open optional check-in', mode: 'mood' }
  };
  function selectTool(name) {
    const trigger = document.querySelector(`[data-spark-tool="${name}"]`);
    if (trigger) trigger.click();
  }
  function beginMindfulness(seconds) {
    document.getElementById('mindfulOpen')?.click();
    const duration = document.querySelector(`#mindfulDurations input[value="${seconds}"]`);
    if (duration) { duration.checked = true; duration.dispatchEvent(new Event('change', { bubbles:true })); }
    const mode = document.querySelector('#mindfulModes input[value="senses"]');
    if (mode) { mode.checked = true; mode.dispatchEvent(new Event('change', { bubbles:true })); }
  }
  function recommendation() {
    if (!selected) { result.hidden = true; return; }
    const item = needs[selected];
    const chosenSeconds = Number(time.value) * 60;
    const seconds = durations.has(chosenSeconds) ? chosenSeconds : 60;
    const minutes = seconds / 60;
    const isLow = energy.value === 'low';
    const short = seconds < 300;
    let next = item;
    let explanation = `You selected “${buttons.find(b => b.dataset.pauseChoice === selected)?.textContent.trim() || selected}” and ${minutes} minute${minutes === 1 ? '' : 's'}. `;
    if (selected === 'focus' && short) {
      next = { ...item, name:'A one-step start', action:'Choose the first step', mode:'step', description:'A short preparation step may fit better than a timed Focus block. Pick a manageable action.' };
      explanation += 'The Focus timer starts at 5 minutes, so a tiny next step is a closer fit.';
    } else if (selected === 'calm') {
      explanation += 'An eyes-open senses practice can be used without forcing a breathing rhythm.';
    } else if (selected === 'energy') {
      explanation += 'A simple action is easier to adjust to your circumstances than a fixed routine.';
    } else {
      explanation += 'This tool matches the type of support you asked for; there is no prediction about your mental state.';
    }
    if (isLow) {
      next = { ...next, description: `${next.description} Going slowly or stopping early is completely fine.` };
      explanation += ' You marked your energy as low, so pacing is especially optional.';
    }
    title.textContent = next.name;
    description.textContent = next.description;
    reason.textContent = explanation + ' Your selection is not saved.';
    go.textContent = next.action;
    go.onclick = () => {
      if (next.mode === 'senses') beginMindfulness(seconds);
      else if (next.mode === 'focus') showView('focus');
      else if (next.mode === 'mood') openMoodDialog();
      else selectTool(next.mode);
    };
    result.hidden = false;
  }
  buttons.forEach(button => button.addEventListener('click', () => {
    selected = button.dataset.pauseChoice;
    buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    recommendation();
  }));
  time.addEventListener('change', recommendation);
  energy.addEventListener('change', recommendation);
})();
