# Exit Vector

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/hadhi2004xx/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/hadhi2004xx/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A timed maze game of five vaults. Each vault is a seeded maze (recursive
backtracker plus braiding, so loops exist and a wrong turn can recover).
Find the amber key, then reach the beacon-lit exit before the clock dies.
The map fills in as you explore; unexplored corridors stay in fog.
Shards in dead ends buy back clock. Sentries patrol local loops and a
catch costs a heart, ten seconds, and a trip back to intake.

The quantitative twist: a breadth-first solver computes the optimal route
(start to key to exit) for every vault. The HUD grades your route
efficiency live against that optimum, the clock is priced from it, and a
limited ghost charge draws the optimal line for six seconds. Clearing a
vault grades you S to D from efficiency, time left, and shards.

## Play

Open `game/index.html` through any static server, or run `node serve.ts`
and visit http://localhost:8080. No network, no dependencies, no build.

- WASD / arrows: move (hold to keep stepping)
- Click a corridor: step toward it; click HUD buttons for ghost/restart
- G: ghost route · R: restart vault · P: pause · 1–5: jump vault
- Enter: next vault / retry / new campaign

Shot presets for screenshots: `?shot=start|play|deep|win&seed=7` render
real simulated run states.

## Layout

- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `game/src/maze.js` — generation and braiding
- `game/src/solver.js` — BFS distances, paths, efficiency, grading
- `game/src/world.js` — levels, rules, sentries, clock, scoring
- `game/src/render.js` — canvas maze, fog, minimap, HUD
- `game/src/input.js`, `audio.js`, `shots.js`, `main.js` — input, synth
  sound, screenshot presets, game loop

MIT licensed.
