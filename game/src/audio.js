// Velvet Vault — all WebAudio, synthesised at first use. No external files.
// Soft footsteps, the coin ping, lockpick clicks, the alarm sting, the gem
// sparkle and a victory chime. Mute toggles the master gain.

let ctx = null;
let master = null;
let noiseBuffer = null;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 1.0, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

export function unlockAudio() { ensure(); }

export function setMuted(m) {
  if (!ctx) return;
  master.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.02);
}

export function isMuted() {
  return ctx ? master.gain.value < 0.01 : false;
}

function tone(freq, dur, type = 'sine', vol = 0.5, when = 0, glide = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + glide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function noise(dur, vol = 0.3, when = 0, filterFrom = 600, filterTo = 300) {
  if (!ctx || !master || !noiseBuffer) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(filterFrom, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, filterTo), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t); src.stop(t + dur + 0.05);
}

export const sfx = {
  footstep(soft = false) {
    if (!ctx) return;
    noise(0.06, soft ? 0.07 : 0.16, 0, 500, 220);
  },
  coinPing() {
    tone(1320, 0.35, 'sine', 0.35, 0, 900);
    tone(1980, 0.18, 'sine', 0.15, 0.02, 0);
  },
  lockpick() {
    tone(210, 0.05, 'square', 0.12, 0);
  },
  lockpickGood() {
    tone(660, 0.2, 'sine', 0.3, 0);
    tone(990, 0.28, 'sine', 0.28, 0.08);
  },
  alarm() {
    tone(880, 0.45, 'sawtooth', 0.4, 0);
    tone(880, 0.45, 'sawtooth', 0.4, 0.5);
    tone(740, 0.5, 'sawtooth', 0.35, 1.0);
  },
  caught() {
    tone(180, 0.5, 'sawtooth', 0.5, 0, -120);
  },
  gemSparkle() {
    tone(1560, 0.4, 'sine', 0.3, 0, 0);
    tone(2090, 0.5, 'sine', 0.28, 0.1, 0);
    tone(2620, 0.6, 'sine', 0.24, 0.22, 0);
  },
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.4, i * 0.12));
  },
  coinPickup() {
    tone(880, 0.12, 'sine', 0.25, 0, 200);
  },
};
