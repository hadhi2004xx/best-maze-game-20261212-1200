// Keyboard and mouse input: held keys repeat steps, clicks step toward a
// cell or press a HUD button. Input only queues intents; world.js rules.
import { BUTTONS, cellAtPixel } from './render.js';

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function attachInput(canvas, handlers) {
  const held = new Set();
  let repeatTimer = 0;
  window.addEventListener('keydown', (event) => {
    if (event.code in KEY_DIRS) {
      event.preventDefault();
      if (!held.has(event.code)) {
        held.add(event.code);
        handlers.onMove(KEY_DIRS[event.code]);
        repeatTimer = 0;
      }
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyG') handlers.onGhost();
    else if (event.code === 'KeyR') handlers.onRestart();
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause();
    else if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      handlers.onAdvance();
    } else if (event.code.startsWith('Digit')) {
      const n = Number(event.code.slice(5));
      if (n >= 1 && n <= 5) handlers.onLevel(n - 1);
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    const hit = BUTTONS.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    handlers.onHover(hit ? hit.id : null);
    canvas.style.cursor = hit ? 'pointer' : 'crosshair';
  });

  canvas.addEventListener('click', (event) => {
    const p = toCanvas(event);
    const hit = BUTTONS.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (hit) {
      if (hit.id === 'ghost') handlers.onGhost();
      else if (hit.id === 'restart') handlers.onRestart();
      else handlers.onAdvance();
      return;
    }
    const cell = cellAtPixel(handlers.getRun(), p.x, p.y);
    if (cell) handlers.onCellClick(cell);
  });

  return {
    // Held-key auto-repeat, called once per frame with elapsed seconds.
    poll(dt) {
      if (held.size === 0) return;
      repeatTimer += dt;
      if (repeatTimer >= 0.145) {
        repeatTimer = 0;
        const last = [...held].pop();
        handlers.onMove(KEY_DIRS[last]);
      }
    },
  };
}
