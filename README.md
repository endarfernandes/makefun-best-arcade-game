# makefun-best-arcade-game

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/endarfernandes/makefun-best-arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/endarfernandes/makefun-best-arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

LANTERN TIDE is a lighthouse pinball game: keep one lantern-flame ball alive on a
dusk-harbour table — flip through tide lanes and buoy bumpers, chain ramp combos, spell
L-A-N-T-E-R-N to light the lighthouse jackpot, and bank the light before it drains.
Three balls per game, escalating tables, storm tables with a timed ×2 bonus, multiball,
an extra ball at 500,000, and an instant restart. Vanilla JavaScript and canvas — no
libraries, no network, no build step.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — Z or ← left flipper, / or → right flipper, N nudge,
P pause, R restart, M mute. The hand-in program is `main.ts` (Node 22, standard library
only): it copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=zpp83a0k&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
