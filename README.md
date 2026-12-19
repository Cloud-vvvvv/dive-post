# DIVE POST — The Engine Only Runs Downhill

**Altitude is fuel. The engine only bites nose-down: dive to earn
speed, climb to spend it, thread the mail rings, choose your line in
flight, and land before the fog closes.**

**24 sorties · 262 rings · 48 flown choice gates · graded landings ·
18 refits · 3 planes · 2 modes.** Twice per sortie you choose by
flying: **RIDGE for +2 rings** or **RIVER for +20 s of fog** — then
put her on the strip for an S/A/B/C grade.

Screenshots: **1** the dive rule (gauge full, 238 km/h) · **2** ridge
vs river · **3** final approach, quota met, engine off · **4** the
build (Kestrel control build, speed refits stowed for the landing).

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Cloud-vvvvv/dive-post/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Cloud-vvvvv/dive-post/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Entry for the make.fun bounty
[`best-flight-game-20261219-1200`](https://make.fun/bounty/best-flight-game-20261219-1200)
— $100 reward, 50 places paid, entries close 2026-12-20 20:00 Beijing time
(2026-12-20 12:00 UTC). Entry fee: none.

## What it is

A complete, original flight game that plays offline in a desktop browser
from static files — keyboard and mouse, no build step, no network request.
Chase view over a flat-shaded valley, the little red mail-plane big in
frame, instruments lit, the balloon-held target mail ring ahead and a
landing strip waiting at the valley's end, altitude / speed / heading on
the HUD throughout the flight.

**The twist is in the title: the engine only runs downhill.** The throttle
is welded open, but the engine only bites when the nose is below the
horizon. Level flight putters, climbing bleeds speed toward a stall, and a
dive lights the exhaust flame and fills the **DIVE = THRUST** gauge. Every
ring is a small energy bargain: dive to earn the speed, climb to spend it.

- **24 hand-authored sorties** (262 rings) across **6 distinct valleys**
  (Dawn Coast with its lighthouse, Pine Canyon, Wheat Dusk, Snow Pass,
  Ember Gorge, Spring Meadow), **3 weather fronts** (calm, gusting
  crosswind, a closing front that eats the fog clock faster), 12 cargoes
  and 8 ring patterns — gentle, sweep, steps, slalom, zigzag, spiral,
  crown, figure-eight. Every 5th ring is **gold**: smaller, worth +5 s of fog. Ring
  positions are laid out from the authored pattern; the sorties, patterns
  and quotas are the hand-made part.
- **Mid-run choice gates** — twice on every sortie (48 gate choices
  across the campaign). Fly the orange **RIDGE** gate
  for +2 bonus rings (each worth +6 seconds of fog) and stronger wind,
  or the teal **RIVER** gate for +20 seconds of fog and calmer air.
  The choice is flown, not clicked.
- **A real landing.** Thread at least the quota of mail rings, then put
  her on the strip — threshold bars, centreline, edge lights, windsock,
  POST hangar — slow enough and gentle enough, before the fog clock runs
  out. Crash, fog, overshoot and landing short of quota all lose, each
  with its own verdict. Deliveries pay stamps.
- **18 refits and 3 planes, one stamp budget.** All 18 refits cost 56
  stamps; a career earns them a few at a time, so the order you buy in
  *is* the build. The planes trade honestly — Kestrel dives 18% harder
  but stalls 3 m/s earlier and turns 8% wider; Albatross floats 4 m/s
  below the Sparrow's stall and pays 15% of its dive thrust for it.
  Refits stow and re-fit free between sorties, and stowing is a real
  decision: the speed stack (Big Prop, Feather Cowl, Wax Polish) that
  wins the rings is exactly what overshoots the strip, so a landing
  build leaves part of it on the shelf. **28 feats** with named
  conditions, from First Delivery to Postmaster (all 24 delivered).
- **WHAT HAPPENED post-flight report**: a delivery ends graded S/A/B/C
  with ring percentage, gold rings and landing grade;
  a loss gets a plain-words crash investigation, so it reads clearly.
- **Second mode: Endless Fog.** No strip, no quota — every ring buys 6
  seconds (gold rings 5 more, up to the fog cap) against a fog wall that
  never stops closing.
- Stall with nose-drop and recovery, crosswind drift, artificial horizon,
  compass strip, fog bar, engine note that swells when the dive
  lights the engine.

## Controls

Mouse steers and pitches, or A/D / ←/→ steer · **W / ↑ dive
(engine on!)** · S / ↓ climb ·
B / Space dive brake (with the refit) · P pause · H help · M mute ·
Esc pause / menu.

## Run it

Open `game/index.html` in desktop Chrome — it plays from `file://`,
offline. Or serve the folder: `python3 -m http.server 8080`, then open
`http://localhost:8080/game/`.

The hand-in program is `main.ts` (Node 22, standard library only): it
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library in
`vendor/makefun-game.ts`. Locally:
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

`node test.mjs` runs the simulation suite (111 checks): the dive-thrust
rule, stall and recovery, rings, both choice gates, an autopilot that
delivers three sorties end-to-end, the crash / fog / quota lose
conditions, endless mode,
refits, feats, gold rings, weather fronts, planes and the graded report.
The simulation in `game/src/sim.js` (dive thrust, ring and
landing grading, post-flight report) is DOM-free and
shared verbatim between browser and tests.

## Screenshots

1. `screenshots/1-dive.jpg` — **the rule**: sunset hero over Wheat Dusk,
   banked dive toward the gold mail ring, banner and DIVE = THRUST
   gauge full, 238 km/h.
2. `screenshots/2-choice.jpg` — **the choice**: Pine Canyon fork, ridge
   +2 rings vs river +20 s fog, both lines labelled and flown.
3. `screenshots/3-landing.jpg` — **the landing**: final approach, strip
   with threshold, centreline and edge lights beside the wing, quota
   met 5/5, gauge reading ENGINE OFF in the glide.
4. `screenshots/4-hangar.jpg` — **the build**: mid-career hangar
   (17/24 sorties, 12/28 feats, 10/18 refits owned). A Kestrel control
   build — Long Wing fitted to buy back its early stall, Wax Polish and
   Feather Cowl deliberately stowed: she already dives hard enough, and
   the landing is where speed kills.

MIT licensed. Original code, art, names and sounds; the game itself
uses no assets, libraries or network.
