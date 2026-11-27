// Wildfire Airtanker — procedural WebAudio: engine drone, wind, fire crackle, drop whoosh.
// No audio files: everything is synthesised, and it stays silent until first input.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windSrc = null, windGain = null, crackleGain = null, muted = false;
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 62;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 320;
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    engine.connect(lp); lp.connect(engineGain); engineGain.connect(ctx.destination);
    engine.start();
    // Wind / fire noise from a looping noise buffer.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf; windSrc.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0.0;
    windSrc.connect(bp); bp.connect(windGain); windGain.connect(ctx.destination);
    windSrc.start();
    crackleGain = ctx.createGain(); crackleGain.gain.value = 0.0;
    const crackle = ctx.createBufferSource();
    crackle.buffer = buf; crackle.loop = true; crackle.playbackRate.value = 0.7;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    crackle.connect(hp); hp.connect(crackleGain); crackleGain.connect(ctx.destination);
    crackle.start();
    return ctx;
  }
  return {
    unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); },
    setFlight(throttle, speed, fireNear) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(52 + throttle * 70 + speed * 0.12, t, 0.1);
      engineGain.gain.setTargetAtTime(0.035 + throttle * 0.05, t, 0.1);
      windGain.gain.setTargetAtTime(0.012 + speed * 0.00012, t, 0.2);
      crackleGain.gain.setTargetAtTime(fireNear ? 0.05 : 0.0, t, 0.3);
    },
    whoosh() {
      const c = ensure(); if (!c || muted) return;
      const src = c.createBufferSource();
      const len = c.sampleRate * 0.7;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      src.buffer = buf;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const g = c.createGain(); g.gain.value = 0.25;
      src.connect(lp); lp.connect(g); g.connect(c.destination);
      src.start();
    },
    chime() {
      const c = ensure(); if (!c || muted) return;
      [523, 659, 784].forEach((f, i) => {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = c.createGain();
        g.gain.setValueAtTime(0.12, c.currentTime + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + i * 0.09 + 0.5);
        o.connect(g); g.connect(c.destination);
        o.start(c.currentTime + i * 0.09); o.stop(c.currentTime + i * 0.09 + 0.55);
      });
    },
    toggleMute() {
      muted = !muted;
      if (ctx) { engineGain.gain.value = 0; windGain.gain.value = 0; crackleGain.gain.value = 0; }
      return muted;
    },
  };
}
