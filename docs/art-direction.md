# Art direction

Notes taken from the reference images the author collected (character turnaround sheets and
fantasy landscape paintings). They describe _traits_ to aim for. The game must use original art:
do not trace, copy, or import the reference images, and do not use any character from them.

## Characters

Reference sheets show each character as a turnaround: front, back, and both sides, on a dark
starry background. Use the same idea for our sprite sheets (draw front, back, side per character
before animating).

| Trait      | Notes for our pixel sprites                                                             |
| ---------- | --------------------------------------------------------------------------------------- |
| Silhouette | Tall, slim, anime proportions; the outline must read at 16x24 pixels                    |
| Garments   | Long flowing layers: capes, sashes, trailing ribbons. Animate as a 2 to 3 frame sway    |
| Palette    | One main hue per character matching their element, plus white or silver and a gold trim |
| Hair       | Long or asymmetric, with a lighter tip or a glowing streak in the element color         |
| Accents    | Small crystal or feather shapes on shoulders, belt, and boots                           |
| Cool cast  | Icy blues, teal, silver, pale lavender (water and electro characters)                   |
| Warm cast  | Cream, brown, red-orange details (fire and stone characters)                            |
| Face       | Keep faces 2 to 3 pixels of detail; the eyes carry the personality                      |

Practical rule: 3 to 4 colors for the body, 1 accent color, 1 outline color. Sprite size 16x24
for in-battle characters; larger portraits (64x64) for the burst cut-in.

## Scenery

The landscape references share one look: a bright painterly fantasy world with strong depth.

| Scene         | What to take from it                                                                 |
| ------------- | ------------------------------------------------------------------------------------ |
| Rock spire    | Tall layered rock towers with a waterfall and grass on the ledges, big clouds behind |
| Meadow        | Foreground tree and flowers framing the view, a winding path, soft cloud sky         |
| Night village | Navy and teal mountains, a lantern-lit tree house, drifting orange lights            |

How to build it with a 192x108 grid:

1. **Parallax layers**: far sky and clouds, mid mountains or spires, near ground. Draw them as
   static background images behind the simulation, with no per-frame cost.
2. **Sky**: vertical gradient with chunky 2 to 3 pixel clouds (lighter top edge, bluish bottom).
3. **Ground**: the battlefield floor is stone-colored with a grass strip and a few flowers.
4. **Frame the view**: a round gate of cut stone stands around the fight, old trees and leaves hang into
   the upper corners, and mountains, a far bridge and ruined towers fill the distance
   (`src/gfx/land.ts`). The rich drawing keeps to the upper half and the sides: behind the fighters
   the land is all but flat, so nothing competes with a hit.
5. **Lights**: warm orange points (lanterns, fireflies) as 1 to 2 pixel sprites that drift slowly,
   used mostly for the night stage.
6. **Per-level stages**: day, dusk, night, and frost, by swapping the gradient and the background
   layers (`TONES` in `src/gfx/land.ts`, `ARENAS` in `src/gfx/scenery.ts` for the boss fights).
7. **One pixel scale**: the backdrop, the shrine and the marks over the enemies (badges, shields, bars, the
   glow of a shot about to fire) are painted at the sprites' pixel size, four pixels to a cell each
   way, not one pixel per cell, so the fighters and the world read as one picture. Only the
   elements the player draws stay one block per cell.

The simulation draws on top of the background, so background colors must stay muted enough that
the element colors (see `docs/effects.md`) still stand out.
