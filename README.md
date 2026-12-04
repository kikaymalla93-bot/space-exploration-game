[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/kikaymalla93-bot/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/kikaymalla93-bot/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# Stellar Cartographer

A 2D space exploration game in plain HTML5 canvas and vanilla JavaScript — no engine, no external assets, no network requests. Pilot the survey skiff **SS Cartographer** across a procedurally generated star sector, scan 6 planets and 4 anomalies, manage fuel and hull, and chart the whole sector before the tank runs dry.

## How to play

- **WASD / arrow keys** — thrust and steer (the ship drifts, so fly gently)
- **Hold the mouse button** — steer toward the cursor and thrust
- **E or Space (hold)** — scan a nearby planet or anomaly
- **Dock at Home Station** — refuel, repair the hull, and sell survey data for credits
- **R** — restart after a win or a loss

Win by surveying every planet and anomaly in the sector. Lose if the hull is destroyed by asteroids or the fuel runs out while adrift. Selling survey data at the station earns credits; completing the sector pays a 250-credit bonus.

## What is in the game

- A procedural sector (seeded, so every seed is a different map): parallax starfield, nebula clouds, 6 distinct planets with rings and moons, 4 anomalies with their own stories, drifting asteroids, and floating fuel pods
- Real resource pressure: thrust, scanning, and life support all burn fuel; docking is the only way to refuel and repair
- A discovery log that records every survey, a sector minimap, a compass arrow to the nearest target, and scan progress rings
- Title, win, and loss screens; procedural WebAudio bleeps (no sound files)
- Deterministic screenshot mode: `?shot=start|play|end&seed=1` runs an autopilot through the real game rules for reproducible renders

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page (1280×720 canvas)
- `game/src/config.js` — tuning constants and planet/anomaly data
- `game/src/rng.js` — seeded random numbers
- `game/src/world.js` — procedural sector generation and scan targeting
- `game/src/ship.js` — ship physics, fuel, hull, scanning, docking
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — all canvas drawing (space, bodies, ship, HUD, screens)
- `game/src/sound.js` — procedural WebAudio effects
- `game/src/shots.js` — deterministic autopilot for screenshots
- `game/src/main.js` — game loop, phases, camera, discovery log
- `main.ts` — the make.fun entry program (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`)
- `screenshots/` — 3 renders of the game itself (start, play, end)

## License

MIT — see [LICENSE](LICENSE).
