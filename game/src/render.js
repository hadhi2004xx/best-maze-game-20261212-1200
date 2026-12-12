// Canvas renderer: obsidian precision HUD, fogged maze, filling minimap,
// beacon exit, ghost route. Everything drawn from live run state.
import { cellIndex } from './maze.js';
import { liveEfficiency, exploredRatio, LEVELS } from './world.js';

export const VIEW = { w: 1280, h: 720 };
const INK = '#F4F6F5';
const DIM = '#9AA7A1';
const FAINT = '#5C6B64';
const ACCENT = '#10B981';
const AMBER = '#F5B544';
const DANGER = '#FF4F00';
const PANEL = '#10141A';
const LINE = 'rgba(255,255,255,0.09)';

export const BUTTONS = [
  { id: 'ghost', x: 972, y: 596, w: 132, h: 40, label: 'GHOST [G]' },
  { id: 'restart', x: 1116, y: 596, w: 132, h: 40, label: 'RESTART [R]' },
  { id: 'next', x: 972, y: 648, w: 276, h: 44, label: 'NEXT VAULT [ENTER]' },
];

// Clock reads mm:ss, tabular by font choice in the page shell.
function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 600, spacing = 0) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function mazeGeometry(run) {
  const area = { x: 36, y: 118, w: 896, h: 556 };
  const cell = Math.floor(Math.min(area.w / run.maze.cols, area.h / run.maze.rows));
  const w = cell * run.maze.cols;
  const h = cell * run.maze.rows;
  return { cell, x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
}

export function cellAtPixel(run, px, py) {
  const g = mazeGeometry(run);
  const x = Math.floor((px - g.x) / g.cell);
  const y = Math.floor((py - g.y) / g.cell);
  if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) return null;
  return { x, y };
}

function drawMaze(ctx, run, now) {
  const g = mazeGeometry(run);
  const { maze } = run;
  ctx.fillStyle = '#0B0E12';
  ctx.fillRect(g.x - 14, g.y - 14, g.w + 28, g.h + 28);
  ctx.strokeStyle = LINE;
  ctx.strokeRect(g.x - 14.5, g.y - 14.5, g.w + 28, g.h + 28);
  // Floor: explored cells lit, unexplored barely there (fog of war).
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const seen = run.explored.has(cellIndex(maze, x, y));
      const near = Math.abs(x - run.player.x) + Math.abs(y - run.player.y) <= 4;
      ctx.fillStyle = seen ? (near ? '#182420' : '#131B18') : '#0D1116';
      ctx.fillRect(g.x + x * g.cell, g.y + y * g.cell, g.cell, g.cell);
    }
  }
  drawTrail(ctx, run, g);
  if (run.ghostOn && run.ghostPath) drawGhost(ctx, run, g, now);
  drawPickups(ctx, run, g, now);
  drawWalls(ctx, run, g);
  drawExit(ctx, run, g, now);
  for (const s of run.sentries) drawSentry(ctx, s, g, now);
  drawPlayer(ctx, run, g, now);
  return g;
}

function drawTrail(ctx, run, g) {
  ctx.strokeStyle = 'rgba(16,185,129,0.28)';
  ctx.lineWidth = Math.max(2, g.cell * 0.14);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  run.trail.forEach((c, i) => {
    const px = g.x + (c.x + 0.5) * g.cell;
    const py = g.y + (c.y + 0.5) * g.cell;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
}

function drawGhost(ctx, run, g, now) {
  ctx.save();
  ctx.strokeStyle = 'rgba(245,181,68,0.9)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 7]);
  ctx.lineDashOffset = -now * 26;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  run.ghostPath.forEach((c, i) => {
    const px = g.x + (c.x + 0.5) * g.cell;
    const py = g.y + (c.y + 0.5) * g.cell;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawWalls(ctx, run, g) {
  const { maze } = run;
  ctx.lineCap = 'square';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const seen = run.explored.has(cellIndex(maze, x, y));
      const w = maze.walls[cellIndex(maze, x, y)];
      const x0 = g.x + x * g.cell;
      const y0 = g.y + y * g.cell;
      const x1 = x0 + g.cell;
      const y1 = y0 + g.cell;
      ctx.strokeStyle = seen ? '#D8E2DC' : 'rgba(150,168,158,0.20)';
      ctx.lineWidth = seen ? Math.max(2.4, g.cell * 0.11) : 1.6;
      ctx.beginPath();
      if (w & 1) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
      if (w & 2) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
      if (w & 4) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
      if (w & 8) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
      ctx.stroke();
    }
  }
}

function diamond(ctx, cx, cy, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

function drawPickups(ctx, run, g, now) {
  for (const shard of run.shards) {
    if (shard.taken) continue;
    const seen = run.explored.has(cellIndex(run.maze, shard.x, shard.y));
    const cx = g.x + (shard.x + 0.5) * g.cell;
    const cy = g.y + (shard.y + 0.5) * g.cell + Math.sin(now * 3 + shard.x) * 1.6;
    diamond(ctx, cx, cy, g.cell * 0.2, seen ? '#7FE7C4' : 'rgba(127,231,196,0.25)');
  }
  if (!run.hasKey) {
    const cx = g.x + (run.key.x + 0.5) * g.cell;
    const cy = g.y + (run.key.y + 0.5) * g.cell;
    const pulse = 1 + Math.sin(now * 4) * 0.12;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx - g.cell * 0.12, cy, g.cell * 0.17 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + g.cell * 0.02, cy);
    ctx.lineTo(cx + g.cell * 0.3, cy);
    ctx.moveTo(cx + g.cell * 0.3, cy);
    ctx.lineTo(cx + g.cell * 0.3, cy + g.cell * 0.16);
    ctx.moveTo(cx + g.cell * 0.18, cy);
    ctx.lineTo(cx + g.cell * 0.18, cy + g.cell * 0.13);
    ctx.stroke();
    const labelY = run.key.y === 0 ? cy + g.cell * 0.72 : cy - g.cell * 0.42;
    text(ctx, 'KEY', cx, labelY, Math.max(10, g.cell * 0.34), AMBER, 'center', 800, 1);
  }
}

function drawExit(ctx, run, g, now) {
  const cx = g.x + (run.exit.x + 0.5) * g.cell;
  const cy = g.y + (run.exit.y + 0.5) * g.cell;
  const open = run.hasKey;
  const pulse = 0.5 + 0.5 * Math.sin(now * 3.2);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, g.cell * (1.7 + pulse * 0.5));
  glow.addColorStop(0, open ? 'rgba(16,185,129,0.55)' : 'rgba(245,181,68,0.35)');
  glow.addColorStop(1, 'rgba(16,185,129,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - g.cell * 2.4, cy - g.cell * 2.4, g.cell * 4.8, g.cell * 4.8);
  ctx.fillStyle = open ? ACCENT : '#3A2E14';
  const dw = g.cell * 0.62;
  const dh = g.cell * 0.8;
  ctx.fillRect(cx - dw / 2, cy - dh / 2, dw, dh);
  ctx.strokeStyle = open ? '#B9F5DE' : AMBER;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(cx - dw / 2, cy - dh / 2, dw, dh);
  ctx.fillStyle = open ? '#06231A' : AMBER;
  ctx.beginPath();
  ctx.arc(cx + dw * 0.26, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  const exitLabelY = run.exit.y === 0 ? cy + dh / 2 + Math.max(14, g.cell * 0.5) : cy - dh / 2 - 8;
  text(ctx, open ? 'EXIT OPEN' : 'EXIT · LOCKED', cx, exitLabelY,
    Math.max(11, g.cell * 0.38), open ? '#7FE7C4' : AMBER, 'center', 800, 1);
  // Beacon column so the way out is findable across the fog.
  ctx.fillStyle = open ? 'rgba(16,185,129,0.13)' : 'rgba(245,181,68,0.08)';
  ctx.fillRect(cx - 3, g.y - 12, 6, cy - g.y + 12);
}

function drawSentry(ctx, s, g, now) {
  const cx = g.x + (s.px + 0.5) * g.cell;
  const cy = g.y + (s.py + 0.5) * g.cell;
  const r = g.cell * 0.3;
  ctx.fillStyle = 'rgba(255,79,0,0.18)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * (1.7 + Math.sin(now * 5 + s.home.x) * 0.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = DANGER;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.75);
  ctx.lineTo(cx - r * 0.85, cy + r * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFF3EC';
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.12, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, run, g, now) {
  const p = run.player;
  let ox = 0;
  let oy = 0;
  if (run.bumpTimer > 0 && run.bumpDir) {
    const k = Math.sin((run.bumpTimer / 0.16) * Math.PI) * g.cell * 0.12;
    ox = run.bumpDir.dx * k;
    oy = run.bumpDir.dy * k;
  }
  const cx = g.x + (p.px + 0.5) * g.cell + ox;
  const cy = g.y + (p.py + 0.5) * g.cell + oy;
  const r = g.cell * 0.32;
  ctx.fillStyle = 'rgba(16,185,129,0.22)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0A2E22';
  ctx.beginPath();
  ctx.arc(cx + p.facing * r * 0.34, cy - r * 0.1, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, now * 1.4, now * 1.4 + Math.PI * 1.35);
  ctx.stroke();
}

function drawMinimap(ctx, run) {
  const box = { x: 972, y: 118, w: 276, h: 196 };
  ctx.fillStyle = PANEL;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = LINE;
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  text(ctx, 'MAP · FILLS AS YOU GO', box.x + 14, box.y + 24, 11, DIM, 'left', 700, 1.6);
  text(ctx, `${Math.round(exploredRatio(run) * 100)}%`, box.x + box.w - 14, box.y + 24, 13, ACCENT, 'right', 800);
  const cell = Math.min((box.w - 28) / run.maze.cols, (box.h - 52) / run.maze.rows);
  const ox = box.x + (box.w - cell * run.maze.cols) / 2;
  const oy = box.y + 36 + (box.h - 52 - cell * run.maze.rows) / 2;
  for (let y = 0; y < run.maze.rows; y++) {
    for (let x = 0; x < run.maze.cols; x++) {
      if (!run.explored.has(cellIndex(run.maze, x, y))) continue;
      ctx.fillStyle = '#22352C';
      ctx.fillRect(ox + x * cell, oy + y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  const dot = (c, color, r = 3.4) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of run.shards) if (!shard.taken) dot(shard, 'rgba(127,231,196,0.75)', 2.2);
  if (!run.hasKey) dot(run.key, AMBER, 4);
  dot(run.exit, ACCENT, 4.6);
  for (const s of run.sentries) dot(s, DANGER, 3);
  dot(run.player, '#FFFFFF', 4.2);
}

function statBlock(ctx, x, y, label, value, color = INK, size = 30) {
  text(ctx, label, x, y, 10.5, FAINT, 'left', 700, 1.8);
  text(ctx, value, x, y + size + 2, size, color, 'left', 800);
}

function drawPanel(ctx, run, now, hoverId) {
  drawMinimap(ctx, run);
  const x = 972;
  const eff = liveEfficiency(run);
  const effColor = eff >= 85 ? ACCENT : eff >= 65 ? INK : eff >= 45 ? AMBER : DANGER;
  statBlock(ctx, x, 344, 'ROUTE EFFICIENCY', `${eff}%`, effColor, 40);
  text(ctx, `optimal ${run.optimal} steps · you ${run.moves}`, x + 150, 372, 12.5, DIM);
  // Efficiency bar against the optimal line.
  ctx.fillStyle = '#1B2420';
  ctx.fillRect(x, 392, 276, 8);
  ctx.fillStyle = effColor;
  ctx.fillRect(x, 392, (276 * eff) / 100, 8);
  const lowTime = run.clockLeft < 15 && run.phase === 'play';
  statBlock(ctx, x, 432, 'CLOCK', fmtClock(run.clockLeft), lowTime && Math.sin(now * 8) > 0 ? DANGER : INK, 32);
  statBlock(ctx, x + 112, 432, 'MOVES', String(run.moves), INK, 32);
  statBlock(ctx, x + 196, 432, 'SCORE', String(run.score), INK, 32);
  const rows = [
    ['KEY', run.hasKey ? 'HELD · EXIT OPEN' : 'FIND THE AMBER KEY', run.hasKey ? ACCENT : AMBER],
    ['SHARDS', `${run.shardsGot} / ${run.level.shards}  (+3s each)`, INK],
    ['HEARTS', '♥'.repeat(Math.max(0, run.hearts)) + '·'.repeat(Math.max(0, 3 - run.hearts)), DANGER],
    ['GHOST CHARGES', `${run.ghostCharges}${run.ghostOn ? ` · LIVE ${Math.ceil(run.ghostTimer)}s` : ''}`, run.ghostOn ? AMBER : INK],
    ['BACKTRACKS', String(run.backtracks), run.backtracks > 12 ? AMBER : INK],
  ];
  rows.forEach(([label, value, color], i) => {
    const y = 502 + i * 19;
    text(ctx, label, x, y, 10.5, FAINT, 'left', 700, 1.6);
    text(ctx, value, x + 276, y, 13, color, 'right', 700);
  });
  for (const b of BUTTONS) {
    const active = (b.id === 'next' && (run.phase === 'cleared' || run.phase === 'campaign' || run.phase === 'failed'))
      || (b.id === 'ghost' && run.ghostOn);
    ctx.fillStyle = hoverId === b.id ? '#1D2A24' : PANEL;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = active ? ACCENT : LINE;
    ctx.lineWidth = active ? 2 : 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    const label = b.id === 'next' && run.phase === 'failed' ? 'RETRY VAULT [ENTER]'
      : b.id === 'next' && run.phase === 'campaign' ? 'NEW CAMPAIGN [ENTER]' : b.label;
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 5, 13, active ? '#7FE7C4' : DIM, 'center', 800, 1);
  }
}

function drawHeader(ctx, run) {
  text(ctx, 'EXIT VECTOR', 36, 52, 34, INK, 'left', 900, 3);
  text(ctx, 'five vaults · one key each · beat the optimal route', 38, 76, 13.5, DIM);
  text(ctx, run.level.name, 932, 50, 16, ACCENT, 'right', 800, 2);
  text(ctx, `VAULT ${run.levelIndex + 1} / ${LEVELS.length} · SEED ${run.seed}`, 932, 74, 12, FAINT, 'right', 700, 1.4);
  ctx.fillStyle = LINE;
  ctx.fillRect(36, 90, 1212, 1);
  // Level pips.
  LEVELS.forEach((_, i) => {
    ctx.fillStyle = i < run.levelIndex ? ACCENT : i === run.levelIndex ? INK : '#26302B';
    ctx.fillRect(36 + i * 34, 98, 26, 4);
  });
  text(ctx, 'WASD / ARROWS MOVE · CLICK A CELL TO STEP · G GHOST · R RESTART · P PAUSE',
    932, 104, 11, FAINT, 'right', 600, 1);
}

function overlay(ctx, title, lines, accent = ACCENT) {
  ctx.fillStyle = 'rgba(6,9,11,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 640;
  const h = 118 + lines.length * 30;
  const x = (VIEW.w - w) / 2;
  const y = (VIEW.h - h) / 2;
  ctx.fillStyle = '#0D1216';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  text(ctx, title, VIEW.w / 2, y + 62, 40, INK, 'center', 900, 3);
  lines.forEach((line, i) => {
    text(ctx, line, VIEW.w / 2, y + 104 + i * 30, 16, i === 0 ? '#7FE7C4' : DIM, 'center', 650);
  });
}

export function drawGame(ctx, run, now, hoverId = null, paused = false) {
  ctx.fillStyle = '#090A0D';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawHeader(ctx, run);
  drawMaze(ctx, run, now);
  drawPanel(ctx, run, now, hoverId);
  if (run.messageTimer > 0 && run.message) {
    const w = Math.min(880, 40 + run.message.length * 9.4);
    ctx.fillStyle = 'rgba(10,18,15,0.92)';
    ctx.fillRect(484 - w / 2, 678, w, 32);
    ctx.strokeStyle = 'rgba(16,185,129,0.5)';
    ctx.strokeRect(484 - w / 2 + 0.5, 678.5, w - 1, 31);
    text(ctx, run.message, 484, 699, 14.5, '#C9F5E4', 'center', 750, 0.6);
  }
  if (run.phase === 'ready') {
    text(ctx, 'FIND THE AMBER KEY, THEN REACH THE EXIT BEFORE THE CLOCK DIES',
      484, 700, 14, DIM, 'center', 700, 1.2);
  }
  if (paused) overlay(ctx, 'PAUSED', ['press P to resume']);
  if (run.phase === 'cleared') {
    const r = run.results[run.results.length - 1];
    overlay(ctx, `VAULT CLEARED · GRADE ${r.grade}`, [
      `route ${r.moves} moves vs optimal ${r.optimal} · efficiency ${r.efficiency}%`,
      `clock left ${fmtClock(r.timeLeft)} · shards ${r.shards}/${run.level.shards} · bonus +${r.bonus}`,
      'ENTER or NEXT VAULT for the next, harder maze',
    ]);
  }
  if (run.phase === 'failed') {
    overlay(ctx, 'RUN LOST', [
      run.failReason || 'the vault kept you',
      `moves ${run.moves} · optimal was ${run.optimal} · score ${run.score}`,
      'ENTER to retry this vault',
    ], DANGER);
  }
  if (run.phase === 'campaign') {
    const totalMoves = run.results.reduce((a, r) => a + r.moves, 0);
    const totalOpt = run.results.reduce((a, r) => a + r.optimal, 0);
    overlay(ctx, 'EXIT VECTOR COMPLETE', [
      `all five vaults cleared · final score ${run.score}`,
      `campaign route ${totalMoves} moves vs optimal ${totalOpt} · ${Math.round((totalOpt / Math.max(1, totalMoves)) * 100)}% efficient`,
      run.results.map((r) => `V${r.level + 1} ${r.grade}`).join('   '),
      'ENTER for a new campaign on a fresh seed',
    ]);
  }
}
