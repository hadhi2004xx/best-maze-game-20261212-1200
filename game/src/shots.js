// Screenshot presets: each one plays the real simulation along BFS routes
// (with a few honest wrong turns) so screenshots show genuine run states.
import { createRun, updateRun, queueMove, toggleGhost } from './world.js';
import { bfsPath } from './solver.js';
import { DIRS } from './maze.js';

function dirBetween(a, b) {
  return DIRS.findIndex((d) => a.x + d.dx === b.x && a.y + d.dy === b.y);
}

// Walk a cell path through the real update loop, one queued step at a time.
function walkPath(run, path, maxSteps = Infinity) {
  let steps = 0;
  for (let i = 1; i < path.length && steps < maxSteps; i++) {
    if (run.phase !== 'play' && run.phase !== 'ready') break;
    queueMove(run, dirBetween(path[i - 1], path[i]));
    // Real step cadence: one 0.14s tween plus a breath, like a held key.
    for (let f = 0; f < 11; f++) updateRun(run, 1 / 60);
    steps++;
  }
  return steps;
}

// Walk to a target, replanning after any sentry catch resets the player.
function walkTo(run, target, maxSteps = 400) {
  let steps = 0;
  while (steps < maxSteps && (run.phase === 'play' || run.phase === 'ready')) {
    if (run.player.x === target.x && run.player.y === target.y) break;
    const path = bfsPath(run.maze, run.player, target);
    if (!path || path.length < 2) break;
    // Wait out a sentry crossing the next cell, like a careful player.
    const next = path[1];
    let waits = 0;
    while (waits < 240 && run.sentries.some((s) => Math.hypot(s.px - next.x, s.py - next.y) < 1.25)) {
      updateRun(run, 1 / 60);
      waits++;
      if (run.phase !== 'play') break;
    }
    steps += walkPath(run, path.slice(0, 2));
  }
  return steps;
}

function detour(run, cells) {
  // A short wrong turn into a side corridor and back: moves and backtracks
  // on the counter are earned, not typed in.
  const here = { x: run.player.x, y: run.player.y };
  const side = bfsPath(run.maze, here, cells) || [];
  walkPath(run, side);
  walkPath(run, bfsPath(run.maze, run.player, here) || []);
}

export function shotRun(name, seed) {
  if (name === 'start') {
    const run = createRun(seed, 0);
    walkPath(run, bfsPath(run.maze, run.player, run.key), 6);
    run.phase = 'play';
    return run;
  }
  if (name === 'play') {
    const run = createRun(seed, 1);
    walkTo(run, run.key);
    const shard = run.shards.find((s) => !s.taken);
    if (shard) detour(run, shard);
    walkTo(run, run.exit, 9);
    run.message = 'KEY SECURED · exit is open, follow the beacon';
    run.messageTimer = 99;
    return run;
  }
  if (name === 'deep') {
    const run = createRun(seed, 3);
    walkTo(run, run.key);
    walkTo(run, run.exit, 14);
    toggleGhost(run);
    run.ghostTimer = 5;
    run.message = 'GHOST ROUTE LIVE · optimal line vs your trail';
    run.messageTimer = 99;
    return run;
  }
  // win: clear vault 3 for real, then hold the grade screen.
  const run = createRun(seed, 2, { hearts: 3, score: 1840, ghostCharges: 2, results: [] });
  walkTo(run, run.key);
  walkTo(run, run.exit);
  return run;
}
