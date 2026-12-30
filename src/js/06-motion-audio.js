const pointerReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let pointerMotionFrame = 0;
let pointerTargetX = 0;
let pointerTargetY = 0;
let pointerScene = null;
const pointerSceneSelector = '#view-home.active .hero-scene,#view-focus.active .scene-card,#view-reset.active .scene-card';
function resetPointerMotion() {
  if (pointerMotionFrame) cancelAnimationFrame(pointerMotionFrame);
  pointerMotionFrame = 0;
  if (!pointerScene) return;
  pointerScene.style.removeProperty('--mx');
  pointerScene.style.removeProperty('--my');
  pointerScene = null;
}
function updatePointerMotion() {
  pointerMotionFrame = 0;
  if (!pointerScene?.matches(pointerSceneSelector) || !state.motion || document.hidden || innerWidth <= 820 || pointerReducedMotion.matches) return resetPointerMotion();
  // Only the visible scene uses these variables. Do not invalidate the entire document.
  const x = `${pointerTargetX.toFixed(2)}px`;
  const y = `${pointerTargetY.toFixed(2)}px`;
  if (pointerScene.style.getPropertyValue('--mx') !== x) pointerScene.style.setProperty('--mx', x);
  if (pointerScene.style.getPropertyValue('--my') !== y) pointerScene.style.setProperty('--my', y);
}
document.addEventListener('pointermove', e => {
  if (!state.motion || document.hidden || pointerReducedMotion.matches || e.pointerType !== 'mouse' || innerWidth <= 820) return resetPointerMotion();
  const scene = e.target.closest?.(pointerSceneSelector);
  if (scene !== pointerScene) {
    resetPointerMotion();
    pointerScene = scene;
  }
  if (!pointerScene) return;
  pointerTargetX = ((e.clientX / innerWidth) - .5) * 8;
  pointerTargetY = ((e.clientY / innerHeight) - .5) * 5;
  if (!pointerMotionFrame) pointerMotionFrame = requestAnimationFrame(updatePointerMotion);
}, { passive: true });
pointerReducedMotion.addEventListener?.('change', event => { if (event.matches) resetPointerMotion(); });
document.addEventListener('pointerleave', resetPointerMotion);
document.addEventListener('visibilitychange', () => { if (document.hidden) resetPointerMotion(); });
window.addEventListener('blur', resetPointerMotion);
window.addEventListener('resize', resetPointerMotion);

// The scene can be hidden through keyboard/history navigation without a pointer event.
if ('MutationObserver' in window) {
  const pointerSceneObserver = new MutationObserver(() => {
    if (pointerScene && !pointerScene.matches(pointerSceneSelector)) resetPointerMotion();
  });
  document.querySelectorAll('#view-home,#view-focus,#view-reset').forEach(view =>
    pointerSceneObserver.observe(view, {attributes:true, attributeFilter:['class']}));
}

let rewardOverlayQueue = [];
let rewardOverlayBusy = false;

function enqueueRewardOverlay(start, duration = 1800, finish = null) {
  if (state.gentleMode) return;
  rewardOverlayQueue.push({ start, duration: Math.max(250, Number(duration) || 1800), finish });
  playRewardOverlayQueue();
}

function playRewardOverlayQueue() {
  if (rewardOverlayBusy || !rewardOverlayQueue.length) return;
  rewardOverlayBusy = true;
  const item = rewardOverlayQueue.shift();
  try { item.start?.(); } catch { /* visual reward must never break core progress */ }
  setTimeout(() => {
    try { item.finish?.(); } catch { /* best effort cleanup */ }
    rewardOverlayBusy = false;
    requestAnimationFrame(playRewardOverlayQueue);
  }, item.duration);
}

function toast(text) {
  if (state.gentleMode && /\b(xp|coins?|level up|streak|reward|mission chest)\b/i.test(String(text))) return;
  if ($('#recoveryCenterDialog')?.open) {
    const notice = $('#recoveryNotice');
    notice.textContent = text;
    notice.scrollIntoView({block:'nearest'});
    return;
  }
  const node = $('#toast');
  node.textContent = text;
  node.classList.add('show');
  clearTimeout(node._hideTimer);
  node._hideTimer = setTimeout(() => node.classList.remove('show'), 1800);
}

function celebrate(count = 42) {
  if (state.gentleMode) return;
  if (!state.celebrate || !state.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  count = Math.min(count, innerWidth <= 480 ? 20 : innerWidth <= 820 ? 32 : 70);
  triggerRewardFlash();
  const layer = $('#confetti');
  const colors = ['#49a7ff', '#8a63ff', '#e14bdf', '#3de0a4', '#ffad4d', '#fff'];
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('i');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.setProperty('--x', `${(Math.random() - .5) * 260}px`);
    piece.style.setProperty('--r', `${Math.random() * 900 - 450}deg`);
    piece.style.animationDelay = `${Math.random() * .18}s`;
    layer.appendChild(piece);
    setTimeout(() => piece.remove(), 1700);
  }
}

function getAudioContext() {
  if (!state.sound) return null;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  if (!audioCtx) audioCtx = new C();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function stopFocusAudio() {
  focusAudioNodes.forEach(node => { try { node.stop?.(); } catch {} try { node.disconnect?.(); } catch {} });
  focusAudioNodes = [];
}

function startFocusAudio() {
  stopFocusAudio();
  const ctx = getAudioContext();
  if (!ctx || !focusTimerId) return;
  const master = ctx.createGain();
  master.gain.value = .035;
  master.connect(ctx.destination);
  focusAudioNodes.push(master);

  if (selectedSoundscape === 'Forest') {
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + .02 * white) / 1.02;
      data[i] = last * 2.4;
    }
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 1100; filter.Q.value = .4;
    const g = ctx.createGain(); g.gain.value = .11;
    src.buffer = buffer; src.loop = true; src.connect(filter).connect(g).connect(master); src.start();
    focusAudioNodes.push(src, filter, g);
    return;
  }

  const freqs = selectedSoundscape === 'Ambient' ? [146.8, 196] : [174.6, 261.6];
  freqs.forEach((f, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = i ? 'sine' : 'triangle';
    osc.frequency.value = f;
    g.gain.value = i ? .045 : .035;
    osc.connect(g).connect(master); osc.start();
    focusAudioNodes.push(osc, g);
  });
}

function tone(freq = 440, volume = .025, duration = .14) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration + .01);
}

function successTone() {
  [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, .028, .12), i * 80));
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  renderRewardCenter();
  if (quickTimerId) tickQuick();
  if (focusTimerId) tickFocus();
  if (breathTimerId && breathDeadline) {
    breathRemaining = Math.max(0, Math.ceil((breathDeadline - Date.now()) / 1000));
    $('#breathCount').textContent = `${breathRemaining}s`;
  }
});

document.addEventListener('keydown', e => {
  const active = document.activeElement;
  const tag = active?.tagName;
  if (['TEXTAREA','INPUT','BUTTON','SELECT','A'].includes(tag) || active?.isContentEditable) return;
  const openDialog = document.querySelector('dialog[open]');
  if (e.code === 'Space' && currentView === 'focus' && !openDialog) {
    e.preventDefault();
    $('#startFocus').click();
  }
  // Native Escape dismisses only the topmost dialog, keeping drafts underneath.
});
