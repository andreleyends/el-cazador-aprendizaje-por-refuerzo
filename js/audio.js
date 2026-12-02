// ===== Sonido generado en el navegador (Web Audio), sin archivos =====
const AU = (() => {
  let ctx = null, master = null, on = false, noiseBuf = null, nextBeat = 0;
  const last = {};
  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // zumbido de la nave
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 140;
    const g = ctx.createGain(); g.gain.value = .05; f.connect(g); g.connect(master);
    for (const hz of [47, 47.6, 94.3]) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz; o.connect(f); o.start(); }
  }
  function envGain(t0, vol, dur) {
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .008);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); g.connect(master); return g;
  }
  function tone(freq, dur, type = "sine", vol = .2, slideTo = 0, delay = 0) {
    const t0 = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    o.connect(envGain(t0, vol, dur)); o.start(t0); o.stop(t0 + dur + .05);
  }
  function noise(dur, vol, type = "lowpass", freq = 800, slideTo = 0, delay = 0) {
    const t0 = ctx.currentTime + delay, s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    s.connect(f); f.connect(envGain(t0, vol, dur)); s.start(t0); s.stop(t0 + dur + .05);
  }
  const S = {
    step() { noise(.05, .05, "lowpass", 700); },
    run() { noise(.06, .12, "bandpass", 500); },
    card() { tone(880, .09, "triangle", .16); tone(1320, .16, "triangle", .16, 0, .07); },
    pickup() { tone(520, .14, "square", .06, 1040); },
    hide() { tone(1900, .03, "square", .05); noise(.14, .14, "lowpass", 300); },
    unhide() { noise(.1, .1, "lowpass", 400); },
    tunnel() { noise(.7, .16, "bandpass", 260, 1600); },
    ventEscape() { noise(.45, .12, "bandpass", 900, 200); },
    zap() { tone(95, .4, "sawtooth", .22, 40); noise(.3, .18, "highpass", 3000); },
    spotted() { tone(233, .55, "sawtooth", .09); tone(247, .55, "sawtooth", .09); tone(466, .35, "square", .04); },
    search() { tone(140, .12, "square", .06); noise(.12, .1, "lowpass", 900); },
    wake() { tone(110, .35, "sawtooth", .08, 220); },
    caught() { tone(72, .9, "sawtooth", .28, 34); noise(.8, .22, "lowpass", 600, 120); },
    escape() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .28, "triangle", .15, 0, i * .11)); },
    timeout() { tone(220, .7, "triangle", .14, 110); }
  };
  return {
    get on() { return on; },
    toggle() {
      if (!ctx) init();
      on = !on; ctx.resume();
      master.gain.setTargetAtTime(on ? .55 : 0, ctx.currentTime, .05);
      return on;
    },
    play(type) {
      if (!on || !S[type]) return;
      const now = performance.now(); if (now - (last[type] || 0) < 70) return; last[type] = now;
      S[type]();
    },
    // Latido que se acelera cuando el cazador está cerca (distancia en pasos).
    heartbeat(dist) {
      if (!on || dist > 10) return;
      const now = performance.now(); if (now < nextBeat) return;
      nextBeat = now + 280 + dist * 85;
      const v = .32 * (1 - dist / 12);
      tone(58, .13, "sine", v); tone(50, .13, "sine", v * .7, 0, .15);
    }
  };
})();
