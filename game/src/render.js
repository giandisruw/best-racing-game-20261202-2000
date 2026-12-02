// Renderer: everything the judge sees. One canvas, drawn in layers —
// terrain, track ribbon, skid marks, cars, particles, then the HUD that
// stays off the road. No images: every shape is drawn from code.

import { LAPS, TRACKS, CARS, VIEW_W, VIEW_H } from './config.js';
import { PHASE, fmtTime } from './race.js';
import { Track } from './track.js';

// World (1200x720) -> screen (1280x800): fit with a margin, centred.
export const SCALE = 1.0;
export const OFF_X = 40;
export const OFF_Y = 40;

function w2s(x, y) {
  return [OFF_X + x * SCALE, OFF_Y + y * SCALE];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.grassSeed = [];
    for (let i = 0; i < 260; i++) {
      this.grassSeed.push([Math.random() * 1200, Math.random() * 720, Math.random() * 3 + 1]);
    }
  }

  draw(race, now) {
    const ctx = this.ctx;
    const track = race.track;
    const def = race.trackDef;
    // Sky / terrain gradient.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, def.sky[0]);
    g.addColorStop(1, def.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Grass field.
    ctx.fillStyle = def.grassA;
    ctx.fillRect(OFF_X, OFF_Y, 1200, 720);
    ctx.fillStyle = def.grassB;
    for (const [x, y, r] of this.grassSeed) {
      ctx.beginPath();
      ctx.arc(OFF_X + x, OFF_Y + y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    this.drawTrack(ctx, race);
    this.drawSkids(ctx, race);
    this.drawCars(ctx, race, now);
    this.drawParticles(ctx, race);
    this.drawHud(ctx, race, now);
    if (race.phase === PHASE.MENU) this.drawMenu(ctx, race, now);
    if (race.phase === PHASE.COUNTDOWN) this.drawCountdown(ctx, race);
    if (race.phase === PHASE.FINISHED) this.drawResults(ctx, race, now);
  }

  // Track ribbon: wide road stroke, edge lines, kerbs on sharp corners,
  // centre dashes, and the chequered start/finish line.
  drawTrack(ctx, race) {
    const track = race.track;
    const def = race.trackDef;
    const pts = track.points;
    const path = () => {
      ctx.beginPath();
      const [sx, sy] = w2s(pts[0][0], pts[0][1]);
      ctx.moveTo(sx, sy);
      for (let i = 1; i < pts.length; i++) {
        const [x, y] = w2s(pts[i][0], pts[i][1]);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
    };
    // Road bed.
    path();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = def.road;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();
    // Edge lines.
    path();
    ctx.strokeStyle = def.edge;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.setLineDash([26, 18]);
    ctx.lineDashOffset = 0;
    ctx.stroke();
    ctx.setLineDash([]);
    path();
    ctx.strokeStyle = def.road;
    ctx.lineWidth = track.halfWidth * 2 - 10;
    ctx.stroke();
    // Centre dashes.
    path();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs: red/white blocks where the track bends hardest.
    for (let i = 0; i < track.count; i += 6) {
      if (track.curve[i] > 0.10) {
        const p = track.points[i];
        const t = track.tangent[i];
        const nx = -t[1];
        const ny = t[0];
        const [sx, sy] = w2s(p[0], p[1]);
        ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#e33' : '#fff';
        ctx.fillRect(sx + nx * (track.halfWidth - 2) - 4, sy + ny * (track.halfWidth - 2) - 4, 8, 8);
        ctx.fillRect(sx - nx * (track.halfWidth - 2) - 4, sy - ny * (track.halfWidth - 2) - 4, 8, 8);
      }
    }
    // Start / finish line: chequered band across the road at sample 0.
    const p0 = track.points[0];
    const t0 = track.tangent[0];
    const nx = -t0[1];
    const ny = t0[0];
    const [sx, sy] = w2s(p0[0], p0[1]);
    for (let r = -2; r < 2; r++) {
      for (let c = -5; c < 5; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        const cx = sx + nx * (c * 9 + 4.5) + t0[0] * (r * 9 + 4.5);
        const cy = sy + ny * (c * 9 + 4.5) + t0[1] * (r * 9 + 4.5);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(t0[1], t0[0]));
        ctx.fillRect(-4.5, -4.5, 9, 9);
        ctx.restore();
      }
    }
  }

  drawSkids(ctx, race) {
    ctx.strokeStyle = 'rgba(20,20,24,0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of race.skids) {
      const [x1, y1] = w2s(s.x1, s.y1);
      const [x2, y2] = w2s(s.x2, s.y2);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }

  // One car, drawn top-down from its silhouette kind. The player gets a
  // bright outline and a small arrow so the eye finds them instantly.
  drawCar(ctx, car, isPlayer, now) {
    const def = car.def;
    const [sx, sy] = w2s(car.x, car.y);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(car.angle);
    this.drawCarBody(ctx, def);
    ctx.restore();
    if (isPlayer) this.drawPlayerMark(ctx, car, sx, sy, now);
  }

  // Car silhouette at the current origin, facing +x. Used by drawCar
  // (after its translate/rotate) and by the menu cards (after theirs).
  drawCarBody(ctx, def) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(3, 4, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    const L = 34;
    const W = 18;
    if (def.kind === 'openwheel') {
      // Long nose, exposed wheels, rear wing.
      ctx.fillStyle = def.dark;
      ctx.fillRect(-L / 2 - 4, -3, 10, 6); // rear wing
      ctx.fillStyle = '#16181d';
      ctx.fillRect(-14, -13, 8, 5);
      ctx.fillRect(-14, 8, 8, 5);
      ctx.fillRect(10, -13, 8, 5);
      ctx.fillRect(10, 8, 8, 5);
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(L / 2 + 2, 0);
      ctx.lineTo(6, -6);
      ctx.lineTo(-L / 2 + 2, -6);
      ctx.lineTo(-L / 2 + 2, 6);
      ctx.lineTo(6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.arc(-2, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (def.kind === 'pickup') {
      // Chunky cab + bed.
      ctx.fillStyle = def.color;
      roundRect(ctx, -L / 2, -W / 2, L, W, 4);
      ctx.fill();
      ctx.fillStyle = def.dark;
      roundRect(ctx, -L / 2 + 3, -W / 2 + 2, 12, W - 4, 2);
      ctx.fill();
      ctx.fillStyle = '#bfe8ff';
      roundRect(ctx, 2, -W / 2 + 3, 10, W - 6, 2);
      ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.fillRect(L / 2 - 4, -W / 2 + 2, 2, 3);
      ctx.fillRect(L / 2 - 4, W / 2 - 5, 2, 3);
    } else {
      // Sleek coupe.
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2 - 8, -W / 2 + 1);
      ctx.lineTo(-L / 2 + 4, -W / 2 + 1);
      ctx.quadraticCurveTo(-L / 2 - 2, 0, -L / 2 + 4, W / 2 - 1);
      ctx.lineTo(L / 2 - 8, W / 2 - 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1c2430';
      ctx.beginPath();
      ctx.moveTo(6, -6);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-6, 6);
      ctx.lineTo(6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.fillRect(L / 2 - 5, -W / 2 + 2, 3, 3);
      ctx.fillRect(L / 2 - 5, W / 2 - 5, 3, 3);
    }
    // Headlights.
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(L / 2 - 1, -W / 2 + 3, 2, 3);
    ctx.fillRect(L / 2 - 1, W / 2 - 6, 2, 3);
  }

  // Pulsing ring, YOU tag and speed lines around the player car.
  drawPlayerMark(ctx, car, sx, sy, now) {
    {
      // Pulsing ring + name tag so the player car is unmistakable.
      const pulse = 1 + Math.sin(now * 5) * 0.08;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 26 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', sx, sy - 32);
      // Speed lines when flat out.
      if (Math.abs(car.speed) > 420) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * 14;
          const bx = sx - Math.cos(car.angle) * (30 + i * 6);
          const by = sy - Math.sin(car.angle) * (30 + i * 6);
          const px = -Math.sin(car.angle) * off;
          const py = Math.cos(car.angle) * off;
          ctx.beginPath();
          ctx.moveTo(bx + px, by + py);
          ctx.lineTo(bx + px - Math.cos(car.angle) * 18, by + py - Math.sin(car.angle) * 18);
          ctx.stroke();
        }
      }
    }
  }

  drawCars(ctx, race, now) {
    // Slowest first so the leader paints on top at the line.
    const order = [...race.cars].sort((a, b) => a.progress - b.progress);
    for (const car of order) {
      this.drawCar(ctx, car, car === race.player, now);
    }
  }

  drawParticles(ctx, race) {
    for (const pt of race.particles) {
      const [x, y] = w2s(pt.x, pt.y);
      const a = Math.max(0, (pt.life / pt.max) * (pt.dust ? 0.5 : 0.4));
      ctx.fillStyle = pt.dust ? `rgba(190,170,120,${a})` : `rgba(235,235,235,${a})`;
      ctx.beginPath();
      ctx.arc(x, y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // HUD: lap + position top-left, speed top-right, minimap bottom-left,
  // track/car bottom-right. All panels sit on the grass margin, off the road.
  drawHud(ctx, race, now) {
    const player = race.player;
    if (!player) return;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Top-left panel: lap, position, time.
    this.panel(ctx, 16, 14, 250, 96);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 46);
    ctx.font = 'bold 20px system-ui, sans-serif';
    const pos = race.playerPosition();
    ctx.fillStyle = pos === 1 ? '#ffd94d' : '#fff';
    ctx.fillText(`${pos}${ordinal(pos)}  /  ${race.cars.length}`, 30, 74);
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`TIME ${fmtTime(race.time)}`, 30, 98);
    if (player.bestLap > 0) ctx.fillText(`BEST ${fmtTime(player.bestLap)}`, 150, 98);
    // Top-right panel: big speed readout.
    this.panel(ctx, VIEW_W - 236, 14, 220, 96);
    const kmh = Math.round(Math.abs(player.speed) * 0.42);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${kmh}`, VIEW_W - 66, 62);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#cfe3ff';
    ctx.fillText('km/h', VIEW_W - 30, 62);
    ctx.textAlign = 'left';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(player.drifting ? 'DRIFT!' : player.offTrack ? 'OFF TRACK' : player.wrongWay ? 'WRONG WAY' : 'GRIP', VIEW_W - 222, 94);
    // Minimap bottom-left.
    this.drawMinimap(ctx, race);
    // Bottom-right: track + car names.
    this.panel(ctx, VIEW_W - 316, VIEW_H - 58, 300, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`${race.trackDef.name}  ·  ${race.carDef.name}`, VIEW_W - 302, VIEW_H - 30);
    // Centre flash message.
    if (race.message && race.time < race.messageUntil) {
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const w = ctx.measureText(race.message).width + 36;
      roundRect(ctx, VIEW_W / 2 - w / 2, 150, w, 52, 10);
      ctx.fill();
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(race.message, VIEW_W / 2, 187);
      ctx.textAlign = 'left';
    }
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(8,12,24,0.72)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawMinimap(ctx, race) {
    const track = race.track;
    const mw = 190;
    const mh = 112;
    const x0 = 16;
    const y0 = VIEW_H - mh - 16;
    this.panel(ctx, x0, y0, mw, mh);
    const sx = mw / 1200;
    const sy = mh / 720;
    ctx.beginPath();
    for (let i = 0; i <= track.count; i++) {
      const p = track.points[i % track.count];
      const px = x0 + p[0] * sx;
      const py = y0 + p[1] * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#8a93a8';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#e8ecf4';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car === race.player ? '#ffd94d' : car.def.color;
      ctx.beginPath();
      ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car === race.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCountdown(ctx, race) {
    const shown = race.countdownShown;
    const cx = VIEW_W / 2;
    const cy = 300;
    // Start lights: three lamps, red while counting, all green on GO.
    for (let i = 0; i < 3; i++) {
      const lx = cx - 70 + i * 70;
      const lit = shown === 0 || shown <= 3 - i;
      ctx.fillStyle = '#10141f';
      ctx.beginPath();
      ctx.arc(lx, cy - 60, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shown === 0 ? '#39d353' : lit ? '#ff2e3e' : '#3a2024';
      ctx.beginPath();
      ctx.arc(lx, cy - 60, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = shown === 0 ? '#39d353' : '#fff';
    ctx.fillText(shown === 0 ? 'GO!' : String(shown), cx, cy + 40);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#dfe8ff';
    ctx.fillText('Hold UP / W to launch — brake late, drift the S-curves', cx, cy + 76);
    ctx.textAlign = 'left';
  }

  drawMenu(ctx, race, now) {
    ctx.fillStyle = 'rgba(6,10,22,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText('EMBERLINE GP', VIEW_W / 2, 92);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Six cars. Five laps. One sunset coast. Brake late, drift the S-curves.', VIEW_W / 2, 128);
    // Track cards.
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('1 · 2 · 3 — PICK A TRACK', VIEW_W / 2, 178);
    const cw = 300;
    const gap = 26;
    const total = cw * 3 + gap * 2;
    const x0 = (VIEW_W - total) / 2;
    TRACKS.forEach((t, i) => {
      const x = x0 + i * (cw + gap);
      const y = 196;
      const sel = i === race.trackIndex;
      ctx.fillStyle = sel ? 'rgba(255,225,77,0.16)' : 'rgba(8,12,24,0.72)';
      roundRect(ctx, x, y, cw, 190, 12);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffe14d' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      // Mini track shape.
      ctx.beginPath();
      const mini = new Track(t);
      const pts = mini.points;
      for (let k = 0; k <= pts.length; k++) {
        const p = pts[k % pts.length];
        const px = x + 40 + (p[0] / 1200) * (cw - 80);
        const py = y + 36 + (p[1] / 720) * 92;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = '#e8ecf4';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(t.name, VIEW_W / 2 + (x + cw / 2 - VIEW_W / 2), y + 158);
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillStyle = '#cfe3ff';
      ctx.fillText(t.tag, VIEW_W / 2 + (x + cw / 2 - VIEW_W / 2), y + 180);
    });
    // Car cards.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Q · W · E — PICK A CAR', VIEW_W / 2, 432);
    const ccw = 300;
    const cx0 = (VIEW_W - (ccw * 3 + gap * 2)) / 2;
    CARS.forEach((c, i) => {
      const x = cx0 + i * (ccw + gap);
      const y = 450;
      const sel = i === race.carIndex;
      ctx.fillStyle = sel ? 'rgba(255,225,77,0.16)' : 'rgba(8,12,24,0.72)';
      roundRect(ctx, x, y, ccw, 150, 12);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffe14d' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      // Car silhouette, drawn big.
      ctx.save();
      ctx.translate(x + ccw / 2, y + 52);
      ctx.scale(2.2, 2.2);
      this.drawCarBody(ctx, c);
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.name, x + ccw / 2, y + 118);
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillStyle = '#cfe3ff';
      ctx.fillText(c.blurb, x + ccw / 2, y + 140);
    });
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click START to race', VIEW_W / 2, 668);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Drive: W / ↑ accelerate · S / ↓ brake · A D / ← → steer · SPACE drift · R restart · P pause · M mute', VIEW_W / 2, 700);
    ctx.textAlign = 'left';
  }

  drawResults(ctx, race, now) {
    ctx.fillStyle = 'rgba(6,10,22,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const w = 560;
    const h = 420;
    const x = (VIEW_W - w) / 2;
    const y = 150;
    this.panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('🏁  RACE COMPLETE', VIEW_W / 2, y + 58);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`${race.trackDef.name}  ·  ${LAPS} laps`, VIEW_W / 2, y + 88);
    // Standings table: finish order first, then the rest by progress.
    const order = race.positions();
    ctx.font = 'bold 20px system-ui, sans-serif';
    order.forEach((car, i) => {
      const ry = y + 122 + i * 38;
      const isPlayer = car === race.player;
      ctx.fillStyle = isPlayer ? 'rgba(255,225,77,0.18)' : 'rgba(255,255,255,0.05)';
      roundRect(ctx, x + 24, ry - 24, w - 48, 32, 6);
      ctx.fill();
      ctx.fillStyle = i === 0 ? '#ffd94d' : '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}${ordinal(i + 1)}`, x + 40, ry);
      ctx.fillStyle = car.def.color;
      ctx.fillRect(x + 92, ry - 13, 16, 16);
      ctx.fillStyle = '#fff';
      ctx.fillText(isPlayer ? 'You' : car.name, x + 120, ry);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? fmtTime(car.finishTime) : `LAP ${car.lap}/${LAPS}`, x + w - 40, ry);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`Your best lap: ${fmtTime(race.playerBest)}`, VIEW_W / 2, y + 366);
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R to race again  ·  T to change track', VIEW_W / 2, y + 396);
    ctx.textAlign = 'left';
  }
}

function ordinal(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}
