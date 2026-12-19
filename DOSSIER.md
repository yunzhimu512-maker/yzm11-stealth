# Velvet Vault — the game

A top-down stealth game about a cat burglar stealing one sapphire from a moonlit
glass museum. The whole game is drawn in code on a single canvas, with WebAudio
for sound and no external assets or network requests.

## The idea

At night the museum is a grid of deep teal marble under a pale grout pattern.
Gold display cases, burgundy carpets and stone pillars break the sight-lines,
while moonlight pools in from the skylights. You are the only intruder: a tiny
burglar in a cream scarf, walking fast but light. The watch does not sleep, and
the vault does not open itself.

The goal is simple to read and hard to do: **steal the Star Sapphire, then reach
the green EXIT unseen.**

## Controls

- **WASD / arrows** — move
- **Shift** — sprint. Fast, but each step emits a visible noise ring that nearby
  guards can hear.
- **C / Ctrl** — crouch. Slow and quiet, and guards notice you less.
- **Space** — throw a decoy coin toward the mouse. It lands with a ping and any
  guard in earshot walks over to investigate.
- **E** — interact. Lockpick the vault door over 3 seconds (a progress ring
  shows the work), then grab the gem.
- **F** — erase footprints: sweep your trail away so guards lose the scent.
- **V** — plant fake footprints toward your facing, luring guards off your path.
- **P / Esc** — pause, **M** — mute, **R** — retry, **T** — title.

## The levels

Four hand-built wings of a single heist, chosen from the title screen.

1. **Gallery** — three patrolling guards, two sweeping cameras, and cases,
   pillars and plants scattered across one big hall. Learn the loops, then cut
   through the middle. The heist is the Sun Topaz.
2. **Rotunda** — a ring of pillars around an open centre where a moonbeam
   brightens every step. Cameras sweep in a pair; the guards cross the middle.
   The heist is the Emerald Heart.
3. **Atrium** — a long skybridge wing under glass, its centre lane wired with
   laser beams. Four guards and three cameras; the heist is the Blood Ruby.
4. **Vault** — the Star Sapphire waits in a locked inner room behind a vault
   door and a laser trip-grid. Five guards and two cameras, and the only way
   out is back through them.

## The systems

- **Vision cones** — every guard casts a wide amber cone; cameras cast narrower
  blue ones that sweep. Cover blocks both movement and line of sight.
- **Detection** — standing in a cone fills a meter (faster when sprinting, in a
  moonbeam, or near the cone's centre; slower when crouching or in shadow). The
  meter shows over the guard and in the HUD, and the cone tints red as it fills.
- **The alarm** — once fully spotted, guards give chase, the screen edge pulses
  red, and you have a 5-second window to break line of sight or you are caught.
  Breaking away drains the alarm and the guards return to their posts.
- **Noise** — sprinting on marble emits rings guards can hear; a thrown coin is
  a louder ping they will investigate, which is how you clear a path or empty
  a room. The HUD shows a noise meter and a live trace count.
- **Footprints** — marble is noisy; velvet is silent but takes a trace. Guards
  will track a fresh trail, so erase it (F) or plant fake prints (V) to lure
  them away. A fake print looks exactly like a real one to the guards.
- **Lasers** — the Vault and the Atrium are wired with red trip-beams. Cross one
  and the alarm escalates a stage.
- **Alarm escalation** — the alarm climbs **ALERT** → **ALARM** → **LOCKDOWN**;
  each stage shrinks the escape window and speeds the chasing guards.
- **Scoring** — time + times spotted + coins left, kept per level in
  localStorage. The victory screen shows the breakdown, a rank — **S** (perfect
  and under par), **Ghost** (unseen), **Shadow** (one slip), **Tourist**
  (spotted) — and the replay goals still to earn.

## The look

A moonlit palette: teal marble floors with pale grout, gold cases, burgundy
carpets, cool blue moonlight pools and dark shadow patches the player can hide
in. The burglar's cream scarf trails behind their direction of travel so the
motion reads at a glance. Big, readable HUD text: objective, level name, coins,
timer, detection meter and a controls hint bar.

## Structure

The game is split into one-module-per-job files under `game/src/`:

- `config.js` — tuning constants and the palette
- `world.js` — geometry, cover, line-of-sight and the three levels
- `game.js` — state, guards, detection, alarm, lockpicking and scoring
- `render.js` — all canvas drawing, the HUD and the title/victory/caught screens
- `audio.js` — WebAudio sound synthesis
- `input.js` — keyboard and mouse
- `shots.js` — the deterministic `?shot=` screenshot scenes
- `main.js` — the entry point and loop
