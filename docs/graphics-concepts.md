# Graphics concepts in the game

Every visible effect in Elemental Canvas is drawn by code that follows a computer graphics idea
from the course. The name of the idea appears on screen next to the skill or attack that uses it.
All primitives live in [src/gfx/shapes.ts](../src/gfx/shapes.ts) and are covered by
`tests/shapes.test.ts`.

## Primitives

| Idea                          | Function                             | Used for                                                               |
| ----------------------------- | ------------------------------------ | ---------------------------------------------------------------------- |
| Bresenham line                | `linePixels`, `plotLine`             | Outlines of the shots, wireframe edges, weapon edges                   |
| Midpoint circle               | `circlePixels`, `plotCircle`         | Rolling Wheel, rim of an orb, Hydro ripples                            |
| Scanline polygon fill         | `polygonSpans`, `fillPolygon`        | Triangle Volley, Geo crystals and hexagons, blades and shafts          |
| 2D rotation, scale, translate | `rotate2d`, `scale2d`, `translate2d` | Spinning projectiles, weapons in a swing, Flame Arc, Square Crush      |
| 3D rotation                   | `rotate3d`                           | Cube Cannon, Pyramid Rain                                              |
| Perspective projection        | `projectPerspective`, `projectShape` | Cube and pyramid wireframes                                            |
| Midpoint displacement         | `lightningPath`                      | Electro lightning (fractal line)                                       |
| Regular and star polygons     | `regularPolygon`, `starPolygon`      | Sigils, triangle and square shapes                                     |
| Shear                         | `leanAt` (`src/gfx/heroes.ts`)       | The lean of a hero who lunges                                          |
| Image warp                    | `flinchBend` (`src/gfx/blowpose.ts`) | A foe that is driven in and thrown back by a hard blow                 |
| Polar coordinates             | `paintBurst` (`src/gfx/strike.ts`)   | The burst of flame behind a heavy blow                                 |
| Histogram equalization        | `litTones` (`src/gfx/foes.ts`)       | How far each tone of an enemy is lit up by a hit, or sinks into shadow |

Other techniques used in the scene: Bayer ordered dithering for the sky gradient, parallax layers
for the scenery, automatic sprite outlines, a particle system, and a fixed 60 Hz timestep.

## Party members

Each character has a signature drawn on the field when the skill is used and a larger one for the
burst (`src/gfx/sigils.ts`). The technique name is shown on the skill banner, in quiet letters
under the name of the skill. The shapes are laid
out in cells, then rasterized four times finer, at the sprites' pixel size: every line, circle and
fill is still the same algorithm, with one canvas pixel to a pixel and lines two pixels wide.

| Character | Element | Technique       | What is drawn                                                                                                                                                                                                       |
| --------- | ------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ember     | Pyro    | 2D Rotation     | A slash of fire from the tip of her sword to the foe: every pixel is turned back around the center of the sweep to find how far along it and how deep behind the cut it lies; a burst of flame turns behind the foe |
| Marin     | Hydro   | Midpoint Circle | Expanding concentric rings                                                                                                                                                                                          |
| Terra     | Geo     | Polygon Fill    | Filled hexagons and crystal spikes (also deal damage)                                                                                                                                                               |
| Volt      | Electro | Fractal Line    | Jagged lightning built by midpoint displacement                                                                                                                                                                     |

Terra is an attacker as well as a wall builder: Geo Spikes rise from the ground under the enemy
and strike it, and a Geo hit on an enemy that carries an aura crystallizes it for extra damage.

## Controls and weapons

The player walks the active hero with **W A S D** (A and D walk, W or Space jumps) or, on a phone,
with the on-screen joystick (left and right walk, up jumps). Nobody taps for a basic attack: each
weapon attacks by itself whenever the enemy is in range (`src/game/battle/weapons.ts`). Painting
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

Every weapon hit, skill, spike, ball, and dropped cube applies its element as an aura for a few
seconds. The next different element reacts with it (`src/game/battle/reactions.ts`). The element on the enemy is
drawn as a mark over its head: a filled triangle for Pyro, a circle under a small triangle for Hydro,
and a diamond whose width follows a cosine (it seems to turn) for Electro. The mark pops in at twice
its size (a scale about its middle) and blinks in its last second. Painting on the enemy
does nothing: the cursor is for building the field. Painted cells that meet each other anywhere
cause the same reactions, with the same names, and near an enemy they hurt it. The pause screen
lists them.

An enemy is what the player sees on it. One that Freeze or Permafrost has locked in ice counts as
ice, so Pyro melts it, Electro shatters it, and Geo crystallizes it; the ice is gone and the enemy
stays dazed for as long as the ice would have held it. One that shocks still run through counts as
charged, so Pyro overloads it. The Ice Dragon is ice itself, the way the slime is water: its aura
comes back 2.5 seconds after a reaction uses it, and nothing can freeze it.

Reactions take their time, the way they do in action RPGs. A pool of water hit by a stream of sparks
reacts every step, so a field reaction hurts each enemy at most once per short window for each kind
(`gridReactionGapSec` in `src/config.ts`: 0.4 s for Vaporize, 0.6 s for Overloaded). Electro-Charged
never hits all at once: it charges the enemy, which takes its first shock 0.3 s later and then one
shock a second for 4 seconds. Charging it again only makes it last longer; a bigger charged pool
makes each shock a little stronger, up to a limit. Before this, a big pool of charged water next to
the enemy could hit it many times a step and beat it in an instant.

| Reaction        | Elements        | Effect                                                                             |
| --------------- | --------------- | ---------------------------------------------------------------------------------- |
| Vaporize        | Pyro + Hydro    | 2.4 times damage for Hydro on Pyro, 1.8 for Pyro on Hydro                          |
| Overloaded      | Pyro + Electro  | 2 times damage, an explosion that throws the enemy back and delays its next attack |
| Electro-Charged | Hydro + Electro | 1.5 times damage, then a shock after 0.3 s and one a second for 4 seconds          |
| Melt            | Pyro + Cryo     | 2.4 times damage for Pyro on Cryo, 1.8 for Cryo on Pyro                            |
| Freeze          | Hydro + Cryo    | 1.3 times damage, the enemy is locked in ice and cannot act                        |
| Shatter         | Electro + Cryo  | 2.2 times damage, breaks rock armor at once                                        |
| Crystallize     | Geo + any aura  | 1.4 times damage, a crystal shard rises as a wall, the shrine mends                |

Every reaction adds 12 damage on top. So swapping matters: let Marin's arrows soak the enemy, then swap to Volt to keep it shocked, or to
Ember right before it fires to stagger it with Overloaded.

## Enemy kinds

Each kind moves differently and has its own favorite shapes (`src/game/battle/enemies.ts`). A level lists
which kind comes in each wave, and unlocks the shapes it may use. A wave can bring two enemies at
once: each has 62% of the health a lone one would have and waits 1.55 times as long between
attacks, and the second never fires at the same moment as the first. The hero's weapon, skills, and
the health bar follow the enemy nearest the shrine; shots, swings, solids, and bursts hit whichever
enemy they touch (a swing or a slash can hit both). The health bar shows both together.

| Enemy   | Movement                                           | Favorite shapes                       |
| ------- | -------------------------------------------------- | ------------------------------------- |
| Herald  | Hovers and lunges as it fires                      | Bolt, triangle, square, cube, pyramid |
| Wisp    | Flies a wide loop, so shots come from many heights | Bolt, triangle, star                  |
| Brute   | Marches toward the shrine and stomps nearby heroes | Square, wheel, cube, pyramid, bolt    |
| Phantom | Vanishes (cannot be hurt) and reappears elsewhere  | Star, triangle, cube, pyramid, bolt   |
| Slime   | Hops toward the shrine in parabolic arcs           | Bolt, star, triangle                  |
| Drake   | Marches in, breathing fire                         | Bolt, wheel, triangle, star           |
| Witch   | Drifts low over the field on a slow sine wave      | Triangle, pyramid, star, bolt, cube   |
| Dragon  | Soars in a figure of eight high above the field    | Pyramid, triangle, cube, bolt, square |

The Tide Slime is made of water: it rises out of a puddle, always carries a Hydro aura, and the aura
comes back 2.5 seconds after a reaction uses it. So Volt on a slime is always Electro-Charged, and
Ember always Vaporize.

## Enemy bursts

Every enemy charges a burst over time (`burst` in `src/game/battle/enemies.ts`): the first after 12
seconds, then one every 21 (a boss every 14). The attack before it is held back, the enemy glows red
and pulses, and "BURST" with the burst's name appears over it 1.4 seconds ahead. Then it throws
three shapes one after another:

| Enemy   | Burst        | Shapes                   |
| ------- | ------------ | ------------------------ |
| Herald  | Shadow Rain  | Pyramid, orb, pyramid    |
| Wisp    | Star Storm   | Star, nova, star         |
| Brute   | Earthquake   | Wheel, square, wheel     |
| Phantom | Twin Beam    | Beam, nova, beam         |
| Slime   | Tidal Burst  | Triangle, star, triangle |
| Drake   | Fire Breath  | Beam, triangle, wheel    |
| Witch   | Witch Fire   | Nova, pyramid, nova      |
| Dragon  | Frost Breath | Beam, pyramid, beam      |

Enemies start with 1050 health and attack every 3.5 seconds; each level scales both (`hpScale` and
`attackScale` in `src/game/campaign/levels.ts`), and each wave adds 25% health and attacks 7% faster.

## Boss ultimates, looks, and the world

A boss also has an ultimate (`ultimate` in `src/game/battle/enemies.ts`: Eclipse, Tempest, Cataclysm, Void
Rift, Tsunami, Wildfire, Midnight Hex, Absolute Zero): the first after 12 seconds, then one every 26, a cut-in banner, the hero's burst cut-in seen from the other
side (a dark red band from the right, the boss breaking out of it, the name landing with a shake),
then six shapes in quick succession. Each boss has a picture of its own (see
"Enemy sprites"): the same creature as its lesser kind, grown larger, its white mask cracked. The world reacts too (`Renderer.setMood`): in a
boss fight the sky is multiplied toward dark crimson, shadow creeps in from the edges, and red ash
drifts; during an ultimate the red deepens and pulses, and a plain enemy winding up a burst dims it
a little.

## Bosses

The last wave of every level is a boss (`boss` in `src/game/campaign/levels.ts`): one of the kinds, drawn
1.5 times bigger, and its picture on the field 1.5 to 1.9 times larger again (see "The arena"), with 1.15 times the health, a little
faster attacks, every shape the level unlocks, and a dark red glow that breathes. It is knocked back
only half as far. Its name stands over the health bar.

### The arena

A boss fights under an eclipse (`buildScenery` with `arena` in `src/gfx/scenery.ts`). The land keeps
its shape and changes its light: the sky sinks to near black, spires and hills become dark cutouts,
and the ground splits into glowing cracks, in a hue of its own for day, dusk, night and frost. The
new picture is painted in idle moments before the boss comes and fades in over 36 frames, so it costs
one copy a frame, like any backdrop. The techniques:

- **Eclipse**: a disc and a corona that falls off exponentially from its rim, cut into five hard
  steps in blocks of two pixels. Noise over the angle changes its reach.
- **Scale2x** (`src/gfx/enlarge.ts`): the boss is enlarged with a rule for pixel art. Every pixel
  becomes four, and a corner takes its neighbors' color where a slanted edge cuts it. The picture is
  doubled twice and sampled down to the size wanted, so a giant has as fine a grain as the heroes.
  It grows up and back: its front, and the box that hits land on, stay where they were.
- **Rim light**: edges of the boss that face up and outward catch the color of the eclipse. The
  hero and the shrine stand on the other side of it, so their colors sink and the edges that face it
  catch it too (`src/gfx/backlight.ts`), once for each picture.
- **One light**: the arena grows darker with the distance from the eclipse, in seven even steps with
  an ordered dither between them (`gloom`). The floor is paved with worn slabs, wider toward the
  viewer, and the boss throws a deep shadow on it, an ellipse filled a row at a time.
- **Haze**: the hills of the arena fade into the glow of the horizon, the far ones most (`hazy`), and
  low over the land the light of the eclipse lies in that haze, so the fight stands against it.

Before a boss wave a short cutscene plays (`src/ui/bossintro.ts`, layers in `src/gfx/bossstage.ts`). The
level's own backdrop goes dark, mist slides in, and two eyes open. An eclipse comes up behind them,
so the boss first shows as a black shape with light along its upper edge (rim light: a pixel is lit
when the pixel above it is empty). Then the light reaches the boss, and its name is written letter
by letter. The techniques:

- **Eclipse**: exponential falloff from the rim of a disc. The reach of the light is a sum of three
  sines around the circle, so the streamers are soft and uneven.
- **One light**: the level's sun or moon is taken out of the card's copy of the backdrop
  (`src/ui/onelight.ts`). Every pixel of the disc and its halo gets the sky color of its row, blended
  between the sky on its left and its right; pixels darker than that sky stand in front and stay.
- **Light at the feet**: a low pool of the boss's color over the water, cut into seven flat steps, so
  dark legs and hems stand out against it.
- **Mist**: four octaves of value noise that repeats across, on three strips that slide at different
  speeds (parallax).
- **Reflection**: the sprite mirrored, flattened, and faded with depth.
- **Smoothness**: every layer is drawn once before the boss arrives, and the page only moves and
  fades the finished canvases. Every move uses one long ease-out; nothing shakes or flashes.

It lasts just under 6 seconds, a tap or a key skips it, and with reduced motion nothing moves. The
boss has its own theme (see `docs/audio.md`).

## Enemy sprites

Every kind has two pictures (`src/gfx/enemypixels.ts`), the lesser rank and the boss, at four pixels
per cell like the heroes. The pictures are still; the motion is an **image warp** (`src/gfx/foes.ts`):
for each pixel of a frame the code looks up where it came from in the still picture (inverse
mapping), shifted by a small sine wave that depends on the place. Cloth sways more toward the hem,
wings beat, stone only breathes, and feet never move. Twelve frames make one loop.

## Title screen

The valley on the title screen has lost its colors (`src/gfx/titleart.ts`, `src/ui/titlescreen.ts`). The
scene is drawn twice, in color and drained to a cold gray, and a mask picks which one shows:

- **Mask**: a field of 384 x 216 numbers from gray to color. Around the shrine the color holds, and
  every level won pushes it further out. The pointer is a brush that adds color, which then fades
  exponentially.
- **Ordered dithering**: the mask is cut with a 4 x 4 Bayer matrix mixed with noise, so color comes
  and goes in pixels.
- **Compositing**: the colored scene is cut by the mask (`destination-in`) and laid over the gray one.
- **Parallax**: the grassy ridge is a layer of its own (`tools/title-art.py` cuts it out with a flood
  fill) and follows the pointer further than the mountains.
- **The brush stroke** behind the chosen line is made of 14 bristles, each with its own start, end,
  and dry spots.

The Herald stands in the mist, closer with every level, and is gone once the journey is won.

## Boss traits

Each boss adds one rule the player has to play around (`src/game/battle/traits.ts`). The rule is shown on
the boss intro card. A boss is met only once. The waves before it are made of its servants, smaller
things out of the same story, and they come back in later levels (see "Servants and shields").

| Boss         | Trait         | The rule                                                           | Counter                        |
| ------------ | ------------- | ------------------------------------------------------------------ | ------------------------------ |
| Dark Herald  | Keeps away    | Backs off from blades                                              | Shoot it (Marin, Volt)         |
| Storm Wisp   | Storm shield  | Takes half damage while it carries Electro                         | Hydro grounds it for longest   |
| Dusk Brute   | Rock armor    | Armor soaks most of a hit; breaking it stuns, a boss grows it back | Geo cracks armor fast          |
| Ember Drake  | Feeds on fire | Pyro heals it                                                      | Hydro (Vaporize)               |
| Pale Phantom | Phase step    | Slips away after a few hits                                        | Electro does not scare her off |
| Tide King    | Splits apart  | Throws off slimes at two thirds and one third of its health        | Cryo bites deep                |
| Hex Witch    | Hex           | Seals the skill and burst of the hero on the field                 | Swap to another hero           |
| Ice Dragon   | Absolute Zero | Its ultimate freezes the hero, shatters water, and halves time     | Pyro melts it and the cold     |

**Absolute Zero.** The dragon's shots freeze the hero instead of knocking it back. Its ultimate
turns the field pale (frost creeps in from the edges, snow falls), freezes the hero in a block of
ice, shatters painted water into ice shards, and for nine seconds slows the hero, cooldowns, and
ink to half speed. Ember is the answer: she resists the freeze, swapping her in melts the hero
free, her Inferno ends Absolute Zero at once, and Pyro melts the
dragon and always hits it for 1.25 times the damage.

## Servants and shields

| Servant      | Serves  | What it is                                  | Shield cracked by |
| ------------ | ------- | ------------------------------------------- | ----------------- |
| Ink Blot     | Herald  | Ink he spilled, wearing half a mask         | none              |
| Storm Chime  | Wisp    | The bell that called her village in         | Hydro             |
| Gate Hand    | Brute   | One gauntlet of the gate he held            | Geo               |
| Lost Hearth  | Drake   | A village stove that will not go out        | Hydro             |
| Waiting Veil | Phantom | The veil, still waiting with a lantern      | Electro           |
| Charm Doll   | Witch   | One of the charms she sewed for a child     | Pyro              |
| Frost Crow   | Dragon  | A bird from the same sketch, never finished | Pyro              |

A shield is always made of the element that cracks it (`shellTones` in `src/gfx/marks.ts`): flames,
water, stone, lightning or ice in front of the body, a bar, and the mark of the element, all painted
at the sprites' pixel size. The ward is an ellipse seen as a distance field: each pixel knows how far
it lies from the curve and how far along it, and the element's rule turns the two into a tone. That
element wears it down three times faster and goes through at full strength; every other hit does
half damage while the shield holds. The HUD names the weakness of the enemy in front, also for a
boss that has no shield.

## Signature attacks

One for each boss, about every 17 seconds (`src/game/battle/signatures.ts`, drawn in
`src/gfx/hazards.ts`). Each one shows on the field where and when it lands, at least half a second
before, and each has an answer that fits it.

| Boss    | Attack          | Technique             | Why                                            | The answer                               |
| ------- | --------------- | --------------------- | ---------------------------------------------- | ---------------------------------------- |
| Herald  | Painted Out     | Alpha mask            | He takes his colors back                       | Jump, parry, or let paint drink it up    |
| Wisp    | Thunder Song    | Midpoint displacement | She is faster than her own thunder             | Step aside, or a stone roof              |
| Brute   | Breaking Ground | Random walk           | The crack he held shut for a hundred years     | Stand between the fissures, jump, Terra  |
| Drake   | Burning Field   | Summed sines          | The fire that never went out                   | Water, or Marin walks through            |
| Phantom | Flash Step      | Motion trail          | She has walked this road in her head for years | Step out of reach, or parry to catch her |
| Slime   | Rising Tide     | Summed waves          | The sea that took his kingdom                  | Stone, ice, a Cryo skill, or jump        |
| Witch   | Binding Thread  | Catenary curve        | The thread she tied on every child             | Walk until it snaps, or Ember burns it   |
| Dragon  | Cold Snap       | Koch snowflake        | It is winter itself                            | Walk out of the ring; Ember resists      |

The Phantom and the Wisp move in a flash step: they are gone from one place and stand in the next
within one step, with pictures of themselves fading along the way. A thin cross of light shows
where the Phantom will stand more than half a second before she cuts.

## Story told through movement

The game has a small story (the painter who gave the world its colors is taking them back, because
gray cannot be lost, and every boss is a person he once painted; see `src/game/campaign/script.ts`),
and the way everyone moves carries it. Each level has a one line `story`
shown on its banner and an `ending` on the level clear panel (`src/game/campaign/levels.ts`).

- **Arrival.** A wave starts with an entrance of about 1.2 seconds (`enterPose` in
  `src/game/battle/motion.ts`): the herald glides in from the right, the wisp swoops down from above, the
  brute walks in with heavy steps, and the phantom fades in out of a ring of light. The enemy holds
  its fire until it has arrived. The banner names the enemy and how it fights.
- **Distance.** The herald throws shapes from afar: it backs away about six cells when the hero
  comes close, and steps forward again when the hero leaves. The brute stomps a hero standing
  against it. The wisp keeps looping and the phantom blinks.
- **Defeat.** A defeated enemy falls apart (`defeatPose`): the herald shudders and sinks, the wisp
  spirals down (a 2D rotation of the sprite), the brute kneels, the phantom flickers and drifts up.
  The next wave starts only after it is gone.
- **The hero.** It braces (feet apart, a little lower) while an attack is announced, hops and
  cheers with both arms up when a wave is cleared, is knocked back and stunned when hit, and kneels
  when the shrine falls (`HeroPose` in `src/gfx/heroes.ts`).

## Boss attacks

The boss chooses randomly from the list of its level, never the same attack twice in a row. Each
attack is announced about 0.7 seconds ahead with a flash and a label (name in white, technique in
gold), so the player can build a wall in time.

| Attack          | Shape        | Technique       | Behaviour                                           |
| --------------- | ------------ | --------------- | --------------------------------------------------- |
| Shadow Orb      | Sphere       | Light Shading   | A small lit sphere flying straight at the shrine    |
| Triangle Volley | Triangles    | Polygon Fill    | Fan of three triangles (a 2D rotation of the aim)   |
| Square Crush    | Square       | Translation     | Drops straight down onto a marked spot, big blast   |
| Rolling Wheel   | Circle       | Midpoint Circle | Rolls along the ground, chewing through walls       |
| Cube Cannon     | Cube (3D)    | 3D Projection   | Lobbed in an arc, spinning wireframe in 3D          |
| Pyramid Rain    | Pyramid (3D) | 3D Rotation     | Three spinning pyramids falling from the sky        |
| Bouncing Star   | Star polygon | Reflection      | Spins and bounces along the ground, bursts on walls |

Every attack is a shape, flat or solid, and there are no lasers. (The nova fan and the sweeping
beam are still in the engine, for bursts and ultimates.) Levels introduce the
attacks gradually: level 1 only has the orb, level 2 adds triangles and the bouncing star, level 3
the square, level 4 the wheel and the cube, level 5 the pyramid, and level 6 uses all seven.

## Drawing shapes: solids

The player's drawing is the core of the game, and the solid is the drawing: it keeps its place, its
size, and (for a triangle) the way it points. Paint freely to build walls, or draw one **closed
shape** and it becomes a **solid** of the active hero's element (`src/game/drawing/gesture.ts`,
`src/game/drawing/solids.ts`):

| Draw     | Solid   | Technique     | What it does                                                                        |
| -------- | ------- | ------------- | ----------------------------------------------------------------------------------- |
| Square   | Cube    | 3D Projection | A block as wide and tall as the rectangle drawn. It falls from where it was drawn   |
| Triangle | Pyramid | 3D Rotation   | Hangs where drawn, looses three spikes at once, then fires the way its tip points   |
| Circle   | Sphere  | Reflection    | A ball as big as the circle drawn, sets off at the enemy, hits it, and is reflected |

- **Fusion.** The moment the shape is closed it fuses into the solid: the drawn path flows into its
  middle as sparks, the clean shape the game recognized (an even triangle with its tip where yours
  pointed, a rectangle, a circle) flashes white and shrinks into the solid, and its name and
  technique appear on the ground. Every solid attacks at once: the pyramid looses a fan of three
  spikes, the sphere sets off at the enemy, and the cube sends a shock wave along the ground when it
  lands (and hits hard if it lands on the enemy).
- **Mana.** Ink is the mana for drawing: 240 points, refilling 36 a second, and a stroke costs half
  of what it did before, so there is room to try shapes. A normal drawing costs 55 (cube), 70
  (pyramid) or 45 (sphere), more for a big one and less for a small one. The ink spent on the
  strokes themselves is given back when the shape is recognized.
- **Control.** Where the shape is drawn is where the solid appears. A cube drawn in front of the
  shrine is a wall (a tall, thin rectangle is a pillar); drawn above the enemy it falls on it and hits
  once with its weight. A pyramid aims where its tip was drawn, with a little help when the tip is
  within about 16 degrees of the enemy. A bigger drawing makes a stronger solid and costs more ink.
- **Recognition.** When the finger lifts, the path of the stroke is smoothed, resampled to equal
  steps, and wrapped in its convex hull. Then the largest triangle and the largest four-sided shape
  inside the hull are measured. The triangle fills at least 0.61 of a drawn triangle; of the rest,
  the four-sided shape fills at least 0.745 of a square (a perfect one 1.0) and less of a circle
  (0.64). Each limit has one shape on each side, so a drawing is never two shapes, and a shaky line
  or one sharp bend hardly moves the numbers. Sharp corners, found by the turning angle, only settle
  a drawing right at a limit. A circle may stop early or run on past its start. A triangle's tip is
  its sharpest corner, or the corner where the stroke started when it is nearly even. A shape must
  be closed and at least 10 by 7 cells. `tests/hand.test.ts` draws hundreds of shaky shapes and
  checks how often each is read right.
- **Pixel changes.** The strokes that drew the shape are taken back out of the grid and their ink is
  refunded, then the solid costs ink by its size. The
  sphere stamps a filled disc of its element into the grid where it hits (a scanline fill with the
  circle equation). A broken cube falls into a pile of stone cells as wide as the cube was.
- **Element.** The hero's element decides the color and what the solid does to the enemy: spikes,
  sphere hits and a dropped cube apply Pyro, Hydro, Electro or Geo, so every solid can start a
  reaction. A Geo cube is sturdier. At most two of a kind and four in all stand at once (only one cube
  and one mirror, see the section on the tower below).
- **Drawing the solids.** The cube uses an oblique projection (front face square, depth carried up
  and to the right) that fills the box that was drawn. The pyramid is a real 3D rotation with
  perspective, back faces skipped, each face lit by the angle of its normal, then turned in the
  picture plane by a 2D rotation so its tip points along the aim. The sphere is a disc whose pixels
  are lit by a surface normal.

## Drawing shapes: window, clipping, and transformations

Three more drawings are made from open strokes. They use the two classic tools of 2D graphics, and
the math lives in one pure file, `src/game/drawing/transform.ts`:

| Draw                  | Result    | Technique       | What it does                                                                       |
| --------------------- | --------- | --------------- | ---------------------------------------------------------------------------------- |
| Line across the enemy | Slash     | Window Clipping | Only the part of the line inside the enemy's window cuts. Through the middle: crit |
| Line anywhere else    | Mirror    | Reflect Matrix  | Every shot that touches it flies back at the enemy as the hero's own               |
| V                     | Boomerang | Spin and Move   | Spins out the way its point faces, hits the enemy, and returns for a second hit    |

Two more closed drawings, and an explosion for the circle:

| Draw            | Result | Technique         | What it does                                                                        |
| --------------- | ------ | ----------------- | ----------------------------------------------------------------------------------- |
| Five-point star | Star   | Polar Coordinates | Spins up, flies at the enemy, and bursts into five shards 72 degrees apart          |
| Long thin blade | Sword  | Scaling           | Grows to full size, then flies along its blade and pierces every enemy in its path  |
| Circle          | Sphere | Reflection        | Bounces at the enemy and back; after three hits or when its time is up, it explodes |

- **Star.** Drawn as an outline or as five crossing lines in one go (a pentagram), and drawn on
  the field with its crossing lines. Recognized by measuring, not by counting corners: walking round the stroke, the distance
  from its middle rises to near its farthest point and falls under 0.6 of it five times. That holds
  for a star outline and for five crossing lines drawn in one go, and not for a pentagon. The
  bar for a point sits around the middle of the drawing's own range (hysteresis), so uneven
  points still count. Five crossing lines are also known by their five corners: at each one the
  lines to the corners before and after meet at a narrow angle (36 degrees in a perfect star, 108
  in a pentagon). In a test of 800 shaky hand-drawn stars every one is read. Its points
  and shards are placed in polar coordinates (r, k times 72 degrees).
- **Sword.** The main axis of the stroke comes from principal component analysis (the covariance
  matrix of the points). A closed stroke at least three times longer than wide, at least 16 cells
  long, that also encloses a real area, is a blade. A rectangle (four corners) stays a cube however
  thin, and a wall painted up and down over itself encloses no area, so painting walls to defend is
  never mistaken for a sword. The sword is drawn in its own frame, then scaled (it grows with a small
  overshoot), rotated to where it flies, and translated; each enemy its blade segment crosses is hit
  once (Cohen-Sutherland clipping against the enemy's box).
- **Sphere blast.** Every enemy whose box lies within the blast radius (the distance to the nearest
  point of the box) is hit, and the ball's element splashes into the field, where it can set off a
  reaction of its own.

- **Window and clipping (Slash).** The enemy's body, with two cells of room, is the clipping window.
  Each end of the stroke gets a 4 bit **Cohen-Sutherland** code (left, right, top, bottom). If both
  codes are zero the line is inside; if they share a bit it is wholly outside; otherwise an end that
  is outside is moved onto the window edge it crosses and the test repeats. What is left is the
  cut: its length sets the damage, and a cut within 3 cells of the enemy's center is a critical hit.
  On screen the whole stroke stays faint, the four corners of the window flash, and only the clipped
  part is bright with a marker at each clipped end.
- **Reflection (Mirror).** The reflection across the drawn line is one 2x3 matrix built the
  textbook way: translate the line to the origin, rotate it onto the x axis, scale y by -1, rotate
  back, translate back (`reflectionAcross`). The same matrix moves the shot's position and, without
  the translation, its velocity, so the shot leaves at the angle it arrived. A vertical mirror turns
  a shot back the way it came, a tilted one sends it up or down. A shot leaving nearly toward the
  enemy is nudged to fly right at it. A mirror lasts five seconds, a long one is cut to 32 cells, and
  it shatters after turning back three shots.
- **Translation and rotation (Boomerang).** The V's point sets the direction (a V pointing nearly at
  the enemy turns to fly at it). Its distance from where it started is a parabola in time, zero at
  both ends and farthest in the middle, so it flies out and comes back to the same spot. It is drawn
  by a rotation matrix (the spin, plus the facing) followed by a translation to where it is, and the
  same matrix at earlier moments leaves the faint copies behind it.
- **Recognition.** A stroke that does not close is a line when no point strays more than 8% of its
  length (plus one cell) from the straight line between its ends and it is at least 16 cells long.
  It is a V when it turns sharply exactly once, each arm is at least 7 cells, and the angle between
  the arms is 25 to 115 degrees. A straight stroke is therefore a slash or a mirror, with one
  exception: Terra's straight line away from the enemy stays painted stone pixels, a wall, so the
  pixel brush keeps its job.
- **Ink.** A clean drawing pays off. When a stroke becomes a solid, its paint comes back, the solid
  costs its price (a slash 18, a mirror 26, a cube 36, a star 36, a sword 40, a pyramid 46, more for
  a bigger drawing), and then 12 ink is given back as a reward, so a small neat shape costs about
  nothing. The change shows under the drawing (INK -20, or INK +2 in gold). A stroke that is not a
  shape keeps its paint and its normal cost: it is still a wall, water, or flames on the field, so
  painting to defend works exactly as before. A closed stroke meant as a shape that cannot be read
  (a missed shape) costs its paint and half of it again (at least 6), shown as "Missed shape". A
  wall painted up and down over itself encloses no area and is never a miss. Each hero draws at
  their own price: Marin 0.8 times, Ember 0.9, Volt 1, Terra 1.1. If there is not enough ink, or the last drawing was
  less than a moment ago, the stroke stays as paint and a short note (No ink, Too soon) appears
  where it was drawn.

## The cursor builds the field

Painting on the enemy does nothing. The brush is for the field, and every element guards it in its
own way: stone walls and water stop shots, a shot that flies into two or more flames burns up (the
flames go with it), and a shot that comes within five cells of a spark is struck by a lightning bolt
from it (midpoint displacement, `lightningPath` in `src/gfx/shapes.ts`; the spark is used up). Fire
and electro paint fade after about one second, so they are quick, cheap shields while stone lasts.
Painted cells also react with each other. A reaction between painted cells close to the enemy hurts it
(steam burst, chain shock, overblast), and the hero's weapon, skills, and the solids do the rest.
One flame bites a disc of two cells out of the ice it touches (`meltRadius`): it goes up as steam, so
no water is left to freeze or boil again. A solid or a heavy shot (a spike, a crescent, a quake, a parried shot)
gives a few of the painted cells it flies through its own element each step, so a drawn ball of fire
melts its way through a wall of ice. Every field reaction shows its name and a small blast where it
happens, one at a time.

## What each way to hurt is worth

Measured on one enemy without an aura, so without reactions (`tests/ratio.test.ts` keeps the order):

| Way                    | Damage                    | Costs                        |
| ---------------------- | ------------------------- | ---------------------------- |
| Weapon, melee / ranged | about 21 / 11 a second    | Standing in reach / nothing  |
| Slash (a line)         | 36, the smallest drawing  | 18 ink, most of it paid back |
| Drawing of normal size | 59 to 128, a star 90      | 28 to 55 ink                 |
| Skill                  | 43 to 68, Marin 20 on all | 6 to 12 s of waiting         |
| Burst                  | 106 to 260                | 60 to 90 energy              |

Played by a careful bot, drawings do 40 to 50% of all damage, bursts and skills 15 to 20% each, and
the weapon about 10%; the rest is reactions of the field.

## Heroes guide

The start and pause screens have a **Heroes** button that opens a guide: one card for every hero
(element, role, weapon and finisher, skill, burst, brush) and a list of the shapes that can be
drawn. When a hero is swapped in, their name, element and weapon float over their head.

## Movement

The scene is never still. Beyond what the enemy kinds do, the boss pulls back while it charges
an attack, lunges forward when it fires, shudders when hit, and has a ground shadow whose size shows
how high it floats (`src/game/battle/motion.ts`). The hero walks and jumps under the player's control
(`src/game/battle/hero.ts`) with alternating legs, a shadow, a small hop when the party member is swapped,
and a knock-back when it is hit.

## Tutorial, the shrine tower, and limits on defense

These came from a friend's play test: the tutorial was hard to follow, and the cube, the mirror, and
endless stone walls were big enough to hide the shrine completely.

- **Tutorial cards.** Each lesson (goal, move, wall, shape, reaction, skill, burst) opens a card with
  a picture and two or three lines. The game loop runs no simulation steps while a card is open, so
  the fight holds still. A tap anywhere, the Got it button, Space, Enter, or Esc closes it. A short
  hint then stays while the player tries the lesson. The control the card talks about glows through
  the dimmed field. A lesson only counts after its card was read, and the Tutorial button on the
  title screen plays it again (`src/game/campaign/tutorial.ts`, `src/ui/tutorialcard.ts`).
- **A tower in proportion.** The shrine is now an 18 by 34 cell tower (it was 12 by 18), painted at the
  sprites' pixel size (`src/gfx/shrine.ts`). A cube is at
  most 16 by 20 cells and a mirror at most 32 cells long, so neither can cover it. The Geo burst
  dome is an ellipse, (x/a)^2 + (y/b)^2 = 1, sized to fit over the tower.
- **Health to match.** A tower with nearly three times the area is hit far more often, so the
  shrine has 200 health (it had 100), and the Geo burst and Crystallize mend twice as much. The
  balance bots show the last level back where it was: a skilled bot wins it with about a quarter of
  the shrine left, and a casual one still loses.
- **One guard of each kind.** Only one cube (12 seconds) and one mirror (5 seconds, three shots) can
  stand at once. A cracked line on the mirror shows each shot it has taken.
- **Painted stone is a queue.** At most 340 painted stone cells stand at once. They are kept in the
  order they were painted, and when a new wall goes over the limit, the oldest cells crumble first
  (first in, first out; `src/game/drawing/walls.ts`).
