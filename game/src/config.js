// Neon Monsoon Grand Prix — tuning constants.
// One file, one job: every number the game balances lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const LAPS = 3;
export const RIVAL_COUNT = 5;

// The street circuit: road half-width in pixels, and how many samples the
// smoothed centreline is cut into (more samples = smoother nearest-point).
export const ROAD_HALF = 46;
export const TRACK_SAMPLES = 360;

// Player car physics (pixels, seconds).
export const PLAYER = {
  accel: 340,          // px/s^2 on the throttle
  brake: 520,          // px/s^2 on the brake
  reverseAccel: 170,   // px/s^2 backing up
  maxSpeed: 430,       // px/s on dry road
  maxReverse: 120,     // px/s backwards
  turnRate: 2.9,       // rad/s at full lock and full speed
  drag: 0.55,          // 1/s rolling drag on road
  offTrackDrag: 2.4,   // 1/s extra drag in the wet grass / runoff
  offTrackGrip: 0.45,  // steering multiplier off the road
  boostAccel: 520,     // px/s^2 extra while boosting
  boostMax: 560,       // px/s ceiling while boosting
  boostDrain: 42,      // meter per second while boosting
  boostRegen: 9,       // meter per second while on the road
  boostPadBonus: 34,   // meter granted by a boost pad
  boostPadKick: 150,   // instant px/s kick from a boost pad
  radius: 13,          // collision circle
};

// AI rivals: base top speed per rival, rubber-band window, look-ahead.
export const AI = {
  baseSpeed: [398, 388, 408, 380, 393],
  rubberBand: 0.13,    // +/- fraction of base speed by gap to the player
  lookAhead: 95,       // px ahead on the centreline the AI steers at
  lateral: [-26, 18, -10, 26, 6], // lane offset per rival, px
  lap3Bonus: 1.08,     // rivals get 8% faster on the final lap
  accel: 300,
  drag: 0.55,
  radius: 13,
};

// Checkpoints the car must pass in order before a lap counts (fractions
// of one lap along the centreline), and boost pads (fractions of a lap).
export const CHECKPOINTS = [0.25, 0.5, 0.75];
export const BOOST_PADS = [0.14, 0.47, 0.8];
export const PAD_RADIUS = 34;

// Rain: drops on screen per lap (lap 1 thin, lap 2 thicker, lap 3 storm).
export const RAIN_PER_LAP = [90, 170, 260];

// Speed shown in the HUD: px/s * this = km/h.
export const KMH = 0.55;

// The rival field: colour, name and starting grid slot.
export const RIVALS = [
  { name: 'VEX',  colour: '#22d3ee', glow: '#67e8f9' },
  { name: 'NOVA', colour: '#f472b6', glow: '#f9a8d4' },
  { name: 'KIP',  colour: '#a3e635', glow: '#d9f99d' },
  { name: 'SOLA', colour: '#a78bfa', glow: '#c4b5fd' },
  { name: 'MIRA', colour: '#facc15', glow: '#fde047' },
];

export const PLAYER_COLOUR = '#ff7a1a';
export const PLAYER_GLOW = '#fdba74';
export const PLAYER_NAME = 'YOU';
