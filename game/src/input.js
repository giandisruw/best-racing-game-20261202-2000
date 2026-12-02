// Input: keyboard + mouse, mapped to one small state object the race
// loop reads every frame. Also the menu click targets (track / car cards
// and the START button) so the game plays with mouse alone.

import { VIEW_W } from './config.js';

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.onAction = onAction; // (action: string) => void for menu keys
    this.mouse = { x: 0, y: 0, clicked: false };
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.onAction(keyAction(e.key));
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      this.mouse.clicked = true;
      this.onAction(clickAction(this.mouse.x, this.mouse.y));
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // Driving input for the race loop.
  driving() {
    return {
      throttle: this.down('w', 'arrowup') ? 1 : 0,
      brake: this.down('s', 'arrowdown'),
      steer: (this.down('a', 'arrowleft') ? -1 : 0) + (this.down('d', 'arrowright') ? 1 : 0),
      handbrake: this.down(' '),
    };
  }

  consumeClick() {
    const c = this.mouse.clicked;
    this.mouse.clicked = false;
    return c;
  }
}

// Menu keys -> action names. Returns null for keys the game ignores here.
function keyAction(key) {
  const k = key.toLowerCase();
  if (k === 'enter') return 'start';
  if (k === 'r') return 'restart';
  if (k === 'p') return 'pause';
  if (k === 'm') return 'mute';
  if (k === 't') return 'next-track';
  if (k === '1') return 'track:0';
  if (k === '2') return 'track:1';
  if (k === '3') return 'track:2';
  if (k === 'q') return 'car:0';
  if (k === 'w') return 'car:1';
  if (k === 'e') return 'car:2';
  return null;
}

// Menu click zones mirror the renderer's menu layout exactly.
function clickAction(x, y) {
  const cw = 300;
  const gap = 26;
  const total = cw * 3 + gap * 2;
  const x0 = (VIEW_W - total) / 2;
  if (y >= 196 && y <= 386) {
    for (let i = 0; i < 3; i++) {
      if (x >= x0 + i * (cw + gap) && x <= x0 + i * (cw + gap) + cw) return `track:${i}`;
    }
  }
  if (y >= 450 && y <= 600) {
    for (let i = 0; i < 3; i++) {
      if (x >= x0 + i * (cw + gap) && x <= x0 + i * (cw + gap) + cw) return `car:${i}`;
    }
  }
  if (y >= 640 && y <= 700 && x >= VIEW_W / 2 - 260 && x <= VIEW_W / 2 + 260) return 'start';
  return null;
}
