[![Make the best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/alvinebintang24/best-racing-game-20261202/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/alvinebintang24/best-racing-game-20261202/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

# Neon Monsoon Grand Prix — rain-slicked street racing

You drive a comet-orange open-wheeler around a neon street circuit at
night, in the rain, against five rivals. Stay on the road, hit the blue
boost pads, and finish 3 laps first.

Suggested submit title: **Neon Monsoon Grand Prix: 3 Laps, 6 Cars, Boost Pads, Rubber-Band Rivals, Rain Thickens Every Lap**

## How to play

- **WASD / arrow keys** — drive (same-frame response). Up accelerates,
  Down brakes and reverses, Left / Right steer.
- **Space** — boost. It spends the boost meter (shown under the speed),
  raises your top speed, and refills on the road, at checkpoints, and
  on the blue boost pads.
- **R** — instant restart. **P** — pause. **M** — mute.
- **Mouse** — click to start from the title screen.

## The race

- **One rule in 10 seconds:** stay on the neon road, hit the boost
  pads, finish 3 laps first. Off the road you crawl through the wet
  runoff and throw up spray — that is why you are slow.
- **5 rivals** (VEX, NOVA, KIP, SOLA, MIRA), each in its own colour and
  lane, with rubber-band speed: they push harder when they trail you
  and ease off when they lead, so the field stays close all race.
- **Escalation:** lap 2 the rain thickens, lap 3 the rain is a storm
  and the rivals get 8% faster. A FINAL LAP banner marks the last lap.
- **Checkpoints** guard every lap: you must pass all three sectors
  before the start line counts a lap, so cutting the circuit gains
  nothing. Each checkpoint refills a little boost.
- **Collisions** cost speed: bumping a rival shoves both cars and
  flashes white — the clear reason for every setback.
- **Finish:** crossing the checkered line on lap 3 opens the RACE
  COMPLETE screen with your final position, total time and best lap.
  Press **R** to race again instantly.

## HUD

- **Position** top-left (1st–6th, live), **speed in km/h** huge
  top-centre with the boost meter underneath, **LAP x/3** top-right
  with the current lap time and best lap, and a **mini circuit map**
  bottom-right with a dot per car — you are the big orange one.

## Seeded scenes

Open `game/index.html?scene=<name>` for a reproducible state — every
one is reachable by playing:

- `menu` — title screen over the living circuit.
- `midrace` — lap 2 mid-corner, full HUD, rivals close, rain thick.
- `finish` — lap 3, closing on the checkered line, FINAL LAP banner.
- `boost` — a boost-pad overtake, speed lines and spray.
- `complete` — the RACE COMPLETE screen from a finished run.

## Tech

- Plain static files under `game/` — no build step, no network
  requests, no libraries. Canvas 2D, hand-drawn art, synthesised
  Web Audio (engine hum, rain hiss, boost whoosh, chimes) — no audio
  files. The circuit is a closed Catmull-Rom loop sampled into 360
  points; cars follow it by nearest-point lookup.
- Play it locally with `node serve.ts`, then open
  http://localhost:8080.
- Hand it in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
