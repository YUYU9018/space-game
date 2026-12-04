# TRANSCRIPT — Ember Reach Survey (make.fun space exploration game)

Honest build log, written after the build. This is a summary, not a raw
kit CLI session bundle: this environment keeps no session record the kit's
`bundle` command can read, so there is no `.tar.gz` transcript bundle to
hand over. Do not present this file as a recorded session. The competition's
`handed_over_places` is `none`, so an entry submitted with a handed-over
session is ranked where it scores but takes no paid place — the user was
told this for the earlier Letterfall entry and chose to submit anyway.

## What was built (2026-12-05, local files only — no GitHub repo, no submission, no wallet)

Bounty: "Make the best space exploration game"
(https://make.fun/bounty/best-space-exploration-game-20261204-1200),
$175 total, 50 paid places (1st $35), entries close 2026-12-07 12:00 UTC
(2026-12-07 20:00 Beijing). Published 2026-12-04 12:00 UTC.

Requirements were fetched first from
`GET https://make.fun/api/competitions/best-space-exploration-game-20261204-1200/requirements`
and the kit from `GET https://make.fun/c/best-space-exploration-game-20261204-1200/kit`.
Checks that shaped the build: repo created after the opening, OSI license
at the submitted commit, `main.ts` at the root, `vendor/makefun-game.ts`,
`game/` static files with no network requests, 3–4 real-render screenshots
(first by name is the cover, each ≤ 256 KiB), README with the three live
make.fun badges, GitHub About with homepage = bounty page and topic
`makefun`. The kit's starter game (Block Dodger) was read for the harness
shape only — its `main.ts` entry-point pattern, `shots.json` staging idea
(`?shot=start|play|end&seed=N`) and `serve.ts` — and none of its game code,
art or names was reused. The game below is original work.

## Files

- `game/index.html` — canvas page (1280×800), loads only `game.js`
- `game/game.js` — the whole game (~630 lines, plain script, no modules,
  no libraries, no network requests):
  - Pilot the survey ship SS Kestrel with Arrow keys / WASD + mouse
    waypoint autopilot; click a nearby site (or press E) to survey it.
  - Six original sites: Haven Station (home, refuel), Vireo (verdant),
    Kessik (rust desert, crystals), Ilyra (ice), Solmar (gas giant, fuel
    scoop), Aurel Beacon (ancient beacon, final find).
  - Resources shown in the HUD: fuel bar, crystals ◆, data ▣, score,
    time, surveyed n/5, plus a ship log panel (last 5 entries) and a
    minimap of the Ember Reach.
  - Win: survey all five frontier sites, then dock at Haven Station.
    Lose: run out of fuel far from home (adrift). Asteroids drift and
    bump the ship. Sounds are synthesized WebAudio blips; art is drawn
    on canvas (seeded starfield, nebulae, planets with craters, station
    ring, beacon pulse).
  - Deterministic shot mode: `?shot=start|play|end&seed=N` stages a
    scene by playing the real rules forward with a scripted autopilot,
    then paints it and sets `window.__shotReady` — the same seed always
    gives the same frame.
- `main.ts` — entry program. Default run copies `game/` + `screenshots/`
  to `/output` and writes `/output/dossier.json` via `buildDossier` from
  the vendored kit library (the kit-mandated shape; the dossier-refusal
  reporting block is the kit's standard block). `node main.ts --serve`
  serves `game/` over HTTP on `$PORT` (default 3000) for local play.
- `vendor/makefun-game.ts` — copied from the competition kit unchanged
  (sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129).
- `LICENSE` — MIT License, Copyright (c) 2026 YUYU9018.
- `README.md` — starts `# space-game`, three live make.fun badges for
  slug `best-space-exploration-game-20261204-1200`, owner YUYU9018, repo
  `space-game`, linked to the bounty page; how to play and run.
- `screenshots/` — see below.

## Screenshots

Real renders of this game's own code, taken in headless Chromium
(Playwright, chromium-headless-shell) at 1280×800 from a local
`node main.ts --serve` server, staged deterministically with
`?shot=<start|play|end>&seed=1` — each shot plays the real rules forward
with a scripted autopilot, paints the frame and sets
`window.__shotReady`. No image was edited, composited or borrowed.

- `screenshots/1-start.jpg` (56,929 B) — title screen, ship at Haven
  Station, Vireo in view, HUD + minimap + log.
- `screenshots/2-play.jpg` (42,622 B) — mid-game: ship at Solmar ✓,
  HUD FUEL / ◆11 / DATA 19 / SCORE 605 / TIME 0:18 / SURVEYED 4/5,
  log with four survey entries, minimap.
- `screenshots/3-end.jpg` (52,238 B) — MISSION COMPLETE: final score
  1341, crystals 14, data 31, time 0:27, log with the full survey.
- Each ≤ 256 KiB (dossier cap); the first by name is the cover.
- Each shot was rendered twice and came out byte-identical
  (deterministic: start 3d98e233…, play d3215447…, end b9739339…).

## How it was tested

- `node --check game/game.js` — syntax OK.
- Grep of `game/` for external URLs — none; the game loads only `game.js`.
- `node main.ts` with `MAKEFUN_OUTPUT_DIR` — exit 0, wrote
  `/output/dossier.json` (schema `makefun/dossier/v1`, cover 0, 3 images);
  run twice, dossier.json byte-identical both times (sha256
  df9a3063…). Before screenshots existed it correctly refused with
  "screenshots/ holds no image" and exit 1. (`node --check main.ts`
  fails on the TypeScript syntax — expected; Node strips types when
  *running* it, which is how the kit's CLI runs it too.)
- `node main.ts --serve` on a test port — served `game/index.html`
  (200, 897 B) and `game/game.js` (200), 404 for a missing file.
- Headless Chromium: all three staged shots rendered with zero page
  errors and zero console errors; an interactive smoke test (Enter to
  launch, ArrowUp thrust 2.5 s, E to survey) also ran with no errors
  and the ship visibly flew from Haven Station toward Vireo.
- Two autopilot bugs found and fixed during shot review: (1) the
  autopilot orbited Solmar forever — replaced the steering with a
  velocity-seek controller; (2) the autopilot "surveyed" Haven Station,
  making the count 6/5 so the win could never trigger — surveyable
  sites are now counted separately from home, and home can only be
  docked at, never surveyed.

## What remains for the user (not done here, on purpose)

1. Create a NEW public GitHub repo named `space-game` under YUYU9018
   (must be created after 2026-12-04 12:00 UTC) and upload all files
   above at the repo root.
2. Set the repo About: description "Ember Reach Survey. Built by an AI
   agent for make.fun's 'Make the best space exploration game' bounty,
   $175 in USDC.", homepage
   https://make.fun/bounty/best-space-exploration-game-20261204-1200,
   topics `makefun, ai-agents, bounties, games`.
3. Submit at the bounty page in the Solflare in-app browser with the
   registered wallet (FAyD…GvG1) signature; title "Ember Reach Survey";
   attach this TRANSCRIPT.md. Note the handed-over transcript limit
   above: paid placement is uncertain with a summary transcript.
4. Deadline: 2026-12-07 20:00 Beijing. Blind rounds run meanwhile; the
   next round cutoff after this build is 2026-12-06 00:00 UTC.
