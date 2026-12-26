// WebAudio-only synthesized sound effects. No audio files.
const MUTE_KEY = "mfd-muted";
let ctx: AudioContext | null = null;
let muted = false;
let loaded = false;

function loadMute() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    muted = window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    muted = false; // storage blocked (private mode / WebView)
  }
}

export function isMuted() {
  loadMute();
  return muted;
}

export function setMuted(v: boolean) {
  muted = v;
  loaded = true;
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(MUTE_KEY, v ? "1" : "0");
  } catch {
    // Storage unavailable — mute still applies for this session.
  }
}

function ac(): AudioContext | null {
  loadMute();
  if (muted || typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(
  c: AudioContext,
  freq: number,
  endFreq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  vol: number,
) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  o.connect(g).connect(c.destination);
  o.start(start);
  o.stop(start + dur + 0.02);
}

function noise(c: AudioContext, start: number, dur: number, f0: number, f1: number, vol: number) {
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(f0, start);
  f.frequency.exponentialRampToValueAtTime(f1, start + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.001, start);
  g.gain.linearRampToValueAtTime(vol, start + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(start);
  src.stop(start + dur);
}

const jitter = () => 0.9 + Math.random() * 0.22; // pitch never repeats exactly

export const sfx = {
  punch(heavy = false) {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const j = jitter();
    tone(c, (heavy ? 110 : 180) * j, heavy ? 30 : 50, t, heavy ? 0.35 : 0.18, "sine", heavy ? 0.9 : 0.6);
    noise(c, t, 0.08, 1500 * j, 300, heavy ? 0.5 : 0.3);
  },
  /** Impact thump at the contact frame, scaled by power 1/2/3 and
   * flavoured by element (zap crackle, freeze glass, fire whoomph). */
  impact(power = 1, kind = "stars") {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const j = jitter();
    tone(c, (power >= 3 ? 90 : power === 2 ? 125 : 175) * j, 28, t, 0.16 + power * 0.1, "sine", 0.55 + power * 0.16);
    noise(c, t, 0.07 + power * 0.03, 1900 * j, 260, 0.32 + power * 0.12);
    if (kind === "zap") { tone(c, 2400 * j, 500, t, 0.14, "sawtooth", 0.12); noise(c, t + 0.03, 0.12, 5200, 1400, 0.16); }
    else if (kind === "snow") { [2100, 2900, 3600].forEach((f, i) => tone(c, f * j, f * 0.8, t + i * 0.045, 0.16, "triangle", 0.12)); }
    else if (kind === "fire") noise(c, t, 0.34, 500, 2400, 0.3);
    else if (kind === "slime") tone(c, 320 * j, 70, t, 0.22, "sine", 0.4);
    else if (kind === "rock") noise(c, t, 0.2, 800, 140, 0.42);
  },
  block() {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 520 * jitter(), 300, t, 0.1, "square", 0.14);
    noise(c, t, 0.06, 2600, 900, 0.14);
  },
  charge() {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 180, 880, t, 0.85, "sawtooth", 0.1);
    tone(c, 360, 1760, t + 0.12, 0.73, "triangle", 0.08);
  },
  /** Short power-up rise before heavy (power 2) / super (3). */
  chargeUp(power: number) {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const dur = power >= 3 ? 0.52 : 0.38;
    tone(c, 160, power >= 3 ? 1180 : 860, t, dur, "sawtooth", 0.07);
    tone(c, 320, power >= 3 ? 1760 : 1280, t + 0.05, dur - 0.05, "triangle", 0.06);
    noise(c, t, dur, 400, 3200, 0.05);
  },
  ko() {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 140, 26, t, 0.7, "sine", 1);
    noise(c, t, 0.4, 1200, 120, 0.5);
    // half-second of near-silence, then the sting lands
    [392, 523, 659].forEach((f, i) => tone(c, f, f, t + 0.55 + i * 0.12, 0.3, "triangle", 0.26));
  },
  dash() {
    const c = ac();
    if (!c) return;
    noise(c, c.currentTime, 0.16, 500 * jitter(), 1800, 0.13);
  },
  whoosh() {
    const c = ac();
    if (!c) return;
    noise(c, c.currentTime, 0.3, 400, 2500, 0.35);
  },
  click() {
    const c = ac();
    if (!c) return;
    tone(c, 900, 700, c.currentTime, 0.04, "square", 0.08);
  },
  victory() {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    [523, 659, 784, 1047].forEach((f, i) =>
      tone(c, f, f, t + i * 0.13, i === 3 ? 0.45 : 0.14, "triangle", 0.3),
    );
  },
  defeat() {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    [392, 330, 262].forEach((f, i) => tone(c, f, f * 0.95, t + i * 0.22, 0.25, "triangle", 0.25));
  },
};
