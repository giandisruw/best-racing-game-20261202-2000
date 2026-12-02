// Race director: menu -> countdown -> racing -> results.
// Owns the field, the clock, positions and the finish order.

import { CARS, FIELD_SIZE, LAPS, RIVAL_COLORS, RIVAL_NAMES, TRACKS } from './config.js';
import { makeCar, separateCars, stepCar } from './physics.js';
import { driveAI, makeDriver } from './ai.js';
import { makeRng } from './random.js';
import { Track } from './track.js';

export const PHASE = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export class Race {
  constructor(seed = 20261203) {
    this.rng = makeRng(seed);
    this.seed = seed;
    this.trackIndex = 1; // Serpent Pass by default — the most memorable shape.
    this.carIndex = 0;
    this.track = new Track(TRACKS[this.trackIndex]);
    this.phase = PHASE.MENU;
    this.time = 0; // race clock, seconds since GO
    this.countdown = 0; // seconds left on the start lights
    this.countdownShown = 4; // 3, 2, 1, GO
    this.cars = [];
    this.drivers = [];
    this.results = []; // finish order: { name, car, time, bestLap, isPlayer }
    this.playerBest = 0;
    this.message = '';
    this.messageUntil = 0;
    this.paused = false;
    this.skids = []; // persistent skid-mark strokes {x1,y1,x2,y2,life}
    this.particles = []; // smoke / dust puffs {x,y,vx,vy,life,max,size}
    this.shake = 0;
  }

  get player() {
    return this.cars[0];
  }

  get trackDef() {
    return TRACKS[this.trackIndex];
  }

  get carDef() {
    return CARS[this.carIndex];
  }

  selectTrack(i) {
    this.trackIndex = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
    this.track = new Track(TRACKS[this.trackIndex]);
  }

  selectCar(i) {
    this.carIndex = ((i % CARS.length) + CARS.length) % CARS.length;
  }

  // Line the field up on the grid: two columns, staggered, behind the
  // start/finish line (sample 0), facing along the track.
  startRace() {
    const track = this.track;
    const grid = [];
    for (let slot = 0; slot < FIELD_SIZE; slot++) {
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      const back = 34 + row * 44;
      const side = col === 0 ? -20 : 20;
      const p = track.pointAt(-back);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      grid.push({
        x: p.x + nx * side,
        y: p.y + ny * side,
        angle: p.angle,
      });
    }
    this.cars = [];
    this.drivers = [];
    const playerDef = this.carDef;
    const rivalDefs = [];
    for (let i = 0; i < FIELD_SIZE - 1; i++) {
      const c = RIVAL_COLORS[i];
      rivalDefs.push({ ...c, name: RIVAL_NAMES[i], topSpeed: 0.94 + this.rng() * 0.1, accel: 0.94 + this.rng() * 0.1, grip: 0.92 + this.rng() * 0.14 });
    }
    for (let slot = 0; slot < FIELD_SIZE; slot++) {
      const g = grid[slot];
      if (slot === 0) {
        const car = makeCar({ ...playerDef, name: 'You' }, g.x, g.y, g.angle);
        this.cars.push(car);
        this.drivers.push(null);
      } else {
        const def = rivalDefs[slot - 1];
        const car = makeCar(def, g.x, g.y, g.angle);
        car.name = def.name;
        this.cars.push(car);
        this.drivers.push(makeDriver(0.55 + this.rng() * 0.4, this.rng));
      }
    }
    // Player starts at the back of the grid (slot 5) so there is a race to win.
    const p = this.cars[0];
    const back = this.cars[FIELD_SIZE - 1];
    [p.x, back.x] = [back.x, p.x];
    [p.y, back.y] = [back.y, p.y];
    [p.angle, back.angle] = [back.angle, p.angle];
    for (const car of this.cars) {
      car.lapStart = 0;
      car.progress = 0;
      const near = track.nearest(car.x, car.y);
      car.s = track.sAt(near.index);
    }
    this.phase = PHASE.COUNTDOWN;
    this.time = 0;
    this.countdown = 3.2;
    this.countdownShown = 4;
    this.results = [];
    this.skids = [];
    this.particles = [];
    this.message = '';
    this._finalLapShown = false;
    this._fanfare = false;
    this.flash('LIGHTS OUT IN 3…', 3.2);
  }

  flash(text, seconds) {
    this.message = text;
    this.messageUntil = this.time + seconds;
  }

  // Positions right now, best first, by total progress raced.
  positions() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  playerPosition() {
    return this.positions().indexOf(this.player) + 1;
  }

  update(dt, playerInput) {
    if (this.paused) return;
    if (this.phase === PHASE.COUNTDOWN) {
      this.countdown -= dt;
      const shown = this.countdown > 2.2 ? 3 : this.countdown > 1.2 ? 2 : this.countdown > 0.2 ? 1 : 0;
      if (shown !== this.countdownShown) {
        this.countdownShown = shown;
        if (shown === 0) {
          this.phase = PHASE.RACING;
          this.time = 0;
          for (const car of this.cars) car.lapStart = 0;
          this.flash('GO!', 1.0);
        }
      }
      return;
    }
    if (this.phase !== PHASE.RACING) {
      this.updateEffects(dt);
      return;
    }

    this.time += dt;
    const player = this.player;

    // Player input.
    stepCar(player, playerInput, this.track, dt, this.time);
    if (playerInput.throttle > 0 && this.time < 0.4) this.shake = 0.4;

    // AI: rubber-band so the pack never spreads out — a rival 600 px ahead
    // runs a touch slower, one 600 px behind a touch faster.
    for (let i = 1; i < this.cars.length; i++) {
      const car = this.cars[i];
      const gap = car.progress - player.progress;
      const rubberBand = gap > 500 ? 0.96 : gap < -500 ? 1.05 : 1;
      const input = driveAI(car, this.drivers[i], this.track, this.cars, rubberBand, dt, this.time);
      stepCar(car, input, this.track, dt, this.time);
    }
    separateCars(this.cars);

    // Lap / finish bookkeeping.
    for (const car of this.cars) {
      if (!car.finished && car.lap > LAPS) {
        car.finished = true;
        car.finishTime = this.time;
        const isPlayer = car === player;
        this.results.push({
          name: isPlayer ? 'You' : car.name,
          color: car.def.color,
          time: this.time,
          bestLap: car.bestLap,
          isPlayer,
        });
        if (isPlayer) {
          this.playerBest = car.bestLap;
          this.phase = PHASE.FINISHED;
          this.flash('', 0);
        } else if (this.results.length === 1) {
          this.flash(`${car.name} takes the chequered flag`, 2.5);
        }
      }
    }
    if (player.lap === LAPS && player.s > this.track.length * 0.55 && !this._finalLapShown) {
      this._finalLapShown = true;
      this.flash('FINAL LAP', 2.0);
    }
    if (player.wrongWay) this.flash('WRONG WAY — TURN AROUND', 0.8);

    this.updateEffects(dt);
  }

  updateEffects(dt) {
    // Skid marks: record the rear-axle trail of any drifting car.
    for (const car of this.cars) {
      if (car.drifting && Math.abs(car.speed) > 120) {
        const bx = car.x - Math.cos(car.angle) * 12;
        const by = car.y - Math.sin(car.angle) * 12;
        const px = -Math.sin(car.angle);
        const py = Math.cos(car.angle);
        for (const side of [-7, 7]) {
          this.skids.push({
            x1: bx + px * side, y1: by + py * side,
            x2: bx + px * side - car.vx * dt, y2: by + py * side - car.vy * dt,
            life: 9,
          });
        }
      }
      if (car.smoke > 0.3 && this.rng() < car.smoke * 0.8) {
        this.particles.push({
          x: car.x - Math.cos(car.angle) * 14 + (this.rng() - 0.5) * 10,
          y: car.y - Math.sin(car.angle) * 14 + (this.rng() - 0.5) * 10,
          vx: -car.vx * 0.08 + (this.rng() - 0.5) * 24,
          vy: -car.vy * 0.08 + (this.rng() - 0.5) * 24,
          life: 0.7, max: 0.7, size: 5 + this.rng() * 7,
        });
      }
      if (car.offTrack && Math.abs(car.speed) > 140 && this.rng() < 0.5) {
        this.particles.push({
          x: car.x + (this.rng() - 0.5) * 20,
          y: car.y + (this.rng() - 0.5) * 20,
          vx: (this.rng() - 0.5) * 30, vy: (this.rng() - 0.5) * 30,
          life: 0.5, max: 0.5, size: 4 + this.rng() * 5, dust: true,
        });
      }
    }
    for (const s of this.skids) s.life -= dt;
    this.skids = this.skids.filter((s) => s.life > 0);
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.size += 14 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.4);
  }
}

// Format seconds as M:SS.mmm.
export function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
