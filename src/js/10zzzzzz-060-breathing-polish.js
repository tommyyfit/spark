// Restructure the breathing view only. Keep the existing controls, listeners,
// countdown and recording logic intact, including the hidden Stop attribute.
(() => {
  const view = document.getElementById('view-reset');
  const shell = view?.querySelector('.scene-card-inner');
  if (!shell || shell.querySelector('.reset-heading')) return;
  const back = shell.querySelector('.back');
  const title = shell.querySelector('.page-label');
  const guide = shell.querySelector('.breath-guide');
  const safety = shell.querySelector('.spark-breath-safety');
  const orb = shell.querySelector('#breathOrb');
  const disc = orb?.firstElementChild;
  const timer = shell.querySelector('#breathCount');
  const durations = shell.querySelector('.duration-row');
  const controls = shell.querySelector('.breath-controls');
  const cue = shell.querySelector('#breathCues');
  const cueHelp = shell.querySelector('#breathCueHelp');
  if (![back,title,guide,safety,orb,disc,timer,durations,controls,cue,cueHelp].every(Boolean)) return;

  const heading = document.createElement('header');
  heading.className = 'reset-heading';
  back.before(heading);
  heading.append(back,title);

  // The guidance and safety note precede the duration and Start in reading order.
  guide.after(safety);
  safety.after(durations);
  durations.after(orb);
  disc.append(timer);

  // On active sessions the existing Stop replaces the quiet readiness note.
  // Reserve its space so neither main control changes position at phase boundaries.
  const note = document.createElement('span');
  note.className = 'reset-ready-note';
  note.textContent = 'Pause or stop anytime.';
  controls.append(note);

  const cues = document.createElement('div');
  cues.className = 'reset-cues-panel';
  cue.before(cues);
  cues.append(cue,cueHelp);
})();
