// Synthesised Web Audio: engine hum, rain hiss, boost whoosh, chimes.
// One file, one job: every sound is made here, no audio files, no network.
// The context is created lazily on the first user gesture (browsers block
// audio before that), and `muted` silences the master gain.

let ctx = null;
let master = null;
let engineOsc = null;
let engineSub = null;
let engineGain = null;
let rainGain = null;
let rainFilter = null;
let muted = false;
let started = false;

function ensureContext() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  // Engine: a sawtooth plus a sub sine, pitch follows speed.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  engineSub = ctx.createOscillator();
  engineSub.type = 'sine';
  engineSub.frequency.value = 28;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 900;
  engineOsc.connect(engineFilter);
  engineSub.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(master);
  engineOsc.start();
  engineSub.start();

  // Rain: looped white-noise buffer through a lowpass, always hissing.
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  rainFilter = ctx.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = 1400;
  rainGain = ctx.createGain();
  rainGain.gain.value = 0.05;
  noise.connect(rainFilter);
  rainFilter.connect(rainGain);
  rainGain.connect(master);
  noise.start();
  started = true;
  return true;
}

// Call from any keydown / click handler: unlocks audio for the session.
export function unlockAudio() {
  if (!ensureContext()) return;
  if (ctx.state === 'suspended') void ctx.resume();
}

// Per-frame: engine pitch + loudness follow speed, rain follows the lap.
export function updateAudio(speedNorm, lap, racing) {
  if (!started || !ctx) return;
  const t = ctx.currentTime;
  const freq = 55 + speedNorm * 165;
  engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
  engineSub.frequency.setTargetAtTime(freq * 0.5, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.05 + speedNorm * 0.075 : 0.0, t, 0.1);
  const rainLevel = 0.035 + (lap - 1) * 0.02;
  rainGain.gain.setTargetAtTime(rainLevel, t, 0.4);
}

function blip(freq, dur, type, vol, when = 0) {
  if (!ctx || !started) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

// Short filtered-noise burst (boost whoosh, checkpoint tick, collision thud).
function noiseBurst(dur, filterFreq, vol, type = 'bandpass') {
  if (!ctx || !started) return;
  const length = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start();
}

export function playBoost() {
  noiseBurst(0.35, 2600, 0.5, 'highpass');
  blip(660, 0.22, 'sine', 0.12);
}

export function playCheckpoint() {
  blip(880, 0.12, 'sine', 0.16);
  blip(1318, 0.18, 'sine', 0.14, 0.09);
}

export function playLap() {
  blip(523, 0.14, 'triangle', 0.18);
  blip(659, 0.14, 'triangle', 0.18, 0.12);
  blip(784, 0.26, 'triangle', 0.2, 0.24);
}

export function playBump() {
  noiseBurst(0.12, 320, 0.5, 'lowpass');
}

export function playCountdown(final) {
  blip(final ? 1046 : 440, final ? 0.4 : 0.16, 'square', 0.1);
}

export function playFanfare() {
  [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.3, 'triangle', 0.18, i * 0.13));
}

export function toggleMute() {
  muted = !muted;
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
  return muted;
}

export function isMuted() {
  return muted;
}
