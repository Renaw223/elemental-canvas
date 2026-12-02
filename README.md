# Elemental Canvas

A pixel-simulation fantasy battle for desktop and mobile browsers. What you draw on the field
becomes your attack (a square is a falling cube, a triangle a pyramid, a circle a sphere, a line a
slash or a mirror, a V a boomerang), the painted pixels react to each other (elemental reactions in
an anime-fantasy style), and you defend your shrine.

**Version 1.0.** Six levels played in order, from a sunny meadow to a night siege, with a party of
four (Ember, Marin, Terra, Volt): paint Pyro, Hydro, Geo, and Electro, trigger reactions, use
skills and bursts, wall off the enemy's shots, and protect the shrine. Effects, generated sound
and voice lines, an orchestral synthesized score, pixel art, a tutorial that pauses the game for each lesson, pause, and saved progress
with stars are in. Not yet published; see [docs/release.md](docs/release.md).

| Title                                       | Level select                                       |
| ------------------------------------------- | -------------------------------------------------- |
| ![Title screen](docs/screenshots/title.jpg) | ![Level select](docs/screenshots/level-select.jpg) |

| Skills and reactions                                  | Burst cut-in                                            |
| ----------------------------------------------------- | ------------------------------------------------------- |
| ![Battle at night](docs/screenshots/battle-night.jpg) | ![Storm Surge burst](docs/screenshots/burst-cut-in.jpg) |

Sound effects and voice lines were generated with [elevenlabs.io](https://elevenlabs.io) on its free
plan, which requires this credit (also shown in the game) and has no commercial license.

Debug options in the address: `?debug` shows the frame rate and exposes `ec` in the console,
`?stage=day|dusk|night` previews a backdrop, `?notutorial` skips the tutorial.
Keys: A D walk, W or Space jump (on a phone: the joystick), 1-4 party, E skill, Q burst, C clears the field, M mutes, F full screen, P or Esc pauses. Options (start and pause screens) has music and effects volume, full screen, and the key list. Weapons attack by themselves in three-hit combos with a finisher, and swapping weapons triggers reactions (Vaporize, Overloaded, Electro-Charged, Crystallize; the pause screen lists them).

Draw a closed shape on the field and it becomes a solid in the active hero's element, exactly as you drew it: a square or rectangle makes a cube of the same width and height that falls from where you drew it (a wall in front of the shrine, or a hammer dropped on the enemy), a triangle makes a pyramid that fires spikes the way its tip points, a circle makes a sphere of the same size that bounces at the enemy and back and then explodes, a five-pointed star spins up and bursts into five shards on the enemy, and a long thin blade becomes a sword that flies along its length and pierces every enemy in its path. A clean drawing gives its paint back and costs little ink; a stroke that is not a shape stays as paint (a wall to defend with) at its normal cost. Open strokes work too: a straight line through the enemy is a slash that only cuts inside the enemy's window (Cohen-Sutherland clipping), a straight line elsewhere is a mirror that reflects enemy shots back (a reflection matrix) (Terra's line stays a stone wall instead), and a V is a boomerang that spins out and returns. Bigger drawings are stronger and cost more ink. While the finger is down the stroke holds still (no falling, flowing, or fading) under a clean ink line, the way drawing games such as Okami keep the brush stroke readable; it turns into a solid or into loose paint when the finger lifts. Drawing also slows the fight to about a third of normal speed for up to three seconds, with a focus frame (dimmed scene, letterbox bars, and viewfinder corners around the stroke). Skills announce themselves with an anime-style banner: a diagonal band that slams in with speed lines, a large skill name, and the hero breaking out of the frame. Painting on the enemy does nothing: the brush builds the field. Terra paints stone walls, Marin water that stops shots, Ember flames that burn up shots flying through them, and Volt sparks that strike nearby shots with lightning (fractal midpoint displacement). The element on the enemy shows as a mark over its head (flame, drop, or turning diamond). A recognized drawing pops with a check mark and "Perfect!" before it becomes a solid, and Marin's arrows fly with a sine-wave trail and land in ripples. The enemies attack with shapes too (orbs, triangles, squares, wheels, cubes, pyramids, stars), never lasers. The Heroes button on the start and pause screens explains every hero.

A story ties the levels together in manga-style scenes (big sound effects, focus lines, slanted speech panels; tap or Space to go on, Skip to jump ahead): the shrine holds Lumi, the spirit every color flows from, and the Herald wants to erase it. A scene plays before each level, and after the last one Lumi is saved and gives the party the Prism Heart, shown on the final panel and on the title screen afterwards. Six levels are played in order (Meadow Shrine to Night of the Herald); each win unlocks the next, and stars (1 to 3) depend on how healthy the shrine stays. Progress is saved in the browser.

Five kinds of enemy (Herald, Wisp, Brute, Phantom, and the Tide Slime that rises out of the water and always carries Hydro) move differently and attack with shapes only: orbs, triangles, squares, a rolling wheel, 3D cubes and pyramids and a bouncing star,
announced a moment ahead so the player can react. A wave can bring two enemies at once, and every level ends with a boss: bigger and tougher, with its own theme and a short 2.5D intro cutscene (layers at different depths in a CSS 3D scene, a camera that dollies in, a name card). Reactions take their time like in action RPGs: Electro-Charged shocks once a second instead of all at once. Every enemy also charges a named burst, announced in red before it throws three shapes in a row. Painted water dries up after about 10 seconds (faster when the field floods), and each hero paints and draws at a different price. The Shapes button on the start and pause screens shows how to draw every shape. Every party member (Geo included, which also
attacks with spikes and crystals) has a skill with its own drawing technique, and the hero and the
enemy move around the field, and the movement tells a small story: enemies arrive and fall in their
own ways, the hero braces, cheers and kneels, and each level has a story line. See
[docs/graphics-concepts.md](docs/graphics-concepts.md).

## Balance

Headless bots play whole games with the real rules (`tests/balance-harness.ts`): an idle player
loses in the first wave, a casual bot clears the early levels but not the last one, and a skilled bot
usually wins the last level with the shrine badly damaged. `npm test` fails if a change breaks that. To see the table
while tuning `src/config.ts`:

```powershell
$env:BALANCE_REPORT = "1"; npx vitest run tests/balance-report.test.ts --reporter=verbose
```

## Design docs

| Doc                                                    | Contents                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------- |
| [docs/graphics-concepts.md](docs/graphics-concepts.md) | Graphics techniques, boss shape attacks, character signatures |
| [docs/effects.md](docs/effects.md)                     | Reactions, particles, damage numbers, screen feel             |
| [docs/audio-brief.md](docs/audio-brief.md)             | Music direction, prompts, technical spec, sound effects       |
| [docs/art-direction.md](docs/art-direction.md)         | Character and scenery direction from the references           |
| [docs/skills-ui.md](docs/skills-ui.md)                 | Party, skill, and burst controls plus effect looks            |
| [docs/audio-generation.md](docs/audio-generation.md)   | Generating sound effects with ElevenLabs, terms, references   |
| [ASSETS.md](ASSETS.md)                                 | Log of every asset, its license, and generative use           |

## Quick start

Requirements: [Node.js](https://nodejs.org) 20 or newer (`.nvmrc` pins 24) and
[VS Code](https://code.visualstudio.com).

```bash
npm install        # once, downloads the dev tools
npm run dev        # http://localhost:5173 (also reachable from a phone on the same Wi-Fi)
```

Open the folder in VS Code and accept the "install recommended extensions" prompt
(Prettier, Vitest Explorer, EditorConfig, GitHub Actions). Format-on-save is already on.

## Scripts

| Command             | What it does                                            |
| ------------------- | ------------------------------------------------------- |
| `npm run dev`       | Dev server with hot reload                              |
| `npm test`          | Runs the unit tests once (`npm run test:watch` to loop) |
| `npm run typecheck` | TypeScript strict check                                 |
| `npm run format`    | Formats every file with Prettier                        |
| `npm run check`     | Typecheck + format check + tests (what CI runs)         |
| `npm run build`     | Production build into `dist/`                           |
| `npm run package`   | Build + `elemental-canvas-itch.zip` for itch.io         |
| `npm run preview`   | Serves the production build locally                     |

## Configuration

Every game tunable lives in [`src/config.ts`](src/config.ts): language, grid size, brush, ink costs,
enemy HP and attack speed, debug flags. It contains data only, so balancing never touches game code.

## Project layout

```
src/
  config.ts     all tunable numbers
  main.ts       entry point
  style.css     page and canvas layout
docs/           design docs (effects, audio brief)
tests/          Vitest unit tests
scripts/        zip-dist.mjs (itch.io packaging, no dependencies)
.vscode/        editor settings, tasks (Ctrl+Shift+B), browser debugging (F5)
.github/        CI and optional GitHub Pages deploy
```

## Publishing

### 1. Push to GitHub

```bash
git add .
git commit -m "Initial project setup"
gh repo create elemental-canvas --public --source=. --push
```

(or create an empty repo on github.com and follow its "push an existing repository" steps).
Every push to `main` runs CI: typecheck, format check, tests, build, and a downloadable
`elemental-canvas-itch` artifact.

### 2. Play link via GitHub Pages (optional)

Repository Settings > Pages > Source: **GitHub Actions**. After the next push the game is live at
`https://<your-user>.github.io/elemental-canvas/`. Handy when an assignment asks for a link.

### 3. itch.io

1. `npm run package` (or download the CI artifact).
2. On itch.io create a project, **Kind of project: HTML**, upload `elemental-canvas-itch.zip`,
   tick **This file will be played in the browser**.
3. Embed options: viewport 960 x 540, tick **Mobile friendly**, enable the fullscreen button.
4. Test on a real phone before publishing (iOS has no fullscreen API; itch.io falls back to a
   maximised window).

## License

Not chosen yet. Without a license file the code is "all rights reserved" by default.
Add one (for example MIT) if you want others to reuse it.
