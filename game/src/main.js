// Exit Vector entry point: fixed-timestep loop, state wiring, shot presets.
import { createRun, updateRun, queueMove, toggleGhost, nextRun, retryRun, LEVELS } from './world.js';
import { drawGame, VIEW } from './render.js';
import { attachInput } from './input.js';
import { shotRun } from './shots.js';
import { bfsPath } from './solver.js';
import { DIRS } from './maze.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7) >>> 0;

let run = shot ? shotRun(shot, seed) : createRun(seed || 7, 0);
let paused = false;
let hoverId = null;
let lastPhase = run.phase;
let lastMoves = run.moves;
let lastBump = 0;
let lastCatches = run.catches;
let lastShards = run.shardsGot;
let lastKey = run.hasKey;

function freshCampaign() {
  const nextSeed = (run.seed * 1103515245 + 12345) >>> 0;
  run = createRun(nextSeed % 100000, 0);
  paused = false;
}

function advance() {
  sfx.unlock();
  if (run.phase === 'cleared') run = nextRun(run);
  else if (run.phase === 'failed') run = retryRun(run);
  else if (run.phase === 'campaign') freshCampaign();
  paused = false;
}

const input = attachInput(canvas, {
  getRun: () => run,
  onHover: (id) => { hoverId = id; },
  onMove: (dir) => { sfx.unlock(); if (!paused) queueMove(run, dir); },
  onGhost: () => { sfx.unlock(); toggleGhost(run); sfx.ghost(); },
  onRestart: () => { run = retryRun(run); paused = false; },
  onPause: () => { if (run.phase === 'play') paused = !paused; },
  onAdvance: advance,
  onLevel: (index) => {
    if (index < LEVELS.length) {
      run = createRun(run.seed, index, { score: run.score, results: run.results });
      paused = false;
    }
  },
  onCellClick: (cell) => {
    sfx.unlock();
    if (paused || (run.phase !== 'play' && run.phase !== 'ready')) return;
    const path = bfsPath(run.maze, run.player, cell);
    if (!path || path.length < 2) return;
    // Clicking steps along the route, capped so a click never plays for you.
    for (let i = 1; i < Math.min(path.length, 4); i++) {
      const dir = DIRS.findIndex((d) => path[i - 1].x + d.dx === path[i].x && path[i - 1].y + d.dy === path[i].y);
      if (dir >= 0) queueMove(run, dir);
    }
  },
});

function soundEvents() {
  if (run.moves !== lastMoves) { lastMoves = run.moves; sfx.step(); }
  if (run.bumpTimer > 0 && lastBump <= 0) sfx.bump();
  lastBump = run.bumpTimer;
  if (run.shardsGot !== lastShards) { lastShards = run.shardsGot; sfx.shard(); }
  if (run.hasKey !== lastKey) { lastKey = run.hasKey; sfx.key(); }
  if (run.catches !== lastCatches) { lastCatches = run.catches; sfx.caught(); }
  if (run.phase !== lastPhase) {
    if (run.phase === 'cleared' || run.phase === 'campaign') sfx.cleared();
    if (run.phase === 'failed') sfx.failed();
    lastPhase = run.phase;
  }
}

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

function frame(nowMs) {
  const dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  if (!shot) {
    input.poll(dt);
    if (!paused) {
      accumulator += dt;
      while (accumulator >= STEP) {
        updateRun(run, STEP);
        accumulator -= STEP;
      }
      soundEvents();
    }
  }
  drawGame(ctx, run, shot ? 2.35 : nowMs / 1000, hoverId, paused);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook: lets the maker's headless playtest read real state.
window.__exitVector = {
  get run() { return run; },
  advance,
  queueMove: (dir) => queueMove(run, dir),
};
