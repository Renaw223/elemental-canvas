# Effects design

How the battle should look and feel. The target is the satisfying "elemental reaction" feedback
of an anime action RPG, translated to a small pixel grid. Everything here is drawn into the same
pixel buffer as the simulation, so the look stays consistent.

## Principles

1. **Every reaction is readable at a glance**: a distinct color, shape, and sound.
2. **Big feedback for big moments**: small hits stay quiet, reactions get shake, flash, and a short freeze.
3. **Pixel-native**: hard edges, no blur, at the sprites' pixel size. A spark is a bright head of two
   or three pixels with a tail behind it as long as it is fast, so a quick one reads as a streak and
   a slow ember as a dot. Glow is a few extra pixel rings.
4. **Budgeted**: at most 300 particles at once; a config flag turns heavy effects off on weak phones.

## Element colors

The player-facing names are Pyro, Hydro, Electro, and Geo (code names: Fire, Water, Electro, Stone).
The single source of truth is `src/gfx/palette.ts`; this table mirrors it.
Colors are soft and slightly desaturated, each with a pale highlight and a deeper shade. Cells are
shaded by their surroundings (bright edge facing the air, deeper edge facing down).

| Element          | Main color | Highlight | Shade     | Used for                      |
| ---------------- | ---------- | --------- | --------- | ----------------------------- |
| Pyro             | `#ee8a4c`  | `#ffe0a3` | `#b5503c` | Particles, damage numbers, UI |
| Hydro            | `#62b9e4`  | `#e2f5ff` | `#3377b8` | Particles, damage numbers, UI |
| Electro          | `#a97fe0`  | `#f2e8ff` | `#6b48ad` | Particles, damage numbers, UI |
| Geo              | `#dfae4e`  | `#fff1c4` | `#9c7430` | Particles, damage numbers, UI |
| Steam (reaction) | `#eef3f8`  | `#ffffff` |           | Vapor cells and burst         |
| Enemy shots      | `#e0587a`  | `#ffffff` | `#8e2f55` | Projectiles, shrine hits      |
| UI gold          | `#e8c987`  | `#f6f0e2` | `#0e1424` | Frames, text, panels          |

## Reactions

| Reaction        | Trigger                         | Visual                                                             | Sound           | Feel                 |
| --------------- | ------------------------------- | ------------------------------------------------------------------ | --------------- | -------------------- |
| Vaporize        | Pyro meets Hydro                | White-orange puff of rising vapor cells, expanding ring            | Vaporize        | Light shake          |
| Electro-Charged | Electro touches connected Hydro | Violet arc running through the water body, cells flicker pale      | Electro-Charged | Flash, tiny freeze   |
| Overloaded      | Pyro meets Electro              | Explosion with rubble and a shock wave, cells cleared, white flash | Overloaded      | Strong shake, freeze |

An enemy also carries an **aura** from the last element that touched it. Hitting it with a
different element triggers a reaction bonus on top of the normal damage (see `docs` for the table
once the enemy system exists).

## Damage numbers

`src/gfx/numbers.ts` keeps them, and `Renderer.draw` draws them last of all, with a dark edge on every
side, so no sprite, skill banner, flash, or letterbox covers one. While a hero's cut-in fills the
screen they wait behind it and go on afterwards.

The digits are a heavy cut made for them (`NUMERAL_ROWS` in `src/gfx/font.ts`): 6 by 8 font pixels with
strokes two wide, in two tones, the lighter one on top.

- **Small hits** (weapon swings, painted cells) add up into one small number in the element's color.
- **Skills, bursts, and drawn shapes** get their own number, larger (three canvas pixels to a font
  pixel instead of two).
- **Reactions** get their own large number with the name over it in the title font, each in its own
  color:

| Reaction        | Color     |
| --------------- | --------- |
| Vaporize        | `#ff9f43` |
| Melt            | `#ff8fd8` |
| Overloaded      | `#ff4f5e` |
| Electro-Charged | `#b98cff` |
| Freeze          | `#6fe3ff` |
| Shatter         | `#7dffb8` |
| Crystallize     | `#ffe14d` |

- A number never lies on the enemy, so the struck body stays in sight. A hit's number is knocked out
  of it on the side away from the hero, goes over its head when other numbers are in the way, and to
  the near side only where the screen ends. A reaction's number stands over the blast. All of them
  stay on the screen, a big number clears small ones out of its way, and a reaction's name keeps room
  for the number that follows it.
- Each reaction has a blast of its own, painted at the sprites' pixel size (`src/gfx/blast.ts`): an
  explosion of burning lumps inside one dark edge that swell, turn to smoke from the outside in and
  shrink away, with a shock wave in arcs, and chips of rock with burning tails
  (Overloaded); puffs of steam boiling out of a hot core (Vaporize); a pink burst that cools into
  steam and spills molten drops (Melt); a band of water that closes round the foe, thick here and
  thin there, with tongues like small waves and drops of all sizes that fall by their weight, while
  the current runs through it and jumps into the body, and the water again at every later shock
  (Electro-Charged); frost mist and thick crystals that burst out behind the foe (Freeze); bright cracks
  and a ring of fine frost, with large shards of ice that fly apart (Shatter); and a ring of gold crystals that catch a gleam (Crystallize). Each blast
  also lights the scene around it in its color, strongest at the start, and throws sparks, drops, or
  glints of one pixel. A blast is painted again only when it changes, every step while it bursts and
  every other step once it cools. The balls of fire and steam (Overloaded, Vaporize, Melt) and the
  ice (Freeze, Shatter) burst out from behind the foe, which stands dark against them; the others
  grow on its body. On a long boss a
  blast opens over the back, so that its white heart shows and the head stands clear of it.
- A reaction between painted cells far from any foe has the same blast, small, and its name, where it
  happened (`Effects.showField`). It stands in the middle of all the paint that reacted in
  that step, and one is shown at a time, the heaviest first.
- Volt's bolt has a body: a white core in two violet tones, thick when it strikes and thin as it
  dies, with branches that run out to a point (`src/gfx/sigils.ts`). It comes down behind the foe. The
  Electro cells it leaves on the field still spark and stop shots, but show only faintly.
- The other three heroes have great shapes of their own (`src/gfx/skillshapes.ts`), which stand
  behind the foes: Marin's Downpour is a torrent on every foe, torn into strands in the sky and wide
  where it lands, white only behind the foe, with tongues of blue water that curl away to both sides and
  sink soon, so the foe and its number can be read; Terra's Geo Spikes are fangs of cracked stone over the spikes on the field, the
  greatest under the foe, bright gold in the blow. Soon after it the gold drains from the tips down to
  the foot, and what stays is brown stone that is broken into plates, with a last glow in some of the seams
  and chips that fall off its sides; Rime's Frost Spire is a cluster of ice prisms. Stone and ice are
  painted row by row as they rise out of the ground, kept, and slide back.
- The name of a skill and its graphics technique stand on one line, on a slim dark band on the strip
  of earth under the fight, so they never cover the foes, the party or the buttons. The name of an
  attack stands over its enemy and moves up when a number comes up there. Both are painted at the
  sprites' pixel size.
- Other words in the field come in three sizes, in letters with a thin dark edge: labels (attack
  names and their technique, finisher and solid names, ink changes) in half-size letters, callouts
  the player must answer (an enemy burst, a parry, a frozen hero) at three quarters, and shouts for
  the big moments (Inferno, Absolute Zero) at full size. Attack labels stand above the enemy's
  shield and element mark, never on them.
- It pops in large, settles, rises with an ease-out, and fades. `WEAK` stands over a strong hit with
  the element the enemy fears.

## Marks over the enemies

All of these are painted at the sprites' pixel size (`src/gfx/marks.ts`), each once per size and
kept, so they sit in the scene at the scale of the foes they mark.

- The element on an enemy is a badge over its head: the element's mark (a flame, a drop, a turning
  diamond, a hexagon, a flake) on a dark disc rimmed in the element's deep tone. It pops in large,
  settles, bobs, and blinks in its last second before the aura fades.
- A shield is a ward in front of the body, made of the element that cracks it: tongues of flame, a
  running wave, plates of cut stone, two crossing bolts, or shards of ice. It bends round the side
  that faces the hero, thick in the middle and thin at its ends, and breaks away from the ends as it
  wears down. Fire, water and lightning move through four pictures; stone and ice stand still. A
  faint light of the same color lies on the air around the body, and a bar over the enemy shows what
  is left, with the element's badge at its end.
- An enemy about to fire holds a ball of rose light at its muzzle that grows while sparks are drawn
  in toward it. Small arrows mark the path of the attack and light up one after another from the foe
  to the target; when the last one is lit, the attack leaves.
- The name of an attack being wound up stands over the enemy on a small dark band that leans, with
  the graphics technique under it in quiet letters. The hero's skill banner is the same band in the
  hero's colors.
- On a boss the marks, the glows and the shield lie around its picture, and damage numbers stand in
  front of it on the hero's side, so its head stays clear.
- A frozen fighter stands still and dark in a cluster of clear crystals (`src/gfx/icetomb.ts`): a foe,
  a boss, or the hero. Tall crystals stand behind it, clear blocks in front of it with a lit and a
  shaded face, a sheen in slanted bars and a dark rim, and small solid ones root it to the ground, or
  hang under a foe that flies high. The ice shoots up in 5 steps. In its last 24 steps it cracks, in
  the last 12 it trembles, and then it breaks into 26 shards that turn, fall, hop once on the ground
  and come to rest on their side. Shatter throws the same shards, faster. With reduced motion 8 fly.
- The glows around an enemy (a boss breathing, a burst winding up, an opening after a combo) are
  soft round glows that fade toward their edge.

## Camera and timing

| Effect          | Value                                                         |
| --------------- | ------------------------------------------------------------- |
| Screen shake    | 1 to 3 px, decays over 200 ms; Overloaded uses the maximum    |
| Hit stop        | 2 to 5 steps (33 to 83 ms) by hit weight, see below           |
| White flash     | One frame at 40% opacity for Overloaded and enemy defeat      |
| Enemy hit flash | The enemy lights up in the tones of the blow for 2 to 6 steps |

The shake copies the finished scene over itself, moved by whole canvas pixels, so the strip it leaves
along an edge still shows the scene and never a black gap. The HUD, the stroke being drawn and the
damage numbers stay still.

## The hero's blow

- **The lunge.** Through every swing of a melee weapon the hero
  lunges: feet wide, the body leaning into it (a shear of the sprite's rows), the weapon arm turned a
  quarter and stretched out, the other arm swung back (`lunge` in `src/gfx/heroes.ts`). The weapon is
  held in the hand of every pose (`handOf`).
- **The weapons** are polygons laid out along the x axis, turned around the hand, and only then filled,
  so their pixels stay whole and as fine as the hero's (`src/gfx/weaponfx.ts`). A swing leaves a
  crescent behind the blade, full at the blade and thin where the swing began.
- **Flame Arc** is one swing of the whole body, in four keys: drawn back, the cut, carried through, and up
  again (`src/gfx/blowpose.ts`). Each part of Ember's resting picture is turned about its joint (a 2D
  rotation, looked up backwards), her legs are drawn anew for the stride, and both feet stay on their spots.
  The fire starts at the hilt, broad along the blade, and flies on along a spiral around her shoulder until
  it comes down on the foe. It is white where it cuts now; behind that it cools, breaks up into tongues and
  burns away from her end (`src/gfx/flameswing.ts`). The damage, its timing and its reach are the skill's,
  not the picture's.
- **Drawing back.** The hit counts in the step of the press. Then the fight waits for three steps
  (`WIND_UP`) with the hero drawn back, and only then the blow, its sound, its number and the foe's pain
  follow (`Effects.drawBack` and `waitForBlow` in `src/gfx/effects.ts`). Nothing moves in those steps, so
  nobody can dodge or strike in between, and what the blow does to the cells of the field is not shown yet.
  With reduced motion there is no wait.
- **The other four.** Each has four keys of the whole body, held for a few steps (`src/gfx/blowkeys.ts`): Marin
  crouches over her pistol, fires up into the sky and is thrown back by the shot; Terra lifts the maul behind her
  head and brings it down on the ground; Volt lifts the staff to the sky and throws it down toward the foe; Rime
  holds the lance back over her shoulder and drives it at the ground. A small mark shows where the weapon
  does its work (`src/gfx/blowmarks.ts`): the shot, dust, a charge, frost.
- **The way of the maul.** Terra's maul leaves a torn band of gold from behind her head to the ground, and half a star
  of light stands behind it where it lands (`src/gfx/maulswing.ts`). The band is swept: the hand and the angle go
  from one key to the next, and the head of the maul is laid down in streaks along the way. Seven small pictures,
  painted once and kept; the band is gone after 9 steps and the light after 7. Both lie behind her and the foes.
- **Giving way.** A hard blow bends a foe in three poses: driven in, thrown back, up again. It is an image
  warp of its picture that leaves its feet alone (`flinchBend`). A boss is shoved out of its place as well
  and comes home; hits still land where it stands (`shoveOf`).

## Hit impact

Every hit on the enemy is made to feel solid with the same five things at once, scaled by how hard
the hit is (`src/game/battle/impact.ts`):

1. **Flash**: the enemy lights up for a few frames in the tones of the element that struck it, white
   on almost half of its body, inside a dark edge one pixel wide. Its own drawing stays readable in
   the light (`litTones` in `src/gfx/foes.ts`). A hard blow (a heavy or huge hit, or a skill's own hit)
   turns this around: a burst of flame in the same element opens behind the enemy
   (`src/gfx/strike.ts`), and the enemy stands dark in front of it (`shadowed` in
   `src/gfx/foes.ts`): its own drawing in its own colors, sunk a little toward the ink, with the light
   of the blow on its near side only. The burst is white where the blow lands, on the side of the
   hero, and orange behind the enemy, and a small enemy has an inked edge, so its shape stays whole.
   On a boss the edge is bright toward the hero and deep behind. There the blow leads: the bolt
   strikes its head, and a reaction opens behind its back a moment later, without the arcs that would
   cross the body (`calm` in `src/gfx/blast.ts`); the fire of Overloaded is a burst of flame behind
   its shoulders. The shield blinks out for that moment. The burst turns, opens from the middle,
   breaks into flecks and is gone after 24 steps. The
   burst, the slash and the damage number are placed by the enemy's picture (`foeBody` in
   `src/gfx/overlay.ts`), which is often larger than the box that hits land on.
2. **Sound**: a sharp whack (a bright noise click over a quick knock); heavy hits add a low thump.
3. **Particles**: sparks bounce off the struck side, back toward the hero, in white, gold, and the
   element's color.
4. **Knockback**: the enemy is drawn pushed back a few pixels and slides home. It is drawn only, so
   hits never slow the enemy's march.
5. **Shake and freeze**: a tiny screen shake and a hit stop of a few frames.

| Tier   | Damage   | Flash | Knockback | Sparks | Shake | Freeze  |
| ------ | -------- | ----- | --------- | ------ | ----- | ------- |
| Light  | below 8  | 2     | 1 px      | 3      | none  | none    |
| Normal | 8 to 19  | 3     | 3 px      | 6      | 0.5   | 2 steps |
| Heavy  | 20 to 44 | 4     | 4 px      | 10     | 1.2   | 3 steps |
| Huge   | 45 up    | 6     | 7 px      | 16     | 2     | 5 steps |

A reaction counts as at least heavy. Light hits are the repeated ticks (Electro-Charged, Hydro
drops), so a stream of small damage never makes the screen stutter, and after a freeze the next one
waits 12 steps unless the hit is huge. The killing blow freezes for 6 steps and the enemy bursts
into square chunks that fall. The reduce motion setting turns off the shake and the freeze.

**The order of a hit.** Each moment has one lead, so the eye is never asked to look at two things:

1. The blow: the swing or the bolt, the burst where it lands, and the foe, which leans back away from
   it. Behind a small foe the burst flies on the way the blow went. The sky and the ground nearby take
   on a little of the element's color (`src/gfx/castlight.ts`).
2. What it sets off: when a reaction goes off, the swing burns out early.
3. The name: the band with the skill's name and its graphics technique comes up 16 steps after the
   blow (`NAME_AFTER` in `src/gfx/effects.ts`) and stands as long as before. The name of an enemy's
   attack steps back while a blow lands and then goes on, without losing any of its time.

**One pixel size.** Shots, their tails, the glow around a boss and the lightning have the grain of the
sprites, four pixels to a cell each way. A shot is drawn by the same primitives as before on a finer
grid (`fine` in `src/gfx/overlay.ts`), with an ink rim and a side in shadow. Its tail
(`src/gfx/comet.ts`) is a noise field cut into three hard tones, hot at the body and torn at the end.
Tails, orbs and turning shapes are painted once for each angle and kept. The lightning is a trunk of
short pieces, each thick at its head and thin at its end, with branches that throw twigs, and it lands
as a point, so it never hides what it strikes. The marks for the next combo step wait until a heavy
blow is over.

The land behind the fight makes room for this all the time (`src/gfx/land.ts`). Every layer is painted
in its own full colors: mountains, a far bridge, woods, a meadow, a round gate, ruined sister towers of
the shrine, old trees and what is left of a wall. Every pixel remembers how far away its layer is, and
one pass at the end (`airAndLight`) does the rest:

- **Air**: the farther a layer, the more it takes the color of the distance, in dithered steps.
- **Light**: where the way from a pixel to the sun or the moon leads over something farther away, that
  pixel is an edge in the light and shines.
- **Quiet**: in the band behind the fighters (`quiet`) the land keeps only a sixth of its own drawing
  and is flat in tone, so the light, the dark and the detail there belong to the fight.

A land is painted once and is one copy a frame. The lands of the other levels are painted ahead in the
idle moments of the title and results screens, never in a fight (`prepareLands` in `src/main.ts`).
The same idle moments rehearse every great effect once on a hidden canvas (`src/gfx/rehearsal.ts`), so
the first blow of a fight does not have to work out its noise, its glows and its light on the spot. The
pictures of the heroes and the foes of a level are painted in small pieces while its first wave walks in, and those of
its boss before it appears. A number or a title in full strength is one kept picture.

The figures are lifted off the land in turn (`src/gfx/standout.ts`). The side that faces the sky has a
bright edge, the other side a deep one, and small foes have a dark line around them. Behind every
fighter lies a pool on the land, always the opposite of the figure: pale mist behind a dark one, shade
behind a pale one. Both are painted once for each picture and kept. In a boss fight the eclipse does
this instead.

## Character burst cut-in

When a character uses their burst:

1. The screen dims to about 60% for 300 ms.
2. A ring in the element's color expands from the character (Bresenham circle).
3. The character portrait slides in from the side and out again.
4. The burst effect fires on the frame the portrait is fully in.

## Ambience

- Faint floating motes drifting upward, tinted by the active element.
- A slow color shift in the sky gradient to separate waves.
- Ground "ley lines": thin glowing pixel lines on the floor that pulse when ink regenerates.

## UI feel

- Warm cream and gold frames with a soft inner glow, pixel-perfect borders.
- Buttons ease in with a 120 ms overshoot; ink bar fills with a subtle shimmer.
- Victory and defeat panels slide in with the matching sting.

## Config hooks

`effects` in `src/config.ts`: `maxParticles`, `maxShake`, `hitStopSteps`, and `reducedMotion`, which
turns off shake, flashes, and freezes (it also follows the system "reduce motion" setting).
