# Elemental Canvas

A pixel-simulation fantasy battle for desktop and mobile browsers, built with TypeScript and the
Canvas 2D API (no game engine). Draw on the field and the drawing becomes your attack: a square is
a falling cube, a triangle a pyramid, a circle a sphere, a line a slash or a mirror. Painted
elements react with each other, and a party of five defends the shrine through eight levels.

Play it on itch.io: <https://renaw223.itch.io/elemental-canvas>

| Title                                       | Level select                                       |
| ------------------------------------------- | -------------------------------------------------- |
| ![Title screen](docs/screenshots/title.jpg) | ![Level select](docs/screenshots/level-select.jpg) |

## How to play

| Action                  | Keyboard and mouse | Phone         |
| ----------------------- | ------------------ | ------------- |
| Walk, jump              | A D, W or Space    | Joystick      |
| Paint or draw           | Drag the mouse     | Drag a finger |
| Swap hero               | 1 to 5             | Portraits     |
| Skill, burst            | E, Q               | Round buttons |
| Parry                   | R or Shift         | Shield button |
| Clear field, mute, full | C, M, F            | Pause menu    |
| Pause                   | P or Esc           | Pause button  |
| Menus and end screens   | Arrows, Enter      | Tap a button  |

Weapons attack by themselves. A parry pressed just as a hit lands sends a shot back at the enemy
that threw it, or stops a rush, dive, or strike cold and stuns the enemy. Stars: one for a win, two with the shrine at 50% or more, three at
80% or more. The Heroes and Shapes buttons explain every hero and every shape.

## The party

Each hero has their own skill cooldown, burst cost, and way of charging the burst.

| Hero  | Element | Role          | Skill (E)                  | Burst (Q)                           | Burst charges from   |
| ----- | ------- | ------------- | -------------------------- | ----------------------------------- | -------------------- |
| Ember | Pyro    | Damage        | Flame Arc, 8 s: heavy hit  | Inferno, 100: a sun falls on all    | Her own hits (x2)    |
| Marin | Hydro   | Support       | Downpour, 6 s: soak all    | Deluge, 60: rain, slower attacks    | Every reaction       |
| Terra | Geo     | Defense       | Geo Spikes, 12 s: blockers | Crystal Ring, 70: dome, heal        | Walls blocking shots |
| Volt  | Electro | Crowd control | Thunderfall, 10 s: chains  | Storm Surge, 90: bolts zap shots    | Shocks and sparks    |
| Rime  | Cryo    | Control       | Frost Spire, 9 s: pins foe | Permafrost, 80: freezes every enemy | Parries              |

A burst plays its cut-in first while the world stands still, then lands on an open field.
Cryo adds three reactions: Melt (with Pyro), Freeze (with Hydro), and Shatter (with Electro).

Enemies do not only throw shapes. Brutes and drakes rush the shrine, wisps and the dragon dive
along a Bezier curve, phantoms blink in and strike, slimes slam a shockwave along the ground, and
witches call runes that erupt from below. Every attack has an answer: a parry sends a shot back or
stops a rush, dive, or strike; one full stroke of wall stops a rush or a dive and breaks a
shockwave; a wall at the shrine's door blocks a rune or a blink strike; and a roof catches a
falling square (its landing spot is marked on the ground). Each enemy's shots wear its own colors
and glow as they fly.

Reactions hit hard: every reaction adds a flat bonus on top of its multiplier, and skills, bursts,
and drawn shapes all deal more damage than plain hits. A shape that is not recognized takes its
paint back and costs only a small fee. Water held by a painted wall seeps through it and dries,
so it never stands in a pool.

## Levels and bosses

Every level ends with a boss that adds one rule to the fight and has one signature attack out of its
own story. A boss is met once: the waves before it are its servants (an ink blot, a storm chime, a
gate hand, a lost hearth, a waiting veil, a charm doll, a frost crow). A shield has the color and
the mark of the element that cracks it, and the top of the screen names that element too.

| Level | Name           | Boss         | Its rule                                             | Signature attack                            |
| ----- | -------------- | ------------ | ---------------------------------------------------- | ------------------------------------------- |
| 1     | Meadow Shrine  | Dark Herald  | Backs away from blades: shoot it                     | Painted Out: a brush stroke wipes the field |
| 2     | Spire Falls    | Storm Wisp   | Storm shield halves damage until Hydro grounds it    | Thunder Song: bolts where she passes        |
| 3     | Golden Hour    | Dusk Brute   | Rock armor soaks hits, Geo cracks it                 | Breaking Ground: the field splits open      |
| 4     | Ember Fields   | Ember Drake  | Pyro heals it, Hydro douses it                       | Burning Field: the ground stays on fire     |
| 5     | Moonlit Vale   | Pale Phantom | Slips away when hit, Electro pins her                | Flash Step: she is there before you see her |
| 6     | Tidal Shrine   | Tide King    | Splits into slimes as it weakens, Cryo bites deep    | Rising Tide: the sea draws back, then comes |
| 7     | Witching Night | Hex Witch    | Hexes lock the skills of the hero on the field: swap | Binding Thread: walk until it snaps         |
| 8     | Frozen Peak    | Ice Dragon   | Absolute Zero freezes the hero and slows time        | Cold Snap: whoever is in the ring freezes   |

## Graphics concepts

Every effect is drawn by code that follows a computer graphics idea from the course. See
[docs/graphics-concepts.md](docs/graphics-concepts.md) for where each one is used.

| Idea                                | Where it shows                            |
| ----------------------------------- | ----------------------------------------- |
| Bresenham line, midpoint circle     | Outlines, ripples, rolling wheel          |
| Scanline polygon fill               | Triangles, crystals, the Prism Heart      |
| 2D rotation, scale, translation     | Spinning shots, the Pyro star             |
| 3D rotation, perspective projection | Cube and pyramid attacks                  |
| Reflection matrix, line clipping    | Drawn mirrors, slashes (Cohen-Sutherland) |
| Midpoint displacement (fractal)     | Electro lightning                         |
| Quadratic Bezier curve              | Diving swoop and its warning path         |
| Rotational symmetry                 | Cryo snowflake, the Inferno sun's rays    |
| Cellular automaton                  | Falling, flowing, reacting paint          |
| Ordered dithering, parallax         | Sky gradient, layered scenery             |
| Scale2x (pixel art scaling)         | Bosses that tower over the heroes         |

## Project layout

```
src/
  main.ts          entry point: wires input, the game loop, drawing, sound, and the HUD
  config.ts        every tunable number (data only)
  core/            cell grid, paint simulation, random numbers, fixed time step
  game/
    battle/        the fight: enemies, boss traits, attacks, reactions, hero, weapons
    drawing/       strokes, shape recognition, solids, 2D transforms, ink, walls
    party/         the five heroes, their skills and bursts
    campaign/      levels, story scenes, saved progress, stats, tutorial
  gfx/             renderer, graphics primitives, sprites, scenery, effects
  audio/           sound engine, music, instruments
  input/           pointer strokes and the phone joystick
  ui/              HUD, menus, story dialog, boss intro, text
tests/             unit tests and balance bots (Vitest)
tools/             asset generation and packaging scripts
docs/              design notes
public/audio/      sound effects, voice lines, instrument samples
store/             itch.io page images
```

The game rules (`core/`, `game/`) never draw, so they run headless in the tests. The balance bots
in `tests/balance-harness.ts` play whole games with the real rules: an idle player loses, a casual
player clears the early levels but not always the last one, and a skilled player wins the last
level with the shrine damaged. `npm test` fails if a change breaks that. To see the full table:

```powershell
$env:BALANCE_REPORT = "1"; npx vitest run tests/balance-report.test.ts --reporter=verbose
```

## Development

Requirements: [Node.js](https://nodejs.org) 20 or newer (`.nvmrc` pins 24).

| Command           | What it does                                      |
| ----------------- | ------------------------------------------------- |
| `npm install`     | Installs the dev tools (once)                     |
| `npm run dev`     | Dev server at http://localhost:5173               |
| `npm run check`   | Typecheck, format check, and tests (what CI runs) |
| `npm run build`   | Production build into `dist/`                     |
| `npm run package` | Build plus `elemental-canvas-itch.zip`            |

Debug options in the address: `?debug` shows the frame rate and exposes `ec` in the console,
`?stage=day|dusk|night|frost` previews a backdrop, `?notutorial` skips the tutorial.

## Docs

| Doc                                                    | Contents                                         |
| ------------------------------------------------------ | ------------------------------------------------ |
| [docs/graphics-concepts.md](docs/graphics-concepts.md) | Graphics techniques, enemies, bosses, and shapes |
| [docs/effects.md](docs/effects.md)                     | Reactions, particles, damage numbers, feel       |
| [docs/art-direction.md](docs/art-direction.md)         | Character and scenery direction                  |
| [docs/audio.md](docs/audio.md)                         | Music, sound effects, voice lines, and terms     |
| [docs/release.md](docs/release.md)                     | Release checklist for GitHub Pages and itch.io   |
| [ASSETS.md](ASSETS.md)                                 | Every asset, its license, and generative use     |

## Credits

Sound effects and voice lines were generated with [elevenlabs.io](https://elevenlabs.io) on its
free plan, which requires this credit (also shown in the game) and has no commercial license.
Orchestral samples are from VSCO 2 Community Edition (CC0).
