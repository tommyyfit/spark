// Session-only practice. Choices and reflections stay in this dialog.
(() => {
  const dialog = document.getElementById('mindfulDialog');
  const open = document.getElementById('mindfulOpen');
  const close = document.getElementById('mindfulClose');
  const duration = document.getElementById('mindfulDurations');
  const modes = document.getElementById('mindfulModes');
  const clock = document.getElementById('mindfulTime');
  const phase = document.getElementById('mindfulPhase');
  const ring = document.getElementById('mindfulRingProgress');
  const title = document.getElementById('mindfulPromptTitle');
  const prompt = document.getElementById('mindfulPrompt');
  const progress = document.getElementById('mindfulProgress');
  const progressBar = progress?.parentElement;
  const status = document.getElementById('mindfulStatus');
  const feedback = document.getElementById('mindfulFeedback');
  const feedbackResponse = document.getElementById('mindfulFeedbackResponse');
  const start = document.getElementById('mindfulStart');
  const reset = document.getElementById('mindfulReset');
  if (![dialog,open,close,duration,modes,clock,phase,ring,title,prompt,progress,status,start,reset,feedback,feedbackResponse].every(Boolean)) return;

  const sound = globalThis.createPauseSound?.(dialog, status);
  const programs = {
    senses: {
      name: 'Senses', intro: 'Choose a sound, color or the feeling of support beneath you. Eyes open is always fine.',
      stages: [
        ['ARRIVE', 'Find something steady', 'Look around. Notice the surface under your feet or the shapes and colors near you.'],
        ['NOTICE', 'Listen to the moment', 'Let one sound come into awareness, whether it is near or far away.'],
        ['RETURN', 'You can start again', 'Attention will wander. Gently notice and reconnect with any one sense.'],
        ['CLOSE', 'Find the room again', 'Notice the space around you. Move your hands or look toward something familiar.']
      ]
    },
    breath: {
      name: 'Natural breath', intro: 'Notice your natural breath, without slowing or holding it. Switch to sounds if breath focus feels uncomfortable.',
      stages: [
        ['ARRIVE', 'Let breathing happen', 'Notice a chair or the floor holding you. There is no breathing pattern to follow.'],
        ['NOTICE', 'Feel an easy breath', 'If comfortable, notice a breath arriving and leaving on its own.'],
        ['RETURN', 'Every return counts', 'When your attention wanders, gently return to breathing or to the sounds around you.'],
        ['CLOSE', 'Carry on naturally', 'Let go of the exercise. Notice how your body meets the ground.']
      ]
    },
    body: {
      name: 'Body & grounding', intro: 'A gentle, optional body scan. Skip any area that feels uncomfortable or focus on the room instead.',
      stages: [
        ['ARRIVE', 'Find a supportive position', 'Feel the points of contact with the chair, bed or floor. You may shift position.'],
        ['NOTICE', 'Notice your hands', 'If you wish, feel the temperature or pressure in your hands. Nothing needs to change.'],
        ['RETURN', 'Soften your attention', 'Notice your shoulders, feet or a sound nearby. If anything is unpleasant, choose a neutral anchor.'],
        ['CLOSE', 'Return to the world', 'Open your attention to the room. Stretch or move if that feels comfortable.']
      ]
    },
    sounds: {
      name: 'Sounds & awareness', intro: 'Let sounds come and go without searching for a particular sound. Silence is welcome, too.',
      stages: [
        ['ARRIVE', 'Settle where you are', 'Let your body find a comfortable position. Your eyes may stay open.'],
        ['LISTEN', 'Notice sounds', 'Notice a sound nearby, then perhaps one farther away. There is no need to identify them.'],
        ['NOTICE', 'Allow sounds to change', 'Hear how sounds begin, shift and fade. If it is quiet, simply notice the quiet.'],
        ['CLOSE', 'Return to the room', 'Notice the room as a whole, and move when you are ready.']
      ]
    },
    open: {
      name: 'Open awareness', intro: 'Let your attention rest on whatever feels comfortable: sounds, sensations, or the space around you.',
      stages: [
        ['ARRIVE', 'Find a place to begin', 'Notice your surroundings and the support beneath you.'],
        ['NOTICE', 'Make room for experience', 'Notice a sound, sensation or thought. You do not need to change it.'],
        ['RETURN', 'Let attention move', 'If something feels uncomfortable, choose a neutral anchor or stop.'],
        ['CLOSE', 'Reconnect', 'Notice where you are and choose a comfortable next step.']
      ]
    },
    silent: {
      name: 'Self-guided', intro: 'A quiet timer for your own practice. You can pause or stop at any time.',
      stages: Array.from({length:4}, () => ['YOUR PRACTICE', 'A quiet moment', 'Use this time in the way that feels right for you.'])
    },
    kind: {
      name: 'Self-kindness', intro: 'Practice responding to a difficult moment with care, without pretending everything is okay.',
      stages: [
        ['ARRIVE', 'Notice this moment', 'What is present right now? Name it gently, without needing to change it.'],
        ['ACKNOWLEDGE', 'Hard moments are human', 'It is okay if this moment is difficult. You are not required to feel positive.'],
        ['KINDNESS', 'Speak as to a friend', 'Try a phrase like: “May I be patient with myself right now.” Or choose your own.'],
        ['CLOSE', 'Choose a kind next step', 'A glass of water, a pause or a message to someone you trust can be enough.']
      ]
    }
  };
  let total = 60;
  let remaining = 60;
  let deadline = 0;
  let interval = null;
  let session = 'ready';
  let lastStage = -1;
  let program = programs.senses;
  let returnFocus = null;
  let lastSecond = -1;

  const selectedSeconds = () => {
    const value = Number(duration.querySelector('input:checked')?.value);
    return [60,180,300,600,900].includes(value) ? value : 60;
  };
  const selectedMode = () => programs[modes.querySelector('input:checked')?.value] || programs.senses;
  function stopTimer() { if (interval !== null) clearInterval(interval); interval = null; }
  function update() {
    const secs = Math.max(0, Math.ceil(remaining));
    if (secs !== lastSecond) {
      lastSecond = secs;
      const minutes = Math.floor(secs / 60);
      const seconds = secs % 60;
      clock.textContent = `${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`;
      clock.setAttribute('aria-label', `${minutes} minutes ${seconds} seconds remaining`);
    }
    const fraction = Math.max(0, Math.min(1, 1 - remaining / total));
    progress.style.width = `${fraction * 100}%`;
    progressBar?.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
    ring.style.strokeDashoffset = String(100 - fraction * 100);
    if (session === 'running' || session === 'paused') {
      const stage = Math.min(3, Math.floor(fraction * 4));
      if (stage !== lastStage) {
        lastStage = stage;
        [phase.textContent,title.textContent,prompt.textContent] = program.stages[stage];
        if (!document.hidden && document.body.classList.contains('motion-pass') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          [phase,title,prompt].forEach(node => node.animate?.([{ opacity:.65 }, { opacity:1 }], {duration:240, easing:'ease-out'}));
        }
      }
    }
  }
  function finish() {
    sound?.stop();
    stopTimer();
    session = dialog.dataset.session = 'finished';
    remaining = 0;
    deadline = 0;
    update();
    phase.textContent = 'PRACTICE COMPLETE';
    title.textContent = 'Take a moment before you go';
    prompt.textContent = 'Notice what’s around you. Let yourself feel however you feel.';
    status.textContent = '';
    feedback.hidden = false;
    start.textContent = 'Done';
    reset.textContent = 'Start again';
    reset.hidden = false;
  }
  function tick() {
    if (session !== 'running') return;
    if (document.hidden) { pause('Paused when you left this tab. Resume when ready.'); return; }
    remaining = Math.max(0, (deadline - performance.now()) / 1000);
    if (remaining <= 0) finish(); else update();
  }
  function resetPractice() {
    sound?.stop();
    stopTimer(); session = dialog.dataset.session = 'ready'; deadline = 0; lastStage = -1;
    total = selectedSeconds(); remaining = total; program = selectedMode();
    phase.textContent = 'READY WHEN YOU ARE'; title.textContent = `${program.name}: choose an anchor`;
    prompt.textContent = program.intro;
    start.textContent = 'Start practice'; reset.hidden = true;
    duration.disabled = false; modes.disabled = false;
    status.textContent = '';
    feedback.hidden = true;
    reflectionOptions.forEach(button => button.setAttribute('aria-pressed', 'false'));
    feedbackResponse.textContent = '';
    update();
  }
  function pause(reason) {
    if (session !== 'running') return;
    remaining = Math.max(0.001, (deadline - performance.now()) / 1000);
    sound?.stop();
    stopTimer();
    session = dialog.dataset.session = 'paused';
    deadline = 0;
    start.textContent = 'Resume';
    status.textContent = reason || 'Paused. Resume whenever you are ready.';
    update();
  }

  const reflectionOptions = [...feedback.querySelectorAll('[data-mindful-feedback]')];
  const reflectionMessages = {
    lighter: 'You can take that feeling with you as you return to your day.',
    same: 'It’s okay to feel the same. You can leave it here.',
    harder: 'You can stop here. If it helps, look around and notice something familiar.'
  };
  reflectionOptions.forEach(control => control.addEventListener('click', () => {
    reflectionOptions.forEach(option => option.setAttribute('aria-pressed', String(option === control)));
    feedbackResponse.textContent = reflectionMessages[control.dataset.mindfulFeedback];
  }));

  function openPractice(trigger, mode, seconds = 60) {
    if (dialog.open) return;
    returnFocus = trigger;
    if (mode) {
      modes.querySelector(`input[value="${mode}"]`).checked = true;
      const allowed = [60, 180, 300, 600, 900].includes(seconds) ? seconds : 60;
      duration.querySelector(`input[value="${allowed}"]`).checked = true;
    }
    resetPractice();
    dialog.showModal();
    document.getElementById('mindfulTitle').focus();
    if (trigger.hasAttribute('data-start-now')) start.click();
  }

  open.addEventListener('click', () => openPractice(open));
  const suggestion = document.getElementById('sparkPauseGo');
  suggestion?.addEventListener('spark-mindful-request', event => openPractice(suggestion, 'senses', event.detail));
  document.querySelectorAll('[data-pause-practice]').forEach(trigger => {
    trigger.addEventListener('click', () => openPractice(trigger, trigger.dataset.pausePractice));
  });
  dialog.addEventListener('support', () => {
    if (session === 'running') pause();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    resetPractice();
    sound?.reset();
    // A suggestion/quick reset can launch this dialog from Today while its
    // original opener lives in Explore. Never return focus into a hidden view.
    const visible = element => element?.isConnected && element.getClientRects().length > 0;
    const target = visible(returnFocus) ? returnFocus
      : document.getElementById('pauseRoomStart');
    if (visible(target)) target.focus({preventScroll:true});
    returnFocus = null;
  });
  duration.addEventListener('change', resetPractice);
  modes.addEventListener('change', resetPractice);
  reset.addEventListener('click', () => { resetPractice(); start.focus({preventScroll:true}); });
  start.addEventListener('click', () => {
    if (session === 'running') { pause(); return; }
    if (session === 'finished') { dialog.close(); return; }
    session = dialog.dataset.session = 'running'; duration.disabled = true; modes.disabled = true;
    deadline = performance.now() + remaining * 1000;
    start.textContent = 'Pause';
    reset.textContent = 'Stop';
    reset.hidden = false;
    status.textContent = 'Practice started. Pause or stop whenever you need to.';
    sound?.start();
    update(); stopTimer(); interval = setInterval(tick, 250);
  });
  // Pause when the page is suspended or placed in the back-forward cache.
  globalThis.addEventListener?.('pagehide', () => { if (session === 'running') pause('Paused when you left this page. Resume when ready.'); });
  // A hidden tab is not an active guided practice. Never silently finish in the background.
  document.addEventListener('visibilitychange', () => { if (document.hidden && session === 'running') pause('Paused when you left this tab. Resume when ready.'); });
})();
