// Car physics: one arcade model shared by the player and the AI.
// Heading + speed, with velocity that trails the heading (grip), so a
// handbrake turn leaves the car sliding — drift you can see and feel.

import { TUNE } from './config.js';

export function makeCar(def, x, y, angle) {
  return {
    def,
    x, y,
    angle,
    vx: 0, vy: 0,
    speed: 0, // forward speed along heading, px/s
    steer: 0,
    throttle: 0,
    brake: false,
    handbrake: false,
    offTrack: false,
    drifting: false,
    smoke: 0, // 0..1, how much tyre smoke this car is making
    skid: 0, // slip angle, for skid-mark drawing
    lap: 1,
    progress: 0, // total distance raced (lap * length + s), for positions
    s: 0, // distance along the track this lap
    finished: false,
    finishTime: 0,
    lapStart: 0,
    bestLap: 0,
    lastLap: 0,
    wrongWay: false,
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// One fixed step. `input` is { throttle 0..1, brake bool, steer -1..1,
// handbrake bool }. `track` is the Track, `dt` seconds, `now` race clock.
export function stepCar(car, input, track, dt, now) {
  const tune = TUNE;
  const def = car.def;
  const maxSpeed = tune.maxSpeedBase * def.topSpeed;
  const accel = tune.accelBase * def.accel;

  // --- longitudinal ---
  if (input.throttle > 0) {
    car.speed += accel * input.throttle * dt;
  }
  if (input.brake) {
    if (car.speed > 20) car.speed -= tune.brakeForce * dt;
    else car.speed -= accel * 0.5 * dt; // reverse
  }
  // Drag + rolling resistance.
  car.speed -= car.speed * tune.drag * dt;
  if (car.offTrack) {
    car.speed -= car.speed * tune.offTrackDrag * dt;
    if (car.speed > tune.offTrackMax) car.speed = tune.offTrackMax;
  }
  car.speed = clamp(car.speed, -tune.reverseMax, maxSpeed);

  // --- steering: sharper at mid speed, numb at a standstill ---
  const speedFactor = clamp(Math.abs(car.speed) / 240, 0, 1);
  const steerAuthority =
    tune.steerRate * (0.25 + 0.75 * speedFactor) * (car.handbrake ? tune.driftSteerBoost : 1);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += input.steer * steerAuthority * dir * dt;

  // --- velocity follows heading, at the grip rate ---
  const grip = (car.handbrake ? tune.driftGrip : tune.grip) * def.grip;
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  const fx = hx * car.speed;
  const fy = hy * car.speed;
  const blend = 1 - Math.exp(-grip * dt);
  car.vx += (fx - car.vx) * blend;
  car.vy += (fy - car.vy) * blend;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // --- drift / skid state for effects ---
  const velAngle = Math.atan2(car.vy, car.vx);
  let slip = velAngle - car.angle;
  while (slip > Math.PI) slip -= 2 * Math.PI;
  while (slip < -Math.PI) slip += 2 * Math.PI;
  car.skid = Math.abs(slip);
  const sliding = Math.abs(car.speed) > 180 && car.skid > 0.28;
  car.drifting = sliding || (car.handbrake && Math.abs(car.speed) > 120);
  car.smoke = car.drifting ? Math.min(1, car.smoke + dt * 6) : Math.max(0, car.smoke - dt * 4);

  // --- track position, laps, wrong way ---
  const near = track.nearest(car.x, car.y);
  car.offTrack = near.dist > track.halfWidth;
  const s = track.sAt(near.index);
  const prevS = car.s;
  const half = track.length / 2;
  let ds = s - prevS;
  if (ds > half) ds -= track.length;
  if (ds < -half) ds += track.length;
  car.s = s;
  car.progress += ds;
  car.wrongWay = ds < -1 && Math.abs(car.speed) > 60;
  if (!car.finished) {
    const lapFloat = car.progress / track.length;
    const lap = Math.floor(lapFloat) + 1;
    if (lap > car.lap) {
      const lapTime = now - car.lapStart;
      car.lastLap = lapTime;
      if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap = lap;
      car.lapStart = now;
    }
  }
}

// Gentle circle push-apart so the field can bump without overlapping.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNE.carRadius * 2 + 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Scrub a little speed off both cars in the bump.
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }
}
