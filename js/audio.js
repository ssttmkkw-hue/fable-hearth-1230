// Original synthesized cues (Web Audio). Nothing is loaded or sampled: every sound is a few
// oscillators or filtered noise. Audio is optional: if it cannot start, every call is a no-op
// and the game conveys the same information visually.
const MAX_VOICES = 10;
let ctx = null, master = null, noise = null, failed = false, muted = false, voices = 0;

export const audioState = () => (failed ? 'failed' : ctx ? ctx.state : 'idle');
export const isMuted = () => muted;
export function setMuted(m) {
  muted = !!m;
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.015);
}

/** Call from a user gesture. Safe to call repeatedly. */
export function unlock() {
  if (failed) return;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { failed = true; return; }
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -14; limit.ratio.value = 6;
      master.connect(limit); limit.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 0.6);
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0);
      let seed = 1234567;
      for (let i = 0; i < len; i++) { seed = (seed * 1664525 + 1013904223) | 0; d[i] = (seed >>> 8) / 8388608 - 1; }
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
  } catch { failed = true; ctx = null; }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    try { if (document.hidden) ctx.suspend(); else ctx.resume(); } catch { /* optional */ }
  });
}

function voice(node, gainNode, t0, len) {
  voices++;
  node.onended = () => { voices--; try { gainNode.disconnect(); } catch { /* gone */ } };
  node.start(t0);
  node.stop(t0 + len + 0.03);
}
/** One enveloped oscillator. f may glide to f1. */
function tone(type, f, { f1 = f, at = 0, len = 0.15, gain = 0.2, attack = 0.004 } = {}) {
  if (voices >= MAX_VOICES) return;
  const t0 = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f1 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + len);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  o.connect(g); g.connect(master);
  voice(o, g, t0, len);
}
/** Filtered noise burst. The filter frequency may sweep. */
function hiss(kind, f, { f1 = f, q = 1, at = 0, len = 0.1, gain = 0.2, attack = 0.003 } = {}) {
  if (voices >= MAX_VOICES) return;
  const t0 = ctx.currentTime + at, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; src.loop = true;
  flt.type = kind; flt.Q.value = q;
  flt.frequency.setValueAtTime(f, t0);
  if (f1 !== f) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + len);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  src.connect(flt); flt.connect(g); g.connect(master);
  voice(src, g, t0, len);
}
const bell = (f, at, len, gain) => { tone('sine', f, { at, len, gain }); tone('sine', f * 2.76, { at, len: len * 0.45, gain: gain * 0.35 }); tone('triangle', f * 1.5, { at, len: len * 0.6, gain: gain * 0.2 }); };

const CUES = {
  tick: () => tone('triangle', 1250, { len: 0.035, gain: 0.07 }),
  lift: () => { hiss('highpass', 3200, { len: 0.05, gain: 0.05 }); tone('sine', 620, { f1: 760, len: 0.06, gain: 0.05 }); },
  paper: () => hiss('bandpass', 2600, { f1: 5200, q: 0.8, len: 0.11, gain: 0.16 }),
  draw: () => { hiss('bandpass', 1800, { f1: 4600, q: 0.9, len: 0.14, gain: 0.12 }); tone('sine', 520, { f1: 700, at: 0.08, len: 0.07, gain: 0.04 }); },
  burn: () => { hiss('bandpass', 900, { f1: 3800, q: 1.2, len: 0.32, gain: 0.2 }); tone('sawtooth', 180, { f1: 90, len: 0.25, gain: 0.05 }); },
  brass: () => { tone('triangle', 784, { len: 0.2, gain: 0.16 }); tone('sine', 1568, { len: 0.12, gain: 0.07 }); tone('sine', 2362, { len: 0.07, gain: 0.04 }); hiss('highpass', 5000, { len: 0.02, gain: 0.06 }); },
  land: () => { tone('sine', 170, { f1: 80, len: 0.13, gain: 0.3 }); tone('triangle', 660, { at: 0.02, len: 0.12, gain: 0.08 }); },
  water: () => { tone('sine', 380, { f1: 900, len: 0.13, gain: 0.14 }); tone('sine', 620, { f1: 1280, at: 0.07, len: 0.1, gain: 0.08 }); hiss('bandpass', 1100, { f1: 2400, q: 2, len: 0.2, gain: 0.07 }); },
  wave: () => { hiss('lowpass', 500, { f1: 2600, len: 0.36, gain: 0.22, attack: 0.12 }); tone('sine', 240, { f1: 480, len: 0.3, gain: 0.06, attack: 0.1 }); },
  coal: () => { hiss('bandpass', 500, { f1: 2400, q: 1.5, len: 0.26, gain: 0.18, attack: 0.05 }); tone('sawtooth', 120, { f1: 320, len: 0.24, gain: 0.05, attack: 0.05 }); },
  swing: () => hiss('bandpass', 700, { f1: 2200, q: 1.4, len: 0.12, gain: 0.1, attack: 0.04 }),
  impact: () => { tone('sine', 160, { f1: 48, len: 0.2, gain: 0.5 }); hiss('lowpass', 1400, { f1: 300, len: 0.09, gain: 0.3 }); },
  thud: () => { tone('sine', 210, { f1: 95, len: 0.1, gain: 0.3 }); hiss('lowpass', 900, { len: 0.04, gain: 0.14 }); },
  armor: () => { tone('square', 310, { len: 0.05, gain: 0.07 }); tone('triangle', 1870, { len: 0.16, gain: 0.09 }); tone('triangle', 2480, { at: 0.01, len: 0.1, gain: 0.05 }); },
  shell: () => { for (const [f, at] of [[2093, 0], [2794, 0.03], [3520, 0.055], [4186, 0.09]]) tone('sine', f, { at, len: 0.2, gain: 0.09 }); hiss('highpass', 6500, { len: 0.07, gain: 0.14 }); },
  heal: () => { tone('sine', 660, { f1: 990, len: 0.2, gain: 0.1, attack: 0.03 }); tone('sine', 1320, { at: 0.1, len: 0.22, gain: 0.06, attack: 0.03 }); },
  buff: () => { tone('triangle', 523, { len: 0.09, gain: 0.1 }); tone('triangle', 784, { at: 0.07, len: 0.14, gain: 0.1 }); },
  death: () => { hiss('lowpass', 1800, { f1: 220, len: 0.26, gain: 0.2 }); tone('sine', 300, { f1: 110, len: 0.22, gain: 0.1 }); },
  mana: () => { tone('sine', 1175, { len: 0.1, gain: 0.07 }); tone('sine', 1760, { at: 0.06, len: 0.14, gain: 0.06 }); },
  lowmana: () => { tone('triangle', 196, { len: 0.11, gain: 0.16 }); tone('triangle', 147, { at: 0.12, len: 0.16, gain: 0.16 }); },
  deny: () => { tone('triangle', 233, { len: 0.08, gain: 0.12 }); tone('triangle', 208, { at: 0.08, len: 0.1, gain: 0.12 }); },
  myTurn: () => { bell(587, 0, 0.35, 0.13); bell(880, 0.12, 0.5, 0.13); },
  oppTurn: () => { bell(440, 0, 0.3, 0.09); bell(330, 0.12, 0.45, 0.09); },
  win: () => { [392, 523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.13, 1.5 - i * 0.12, 0.13)); },
  lose: () => { tone('sine', 220, { f1: 104, len: 1.3, gain: 0.22, attack: 0.05 }); tone('sine', 262, { f1: 123, at: 0.1, len: 1.2, gain: 0.12, attack: 0.05 }); hiss('lowpass', 900, { f1: 120, len: 1.1, gain: 0.1, attack: 0.1 }); },
  // a Guard taking the blow: a dull plate, lower and shorter than armor
  guard: () => { tone('square', 196, { len: 0.06, gain: 0.08 }); tone('triangle', 980, { len: 0.12, gain: 0.08 }); hiss('bandpass', 1500, { q: 3, len: 0.05, gain: 0.12 }); },
  // Surge: a quick rising whip of air
  surge: () => { hiss('bandpass', 900, { f1: 5200, q: 2.2, len: 0.16, gain: 0.16, attack: 0.02 }); tone('sine', 440, { f1: 1320, len: 0.13, gain: 0.05 }); },
  // an Arrival or Last Light taking effect: two small glass notes
  trigger: () => { tone('sine', 988, { len: 0.12, gain: 0.08 }); tone('sine', 1480, { at: 0.06, len: 0.16, gain: 0.07 }); },
  // a temporary attack buff: a short stoke of the fire
  stoke: () => { hiss('bandpass', 700, { f1: 2600, q: 1.4, len: 0.14, gain: 0.12, attack: 0.03 }); tone('triangle', 392, { f1: 587, len: 0.13, gain: 0.09 }); },
  // an empty deck: a hollow knock
  fatigue: () => { tone('sine', 130, { f1: 62, len: 0.34, gain: 0.34 }); tone('triangle', 98, { at: 0.05, len: 0.3, gain: 0.1 }); hiss('lowpass', 420, { len: 0.2, gain: 0.12, attack: 0.03 }); },
  spend: () => { tone('sine', 1320, { f1: 880, len: 0.07, gain: 0.05 }); },
  drawn: () => { bell(440, 0, 0.9, 0.11); bell(466, 0.18, 0.9, 0.09); },
};
export const CUE_NAMES = Object.keys(CUES);

/** Play a cue by name. Never throws. Returns true when something was scheduled. */
export function cue(name) {
  if (!ctx || failed || muted || ctx.state !== 'running' || !CUES[name]) return false;
  try { CUES[name](); return true; } catch { return false; }
}
