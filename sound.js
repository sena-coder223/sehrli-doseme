const Sound = (() => {
  let ctx = null;
  let master = null;
  let enabled = true;
  let silent = false;
  let lastAt = 0;
  let level = 0.45;
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

  function ensure() {
    if (!enabled || silent) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = level;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // Motion can fire dozens of events per second; spacing sounds keeps the
  // room calm, which matters for children with sound sensitivity.
  function allow(gap) {
    const now = performance.now();
    if (now - lastAt < gap) return false;
    lastAt = now;
    return true;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.25, to = null, delay = 0 } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, { vol = 0.2, freq = 1200, q = 1 } = {}) {
    const c = ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(master);
    src.start();
  }

  return {
    unlock: ensure,
    setEnabled(v) { enabled = !!v; },
    setSilent(v) { silent = !!v; },
    setCalm(v) { level = v ? 0.18 : 0.45; if (master) master.gain.value = level; },
    isEnabled: () => enabled,
    say(text) {
      if (!enabled || silent || !window.speechSynthesis) return;
      const voices = speechSynthesis.getVoices();
      const v = voices.find(x => /^az/i.test(x.lang)) || voices.find(x => /^tr/i.test(x.lang));
      const u = new SpeechSynthesisUtterance(text);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'az-AZ';
      u.rate = 0.85;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    },
    pop() {
      if (!allow(70)) return;
      noise(0.08, { vol: 0.35, freq: 1800, q: 0.8 });
      tone(700, 0.12, { type: 'triangle', vol: 0.18, to: 220 });
    },
    chime(i = 0) {
      if (!allow(60)) return;
      tone(PENTA[Math.abs(i) % PENTA.length], 0.6, { vol: 0.2 });
    },
    splash() {
      if (!allow(260)) return;
      noise(0.35, { vol: 0.12, freq: 600, q: 0.6 });
    },
    // The music game throttles per key itself, so notes bypass the shared gap.
    note(i = 0) {
      tone(PENTA[Math.abs(i) % PENTA.length], 0.8, { type: 'triangle', vol: 0.22 });
      tone(PENTA[Math.abs(i) % PENTA.length] * 2, 0.4, { vol: 0.05 });
    },
    soft(i = 0) {
      if (!allow(180)) return;
      tone(PENTA[Math.abs(i) % PENTA.length] / 2, 0.9, { vol: 0.08 });
    },
    success() {
      [0, 2, 4, 5].forEach((n, k) => tone(PENTA[n], 0.5, { vol: 0.2, delay: k * 0.12 }));
    },
  };
})();
