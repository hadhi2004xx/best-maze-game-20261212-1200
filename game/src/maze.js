// Maze generation: recursive backtracker on a cell grid, then braiding
// (removing some dead-end walls) so routes loop and wrong turns can recover.
import { makeRng, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, name: 'north', wall: 1, opposite: 4 },
  { dx: 1, dy: 0, name: 'east', wall: 2, opposite: 8 },
  { dx: 0, dy: 1, name: 'south', wall: 4, opposite: 1 },
  { dx: -1, dy: 0, name: 'west', wall: 8, opposite: 2 },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function canMove(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!inBounds(maze, nx, ny)) return false;
  return (maze.walls[cellIndex(maze, x, y)] & dir.wall) === 0;
}

export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    if (canMove(maze, x, y, dir)) out.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return out;
}

export function generateMaze(cols, rows, seed, braidRatio) {
  const rng = makeRng(seed);
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[ny * cols + nx]) options.push({ dir, nx, ny });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, nx, ny } = options[Math.floor(rng() * options.length)];
    walls[cur.y * cols + cur.x] &= ~dir.wall;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  const maze = { cols, rows, walls, seed };
  braidMaze(maze, rng, braidRatio);
  return maze;
}

// Knock through a wall at a share of dead ends: creates loops, so a sentry
// dodge or a shortcut exists but the optimal route stays a real decision.
function braidMaze(maze, rng, ratio) {
  const deadEnds = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const w = maze.walls[cellIndex(maze, x, y)];
      const open = DIRS.filter((d) => (w & d.wall) === 0).length;
      if (open === 1) deadEnds.push({ x, y });
    }
  }
  shuffle(rng, deadEnds);
  const target = Math.floor(deadEnds.length * ratio);
  let done = 0;
  for (const cell of deadEnds) {
    if (done >= target) break;
    const closed = DIRS.filter((d) => {
      const nx = cell.x + d.dx;
      const ny = cell.y + d.dy;
      return inBounds(maze, nx, ny) && (maze.walls[cellIndex(maze, cell.x, cell.y)] & d.wall) !== 0;
    });
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    maze.walls[cellIndex(maze, cell.x, cell.y)] &= ~dir.wall;
    maze.walls[cellIndex(maze, cell.x + dir.dx, cell.y + dir.dy)] &= ~dir.opposite;
    done++;
  }
  maze.deadEndsLeft = deadEnds.length - done;
  return maze;
}

export function deadEndCells(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const open = openNeighbours(maze, x, y).length;
      if (open === 1) out.push({ x, y });
    }
  }
  return out;
}
