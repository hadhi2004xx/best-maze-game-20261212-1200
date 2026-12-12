// World state and rules: five vaults, key before exit, shards, sentries,
// a clock priced from the BFS-optimal route, and live route efficiency.
import { generateMaze, canMove, cellIndex, deadEndCells, DIRS } from './maze.js';
import { bfsPath, bfsDistances, farthestCell, cellsInBand, routeEfficiency, gradeFor } from './solver.js';
import { makeRng, shuffle } from './random.js';

export const LEVELS = [
  { name: 'VAULT 01 · INTAKE', cols: 15, rows: 11, braid: 0.55, sentries: 1, shards: 5, pace: 0.85 },
  { name: 'VAULT 02 · CONDUIT', cols: 19, rows: 13, braid: 0.5, sentries: 2, shards: 7, pace: 0.78 },
  { name: 'VAULT 03 · CISTERN', cols: 23, rows: 15, braid: 0.46, sentries: 2, shards: 9, pace: 0.72 },
  { name: 'VAULT 04 · THE DEEP', cols: 27, rows: 17, braid: 0.42, sentries: 3, shards: 11, pace: 0.66 },
  { name: 'VAULT 05 · EXIT VECTOR', cols: 31, rows: 19, braid: 0.38, sentries: 4, shards: 13, pace: 0.6 },
];

export const STEP_SECONDS = 0.14;

export function createRun(seed, levelIndex, carry) {
  const level = LEVELS[levelIndex];
  const maze = generateMaze(level.cols, level.rows, seed + levelIndex * 7919, level.braid);
  const rng = makeRng(seed * 31 + levelIndex * 104729);
  const start = { x: 0, y: level.rows - 1 };
  const banned = new Set([cellIndex(maze, start.x, start.y)]);
  const exitPick = farthestCell(maze, start, banned);
  const exit = exitPick.cell;
  banned.add(cellIndex(maze, exit.x, exit.y));
  // Key hides at 40-80% of the exit distance. Among sampled candidates pick
  // one whose total optimal route (start->key->exit) is a real detour over
  // the direct route, but not a marathon: the smallest detour that still
  // forces a decision, so efficiency grading stays honest.
  const keyBand = cellsInBand(maze, start, Math.floor(exitPick.distance * 0.4),
    Math.floor(exitPick.distance * 0.8), banned);
  const fromStart = bfsDistances(maze, start).dist;
  const fromExit = bfsDistances(maze, exit).dist;
  let key = { x: 1, y: 1 };
  let bestTotal = Infinity;
  const sampled = shuffle(rng, [...keyBand]).slice(0, 60);
  for (const cand of sampled) {
    const idx = cellIndex(maze, cand.x, cand.y);
    const total = fromStart[idx] + fromExit[idx];
    if (total >= exitPick.distance + 6 && total < bestTotal) {
      bestTotal = total;
      key = cand;
    }
  }
  if (bestTotal === Infinity && sampled.length) key = sampled[0];
  banned.add(cellIndex(maze, key.x, key.y));
  const toKey = bfsPath(maze, start, key);
  const keyToExit = bfsPath(maze, key, exit);
  const optimal = (toKey.length - 1) + (keyToExit.length - 1);
  // Shards favour dead ends: the detour is the decision.
  const dead = shuffle(rng, deadEndCells(maze).filter((c) => !banned.has(cellIndex(maze, c.x, c.y))));
  const shards = [];
  for (const cell of dead) {
    if (shards.length >= level.shards) break;
    shards.push({ x: cell.x, y: cell.y, taken: false });
    banned.add(cellIndex(maze, cell.x, cell.y));
  }
  const sentries = placeSentries(maze, rng, level.sentries, start, banned);
  // Clock priced from the optimal route: pace seconds per optimal step,
  // plus a flat margin so one wrong turn hurts but never instantly kills.
  const clock = Math.round(optimal * level.pace) + 20;
  const run = {
    seed, levelIndex, level, maze, start, exit, key, shards, sentries,
    optimal, clockTotal: clock, clockLeft: clock,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, fx: start.x, fy: start.y, t: 1, facing: 1 },
    queue: [],
    moves: 0, backtracks: 0, visited: new Map(), explored: new Set(),
    hasKey: false, shardsGot: 0, hearts: carry?.hearts ?? 3,
    score: carry?.score ?? 0, ghostCharges: carry?.ghostCharges ?? 3,
    ghostOn: false, ghostPath: null, ghostTimer: 0,
    phase: 'ready', message: '', messageTimer: 0, elapsed: 0,
    catches: 0, bumpTimer: 0, trail: [{ x: start.x, y: start.y }],
    results: carry?.results ?? [],
  };
  markExplored(run);
  run.visited.set(cellIndex(maze, start.x, start.y), 1);
  return run;
}

function placeSentries(maze, rng, count, start, banned) {
  const far = cellsInBand(maze, start, 12, 9999, banned);
  shuffle(rng, far);
  const sentries = [];
  for (const cell of far) {
    if (sentries.length >= count) break;
    if (sentries.some((s) => Math.abs(s.home.x - cell.x) + Math.abs(s.home.y - cell.y) < 7)) continue;
    // Local patrol loop (8-15 steps out and back): a sentry guards a
    // neighbourhood the player can read and time, not the whole vault.
    const anchors = cellsInBand(maze, cell, 8, 15, banned);
    const anchor = anchors.length ? anchors[Math.floor(rng() * anchors.length)] : cell;
    const route = bfsPath(maze, cell, anchor);
    sentries.push({
      home: { x: cell.x, y: cell.y }, route, step: 0, dir: 1, t: rng(),
      x: cell.x, y: cell.y, px: cell.x, py: cell.y, speed: 1.02 + rng() * 0.34,
    });
  }
  return sentries;
}

export function markExplored(run) {
  const { maze, player } = run;
  const radius = 3.6;
  for (let y = Math.max(0, player.y - 4); y <= Math.min(maze.rows - 1, player.y + 4); y++) {
    for (let x = Math.max(0, player.x - 4); x <= Math.min(maze.cols - 1, player.x + 4); x++) {
      const dx = x - player.x;
      const dy = y - player.y;
      if (dx * dx + dy * dy <= radius * radius) run.explored.add(cellIndex(maze, x, y));
    }
  }
}

export function exploredRatio(run) {
  return run.explored.size / (run.maze.cols * run.maze.rows);
}

export function liveEfficiency(run) {
  // Judge progress honestly: optimal route via key (or straight to exit once
  // keyed) compared with moves spent plus optimal distance still to walk.
  const target = run.hasKey ? run.exit : run.key;
  const remaining = bfsDistances(run.maze, run.player).dist[cellIndex(run.maze, target.x, target.y)];
  const tail = run.hasKey ? 0 : bfsDistances(run.maze, run.key).dist[cellIndex(run.maze, run.exit.x, run.exit.y)];
  const projected = run.moves + Math.max(0, remaining) + tail;
  return routeEfficiency(run.optimal, projected);
}

export function queueMove(run, dirIndex) {
  if (run.phase !== 'play' && run.phase !== 'ready') return;
  if (run.queue.length < 3) run.queue.push(dirIndex);
}

export function toggleGhost(run) {
  if (run.ghostOn) {
    run.ghostOn = false;
    run.ghostPath = null;
    return 'ghost off';
  }
  if (run.ghostCharges <= 0) return 'no ghost charges left';
  run.ghostCharges--;
  run.ghostOn = true;
  run.ghostTimer = 6;
  refreshGhost(run);
  return 'ghost route shown · 6s';
}

export function refreshGhost(run) {
  if (!run.ghostOn) return;
  const target = run.hasKey ? run.exit : run.key;
  const first = bfsPath(run.maze, run.player, target) || [];
  const second = run.hasKey ? [] : (bfsPath(run.maze, run.key, run.exit) || []).slice(1);
  run.ghostPath = first.concat(second);
}

function say(run, text) {
  run.message = text;
  run.messageTimer = 2.6;
}

function finishLevel(run) {
  const eff = routeEfficiency(run.optimal, run.moves);
  const timeRatio = Math.max(0, run.clockLeft / run.clockTotal);
  const shardRatio = run.level.shards ? run.shardsGot / run.level.shards : 1;
  const grade = gradeFor(eff, timeRatio, shardRatio);
  const bonus = Math.round(run.clockLeft) * 10 + run.shardsGot * 150 + eff * 5;
  run.score += bonus;
  run.results.push({
    level: run.levelIndex, moves: run.moves, optimal: run.optimal,
    efficiency: eff, timeLeft: Math.round(run.clockLeft), shards: run.shardsGot,
    grade, bonus,
  });
  run.phase = run.levelIndex >= LEVELS.length - 1 ? 'campaign' : 'cleared';
  run.lastGrade = grade;
  run.lastBonus = bonus;
}

function caught(run) {
  run.catches++;
  run.hearts--;
  run.clockLeft = Math.max(0, run.clockLeft - 10);
  run.queue.length = 0;
  if (run.hearts <= 0) {
    run.phase = 'failed';
    run.failReason = 'sentries took the last heart';
    return;
  }
  run.player.x = run.start.x;
  run.player.y = run.start.y;
  run.player.px = run.start.x;
  run.player.py = run.start.y;
  run.player.t = 1;
  run.graceUntil = run.elapsed + 2.5;
  say(run, 'CAUGHT · back to intake, -10s, heart lost');
  markExplored(run);
  refreshGhost(run);
}

export function updateRun(run, dt) {
  if (run.messageTimer > 0) run.messageTimer -= dt;
  if (run.bumpTimer > 0) run.bumpTimer -= dt;
  if (run.phase === 'ready' && run.queue.length > 0) run.phase = 'play';
  if (run.phase !== 'play') return;
  run.elapsed += dt;
  run.clockLeft -= dt;
  if (run.clockLeft <= 0) {
    run.clockLeft = 0;
    run.phase = 'failed';
    run.failReason = 'the vault clock ran out';
    return;
  }
  if (run.ghostOn) {
    run.ghostTimer -= dt;
    if (run.ghostTimer <= 0) {
      run.ghostOn = false;
      run.ghostPath = null;
      say(run, 'ghost route faded');
    }
  }
  stepPlayer(run, dt);
  stepSentries(run, dt);
  checkSentryTouch(run);
}

function stepPlayer(run, dt) {
  const p = run.player;
  if (p.t < 1) {
    p.t = Math.min(1, p.t + dt / STEP_SECONDS);
    const e = 1 - Math.pow(1 - p.t, 2);
    p.px = p.fx + (p.x - p.fx) * e;
    p.py = p.fy + (p.y - p.fy) * e;
    return;
  }
  p.px = p.x;
  p.py = p.y;
  if (run.queue.length === 0) return;
  const dir = DIRS[run.queue.shift()];
  p.facing = dir.dx !== 0 ? dir.dx : p.facing;
  if (!canMove(run.maze, p.x, p.y, dir)) {
    run.bumpTimer = 0.16;
    run.bumpDir = dir;
    return;
  }
  p.fx = p.x;
  p.fy = p.y;
  p.x += dir.dx;
  p.y += dir.dy;
  p.t = 0;
  run.moves++;
  const idx = cellIndex(run.maze, p.x, p.y);
  const seen = run.visited.get(idx) || 0;
  if (seen > 0) run.backtracks++;
  run.visited.set(idx, seen + 1);
  run.trail.push({ x: p.x, y: p.y });
  if (run.trail.length > 400) run.trail.shift();
  markExplored(run);
  refreshGhost(run);
  collectAt(run);
}

function collectAt(run) {
  const p = run.player;
  if (!run.hasKey && p.x === run.key.x && p.y === run.key.y) {
    run.hasKey = true;
    run.score += 300;
    say(run, 'KEY SECURED · exit is open, follow the beacon');
    refreshGhost(run);
  }
  for (const shard of run.shards) {
    if (!shard.taken && shard.x === p.x && shard.y === p.y) {
      shard.taken = true;
      run.shardsGot++;
      run.score += 150;
      run.clockLeft += 3;
      say(run, `SHARD ${run.shardsGot}/${run.level.shards} · +3s on the clock`);
    }
  }
  if (p.x === run.exit.x && p.y === run.exit.y) {
    if (run.hasKey) finishLevel(run);
    else say(run, 'EXIT LOCKED · the amber key opens this door');
  }
}

function stepSentries(run, dt) {
  for (const s of run.sentries) {
    if (!s.route || s.route.length < 2) continue;
    s.t += dt * s.speed;
    while (s.t >= 1) {
      s.t -= 1;
      s.step += s.dir;
      if (s.step >= s.route.length - 1) { s.step = s.route.length - 1; s.dir = -1; }
      if (s.step <= 0) { s.step = 0; s.dir = 1; }
    }
    const a = s.route[s.step];
    const b = s.route[Math.min(s.route.length - 1, Math.max(0, s.step + s.dir))];
    s.px = a.x + (b.x - a.x) * s.t;
    s.py = a.y + (b.y - a.y) * s.t;
    s.x = Math.round(s.px);
    s.y = Math.round(s.py);
  }
}

function checkSentryTouch(run) {
  if (run.elapsed < 2 || (run.graceUntil && run.elapsed < run.graceUntil)) return;
  const p = run.player;
  for (const s of run.sentries) {
    const dx = s.px - p.px;
    const dy = s.py - p.py;
    if (dx * dx + dy * dy < 0.15) {
      caught(run);
      return;
    }
  }
}

export function nextRun(run) {
  return createRun(run.seed, run.levelIndex + 1, {
    hearts: Math.min(3, run.hearts + 1),
    score: run.score,
    ghostCharges: run.ghostCharges + 1,
    results: run.results,
  });
}

export function retryRun(run) {
  return createRun(run.seed, run.levelIndex, {
    hearts: 3, score: run.score, ghostCharges: Math.max(1, run.ghostCharges),
    results: run.results,
  });
}
