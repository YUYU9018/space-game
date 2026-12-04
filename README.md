# space-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/YUYU9018/space-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/YUYU9018/space-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Ember Reach Survey — pilot the survey ship SS Kestrel across a lost stretch of space. Scan all five frontier sites (Vireo, Kessik, Ilyra, Solmar and the Aurel Beacon), gather fuel, crystals and data, dodge drifting asteroids, and bring the survey home to Haven Station. An original game: its art is drawn on canvas and its sounds are synthesized with WebAudio, nothing copied from any commercial game.

## How to play

- **↑ / W** thrust, **← → / A D** steer, **S** brake
- **Click** to set a navigation course (the ship autopilots there); click a nearby site to survey it
- **E** survey the site in range (a short channel, then its resources and a log entry)
- **P** pause, **M** mute, **R** restart
- Fuel drains when you thrust or brake. Dock at Haven Station to refuel; scoop extra fuel at Solmar. Run dry far from home and the Kestrel is adrift — mission over.
- Survey all five sites, then dock at Haven Station to complete the mission. Score comes from crystals, data, sites surveyed and finishing fast.

## Run it

Play in a desktop browser, no build step, no network requests:

```sh
node main.ts --serve
# open http://localhost:3000
```

Or open `game/index.html` directly. `main.ts` (no flags) is the entry program the make.fun grader runs: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.

## Files

- `game/index.html`, `game/game.js` — the game (single canvas page, plain script)
- `main.ts` — entry program: builds the dossier, or `--serve` to play locally
- `vendor/makefun-game.ts` — make.fun kit library, copied from the competition kit unchanged
- `screenshots/` — real renders of this game's own code (see TRANSCRIPT.md for how they were taken)
- `TRANSCRIPT.md` — honest build log

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
