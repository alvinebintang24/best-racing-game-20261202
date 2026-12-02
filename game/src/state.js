// Shared race state. One file, one job: what a race IS right now.
// `createRace` builds a fresh race; the loop mutates it; render reads it.
// Nothing here draws or touches the DOM.

import { LAPS, RIVALS, PLAYER_COLOUR, PLAYER_NAME } from './config.js';

// Modes: menu -> countdown -> racing -> complete. `paused` overlays racing.
export function createRace(track) {
  const cars = [];
  // The player starts at the back of the grid (slot 6), rivals ahead.
  const grid = [
    { name: PLAYER_NAME, colour: PLAYER_COLOUR, isPlayer: true },
    ...RIVALS.map((r) => ({ name: r.name, colour: r.colour, isPlayer: false })),
  ];
  for (let i = 0; i < grid.length; i++) {
    const slot = grid.length - 1 - i; // player last, rivals in front
    cars.push(makeCar(grid[i], slot, track));
  }
  return {
    mode: 'menu',
    paused: false,
    muted: false,
    track,
    cars,
    player: cars.find((c) => c.isPlayer),
    raceTime: 0,
    countdown: 0,
    countdownStep: -1,
    banner: null,        // { text, sub, until } centre-screen banner
    floaters: [],       // { x, y, text, colour, life } score popups
    spray: [],          // { x, y, vx, vy, life, size } wet-road spray
    rain: [],           // { x, y, speed, len } rain streaks
    rainCount: 90,
    message: null,      // small bottom-centre hint line
    messageUntil: 0,
    finishOrder: [],    // cars in the order they finished
    lapStartTime: 0,
    autoBoost: false,   // seeded 'boost' scene holds the boost key
    demoTime: 0,        // menu attract-mode clock (AI cars circulate)
  };
}

function makeCar(def, slot, track) {
  // Grid: two columns, staggered rows just behind the start line (s ~ 0.97).
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const s = 0.965 - row * 0.012;
  const lateral = col === 0 ? -20 : 20;
  const pose = track.poseAt(s, lateral);
  return {
    name: def.name,
    colour: def.colour,
    isPlayer: !!def.isPlayer,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    speed: 0,
    s,
    prevS: s,
    lap: 1,
    checkpoint: 0,      // next checkpoint index to hit
    totalProgress: s,   // (lap - 1) + s, for ranking
    position: slot + 1,
    boost: 100,         // boost meter 0..100
    boosting: false,
    offTrack: false,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    bestLap: 0,
    lastLapTime: 0,
    padCooldown: 0,
    bumpCooldown: 0,    // seconds during which bumps cost no more speed
    aiTargetSpeed: 0,
    aiLane: 0,
    spin: 0,            // visual slide angle for the render
    bumpFlash: 0,       // frames of white flash after a collision
  };
}

// Reset every car to the grid and clear the clock: R restarts instantly.
export function resetRace(state) {
  const fresh = createRace(state.track);
  fresh.mode = 'countdown';
  fresh.countdown = 3.2;
  fresh.countdownStep = 4;
  fresh.rainCount = state.rainCount;
  Object.assign(state, fresh);
  state.player = state.cars.find((c) => c.isPlayer);
}

export function setBanner(state, text, sub, seconds) {
  state.banner = { text, sub: sub || '', until: state.raceTime + seconds };
}

export function addFloater(state, x, y, text, colour) {
  state.floaters.push({ x, y, text, colour: colour || '#ffffff', life: 1 });
  if (state.floaters.length > 24) state.floaters.shift();
}

export function addSpray(state, x, y, vx, vy, colour) {
  state.spray.push({ x, y, vx, vy, life: 0.6, size: 2 + Math.random() * 3, colour: colour || '#cbd5e1' });
  if (state.spray.length > 320) state.spray.splice(0, state.spray.length - 320);
}

// Rank cars: finished first (by finish time), then by total progress.
export function rankCars(state) {
  const sorted = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((car, i) => {
    car.position = i + 1;
  });
  return sorted;
}

// Format seconds as M:SS.mmm for lap / total times.
export function formatTime(seconds) {
  if (!seconds || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const ms = Math.floor((s - whole) * 1000);
  return `${m}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
