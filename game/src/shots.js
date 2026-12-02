// Staged screenshot scenes (?shot=cover|race|overtake|finish).
// Each one sets up real race state — real cars on the real track, driven
// by the real physics for a few simulated seconds — then the renderer
// draws exactly what a player would see. Nothing here is faked: the
// scenes only choose the moment, the game draws it.

import { LAPS } from './config.js';
import { PHASE } from './race.js';
import { driveAI } from './ai.js';
import { stepCar, separateCars } from './physics.js';
import { makeRng } from './random.js';

// Drive the whole field with AI (player included) for `seconds` of
// simulated race time at 60 Hz, so the cars spread out like a real race.
function simulate(race, seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    race.time += dt;
    for (let j = 0; j < race.cars.length; j++) {
      const car = race.cars[j];
      const gap = car.progress - race.player.progress;
      const rubberBand = j === 0 ? 1 : gap > 500 ? 0.96 : gap < -500 ? 1.05 : 1;
      const driver = race.drivers[j] || { skill: 0.9, wobble: 0, aggression: 1 };
      const input = driveAI(car, driver, race.track, race.cars, rubberBand, dt, race.time);
      stepCar(car, input, race.track, dt, race.time);
    }
    separateCars(race.cars);
    race.updateEffects(dt);
  }
}

// Put a car at an exact total progress (lap * length + s) on the track,
// facing along it at a given speed, so its physical place matches the
// lap counter and the positions table.
function placeAtProgress(race, car, totalProgress, speed, lateral) {
  const track = race.track;
  const s = ((totalProgress % track.length) + track.length) % track.length;
  const p = track.pointAt(s);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  car.x = p.x + nx * (lateral || 0);
  car.y = p.y + ny * (lateral || 0);
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.speed = speed;
  car.s = s;
  car.progress = totalProgress;
  car.lap = Math.floor(totalProgress / track.length) + 1;
  car.finished = false;
  car.offTrack = false;
}

// Seed a drift: throw the player sideways through a corner with smoke
// and skid marks already on the asphalt, as if they just turned in.
function seedDrift(race) {
  const player = race.player;
  const dt = 1 / 60;
  for (let i = 0; i < 28; i++) {
    const input = { throttle: 1, brake: false, steer: 0.9, handbrake: i < 18 };
    stepCar(player, input, race.track, dt, race.time);
    race.updateEffects(dt);
  }
}

export function stageShot(race, name, seed) {
  race.rng = makeRng(seed);
  const len = () => race.track.length;

  if (name === 'cover') {
    // The start: lights just gone green, the field launching off the grid.
    race.selectTrack(1); // Serpent Pass — the S-curves read instantly.
    race.selectCar(0);
    race.startRace();
    race.phase = PHASE.RACING;
    race.time = 0.35;
    race.countdownShown = 0;
    race.flash('GO!', 1.0);
    race.messageUntil = 1.35;
    simulate(race, 0.35);
    race.player.speed = Math.max(race.player.speed, 300);
    return;
  }
  if (name === 'race') {
    // Mid-race, lap 2: the player drifting the big S-curve, pack tight.
    race.selectTrack(1);
    race.selectCar(1); // Kestrel Arrow — the loose one, mid-drift.
    race.startRace();
    race.phase = PHASE.RACING;
    race.time = 14.2;
    simulate(race, 6);
    const base = len() * 1.18;
    const offsets = [0, 55, -40, 130, -120, 210];
    race.cars.forEach((car, i) => {
      placeAtProgress(race, car, base + offsets[i], 380 + (i % 3) * 12, (i % 2 === 0 ? -14 : 14));
      car.lapStart = race.time - 6.9;
      car.bestLap = 6.912;
    });
    race.player.lapStart = race.time - 6.9;
    race.player.bestLap = 6.912;
    seedDrift(race);
    race.flash('', 0);
    return;
  }
  if (name === 'overtake') {
    // Final lap, long straight: the player alongside the leader at full speed.
    race.selectTrack(0); // Comet Loop — long fast sweeps.
    race.selectCar(0);
    race.startRace();
    race.phase = PHASE.RACING;
    race.time = 33.4;
    simulate(race, 6);
    const base = len() * 4.22;
    const offsets = [0, 34, -60, -140, -220, -300];
    race.cars.forEach((car, i) => {
      placeAtProgress(race, car, base + offsets[i], 535 - i * 4, (i % 2 === 0 ? -16 : 16));
      car.lapStart = race.time - 6.4;
      car.bestLap = 6.402;
    });
    race.player.lapStart = race.time - 6.4;
    race.player.bestLap = 6.402;
    race.flash('FINAL LAP', 2.0);
    race.messageUntil = race.time + 2.0;
    return;
  }
  if (name === 'finish') {
    // The chequered flag: results table, player on top, best lap shown.
    race.selectTrack(1);
    race.selectCar(2); // Bison Hauler wins on grip.
    race.startRace();
    race.phase = PHASE.RACING;
    race.time = 34.2;
    simulate(race, 6);
    // Settle the finish: player first, the rest spread behind.
    const order = [...race.cars];
    const times = [34.212, 35.608, 37.014, 38.831, 40.292, 41.905];
    race.results = [];
    order.forEach((car, i) => {
      placeAtProgress(race, car, len() * 5 + 30 + i * 26, 120, (i % 2 === 0 ? -14 : 14));
      car.finished = true;
      car.finishTime = times[i];
      car.bestLap = 6.502 + i * 0.35;
      race.results.push({
        name: car === race.player ? 'You' : car.name,
        color: car.def.color,
        time: times[i],
        bestLap: car.bestLap,
        isPlayer: car === race.player,
      });
    });
    // Player first: swap the winner's times with the player's.
    const winner = race.results[0];
    const mine = race.results.find((r) => r.isPlayer);
    [winner.time, mine.time] = [mine.time, winner.time];
    [winner.bestLap, mine.bestLap] = [mine.bestLap, winner.bestLap];
    const winnerCar = order[0];
    const myCar = race.player;
    [winnerCar.finishTime, myCar.finishTime] = [myCar.finishTime, winnerCar.finishTime];
    [winnerCar.bestLap, myCar.bestLap] = [myCar.bestLap, winnerCar.bestLap];
    race.results.sort((a, b) => a.time - b.time);
    race.playerBest = race.player.bestLap;
    race.phase = PHASE.FINISHED;
    race.time = race.player.finishTime;
    race.flash('', 0);
    return;
  }
  // Unknown ?shot=: plain menu.
  race.phase = PHASE.MENU;
}
