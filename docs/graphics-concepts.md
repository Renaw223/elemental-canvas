# Graphics concepts in the game

Every visible effect in Elemental Canvas is drawn by code that follows a computer graphics idea
from the course. The name of the idea appears on screen next to the skill or attack that uses it.
All primitives live in [src/gfx/shapes.ts](../src/gfx/shapes.ts) and are covered by
`tests/shapes.test.ts`.

## Primitives

| Idea                          | Function                             | Used for                                      |
| ----------------------------- | ------------------------------------ | --------------------------------------------- |
| Bresenham line                | `linePixels`, `plotLine`             | Shadow Bolt, wireframe edges, Pyro star rays  |
| Midpoint circle               | `circlePixels`, `plotCircle`         | Rolling Wheel, Hydro ripples                  |
| Scanline polygon fill         | `polygonSpans`, `fillPolygon`        | Triangle Volley, Geo crystals and hexagons    |
| 2D rotation, scale, translate | `rotate2d`, `scale2d`, `translate2d` | Spinning projectiles, Pyro star, Square Crush |
| 3D rotation                   | `rotate3d`                           | Cube Cannon, Pyramid Rain                     |
| Perspective projection        | `projectPerspective`, `projectShape` | Cube and pyramid wireframes                   |
| Midpoint displacement         | `lightningPath`                      | Electro lightning (fractal line)              |
| Regular and star polygons     | `regularPolygon`, `starPolygon`      | Sigils, triangle and square shapes            |

Other techniques used in the scene: Bayer ordered dithering for the sky gradient, parallax layers
for the scenery, automatic sprite outlines, a particle system, and a fixed 60 Hz timestep.

## Party members

Each character has a signature drawn on the field when the skill is used and a larger one for the
burst (`src/gfx/sigils.ts`). The technique name is shown on the skill banner.

| Character | Element | Technique       | What is drawn                                         |
| --------- | ------- | --------------- | ----------------------------------------------------- |
| Ember     | Pyro    | 2D Rotation     | A star polygon that rotates and scales while it fades |
| Marin     | Hydro   | Midpoint Circle | Expanding concentric rings                            |
| Terra     | Geo     | Polygon Fill    | Filled hexagons and crystal spikes (also deal damage) |
| Volt      | Electro | Fractal Line    | Jagged lightning built by midpoint displacement       |

Terra is an attacker as well as a wall builder: Geo Spikes rise from the ground under the enemy
and strike it, and a Geo hit on an enemy that carries an aura crystallizes it for extra damage.

## Boss attacks

The boss chooses randomly from the list of its level, never the same attack twice in a row. Each
attack is announced about 0.7 seconds ahead with a flash and a label (name in white, technique in
gold), so the player can build a wall in time.

| Attack          | Shape        | Technique       | Behaviour                                         |
| --------------- | ------------ | --------------- | ------------------------------------------------- |
| Shadow Bolt     | Line segment | Bresenham Line  | Fast straight bolt                                |
| Triangle Volley | Triangles    | Polygon Fill    | Fan of three triangles (a 2D rotation of the aim) |
| Square Crush    | Square       | Translation     | Drops straight down onto a marked spot, big blast |
| Rolling Wheel   | Circle       | Midpoint Circle | Rolls along the ground, chewing through walls     |
| Cube Cannon     | Cube (3D)    | 3D Projection   | Lobbed in an arc, spinning wireframe in 3D        |
| Pyramid Rain    | Pyramid (3D) | 3D Rotation     | Three spinning pyramids falling from the sky      |

Levels introduce the attacks gradually: level 1 only has the bolt, level 2 adds triangles, level 3
the square, level 4 the wheel, level 5 mixes bolt, square, wheel and cube, and level 6 uses all six.

## Movement

The scene is never still. The boss hovers, pulls back while it charges an attack, lunges forward
when it fires, shudders when hit, and has a ground shadow (`src/game/motion.ts`). The active hero
walks toward the place where the player paints (with alternating legs), hops when the party
member is swapped, and returns to the shrine afterwards. Movement only changes how the scene looks;
it does not change the simulation, so the balance tests are not affected.
