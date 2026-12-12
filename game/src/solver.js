// Breadth-first solver: the quantitative spine of Exit Vector. It places the
// key and exit at honest distances, sets the clock from the optimal route,
// drives sentry patrols, and grades the player's route efficiency live.
import { openNeighbours, cellIndex } from './maze.js';

export function bfsDistances(maze, from) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist[cellIndex(maze, cur.x, cur.y)];
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (dist[idx] !== -1) continue;
      dist[idx] = d + 1;
      prev[idx] = cellIndex(maze, cur.x, cur.y);
      queue.push(next);
    }
  }
  return { dist, prev };
}

export function bfsPath(maze, from, to) {
  const { dist, prev } = bfsDistances(maze, from);
  const target = cellIndex(maze, to.x, to.y);
  if (dist[target] < 0) return null;
  const path = [];
  let cur = target;
  while (cur !== -1) {
    path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
    cur = prev[cur];
  }
  path.reverse();
  return path;
}

export function farthestCell(maze, from, banned) {
  const { dist } = bfsDistances(maze, from);
  let best = from;
  let bestDist = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestDist && !(banned && banned.has(cellIndex(maze, x, y)))) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return { cell: best, distance: bestDist };
}

// Cells whose BFS distance from `from` sits inside a band: honest hiding
// spots for the key and shards, neither next door nor on the exit itself.
export function cellsInBand(maze, from, lo, hi, banned) {
  const { dist } = bfsDistances(maze, from);
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const idx = cellIndex(maze, x, y);
      const d = dist[idx];
      if (d >= lo && d <= hi && !(banned && banned.has(idx))) out.push({ x, y, d });
    }
  }
  return out;
}

// Route efficiency: optimal steps over steps actually taken, as a percent.
// Capped at 100; a player still en route is judged against progress made.
export function routeEfficiency(optimalSteps, playerSteps) {
  if (playerSteps <= 0) return 100;
  return Math.min(100, Math.round((optimalSteps / playerSteps) * 100));
}

export function gradeFor(efficiency, timeLeftRatio, shardRatio) {
  const score = efficiency * 0.6 + timeLeftRatio * 100 * 0.25 + shardRatio * 100 * 0.15;
  if (score >= 88) return 'S';
  if (score >= 74) return 'A';
  if (score >= 58) return 'B';
  if (score >= 40) return 'C';
  return 'D';
}
