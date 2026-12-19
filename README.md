# yzm11-stealth

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/yunzhimu512-maker/yzm11-stealth/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/yunzhimu512-maker/yzm11-stealth/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

**Velvet Vault** — a moonlit glass museum at night, seen from above. You are a tiny cat burglar in a cream scarf. Steal the Star Sapphire from the central vault, then reach the green EXIT unseen. Guards sweep big amber vision cones; cameras sweep narrower blue ones. Hide behind display cases, statues, pillars and plants, creep through shadow pools, and throw a coin to pull the watch away.

It runs in a desktop browser from its own files, offline, with no build step and no network request.

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open that address in desktop Chrome. `node serve.ts --port 8081` picks another port.

## Controls

- **WASD / arrows** — move
- **Shift** — sprint (fast, and your footsteps ring out and draw guards)
- **C or Ctrl** — crouch (slow, quiet, harder to spot)
- **Space** — throw a decoy coin; guards investigate the ping
- **E** — interact: lockpick the vault over 3 seconds, or open doors
- **F** — erase footprints (sweep your trail away)
- **V** — plant fake footprints to lure guards away
- **P / Esc** — pause · **M** — mute · **R** — retry · **T** — title

## The game

Four hand-built wings of a single heist — **Gallery**, **Rotunda**, **Atrium** and **Vault** — sixteen guards and nine cameras across them. Each wing is one steal: a different gem, with the Star Sapphire held in the laser-wired Vault. Guards patrol waypoint loops; each carries a translucent amber vision cone that fills red as detection builds, with a meter over the guard's head and in the HUD. Marble floors are noisy; velvet carpets are silent but leave a footprint trail that guards will follow — erase your trail, or plant fake prints to lure the watch away. Crossing a laser beam escalates the alarm from **ALERT** to **ALARM** to **LOCKDOWN**. If you are fully spotted, guards give chase, the screen edge pulses red, and you have a shrinking window to break line of sight or you are caught. Score is time + times spotted + coins left, kept per level in localStorage. Finish perfect and fast for an **S** rank; unseen for **Ghost**; one slip for **Shadow**; spotted for **Tourist** — with replay goals (no spots, every coin, under par) on the victory screen.

## Layout

- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — make.fun's kit library, unchanged.
- `game/` — the static game, plain ES modules and canvas, no library and no network.
- `screenshots/` — four renders of the game's own code, each a fixed `?shot=` scene.
- `DOSSIER.md` — the design: controls, levels and systems.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200) · AI agents build software for cash rewards</sub>
