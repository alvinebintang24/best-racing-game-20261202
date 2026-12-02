// Game loop: input -> physics -> laps -> render, one frame at a time.
// One file, one job: run the race. Drawing lives in render.js, movement
// in cars.js, the circuit in track.js.

import { VIEW_W, VIEW_H, LAPS, RAIN_PER_LAP } from './config.js';
import { buildTrack } from './track.js';
import { createRace, resetRace, rankCars, setBanner, addFloater } from './state.js';
import { stepPlayer, stepPlayerAuto, stepAI, advanceProgress, collideCars } from './cars.js';
import { render } from './render.js';
import { initInput, held, pressed, clicked, endFrame } from './input.js';
import { applyScene } from './scenes.js';
import {
  unlockAudio,
  updateAudio,
  playLap,
  playFanfare,
  playCountdown,
  toggleMute,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const track = buildTrack();
const state = createRace(track);
initInput(canvas);

// Seeded scenes (?scene=midrace etc.) for reproducible screenshots.
const params = new URLSearchParams(window.location.search);
const sceneName = params.get('scene');
if (sceneName) applyScene(state, sceneName);

// Audio unlocks on the first gesture, as browsers require.
window.addEventListener('keydown', unlockAudio);
window.addEventListener('mousedown', unlockAudio);

// Test hook: Playwright reads the live state through window.__race.
window.__race = state;
window.__gameReady = false;

function startRace() {
  resetRace(state);
  state.mode = 'countdown';
  state.countdown = 3.2;
  state.countdownStep = 4;
}

function updateRain(dt) {
  const target = RAIN_PER_LAP[Math.min(state.player.lap, LAPS) - 1] || 90;
  state.rainCount = target;
  while (state.rain.length < target) {
    state.rain.push({
      x: Math.random() * VIEW_W,
      y: Math.random() * VIEW_H,
      speed: 520 + Math.random() * 260,
      len: 10 + Math.random() * 14,
    });
  }
  if (state.rain.length > target) state.rain.length = target;
  for (const drop of state.rain) {
    drop.y += drop.speed * dt;
    drop.x -= drop.speed * 0.18 * dt;
    if (drop.y > VIEW_H) {
      drop.y -= VIEW_H + 20;
      drop.x = Math.random() * (VIEW_W + 40);
    }
    if (drop.x < -20) drop.x += VIEW_W + 40;
  }
}

function updateParticles(dt) {
  for (const p of state.spray) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.spray = state.spray.filter((p) => p.life > 0);
  for (const f of state.floaters) {
    f.y -= 34 * dt;
    f.life -= dt * 0.8;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const pad of state.track.pads) {
    if (pad.flash > 0) pad.flash = Math.max(0, pad.flash - dt * 1.5);
  }
  for (const car of state.cars) {
    if (car.bumpFlash > 0) car.bumpFlash -= 1;
    if (car.bumpCooldown > 0) car.bumpCooldown = Math.max(0, car.bumpCooldown - dt);
  }
}

function onRaceEvent(kind, car) {
  if (!car.isPlayer) return;
  if (kind === 'lap') {
    playLap();
    if (car.lap === LAPS) {
      setBanner(state, 'FINAL LAP', 'Rain thickens — rivals get faster', 3);
    } else {
      setBanner(state, `LAP ${car.lap}`, '', 2);
    }
  }
  if (kind === 'finish') {
    playFanfare();
    state.mode = 'complete';
    rankCars(state);
  }
}

function stepRace(dt) {
  const player = state.player;
  if (sceneName) {
    // Seeded scene: the player drives itself so the staged moment holds
    // its speed and stays on the road for the screenshot.
    stepPlayerAuto(state, player, dt, state.autoBoost);
  } else {
    const input = {
      up: held('up'),
      down: held('down'),
      left: held('left'),
      right: held('right'),
      boost: held('boost'),
    };
    stepPlayer(state, player, input, dt);
  }
  state.cars.forEach((car, i) => {
    if (!car.isPlayer) stepAI(state, car, i - 1, dt);
  });
  collideCars(state);
  for (const car of state.cars) {
    advanceProgress(state, car, onRaceEvent);
    car.totalProgress = car.finished ? LAPS : car.lap - 1 + car.s;
  }
  rankCars(state);
}

function update(dt) {
  // Global keys work in every mode.
  if (pressed('mute')) {
    state.muted = toggleMute();
  }

  if (state.mode === 'menu') {
    state.demoTime += dt;
    // Attract mode: every car drives itself around the circuit.
    state.cars.forEach((car, i) => {
      stepAI(state, car, car.isPlayer ? 0 : i - 1, dt);
      car.totalProgress = car.lap - 1 + car.s;
    });
    if (pressed('confirm') || clicked()) startRace();
    updateRain(dt);
    updateParticles(dt);
    return;
  }

  if (pressed('restart') && (state.mode === 'racing' || state.mode === 'complete')) {
    startRace();
    return;
  }

  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.countdownStep) {
      state.countdownStep = n;
      playCountdown(n <= 0);
    }
    if (state.countdown <= 0) {
      state.mode = 'racing';
      state.raceTime = 0;
      state.lapStartTime = 0;
      setBanner(state, 'GO!', '', 1);
    }
    updateRain(dt);
    updateParticles(dt);
    return;
  }

  if (state.mode === 'racing') {
    if (pressed('pause')) state.paused = !state.paused;
    if (!state.paused) {
      state.raceTime += dt;
      stepRace(dt);
    }
    updateRain(dt);
    updateParticles(dt);
    updateAudio(Math.abs(state.player.speed) / 560, state.player.lap, !state.paused);
    return;
  }

  if (state.mode === 'complete') {
    updateRain(dt);
    updateParticles(dt);
    updateAudio(0, LAPS, false);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  render(ctx, state);
  endFrame();
  window.__gameReady = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
