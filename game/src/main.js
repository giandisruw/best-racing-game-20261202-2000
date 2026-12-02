// Emberline GP — frame loop and wiring.
// Owns the canvas, the clock, the menu actions and the screenshot /
// self-test modes. The game itself lives in race.js / physics.js / ai.js
// / render.js, one job per file.

import { CARS, TRACKS, VIEW_H, VIEW_W } from './config.js';
import { Race, PHASE, fmtTime } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';
import { driveAI } from './ai.js';
import { stepCar } from './physics.js';

// Console errors are collected here so the self-test can report them.
window.__errors = [];
window.addEventListener('error', (e) => {
  window.__errors.push(String(e.message || e.error || 'error'));
});

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261203);

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const renderer = new Renderer(canvas);
const sound = new Sound();
const race = new Race(seed);
// Debug handle: lets a test page (or the player) inspect live race state.
window.__race = race;

// --- self-test (?selftest=1) ---
// Drives the player with the AI for 20 simulated seconds, then reports
// distance raced, lap, speed and any console errors into the DOM, so a
// headless run can prove the game plays with no browser automation.
function runSelfTest() {
  const dt = 1 / 60;
  race.selectTrack(1);
  race.selectCar(0);
  race.startRace();
  race.phase = PHASE.RACING;
  let maxSpeed = 0;
  let offTrackTime = 0;
  for (let i = 0; i < 1200; i++) {
    race.time += dt;
    const player = race.player;
    const input = driveAI(player, { skill: 0.95, wobble: 0.3, aggression: 1 }, race.track, race.cars, 1, dt, race.time);
    stepCar(player, input, race.track, dt, race.time);
    for (let j = 1; j < race.cars.length; j++) {
      const car = race.cars[j];
      const ai = driveAI(car, race.drivers[j], race.track, race.cars, 1, dt, race.time);
      stepCar(car, ai, race.track, dt, race.time);
    }
    maxSpeed = Math.max(maxSpeed, Math.abs(player.speed));
    if (player.offTrack) offTrackTime += dt;
    race.updateEffects(dt);
  }
  const player = race.player;
  const report = [
    'SELFTEST',
    `errors=${window.__errors.length}`,
    `progress=${Math.round(player.progress)}`,
    `lap=${player.lap}`,
    `pos=${race.playerPosition()}`,
    `maxSpeed=${Math.round(maxSpeed)}`,
    `offTrackSeconds=${offTrackTime.toFixed(1)}`,
    `trackLength=${Math.round(race.track.length)}`,
    `phase=${race.phase}`,
  ].join(' ');
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = report;
  document.body.appendChild(pre);
  document.title = report;
}

// --- menu actions ---
function handleAction(action) {
  if (!action) return;
  sound.unlock();
  if (action === 'mute') {
    sound.toggleMute();
    return;
  }
  if (action === 'pause' && (race.phase === PHASE.RACING || race.phase === PHASE.COUNTDOWN)) {
    race.paused = !race.paused;
    return;
  }
  if (action === 'restart') {
    if (race.phase !== PHASE.MENU) race.startRace();
    return;
  }
  if (race.phase === PHASE.MENU) {
    if (action.startsWith('track:')) {
      race.selectTrack(Number(action.slice(6)));
      sound.beep(660, 0.06);
      return;
    }
    if (action.startsWith('car:')) {
      race.selectCar(Number(action.slice(4)));
      sound.beep(660, 0.06);
      return;
    }
    if (action === 'start') {
      race.startRace();
      sound.beep(523, 0.1);
      return;
    }
    if (action === 'next-track') {
      race.selectTrack(race.trackIndex + 1);
      return;
    }
  }
  if (race.phase === PHASE.FINISHED) {
    if (action === 'start' || action === 'restart') race.startRace();
    if (action === 'next-track') {
      race.selectTrack(race.trackIndex + 1);
      race.phase = PHASE.MENU;
    }
  }
}

const input = new Input(canvas, handleAction);
// Debug handle: lets a test page read live input state.
window.__input = input;

// --- staged screenshot scenes ---
const shot = params.get('shot');
if (shot) {
  stageShot(race, shot, seed);
  renderer.draw(race, 0);
} else if (params.get('selftest') === '1') {
  runSelfTest();
  renderer.draw(race, 0);
} else {
  // --- live game loop ---
  let last = performance.now();
  let lastCountdown = race.countdownShown;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!race.paused) {
      race.update(dt, input.driving());
      if (race.phase === PHASE.COUNTDOWN && race.countdownShown !== lastCountdown) {
        lastCountdown = race.countdownShown;
        sound.countdownTick(race.countdownShown);
      }
      if (race.phase === PHASE.RACING) {
        sound.engine(race.player.speed, 560, race.player.drifting);
      }
      if (race.phase === PHASE.FINISHED && !race._fanfare) {
        race._fanfare = true;
        sound.fanfare();
      }
    }
    renderer.draw(race, now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Keep the page title honest about the game.
document.title = 'Emberline GP — Make the best racing game';
export { fmtTime, TRACKS, CARS };
