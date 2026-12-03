// sounds.js - synthesised sound effects (Web Audio, no files). Call unlock() from a user gesture.
let ctx = null;
let master = null;
let muted = false;
let vol = 0.7;

try { muted = localStorage.getItem("cq_muted") === "1"; } catch (e) { /* storage unavailable */ }

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); // keeps loud overlaps from clipping
      master = ctx.createGain();
      master.gain.value = vol;
      master.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
  } catch (e) { /* ignore */ }
}

export function setMuted(bool) {
  muted = !!bool;
  try { localStorage.setItem("cq_muted", muted ? "1" : "0"); } catch (e) { /* ignore */ }
}
export function isMuted() { return muted; }

export const volume = {
  get() { return vol; },
  set(v) {
    vol = Math.min(1, Math.max(0, Number(v) || 0));
    if (master) master.gain.value = vol;
  },
};

// --- helpers ---------------------------------------------------------------
// one oscillator note with an attack/decay envelope
function tone(t, freq, dur, { type = "sine", gain = 0.3, attack = 0.005, to = null } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

// filtered white-noise burst (whoosh, snare, cymbal)
function noise(t, dur, { gain = 0.2, filter = "highpass", f0 = 2000, f1 = null, q = 1, attack = 0.005 } = {}) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = filter; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t);
}

// bell-like ding: fundamental plus inharmonic partials
function bell(t, freq, dur, gain = 0.25) {
  tone(t, freq, dur, { gain });
  tone(t, freq * 2.76, dur * 0.5, { gain: gain * 0.4 });
  tone(t, freq * 5.4, dur * 0.25, { gain: gain * 0.2 });
}

// --- the sounds ------------------------------------------------------------
const sounds = {
  // game-show buzz-in: punchy square blip with a downward bend
  buzz(t) {
    tone(t, 440, 0.4, { type: "sawtooth", gain: 0.25, to: 330 });
    tone(t, 220, 0.4, { type: "square", gain: 0.15, to: 165 });
  },
  // low double bonk: two falling low sines
  wrong(t) {
    tone(t, 180, 0.22, { type: "triangle", gain: 0.4, to: 110 });
    tone(t + 0.25, 150, 0.35, { type: "triangle", gain: 0.4, to: 80 });
  },
  // bright two-note ding: E6 then A6 bells
  right(t) {
    bell(t, 1318.5, 0.5, 0.22);
    bell(t + 0.14, 1760, 0.9, 0.22);
  },
  // soft clock tick: tiny filtered click
  tick(t) {
    noise(t, 0.05, { filter: "bandpass", f0: 1800, q: 4, gain: 0.25 });
  },
  // slightly higher, firmer tick for the last 3 seconds
  tickLast(t) {
    noise(t, 0.06, { filter: "bandpass", f0: 2800, q: 5, gain: 0.3 });
    tone(t, 1500, 0.05, { gain: 0.08 });
  },
  // short whoosh then sparkle: rising filtered noise, then high twinkles
  reveal(t) {
    noise(t, 0.45, { filter: "bandpass", f0: 400, f1: 4000, q: 2, gain: 0.25, attack: 0.2 });
    [2093, 2637, 3136, 4186].forEach((f, i) => tone(t + 0.35 + i * 0.07, f, 0.3, { gain: 0.1 }));
  },
  // celebratory sting: rising C major arpeggio ending on a held chord
  fanfare(t) {
    [523.25, 659.25, 783.99].forEach((f, i) => tone(t + i * 0.14, f, 0.25, { type: "triangle", gain: 0.25 }));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(t + 0.45, f, 1.4, { type: "triangle", gain: 0.16 }));
    bell(t + 0.45, 1046.5, 1.5, 0.12);
  },
  // 1.5 s snare roll that speeds up and swells, ending in a cymbal-ish hit
  drumroll(t) {
    let at = t, step = 0.07, n = 0;
    while (at < t + 1.45) {
      const prog = (at - t) / 1.45;
      noise(at, 0.07, { filter: "bandpass", f0: 1500, q: 0.8, gain: 0.08 + 0.17 * prog });
      tone(at, 180, 0.06, { type: "triangle", gain: 0.05 + 0.08 * prog, to: 120 });
      step = 0.07 - 0.035 * prog;
      at += step; n++;
    }
    noise(t + 1.5, 1.0, { filter: "highpass", f0: 6000, q: 0.5, gain: 0.3 });
    tone(t + 1.5, 120, 0.3, { gain: 0.3, to: 60 });
  },
  // gentle sleigh-bell ding: three quick high jingles
  chime(t) {
    [2349, 3136, 2793].forEach((f, i) => {
      tone(t + i * 0.07, f, 0.5, { gain: 0.1 });
      tone(t + i * 0.07, f * 1.51, 0.3, { gain: 0.05 });
    });
    noise(t, 0.12, { filter: "highpass", f0: 7000, gain: 0.05 });
  },
  // tiny pop: very short sine dropping in pitch
  pop(t) {
    tone(t, 700, 0.09, { gain: 0.3, attack: 0.002, to: 250 });
  },
};

export function play(name, opts) {
  return; // sounds are switched off for the whole quiz
  try {
    if (muted || !ctx || !master || ctx.state !== "running") return;
    const fn = sounds[name];
    if (!fn) return;
    const delay = (opts && Number(opts.delay)) || 0;
    fn(ctx.currentTime + 0.01 + Math.max(0, delay));
  } catch (e) { /* never throw */ }
}
