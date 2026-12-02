// Car physics: the player car and the five AI rivals.
// One file, one job: how cars move. Lap counting and ranking live in main.js.

import { PLAYER, AI, ROAD_HALF, CHECKPOINTS, LAPS, PAD_RADIUS } from './config.js';
import { nearestSample, poseAt } from './track.js';
import { addSpray, addFloater } from './state.js';
import { playBoost, playCheckpoint } from './audio.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Shared integrator: move along the heading, apply drag, clamp speed.
function integrate(car, dt, maxSpeed, drag) {
  car.speed -= car.speed * drag * dt;
  if (car.speed > maxSpeed) car.speed = maxSpeed;
  if (car.speed < -120) car.speed = -120;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
}

// Steering that only bites while the car is moving (no spinning on the spot).
function steer(car, input, dt, grip) {
  const speedNorm = Math.min(1, Math.abs(car.speed) / 240);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += input * PLAYER.turnRate * speedNorm * dir * grip * dt;
}

// One player step: throttle, brake, steering, boost, off-track punishment.
export function stepPlayer(state, car, input, dt) {
  const track = state.track;
  const near = nearestSample(track, car.x, car.y, car._hint);
  car._hint = near.index;
  car.offTrack = near.dist > ROAD_HALF;
  const grip = car.offTrack ? PLAYER.offTrackGrip : 1;

  if (input.up) car.speed += PLAYER.accel * dt;
  if (input.down) {
    if (car.speed > 20) car.speed -= PLAYER.brake * dt;
    else car.speed -= PLAYER.reverseAccel * dt;
  }
  if (!input.up && !input.down) {
    // Coast: gentle natural slowdown even without braking.
    car.speed -= car.speed * 0.25 * dt;
  }

  // Boost: Space, while the meter lasts. It raises the ceiling too.
  car.boosting = false;
  if (input.boost && car.boost > 0 && car.speed > 30) {
    car.boosting = true;
    car.speed += PLAYER.boostAccel * dt;
    car.boost -= PLAYER.boostDrain * dt;
    if (car.boost < 0) car.boost = 0;
  } else if (!car.boosting) {
    car.boost = Math.min(100, car.boost + PLAYER.boostRegen * dt);
  }

  const steerInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  steer(car, steerInput, dt, grip);

  const maxSpeed = car.boosting ? PLAYER.boostMax : PLAYER.maxSpeed;
  const drag = PLAYER.drag + (car.offTrack ? PLAYER.offTrackDrag : 0);
  integrate(car, dt, maxSpeed, drag);

  // Off-track spray: the visible reason the car is slow.
  if (car.offTrack && Math.abs(car.speed) > 60 && Math.random() < 0.6) {
    addSpray(state, car.x - Math.cos(car.angle) * 14, car.y - Math.sin(car.angle) * 14,
      -Math.cos(car.angle) * 40 + (Math.random() - 0.5) * 90,
      -Math.sin(car.angle) * 40 + (Math.random() - 0.5) * 90);
  }
  if (car.boosting) {
    // Exhaust spray streaming backwards off the car.
    if (Math.random() < 0.5) {
      addSpray(state, car.x - Math.cos(car.angle) * 16, car.y - Math.sin(car.angle) * 16,
        -Math.cos(car.angle) * 160, -Math.sin(car.angle) * 160);
    }
    // Radial storm spray: rain thrown outward in every direction from
    // the car while it boosts — the signature burst around the car.
    for (let k = 0; k < 3; k++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 150 + Math.random() * 170;
      addSpray(state,
        car.x + Math.cos(a) * 18, car.y + Math.sin(a) * 18,
        Math.cos(a) * speed, Math.sin(a) * speed,
        'rgba(103, 232, 249, 0.9)');
    }
  }

  car.s = near.s;
  checkBoostPad(state, car, near, dt);
}

// One AI step: steer at a point ahead on the centreline, in its own lane,
// at a target speed that rubber-bands to the player's progress.
export function stepAI(state, car, index, dt) {
  const track = state.track;
  const player = state.player;
  const near = nearestSample(track, car.x, car.y, car._hint);
  car._hint = near.index;
  car.offTrack = near.dist > ROAD_HALF;

  // Rubber-band: faster when behind the player, slower when ahead.
  const gap = player.totalProgress - car.totalProgress;
  const band = Math.max(-AI.rubberBand, Math.min(AI.rubberBand, gap * 0.35));
  let target = AI.baseSpeed[index] * (1 + band);
  if (car.lap >= 3) target *= AI.lap3Bonus;
  if (car.offTrack) target *= 0.55;
  car.aiTargetSpeed = target;

  // Steer at the centreline ahead, offset into this car's lane.
  const ahead = poseAt(track, near.s + AI.lookAhead / track.total, AI.lateral[index]);
  const desired = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  const diff = wrapAngle(desired - car.angle);
  const speedNorm = Math.min(1, Math.abs(car.speed) / 240);
  car.angle += Math.max(-1, Math.min(1, diff * 2.4)) * PLAYER.turnRate * speedNorm * dt;

  if (car.speed < target) car.speed += AI.accel * dt;
  else car.speed -= AI.accel * 0.8 * dt;

  const drag = AI.drag + (car.offTrack ? PLAYER.offTrackDrag : 0);
  integrate(car, dt, target * 1.15, drag);
  if (car.offTrack && Math.abs(car.speed) > 60 && Math.random() < 0.4) {
    addSpray(state, car.x - Math.cos(car.angle) * 14, car.y - Math.sin(car.angle) * 14,
      -Math.cos(car.angle) * 40, -Math.sin(car.angle) * 40);
  }

  car.s = near.s;
  checkBoostPad(state, car, near, dt);
}

// A boost pad: refill the meter, kick the speed, flash the pad once.
function checkBoostPad(state, car, near, dt) {
  if (car.padCooldown > 0) {
    car.padCooldown -= dt;
    return;
  }
  for (const pad of state.track.pads) {
    const dx = pad.x - car.x;
    const dy = pad.y - car.y;
    if (dx * dx + dy * dy < PAD_RADIUS * PAD_RADIUS) {
      car.padCooldown = 1.2;
      car.boost = Math.min(100, car.boost + PLAYER.boostPadBonus);
      car.speed += PLAYER.boostPadKick;
      pad.flash = 1;
      if (car.isPlayer) {
        addFloater(state, car.x, car.y - 26, 'BOOST +34', '#7dd3fc');
        playBoost();
      }
      break;
    }
  }
}

// Checkpoint + lap bookkeeping, shared by player and AI. Returns 'lap',
// 'finish', 'checkpoint' or null. `onEvent` lets main.js play sounds.
export function advanceProgress(state, car, onEvent) {
  const s = car.s;
  const prev = car.prevS;
  car.prevS = s;

  // Crossing the start/finish line (s wraps 0.99 -> 0.01).
  if (prev > 0.9 && s < 0.1) {
    if (car.checkpoint >= CHECKPOINTS.length) {
      car.checkpoint = 0;
      car.lap += 1;
      const lapTime = state.raceTime - state.lapStartTime;
      if (car.isPlayer) {
        car.lastLapTime = lapTime;
        if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
        state.lapStartTime = state.raceTime;
      }
      car.lapTimes.push(lapTime);
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
        state.finishOrder.push(car);
        if (onEvent) onEvent('finish', car);
        return 'finish';
      }
      if (onEvent) onEvent('lap', car);
      return 'lap';
    }
    // Crossed the line without the checkpoints: no lap (wrong way / cut).
    return null;
  }
  // Hitting the next checkpoint in order.
  if (car.checkpoint < CHECKPOINTS.length) {
    const cp = CHECKPOINTS[car.checkpoint];
    if (prev < cp && s >= cp) {
      car.checkpoint += 1;
      car.boost = Math.min(100, car.boost + 12);
      if (car.isPlayer) {
        addFloater(state, car.x, car.y - 26, 'CHECKPOINT', '#a3e635');
        playCheckpoint();
      }
      if (onEvent) onEvent('checkpoint', car);
      return 'checkpoint';
    }
  }
  return null;
}

// Circle-vs-circle bumps: push apart, cost both cars speed, flash the player.
// A bump cooldown (0.5 s) keeps a pack rub from draining all speed in one
// long grind: one bump costs speed once, then the cars separate.
export function collideCars(state) {
  const cars = state.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      if (a.bumpCooldown > 0 || b.bumpCooldown > 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = 26;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = (min - dist) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const loss = 26;
      a.speed = Math.max(0, a.speed - loss);
      b.speed = Math.max(0, b.speed - loss);
      a.bumpCooldown = 0.5;
      b.bumpCooldown = 0.5;
      if (a.isPlayer || b.isPlayer) {
        const p = a.isPlayer ? a : b;
        p.bumpFlash = 8;
        addFloater(state, p.x, p.y - 30, 'BUMP!', '#f87171');
      }
    }
  }
}

// Autopilot for the player (seeded scenes and attract mode): steer at the
// centreline ahead like an AI rival, but with the player's own physics,
// throttle on, and boost held when `wantBoost` is set. Scenes stay on the
// road and keep their speed this way; real play never uses it.
export function stepPlayerAuto(state, car, dt, wantBoost) {
  const track = state.track;
  const near = nearestSample(track, car.x, car.y, car._hint);
  car._hint = near.index;
  const ahead = poseAt(track, near.s + AI.lookAhead / track.total, 0);
  const desired = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  const diff = wrapAngle(desired - car.angle);
  const input = {
    up: true,
    down: false,
    left: diff < -0.04,
    right: diff > 0.04,
    boost: !!wantBoost && car.boost > 5,
  };
  stepPlayer(state, car, input, dt);
}
