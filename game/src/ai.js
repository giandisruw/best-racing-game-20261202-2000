// AI driver: follows the racing line, brakes for corners, and races the
// cars around it. Each rival has its own pace so the field stays close
// instead of spreading into a procession.

import { TUNE } from './config.js';

// Build one AI brain per rival. `skill` 0..1 sets pace and bravery.
export function makeDriver(skill, rng) {
  return {
    skill,
    wobble: rng() * Math.PI * 2, // phase for the human-ish line wobble
    aggression: 0.7 + rng() * 0.5,
  };
}

// Decide throttle / brake / steer for `car` on `track`.
// `rivals` is the whole field (for a little avoidance), `rubberBand` is a
// small speed multiplier that keeps the pack together.
export function driveAI(car, driver, track, rivals, rubberBand, dt, now) {
  const lookAhead = 60 + Math.abs(car.speed) * 0.55;
  const ahead = track.pointAt(car.s + lookAhead);
  // Aim slightly inside on approach, with a slow wobble so no two rivals
  // trace the exact same line.
  const wob = Math.sin(now * 0.9 + driver.wobble) * 10;
  const nx = -Math.sin(ahead.angle);
  const ny = Math.cos(ahead.angle);
  const tx = ahead.x + nx * wob;
  const ty = ahead.y + ny * wob;

  // Steer toward the target point.
  const desired = Math.atan2(ty - car.y, tx - car.x);
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  let steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner ahead? Brake early — the fast line is a slow entry, fast exit.
  // Corner speed comes from the turning radius: v = sqrt(a * r), with the
  // radius read off the heading change over the curve window (~175 px).
  const curve = track.maxCurveAhead(
    track.nearest(car.x, car.y).index,
    90 + Math.abs(car.speed) * 0.6,
  );
  const radius = 175 / Math.max(curve, 0.08);
  const cornerSpeed = Math.max(150, Math.sqrt(1100 * radius));
  const targetSpeed =
    Math.min(TUNE.maxSpeedBase * car.def.topSpeed, cornerSpeed) *
    (0.86 + driver.skill * 0.14) *
    rubberBand;

  let throttle = 0;
  let brake = false;
  if (car.speed < targetSpeed) throttle = 1;
  else if (car.speed > targetSpeed + 40) brake = true;

  // Don't ram the car directly ahead: lift off instead.
  for (const other of rivals) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d < 70 && d > 1) {
      const aheadDot =
        (dx * Math.cos(car.angle) + dy * Math.sin(car.angle)) / d;
      if (aheadDot > 0.7 && other.progress > car.progress) {
        throttle = Math.min(throttle, 0.35);
        steer += (dx * -Math.sin(car.angle) + dy * Math.cos(car.angle) > 0 ? -0.25 : 0.25);
      }
    }
  }

  return { throttle, brake, steer: Math.max(-1, Math.min(1, steer)), handbrake: false };
}
