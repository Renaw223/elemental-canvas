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

## Controls and weapons

The player walks the active hero with **W A S D** (A and D walk, W or Space jumps) or, on a phone,
with the on-screen joystick (left and right walk, up jumps). Nobody taps for a basic attack: each
weapon attacks by itself whenever the enemy is in range (`src/game/weapons.ts`). Painting
elements is still how walls and grid reactions are made, and swapping the party changes the weapon.

| Character | Weapon       | Style  | Combo (two hits, then the finisher)                       | Drawing technique          |
| --------- | ------------ | ------ | --------------------------------------------------------- | -------------------------- |
| Ember     | Cinder Blade | Melee  | Slash down, slash up, Flame Crescent (a slash that flies) | 2D rotation, polar arc     |
| Marin     | Tide Bow     | Ranged | Arrow, arrow, Triple Shot (three arrows in a fan)         | Bresenham line             |
| Terra     | Stone Maul   | Melee  | Slam, slam, Quake Slam (ground wave and a rock wall)      | Scanline fill, 2D rotation |
| Volt      | Spark Orb    | Ranged | Orb, orb, Orb Burst (three homing orbs)                   | Midpoint circle            |

Pips over the hero's head count the hits of the combo, and the finisher's name appears under the
hero when it lands. The combo starts over after a short pause, a swap, or a hit. A hero hit by an
enemy shape is knocked back and stunned for a moment; jumping clears low shapes such as the
rolling wheel. The hero never shields the shrine.

## Elemental reactions

Every weapon hit, skill, and painted cell that touches the enemy applies its element as an aura for
a few seconds. The next different element reacts with it (`src/game/reactions.ts`). Painted cells
that meet on the field cause the same reactions, with the same names. The pause screen lists them.

| Reaction        | Elements        | Effect                                                                               |
| --------------- | --------------- | ------------------------------------------------------------------------------------ |
| Vaporize        | Pyro + Hydro    | Hydro on a Pyro aura doubles the damage, Pyro on Hydro is 1.5 times                  |
| Overloaded      | Pyro + Electro  | 1.6 times damage, an explosion that throws the enemy back and delays its next attack |
| Electro-Charged | Hydro + Electro | 1.3 times damage, then shocks every half second for 3 seconds                        |
| Crystallize     | Geo + any aura  | 1.4 times damage, a crystal shard rises as a wall, the shrine mends                  |

So swapping matters: let Marin's arrows soak the enemy, then swap to Volt to keep it shocked, or to
Ember right before it fires to stagger it with Overloaded.

## Enemy kinds

Each kind moves differently and has its own favorite shapes (`src/game/enemies.ts`). A level lists
which kind comes in each wave, and unlocks the shapes it may use.

| Enemy   | Movement                                           | Favorite shapes                       |
| ------- | -------------------------------------------------- | ------------------------------------- |
| Herald  | Hovers and lunges as it fires                      | Bolt, triangle, square, cube, pyramid |
| Wisp    | Flies a wide loop, so shots come from many heights | Bolt, triangle, nova, star            |
| Brute   | Marches toward the shrine and stomps nearby heroes | Square, wheel, cube, pyramid, bolt    |
| Phantom | Vanishes (cannot be hurt) and reappears elsewhere  | Beam, star, nova, bolt, triangle      |

## Boss attacks

The boss chooses randomly from the list of its level, never the same attack twice in a row. Each
attack is announced about 0.7 seconds ahead with a flash and a label (name in white, technique in
gold), so the player can build a wall in time.

| Attack          | Shape        | Technique         | Behaviour                                              |
| --------------- | ------------ | ----------------- | ------------------------------------------------------ |
| Shadow Bolt     | Line segment | Bresenham Line    | Fast straight bolt                                     |
| Triangle Volley | Triangles    | Polygon Fill      | Fan of three triangles (a 2D rotation of the aim)      |
| Square Crush    | Square       | Translation       | Drops straight down onto a marked spot, big blast      |
| Rolling Wheel   | Circle       | Midpoint Circle   | Rolls along the ground, chewing through walls          |
| Cube Cannon     | Cube (3D)    | 3D Projection     | Lobbed in an arc, spinning wireframe in 3D             |
| Pyramid Rain    | Pyramid (3D) | 3D Rotation       | Three spinning pyramids falling from the sky           |
| Nova Fan        | Small bolts  | Polar Coordinates | Nine bolts in a fan, one angle step apart              |
| Bouncing Star   | Star polygon | Reflection        | Spins and bounces along the ground, bursts on walls    |
| Sweeping Beam   | Line         | Line Rotation     | A line turned a little each step, burns slits in walls |

Levels introduce the attacks gradually: level 1 only has the bolt, level 2 adds triangles and the
bouncing star, level 3 the square, level 4 the wheel and the nova fan, level 5 the cube and the
beam, and level 6 uses all nine.

## Movement

The scene is never still. Beyond what the enemy kinds do, the boss pulls back while it charges
an attack, lunges forward when it fires, shudders when hit, and has a ground shadow whose size shows
how high it floats (`src/game/motion.ts`). The hero walks and jumps under the player's control
(`src/game/hero.ts`) with alternating legs, a shadow, a small hop when the party member is swapped,
and a knock-back when it is hit.
