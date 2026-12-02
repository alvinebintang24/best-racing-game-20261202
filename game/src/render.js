// All canvas drawing: the city, the track, the cars, the rain, the HUD.
// One file, one job: turn the race state into pixels. It never mutates
// game logic, it only reads `state`.

import { VIEW_W, VIEW_H, ROAD_HALF, LAPS, KMH } from './config.js';
import { edgeLines } from './track.js';
import { formatTime } from './state.js';

// Hand-placed city blocks (x, y, w, h, neon trim colour). They sit in the
// gaps between the circuit's arms and are drawn UNDER the road, so the
// track always stays readable.
const BUILDINGS = [
  [40, 40, 120, 90, '#22d3ee'],
  [1010, 40, 190, 70, '#f472b6'],
  [1140, 210, 90, 110, '#a3e635'],
  [40, 300, 90, 120, '#a78bfa'],
  [40, 560, 110, 110, '#facc15'],
  [1150, 560, 90, 110, '#22d3ee'],
  [560, 300, 120, 80, '#f472b6'],
  [760, 300, 110, 70, '#a3e635'],
  [330, 330, 90, 70, '#22d3ee'],
  [880, 420, 120, 60, '#f472b6'],
  [300, 60, 90, 50, '#a78bfa'],
  [620, 640, 130, 55, '#facc15'],
];

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function polyline(ctx, points, close) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (close) ctx.closePath();
}

function drawCity(ctx) {
  // Night sky over wet streets.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#070a18');
  sky.addColorStop(1, '#0d1126');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Faint street grid under everything.
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  for (let x = 40; x < VIEW_W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, VIEW_H);
    ctx.stroke();
  }
  for (let y = 40; y < VIEW_H; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  // Buildings with lit windows and a neon roof edge.
  for (const [x, y, w, h, neon] of BUILDINGS) {
    ctx.fillStyle = '#0e1424';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = neon;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(253, 224, 71, 0.5)';
    for (let wy = y + 10; wy < y + h - 8; wy += 16) {
      for (let wx = x + 10; wx < x + w - 8; wx += 16) {
        if ((wx * 7 + wy * 13) % 5 < 2) ctx.fillRect(wx, wy, 5, 7);
      }
    }
  }
}

function drawTrack(ctx, track) {
  const pts = track.samples.map((p) => [p.x, p.y]);
  // Asphalt: a wide dark stroke, then the road surface inside it.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  polyline(ctx, pts, true);
  ctx.strokeStyle = '#10152a';
  ctx.lineWidth = ROAD_HALF * 2 + 12;
  ctx.stroke();
  polyline(ctx, pts, true);
  ctx.strokeStyle = '#242e4a';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  // Centre dashes.
  polyline(ctx, pts, true);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Neon edges: cyan on the left, magenta on the right.
  const { left, right } = edgeLines(track);
  ctx.shadowBlur = 12;
  polyline(ctx, left, true);
  ctx.strokeStyle = '#22d3ee';
  ctx.shadowColor = '#22d3ee';
  ctx.lineWidth = 3;
  ctx.stroke();
  polyline(ctx, right, true);
  ctx.strokeStyle = '#f472b6';
  ctx.shadowColor = '#f472b6';
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Start / finish: a checkered band across the road at s = 0.
  const start = track.poseAt(0, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const cols = 8;
  const rows = 2;
  const cell = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(-7 + r * 7, -ROAD_HALF + c * cell, 7, cell);
    }
  }
  ctx.restore();

  // Boost pads: glowing chevrons pointing along the road.
  for (const pad of track.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const glow = 0.65 + pad.flash * 0.35;
    ctx.shadowBlur = 16;
    ctx.shadowColor = '#7dd3fc';
    ctx.fillStyle = `rgba(125, 211, 252, ${glow})`;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 16 - 4, -26);
      ctx.lineTo(k * 16 + 10, 0);
      ctx.lineTo(k * 16 - 4, 26);
      ctx.lineTo(k * 16 - 12, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.shadowBlur = 0;
}

function drawCar(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle + (car.spin || 0));
  // Boost signature, drawn first so the car body stays on top of it:
  // a pulsing cyan storm-flash halo around the car, and a bright wake
  // ribbon trailing behind it along the road.
  if (car.boosting) {
    const flash = 0.34 + 0.12 * Math.sin(time * 16);
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 100);
    halo.addColorStop(0, `rgba(34, 211, 238, ${flash})`);
    halo.addColorStop(0.55, `rgba(34, 211, 238, ${flash * 0.5})`);
    halo.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 100, 0, Math.PI * 2);
    ctx.fill();
    // Wake ribbon: wide and bright at the car, tapering to a point
    // far behind it, glowing cyan over the road.
    ctx.save();
    ctx.shadowBlur = 18;
    ctx.shadowColor = '#22d3ee';
    const wake = ctx.createLinearGradient(-16, 0, -170, 0);
    wake.addColorStop(0, 'rgba(165, 243, 252, 0.95)');
    wake.addColorStop(0.5, 'rgba(34, 211, 238, 0.55)');
    wake.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = wake;
    ctx.beginPath();
    ctx.moveTo(-14, -16);
    ctx.lineTo(-170, -2);
    ctx.lineTo(-170, 2);
    ctx.lineTo(-14, 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Ground shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 20, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Boost flame behind the car, cyan to match the wake.
  if (car.boosting) {
    ctx.shadowBlur = 18;
    ctx.shadowColor = '#22d3ee';
    ctx.fillStyle = 'rgba(103, 232, 249, 0.95)';
    ctx.beginPath();
    ctx.moveTo(-18, -5);
    ctx.lineTo(-30 - Math.random() * 10, 0);
    ctx.lineTo(-18, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-18, -3);
    ctx.lineTo(-26 - Math.random() * 6, 0);
    ctx.lineTo(-18, 3);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Wheels: four black blocks.
  ctx.fillStyle = '#0b0e17';
  ctx.fillRect(-14, -13, 9, 6);
  ctx.fillRect(-14, 7, 9, 6);
  ctx.fillRect(8, -13, 9, 6);
  ctx.fillRect(8, 7, 9, 6);
  // Body: nose, cockpit, rear wing — an open-wheeler silhouette.
  ctx.shadowBlur = car.isPlayer ? 16 : 10;
  ctx.shadowColor = car.colour;
  ctx.fillStyle = car.colour;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(10, -7);
  ctx.lineTo(-12, -8);
  ctx.lineTo(-18, -5);
  ctx.lineTo(-18, 5);
  ctx.lineTo(-12, 8);
  ctx.lineTo(10, 7);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // Rear wing + front wing in a darker shade.
  ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.fillRect(-20, -11, 4, 22);
  ctx.fillRect(16, -9, 4, 18);
  // Helmet dot in the cockpit.
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // White flash right after a collision.
  if (car.bumpFlash > 0) {
    ctx.globalAlpha = Math.min(0.7, car.bumpFlash / 8);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // Name tag above rivals; the player gets a white ring instead.
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(car.x, car.y, 24, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
    const w = ctx.measureText(car.name).width + 10;
    ctx.fillRect(car.x - w / 2, car.y - 40, w, 16);
    ctx.fillStyle = car.colour;
    ctx.fillText(car.name, car.x, car.y - 28);
  }
}

function drawRain(ctx, state) {
  ctx.strokeStyle = 'rgba(157, 184, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const drop of state.rain) {
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - 3, drop.y + drop.len);
  }
  ctx.stroke();
}

function drawSpray(ctx, state) {
  for (const p of state.spray) {
    ctx.globalAlpha = Math.max(0, p.life / 0.6) * 0.5;
    ctx.fillStyle = p.colour || '#cbd5e1';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawHUD(ctx, state) {
  const player = state.player;
  const speedKmh = Math.round(Math.abs(player.speed) * KMH);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Top-left: live position, huge and unmistakable.
  ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
  ctx.fillRect(16, 14, 150, 64);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 14, 150, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px "Arial Black", Arial, sans-serif';
  ctx.fillText(ordinal(player.position), 28, 52);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('of 6 cars', 28, 70);

  // Top-centre: speed, the biggest number on screen.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
  ctx.fillRect(VIEW_W / 2 - 120, 14, 240, 86);
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 2;
  ctx.strokeRect(VIEW_W / 2 - 120, 14, 240, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px "Arial Black", Arial, sans-serif';
  ctx.fillText(String(speedKmh), VIEW_W / 2, 62);
  ctx.fillStyle = '#fdba74';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('km/h', VIEW_W / 2, 80);
  // Boost meter under the speed.
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(VIEW_W / 2 - 105, 104, 210, 12);
  const boostW = 210 * Math.max(0, Math.min(1, player.boost / 100));
  const boostGrad = ctx.createLinearGradient(VIEW_W / 2 - 105, 0, VIEW_W / 2 + 105, 0);
  boostGrad.addColorStop(0, '#f97316');
  boostGrad.addColorStop(1, '#facc15');
  ctx.fillStyle = boostGrad;
  ctx.fillRect(VIEW_W / 2 - 105, 104, boostW, 12);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(VIEW_W / 2 - 105, 104, 210, 12);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.fillText(player.boosting ? 'BOOSTING!' : 'BOOST — hold SPACE', VIEW_W / 2, 132);

  // Top-right: lap, lap time, best lap.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
  ctx.fillRect(VIEW_W - 236, 14, 220, 86);
  ctx.strokeStyle = '#f472b6';
  ctx.lineWidth = 2;
  ctx.strokeRect(VIEW_W - 236, 14, 220, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Arial Black", Arial, sans-serif';
  const lapLabel = player.finished ? `LAP ${LAPS}/${LAPS}` : `LAP ${player.lap}/${LAPS}`;
  ctx.fillText(lapLabel, VIEW_W - 28, 50);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px Arial, sans-serif';
  const lapTime = state.raceTime - state.lapStartTime;
  ctx.fillText(`LAP ${formatTime(player.finished ? player.lastLapTime : lapTime)}`, VIEW_W - 28, 72);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, VIEW_W - 28, 90);

  // Bottom-left: controls reminder, small.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  ctx.fillRect(16, VIEW_H - 34, 430, 22);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '13px Arial, sans-serif';
  ctx.fillText('WASD / arrows drive · SPACE boost · R restart · P pause · M mute', 24, VIEW_H - 19);

  drawMinimap(ctx, state);
}

function drawMinimap(ctx, state) {
  const track = state.track;
  const boxW = 210;
  const boxH = 108;
  const bx = VIEW_W - boxW - 16;
  const by = VIEW_H - boxH - 16;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.7)';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, boxW, boxH);
  const b = track.bounds;
  const scale = Math.min((boxW - 24) / (b.maxX - b.minX), (boxH - 24) / (b.maxY - b.minY));
  const ox = bx + 12 + ((boxW - 24) - (b.maxX - b.minX) * scale) / 2;
  const oy = by + 12 + ((boxH - 24) - (b.maxY - b.minY) * scale) / 2;
  const mapX = (x) => ox + (x - b.minX) * scale;
  const mapY = (y) => oy + (y - b.minY) * scale;
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(mapX(p.x), mapY(p.y));
    else ctx.lineTo(mapX(p.x), mapY(p.y));
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick on the map.
  const start = track.poseAt(0, 0);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(mapX(start.x) - 3, mapY(start.y) - 3, 6, 6);
  // Car dots: rivals small, the player bigger with a white ring.
  for (const car of state.cars) {
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  if (state.raceTime > state.banner.until) {
    state.banner = null;
    return;
  }
  ctx.textAlign = 'center';
  ctx.font = '900 56px "Arial Black", Arial, sans-serif';
  ctx.shadowBlur = 24;
  ctx.shadowColor = '#f472b6';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(state.banner.text, VIEW_W / 2, 210);
  ctx.shadowBlur = 0;
  if (state.banner.sub) {
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#fbcfe8';
    ctx.fillText(state.banner.sub, VIEW_W / 2, 244);
  }
}

function drawCountdown(ctx, state) {
  if (state.mode !== 'countdown') return;
  const n = Math.ceil(state.countdown);
  ctx.textAlign = 'center';
  ctx.font = '900 110px "Arial Black", Arial, sans-serif';
  ctx.shadowBlur = 30;
  ctx.shadowColor = '#fb923c';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW_W / 2, 330);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#fdba74';
  ctx.fillText('Hold W / ↑ to launch — stay on the neon, hit the blue pads', VIEW_W / 2, 372);
}

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 64px "Arial Black", Arial, sans-serif';
  ctx.shadowBlur = 28;
  ctx.shadowColor = '#22d3ee';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('NEON MONSOON', VIEW_W / 2, 220);
  ctx.shadowColor = '#f472b6';
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 292);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillStyle = '#fdba74';
  ctx.fillText('Rain-slicked street racing at night — 3 laps, 6 cars, boost pads', VIEW_W / 2, 336);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('WASD / arrows — drive · SPACE — boost · R — restart · P — pause', VIEW_W / 2, 392);
  ctx.fillText('Stay on the road. Off the neon you crawl. Hit the blue pads.', VIEW_W / 2, 420);
  const pulse = 0.65 + 0.35 * Math.sin(state.demoTime * 4);
  ctx.globalAlpha = pulse;
  ctx.font = '900 28px "Arial Black", Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 486);
  ctx.globalAlpha = 1;
}

function drawComplete(ctx, state) {
  const player = state.player;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 58px "Arial Black", Arial, sans-serif';
  ctx.shadowBlur = 26;
  ctx.shadowColor = '#facc15';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('RACE COMPLETE', VIEW_W / 2, 190);
  ctx.shadowBlur = 0;
  ctx.font = '900 72px "Arial Black", Arial, sans-serif';
  ctx.fillStyle = '#facc15';
  ctx.fillText(ordinal(player.position), VIEW_W / 2, 280);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText(`TOTAL TIME  ${formatTime(state.raceTime)}`, VIEW_W / 2, 340);
  ctx.fillText(`BEST LAP  ${formatTime(player.bestLap)}`, VIEW_W / 2, 378);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('3 laps · 6 cars · rain all the way', VIEW_W / 2, 420);
  const pulse = 0.65 + 0.35 * Math.sin(state.raceTime * 4);
  ctx.globalAlpha = pulse;
  ctx.font = '900 24px "Arial Black", Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PRESS R TO RACE AGAIN', VIEW_W / 2, 486);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 48px "Arial Black", Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', VIEW_W / 2, 340);
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Press P to keep racing', VIEW_W / 2, 378);
}

// The one entry point: draw the whole frame from the state.
export function render(ctx, state) {
  drawCity(ctx);
  drawTrack(ctx, state.track);
  drawSpray(ctx, state);
  // Rivals first, player last so the orange car is always on top.
  for (const car of state.cars) if (!car.isPlayer) drawCar(ctx, car, state.raceTime);
  drawCar(ctx, state.player, state.raceTime);
  drawRain(ctx, state);
  drawFloaters(ctx, state);
  if (state.mode === 'menu') {
    drawMenu(ctx, state);
    return;
  }
  drawHUD(ctx, state);
  drawBanner(ctx, state);
  drawCountdown(ctx, state);
  if (state.mode === 'complete') drawComplete(ctx, state);
  if (state.paused) drawPaused(ctx);
  if (state.message && state.raceTime < state.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(state.message, VIEW_W / 2, VIEW_H - 52);
  }
}
