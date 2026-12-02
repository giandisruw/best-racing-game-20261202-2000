[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/giandisruw/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/giandisruw/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Emberline GP

A complete, original top-down racing game that runs offline in a desktop
browser from its own files — no network, no libraries, no build step.

Six cars line up on the grid at sunset. Five laps around one of three
circuits — Comet Loop's fast sweepers, Serpent Pass's S-curves, or Harbor
Hairpin's tight hairpins — against five rivals who brake late, drift, and
rubber-band to keep the pack close. Brake early for the corners, throw the
car sideways with the handbrake, and take the chequered flag.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server, e.g. `node serve.ts` then http://localhost:8080).

| Action | Keys / mouse |
|---|---|
| Accelerate / brake | W / ↑ and S / ↓ (or A D / ← → to steer) |
| Drift (handbrake) | Space |
| Pick a track | 1–3, or click a track card |
| Pick a car | Q / W / E, or click a car card |
| Start the race | Enter, or click START |
| Restart / pause / mute | R / P / M |

The HUD shows the lap counter (LAP 2/5), your live position (3rd / 6),
race time and best lap, a big speed readout in km/h, and a minimap with
every car on it. The start lights count 3-2-1-GO, and the results table
at the flag shows the full finishing order and best laps.

## Cars and tracks

- **Vela Comet** (coupe) — balanced, quick everywhere, forgiving
- **Kestrel Arrow** (open-wheeler) — fastest top speed, loose tail, brake early
- **Bison Hauler** (pickup) — grips hard, launches off the line, lower top end

Each car has its own top speed, acceleration and grip, and each track has
its own shape, corner speeds and kerbs — the same car plays differently
on each circuit. Rivals each have their own pace and line, and a small
rubber-band keeps the field close for the whole race.

## Feel

Speed lines at full throttle, tyre smoke and persistent skid marks when
you drift, dust when you run wide onto the grass, a camera shake on the
launch, and a synthesized engine hum, skid hiss, countdown beeps and
finish fanfare — all generated live with WebAudio, no audio files.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` (run with `MAKEFUN_OUTPUT_DIR=out` outside
  the grader)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  `config.js` (tuning, tracks, cars), `track.js` (spline geometry, laps),
  `physics.js` (arcade car model + drift), `ai.js` (rival drivers),
  `race.js` (race director: grid, countdown, positions, results),
  `render.js` (all drawing: track, cars, HUD, menu, results),
  `audio.js` (synthesized sound), `input.js` (keyboard and mouse),
  `shots.js` (staged screenshot scenes), `random.js` (seeded random),
  `main.js` (frame loop, wiring, self-test)
- `screenshots/` — real renders of the game's own code in a headless browser
- `?shot=cover|race|overtake|finish` stages a fixed scene for screenshots;
  `?selftest=1` drives the player with the AI for 20 simulated seconds and
  reports distance, lap, speed and console errors into the page

## License

MIT — see `LICENSE`.

---

Built for the make.fun bounty "Make the best racing game".
https://make.fun/?ref=0txwmf1m
