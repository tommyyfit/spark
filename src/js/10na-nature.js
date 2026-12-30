// Local Web Audio ambience. No media requests, microphone or persistent preference.
function createPauseSound(dialog, status) {
  const select = dialog.querySelector('#pauseSound');
  const volume = dialog.querySelector('#pauseVolume');
  let context, track;
  function stop() {
    if (!track) return;
    const {source, gain, swell} = track;
    track = null;
    const now = context.currentTime;
    gain.gain.setTargetAtTime(0, now, .025);
    source.stop(now + .15);
    swell.stop(now + .15);
    source.onended = () => gain.disconnect();
  }
  function adjust() {
    if (!track) return;
    const amount = Number(volume.value) / 100;
    track.gain.gain.setTargetAtTime(amount * .2, context.currentTime, .08);
  }
  function unavailable() {
    stop();
    select.value = 'off';
    status.textContent = 'Sound is unavailable. You can continue in silence.';
  }
  function start() {
    stop();
    if (select.value === 'off' || dialog.dataset.session !== 'running') return;
    try {
      context ??= new (window.AudioContext || window.webkitAudioContext)();
      const ctx = context;
      const rain = select.value === 'rain';
      const source = ctx.createBufferSource();
      const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = rain ? 'bandpass' : 'lowpass';
      filter.frequency.value = rain ? 1550 : 680;
      filter.Q.value = rain ? .7 : .1;

      // Broad, slow swells for water, a narrower ripple for steady rain.
      const swell = ctx.createOscillator();
      swell.frequency.value = rain ? .19 : .105;
      const depth = ctx.createGain();
      depth.gain.value = rain ? .07 : .36;
      const level = ctx.createGain();
      level.gain.value = rain ? .4 : .62;
      swell.connect(depth).connect(level.gain);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(level).connect(gain).connect(ctx.destination);
      source.start();
      swell.start();
      track = {source, gain, swell};
      adjust();
      ctx.resume().catch(() => { if (track?.source === source) unavailable(); });
    } catch { unavailable(); }
  }
  select.addEventListener('change', start);
  volume.addEventListener('input', adjust);
  return {start, stop, reset() { select.value = 'off'; }};
}
