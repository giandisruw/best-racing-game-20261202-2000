// Track geometry: a closed Catmull-Rom spline through the control points,
// sampled densely so the game can ask "where on the track is this car?"
// in O(samples) with a coarse grid, and "how sharp is the corner ahead?"
// for braking, AI and the racing line.

import { TUNE } from './config.js';

// Number of dense samples around the loop.
const SAMPLES = 900;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

export class Track {
  constructor(def) {
    this.def = def;
    this.halfWidth = TUNE.trackHalfWidth;
    this.points = [];
    const pts = def.points;
    const n = pts.length;
    // Dense samples, evenly spaced in spline parameter (close enough to
    // arc-length for progress, lap and position math).
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const per = Math.floor(SAMPLES / n);
      for (let k = 0; k < per; k++) {
        this.points.push(catmullRom(p0, p1, p2, p3, k / per));
      }
    }
    this.count = this.points.length;
    // Cumulative length and per-sample tangent.
    this.cum = new Array(this.count + 1);
    this.cum[0] = 0;
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      this.cum[i + 1] = this.cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    this.length = this.cum[this.count];
    this.tangent = [];
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const m = Math.hypot(dx, dy) || 1;
      this.tangent.push([dx / m, dy / m]);
    }
    // Corner sharpness per sample: angle change over a lookahead window.
    // Used by the AI to brake and by the racing line display.
    this.curve = new Array(this.count);
    const win = 30;
    for (let i = 0; i < this.count; i++) {
      const a = this.tangent[(i - win + this.count) % this.count];
      const b = this.tangent[(i + win) % this.count];
      const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]));
      this.curve[i] = Math.acos(dot);
    }
  }

  // Nearest sample index to (x, y), plus the distance. Brute force over 900
  // points is cheap at 60 Hz for six cars.
  nearest(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.count; i++) {
      const p = this.points[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Distance along the track (0..length) for a sample index.
  sAt(index) {
    return this.cum[((index % this.count) + this.count) % this.count];
  }

  // Point + tangent at distance s along the loop.
  pointAt(s) {
    const wrapped = ((s % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] < wrapped) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const segLen = this.cum[i + 1] - this.cum[i] || 1;
    const t = (wrapped - this.cum[i]) / segLen;
    const a = this.points[i];
    const b = this.points[(i + 1) % this.count];
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      angle: Math.atan2(this.tangent[i][1], this.tangent[i][0]),
      index: i,
    };
  }

  // Sharpest corner in the next `ahead` pixels of track from sample index.
  maxCurveAhead(index, aheadPx) {
    const steps = Math.max(4, Math.round((aheadPx / this.length) * this.count));
    let m = 0;
    for (let k = 0; k < steps; k++) {
      const c = this.curve[(index + k) % this.count];
      if (c > m) m = c;
    }
    return m;
  }

  // Is (x, y) on the asphalt?
  onTrack(x, y) {
    return this.nearest(x, y).dist <= this.halfWidth;
  }
}
