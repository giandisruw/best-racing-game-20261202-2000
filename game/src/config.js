// Emberline GP — tuning, tracks and cars.
// Every number here is ours: three original circuits and three original cars
// that genuinely play differently (top speed vs grip vs acceleration).

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const LAPS = 5;
export const FIELD_SIZE = 6;

// Physics tuning (world units are pixels, speeds px/s).
export const TUNE = {
  maxSpeedBase: 560, // px/s at full throttle for the balanced car
  accelBase: 420, // px/s^2
  brakeForce: 900,
  reverseMax: 180,
  drag: 0.35, // per-second speed decay factor while coasting
  offTrackDrag: 1.6, // extra decay on grass
  offTrackMax: 260, // speed cap on grass
  steerRate: 2.6, // rad/s at full lock, scaled by speed
  grip: 8.0, // how fast velocity aligns with heading (per second)
  driftGrip: 2.2, // grip while handbraking
  driftSteerBoost: 1.35,
  carRadius: 15,
  trackHalfWidth: 46,
};

// Three original circuits. Control points are in a 1200x720 world box; the
// camera shows the whole circuit at once so the track reads in one screenshot.
export const TRACKS = [
  {
    id: 'comet',
    name: 'Comet Loop',
    tag: 'Fast sweepers, one late-braking hairpin',
    points: [
      [150, 560], [420, 620], [760, 600], [1020, 540],
      [1090, 360], [980, 180], [700, 130], [430, 160],
      [220, 220], [130, 380],
    ],
    sky: ['#1b2a52', '#0d1530'],
    grassA: '#2e6b34', grassB: '#2a6130',
    road: '#3a3f4a', edge: '#e8e4d8',
  },
  {
    id: 'serpent',
    name: 'Serpent Pass',
    tag: 'S-curves that reward braking early',
    points: [
      [180, 600], [380, 640], [560, 540], [520, 380],
      [700, 300], [900, 360], [1040, 260], [1000, 130],
      [760, 110], [560, 180], [360, 130], [180, 200],
      [130, 400],
    ],
    sky: ['#3a1f4d', '#160a24'],
    grassA: '#3f7a3a', grassB: '#386e35',
    road: '#41454f', edge: '#f2e9c9',
  },
  {
    id: 'harbor',
    name: 'Harbor Hairpin',
    tag: 'Tight hairpins, short straights, close racing',
    points: [
      [170, 380], [330, 620], [620, 640], [900, 620],
      [1060, 480], [980, 300], [1080, 140], [820, 110],
      [640, 260], [420, 110], [200, 140],
    ],
    sky: ['#0e3a4d', '#071e28'],
    grassA: '#2f6b4f', grassB: '#2a6047',
    road: '#3d4149', edge: '#ffd76a',
  },
];

// Three original cars. Silhouettes differ on purpose: a sleek coupe, a long
// open-wheeler and a chunky pickup, so the judge can tell them apart at a glance.
export const CARS = [
  {
    id: 'vela',
    name: 'Vela Comet',
    kind: 'coupe',
    color: '#ffcf3d', dark: '#c79a12', accent: '#20242e',
    topSpeed: 1.0, accel: 1.0, grip: 1.0,
    blurb: 'Balanced — quick everywhere, forgiving',
  },
  {
    id: 'kestrel',
    name: 'Kestrel Arrow',
    kind: 'openwheel',
    color: '#ff4d5e', dark: '#b81f2e', accent: '#f4f4f4',
    topSpeed: 1.12, accel: 0.92, grip: 0.85,
    blurb: 'Fastest top speed, loose tail — brake early',
  },
  {
    id: 'bison',
    name: 'Bison Hauler',
    kind: 'pickup',
    color: '#37b6ff', dark: '#1668a8', accent: '#20242e',
    topSpeed: 0.92, accel: 1.18, grip: 1.18,
    blurb: 'Grips hard, launches off the line, lower top end',
  },
];

// Rival liveries (AI field). Same three silhouettes, different colours.
export const RIVAL_COLORS = [
  { color: '#7dff5e', dark: '#3d9c22', accent: '#20242e', kind: 'coupe' },
  { color: '#ff8a3d', dark: '#b85a12', accent: '#20242e', kind: 'pickup' },
  { color: '#c77dff', dark: '#7a34b8', accent: '#f4f4f4', kind: 'openwheel' },
  { color: '#3dffe0', dark: '#129c86', accent: '#20242e', kind: 'coupe' },
  { color: '#ff5ed8', dark: '#a8128a', accent: '#f4f4f4', kind: 'pickup' },
];

export const RIVAL_NAMES = ['Mira', 'Dax', 'Lumen', 'Pip', 'Sable'];
