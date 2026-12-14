# Lantern Cove — a day's fishing

[![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/BIDGDCB/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/BIDGDCB/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A complete, original fishing game that runs offline in a desktop browser from
static files. Cast from a wooden pier into three spots — the Old Pier, the Reed
Beds and the Lantern Deep — from dawn to dusk. Read the nibble, hook on the
bite, and play each fish in against the tension of the line: hold to reel,
release while it surges, or the line snaps.

Eight original species keep their own hours and depths: dawn Sunspot Trout,
dusk Moon Koi, last-light Glass Eels, and the Crown Salmon, which only rises
in the deep for lantern-light. Every catch is counted in the basket, written
into the day's log, and sold at the cove shop for better bait, a willow rod,
braided line and the lantern itself. At 20:00 the day is tallied and tomorrow
the cove restocks.

## Play

Serve `game/` with any static file server and open `index.html`, or open the
file directly in Chrome. No network, no build step.

- **Hold click / Space** — charge the cast (further = deeper), release to cast
- **Click / Space on the bite** — hook it, within about a second
- **Hold / release** — reel in / give line while the fish surges
- **← / →** — change spot · **↑ / ↓** — change bait
- **L** — the day's log · **B** — the shop · **H** — help · **R** — reel in empty

## Layout

- `game/index.html` — the page; `game/src/main.js` — game state, the fishing
  loop, HUD, log and shop; `game/src/fish.js` — species, where they bite, and
  how each is drawn; `game/src/scene.js` — sky, hills, water, pier and angler;
  `game/src/audio.js` — synthesised WebAudio sound, nothing loaded.
- `screenshots/` — four real renders (`?shot=fight|cast|log|shop` states).
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes
  `dossier.json` via `vendor/makefun-game.ts` (the kit's copy, unchanged).

## License

MIT — see `LICENSE`.
