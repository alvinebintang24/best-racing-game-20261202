// The street circuit. One file, one job: the track's shape and geometry.
// A closed Catmull-Rom loop through hand-placed control points, sampled
// into a centreline. Everything else asks the track: where is `s` along
// the lap, is this point on the road, where are the boost pads.

// Hand-placed control points (x, y) on the 1280x720 canvas. The loop runs
// clockwise: a long bottom straight, a fast right kink, a tight hairpin
// at the top-right, sweepers down the left side.
const CONTROL = [
  [230, 560],
  [470, 620],
  [760, 610],
  [1010, 560],
  [1120, 430],
  [1080, 260],
  [930, 150],
  [660, 120],
  [420, 140],
  [230, 210],
  [170, 360],
  [180, 480],
];

import { ROAD_HALF, TRACK_SAMPLES, BOOST_PADS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

export function buildTrack() {
  const n = CONTROL.length;
  const per = Math.floor(TRACK_SAMPLES / n);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      pts.push(catmullRom(p0, p1, p2, p3, k / per));
    }
  }
  // Cumulative length and heading per sample.
  const samples = pts.map(([x, y]) => ({ x, y, dist: 0, angle: 0 }));
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    a.angle = Math.atan2(dy, dx);
    a.dist = total;
    total += seg;
  }
  const pads = BOOST_PADS.map((s) => {
    const pose = poseAtSamples(samples, total, s, 0);
    return { s, x: pose.x, y: pose.y, angle: pose.angle, lit: true, flash: 0 };
  });
  return {
    samples,
    total,
    pads,
    control: CONTROL,
    poseAt(s, lateral) {
      return poseAtSamples(samples, total, s, lateral);
    },
    // Bounding box of the centreline, for the mini-map.
    bounds: boundsOf(samples),
  };
}

function boundsOf(samples) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function poseAtSamples(samples, total, s, lateral) {
  const wrapped = ((s % 1) + 1) % 1;
  const target = wrapped * total;
  // Binary search the cumulative distances.
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= target) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const segLen = (b.dist - a.dist + total) % total || 1;
  const t = Math.min(1, Math.max(0, (target - a.dist) / segLen));
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  // `lateral` is perpendicular to the direction of travel (left is +).
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  return { x: x + nx * lateral, y: y + ny * lateral, angle };
}

// Pose (position + heading) at lap fraction `s`, offset sideways by `lateral`.
export function poseAt(track, s, lateral) {
  return poseAtSamples(track.samples, track.total, s, lateral);
}

// Nearest centreline sample to (x, y): full scan is cheap at 360 samples.
// `hint` (a previous index) narrows the search window when given.
export function nearestSample(track, x, y, hint) {
  const samples = track.samples;
  let best = -1;
  let bestD = Infinity;
  const check = (i) => {
    const p = samples[((i % samples.length) + samples.length) % samples.length];
    const dx = p.x - x;
    const dy = p.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = ((i % samples.length) + samples.length) % samples.length;
    }
  };
  if (hint === undefined || hint === null) {
    for (let i = 0; i < samples.length; i++) check(i);
  } else {
    // Search a window around the hint first, then the whole loop if the
    // car is far from where it was (teleports, scene jumps).
    for (let i = hint - 40; i <= hint + 40; i++) check(i);
    if (bestD > ROAD_HALF * ROAD_HALF * 4) {
      for (let i = 0; i < samples.length; i++) check(i);
    }
  }
  const p = samples[best];
  const s = p.dist / track.total;
  return { index: best, s, dist: Math.sqrt(bestD), x: p.x, y: p.y, angle: p.angle };
}

// True when the car's centre is past the road's edge.
export function isOffTrack(track, x, y, hint) {
  const near = nearestSample(track, x, y, hint);
  return { off: near.dist > ROAD_HALF, near };
}

// The polyline points of the road's left and right edges, for rendering.
export function edgeLines(track) {
  const left = [];
  const right = [];
  for (const p of track.samples) {
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    left.push([p.x + nx * ROAD_HALF, p.y + ny * ROAD_HALF]);
    right.push([p.x - nx * ROAD_HALF, p.y - ny * ROAD_HALF]);
  }
  return { left, right };
}
