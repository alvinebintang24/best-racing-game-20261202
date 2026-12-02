// Seeded scenes: reproducible race states for screenshots and testing.
// One file, one job: build a fixed state for a named scene. Every scene
// is reachable by playing; the URL is `game/index.html?scene=<name>`.
// The scenes freeze nothing — the race keeps running from the staged
// state — so each shot is a real frame of the game's own code.

import { mulberry32, seedFromString, randRange } from './random.js';
import { RAIN_PER_LAP } from './config.js';
import { setBanner } from './state.js';

// Place a car on the track at lap fraction `s`, in a lane, at a speed.
function stageCar(car, track, s, lateral, speed) {
  const pose = track.poseAt(s, lateral);
  car.x = pose.x;
  car.y = pose.y;
  car.angle = pose.angle;
  car.speed = speed;
  car.s = s;
  car.prevS = s;
  car._hint = null;
  car.boosting = false;
  car.bumpFlash = 0;
  car.offTrack = false;
}

function stageRain(state, count, rng) {
  state.rain = [];
  for (let i = 0; i < count; i++) {
    state.rain.push({
      x: rng() * 1280,
      y: rng() * 720,
      speed: 520 + rng() * 260,
      len: 10 + rng() * 14,
    });
  }
  state.rainCount = count;
}

export function applyScene(state, name) {
  const rng = mulberry32(seedFromString(name));
  const track = state.track;
  const cars = state.cars;
  const player = state.player;
  const rivals = cars.filter((c) => !c.isPlayer);

  // Every scene starts from a clean grid, then stages its own moment.
  state.mode = 'racing';
  state.paused = false;
  state.banner = null;
  state.floaters = [];
  state.spray = [];
  state.finishOrder = [];
  state.autoBoost = false;

  if (name === 'menu') {
    state.mode = 'menu';
    state.demoTime = 0;
    stageRain(state, RAIN_PER_LAP[0], rng);
    return;
  }

  if (name === 'midrace') {
    // Cover shot: lap 2, mid-corner, full HUD, rivals close, rain thick.
    state.raceTime = 74.320;
    state.lapStartTime = 41.150;
    player.lap = 2;
    player.checkpoint = 1;
    player.boost = 62;
    player.bestLap = 33.170;
    player.lastLapTime = 33.170;
    stageCar(player, track, 0.58, -8, 380);
    player.totalProgress = 1 + 0.58;
    player.position = 3;
    const spots = [
      [0.63, -24, 396, 0],
      [0.615, 16, 388, 0],
      [0.555, 24, 372, 0],
      [0.53, -28, 368, 0],
      [0.50, 8, 360, 0],
    ];
    rivals.forEach((rival, i) => {
      const [s, lane, speed] = spots[i];
      stageCar(rival, track, s, lane, speed);
      rival.lap = 2;
      rival.checkpoint = 1;
      rival.totalProgress = 1 + s;
    });
    rivals[0].position = 1;
    rivals[1].position = 2;
    rivals[2].position = 4;
    rivals[3].position = 5;
    rivals[4].position = 6;
    stageRain(state, RAIN_PER_LAP[1], rng);
    state.floaters.push({ x: player.x, y: player.y - 30, text: '+12 CHECKPOINT', colour: '#a3e635', life: 1 });
    return;
  }

  if (name === 'finish') {
    // Lap 3, the player closing on the checkered line, FINAL LAP banner up.
    // Staged a little back from the line so the shot catches the car
    // just before it crosses (about two thirds of a second of road left).
    state.raceTime = 118.440;
    state.lapStartTime = 86.020;
    player.lap = 3;
    player.checkpoint = 3;
    player.boost = 88;
    player.bestLap = 31.905;
    player.lastLapTime = 32.420;
    stageCar(player, track, 0.90, -6, 280);
    player.totalProgress = 2 + 0.90;
    player.position = 1;
    const spots = [
      [0.87, 20, 360, 0],
      [0.855, -26, 350, 0],
      [0.84, 10, 340, 0],
      [0.825, -14, 330, 0],
      [0.81, 26, 320, 0],
    ];
    rivals.forEach((rival, i) => {
      const [s, lane, speed] = spots[i];
      stageCar(rival, track, s, lane, speed);
      rival.lap = 3;
      rival.checkpoint = 3;
      rival.totalProgress = 2 + s;
      rival.position = i + 2;
    });
    stageRain(state, RAIN_PER_LAP[2], rng);
    setBanner(state, 'FINAL LAP', 'One more time around — hold the lead', 6);
    return;
  }

  if (name === 'boost') {
    // Boost-pad overtake on the long bottom straight (pad at s = 0.14):
    // the player lit up on the pad, passing a rival, spray and speed.
    state.raceTime = 52.810;
    state.lapStartTime = 19.640;
    player.lap = 2;
    player.checkpoint = 2;
    player.boost = 74;
    player.bestLap = 33.170;
    player.lastLapTime = 33.170;
    stageCar(player, track, 0.135, 0, 470);
    player.boosting = true;
    player.totalProgress = 1 + 0.135;
    player.position = 3;
    state.autoBoost = true;
    const spots = [
      [0.16, -20, 400, 0],
      [0.155, 22, 396, 0],
      [0.115, -18, 372, 0],
      [0.095, 14, 360, 0],
      [0.075, -24, 352, 0],
    ];
    rivals.forEach((rival, i) => {
      const [s, lane, speed] = spots[i];
      stageCar(rival, track, s, lane, speed);
      rival.lap = 2;
      rival.checkpoint = 2;
      rival.totalProgress = 1 + s;
      rival.position = i + 1;
    });
    rivals[0].position = 1;
    rivals[1].position = 2;
    rivals[2].position = 4;
    rivals[3].position = 5;
    rivals[4].position = 6;
    stageRain(state, RAIN_PER_LAP[1], rng);
    state.floaters.push({ x: player.x, y: player.y - 30, text: 'BOOST +34', colour: '#7dd3fc', life: 1 });
    const pad = track.pads.find((p) => Math.abs(p.s - 0.14) < 0.01);
    if (pad) pad.flash = 1;
    return;
  }

  if (name === 'complete') {
    // Race complete: the real end screen from a finished run.
    state.mode = 'complete';
    state.raceTime = 102.847;
    state.lapStartTime = 71.204;
    player.lap = 3;
    player.checkpoint = 3;
    player.boost = 41;
    player.bestLap = 31.905;
    player.lastLapTime = 31.643;
    player.finished = true;
    player.finishTime = 102.847;
    player.position = 1;
    stageCar(player, track, 0.02, 0, 0);
    player.totalProgress = 3;
    rivals.forEach((rival, i) => {
      const s = 0.99 - i * 0.015;
      stageCar(rival, track, s, randRange(rng, -24, 24), 0);
      rival.lap = 3;
      rival.finished = i < 2;
      rival.finishTime = 103.4 + i * 0.8;
      rival.totalProgress = 2 + s;
      rival.position = i + 2;
    });
    state.finishOrder = [player, rivals[0], rivals[1]];
    stageRain(state, RAIN_PER_LAP[2], rng);
    return;
  }

  // Unknown scene name: fall back to the menu.
  state.mode = 'menu';
  stageRain(state, RAIN_PER_LAP[0], rng);
}
