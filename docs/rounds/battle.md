# Battle rounds

Blind-judged rounds for the battle scene as drawn inside the field: scenery and light for each
region, hero and foe sprites, attacks and reactions, hit feedback, damage numbers, boss signatures,
shake and particles (see `docs/judging.md`). Scores are the mean of three fresh judges, out of 50
(five scores from 1 to 10). Shots come from `tools/shotset.mjs`; reference stills come from
official store pages and stay outside the repository.

## Bar test 1 (2026-12-24)

| Moment                 | Reference              | Ours | Reference | Votes for ours |
| ---------------------- | ---------------------- | ---- | --------- | -------------- |
| Day battle (level 1)   | Dead Cells, combat     | 20.3 | 39.0      | 0 of 3         |
| Night battle (level 6) | Dead Cells, combat     | 15.7 | 40.3      | 0 of 3         |
| Overloaded reaction    | Noita, explosion       | 21.0 | 36.0      | 0 of 3         |
| Boss fight (level 4)   | Blasphemous, boss duel | 18.0 | 41.0      | 0 of 3         |
| **Mean**               |                        | 18.8 | 39.1      | 0 of 12        |

What the judges named, most often first:

- Giant pixel words in the field ("ROLLING WHEEL / MIDPOINT CIRCLE", "OVERLOADED 92") read like
  debug labels and cover the foe, its bar and its marks (9 of 12 judges).
- A quiet moment with nothing landing, so the shot has no action (5 of 12).
- Overloaded is a faint pink circle with confetti rather than a blast (3 of 12).
- Mixed pixel scales: fine sprites against chunky clouds, spires and shrine (1 of 12).

## Round 1 (2026-12-24): words in the field sized to fit the scene

- Change: attack names, finisher names and other labels in the field use half-size letters with a
  thin dark edge and stand above the foe's shield and element mark. Callouts the player must answer
  (an enemy burst, a parry, a frozen hero) are three quarters of full size, and only the big shouts
  (Inferno, Absolute Zero) stay full size. Damage numbers are smaller (letter pixels of 0.75 cells
  for small hits and 1.25 for skills and reactions, down from 1 and 2), and a reaction's name sits
  over its number in half-size letters.
- The shot set gains one plain battle for each region (day, dusk, night, frost), one shot for each
  reaction (Vaporize, Overloaded, Electro-Charged, Melt, Freeze, Shatter, Crystallize), a heavy hit
  and a killing blow.
- Progress vote (a sheet of the boss, night, Overloaded and Perfect shots, desktop): 2 of 3 for the
  new build, with mean scores of 20.7 for the new build and 21.7 for the old. The judge who chose
  the old build found the smaller words too thin to read, with "OVERLOADED" pressed onto its number.
- Frame cost in a boss fight with a reaction every quarter second: 1.6 ms a frame on desktop (2.7 ms
  at the 95th percentile); 12.5 ms in the phone view with the processor slowed four times.
  `ec.music.stats.late` stayed at 0.
- Next flaw: the reactions themselves. Overloaded is a tinted ellipse and a few specks, so a
  reaction has no shape or light of its own.

## Round 2 (2026-12-24): every reaction gets a shape and a light of its own

- Change: a reaction no longer washes the foe in a tinted ellipse with square confetti. Each one has
  its own blast, painted at the sprites' pixel size: Overloaded bursts into a ball of fire in hard
  bands that cools into smoke, with a shock ring and bolts; Vaporize boils into puffs of steam lit
  from above; Melt is a pink burst that cools into steam and spills drops; Electro-Charged crawls
  over the body in bolts; Freeze grows ice spikes out of the foe inside a frost mist; Shatter cracks
  and throws spinning shards; Crystallize raises a ring of gold crystals that catch a gleam. Each
  lights the scene around it in its color and throws fine sparks.
- Progress vote (a sheet of the Overloaded, Vaporize, Freeze and Crystallize shots, desktop): 3 of 3
  for the new build, with mean scores of 29.0 for the new build and 22.0 for the old. All three
  judges named the same flaw in the old build: every reaction was the same soft disc with square
  confetti, told apart only by its tint.
- Frame cost in a boss fight with a strike every second, in the phone view with the processor
  slowed four times: 8.8 ms a frame against 7.5 ms before (15.1 ms against 11.1 ms at the 95th
  percentile), of which the blasts take 1.4 ms. `ec.music.stats.late` stayed at 0.
- Next flaw: the backdrop. The clouds, spires, hills and trees are painted one pixel to a cell, four
  times coarser than the fighters and the blasts, so the fighters look pasted onto it.

## Bar test 2 (2026-12-24, after round 2)

The same four shots of the game, taken again, against the same references.

| Moment                 | Reference              | Ours | Reference | Votes for ours |
| ---------------------- | ---------------------- | ---- | --------- | -------------- |
| Day battle (level 1)   | Dead Cells, combat     | 18.7 | 39.3      | 0 of 3         |
| Night battle (level 6) | Dead Cells, combat     | 16.0 | 41.3      | 0 of 3         |
| Overloaded reaction    | Noita, explosion       | 23.0 | 36.7      | 0 of 3         |
| Boss fight (level 4)   | Blasphemous, boss duel | 18.0 | 40.0      | 0 of 3         |
| **Mean**               |                        | 18.9 | 39.3      | 0 of 12        |

What the judges named, most often first:

- Nothing lands: in the day and night shots the hero and the foe stand apart and no blow connects
  (7 of 12). The shots show the calm start of a wave while the references show a hit; the shot set
  should show a blow landing in each region before the next bar test.
- Mixed pixel scales: fine fighters and blasts against chunky clouds, spires, hills and shrine
  (5 of 12).
- The damage number and the reaction's name still sit on top of the foe (3 of 12).
- The pink square that warns of a foe's next shot reads as a missing texture (2 of 12).

## Round 3 (2026-12-24): the backdrop painted at the sprites' pixel size

- Change: the sky, clouds, spires, hills, trees and floor were painted one pixel to a cell, four
  times coarser than the fighters. They are now painted at the sprites' pixel size, in the same
  layout: a sky in hard bands with dithered seams, clouds heaped from round puffs and lit from the
  upper left, a far range of mountains in the haze (with snow on the frozen peak), rock spires with
  facets, seams, cracks, moss and a waterfall, two rows of hills with small trees on the far ridge,
  trees in leafy clumps, and turf with blades of grass (or lumps of snow) over layered dirt with
  pebbles. The moon, the low sun and the falling snow are painted the same way. The field draws
  this picture under a see-through layer of cells, so empty cells and the floor show it and steam
  lets it through as it thins. Each stage is painted once, in 25 to 65 ms, and kept.
- Progress vote (a sheet of the day, night, boss and snow battles, desktop): 3 of 3 for the new
  build, with mean scores of 22.7 for the new build and 21.0 for the old. All three judges named
  the old backdrop's stepped clouds and flat slab pillars as its worst flaw.
- Frame cost in a boss fight with a strike every second, in the phone view with the processor
  slowed four times: about 10 ms a frame, the same as the build before it (9.7 ms against 10.0 ms
  in runs side by side; the interface change that came in from main moved both up from the 8.8 ms
  of round 2). Desktop 1.8 ms. `ec.music.stats.late` stayed at 0.
- Next flaw: the marks on the foes. Shield rings, element badges and health bars are drawn a cell
  to a pixel, now much coarser than everything around them, and an attack's name sits on the badge
  and the bar.

## Round 4 (2026-12-24): the marks over the foes painted at the sprites' pixel size

- Change: the marks over the foes were drawn a cell to a pixel: a ring of thick dashes, badges on
  black discs eleven cells wide, a bar two cells thick, a pink square of five cells at the muzzle of
  a foe about to fire, and flat discs of color with stepped edges for the glows. They are now painted
  at the sprites' pixel size: badges with the element's mark on a rimmed disc, a shield that is a
  bubble lit at its rim with a ring of plates on it, a bar three pixels thick, a pulsing ball of
  rose light with sparks drawn in toward it, dots of two pixels along the path of the shot, and
  soft glows. The attack's name and technique now stand above the badge and the bar instead of on
  them.
- Progress vote (the same sheet of four moments, desktop): 3 of 3 for the new build, with mean
  scores of 25.0 for the new build and 20.0 for the old. All three named the old pink square as its
  worst flaw ("reads as a missing texture").
- Frame cost in a boss fight with a strike every second, in the phone view with the processor
  slowed four times: about 10 ms a frame (9.6 and 10.7 ms in two runs), the same as round 3.
  Desktop 1.8 ms. `ec.music.stats.late` stayed at 0.
- Next flaw: all three judges still call the rings, badges and bars thin overlays pasted on the
  fighters. Also seen: hit particles are still squares a cell wide, and so is the shrine.

## Bar test 3 (2026-12-24, after round 4)

The day and night shots changed: bar test 2's judges saw no blow land in them, while the references
show a hit, so the shot set now has a moment for each region at the instant the hero's skill lands
(`day-hit`, `dusk-hit`, `night-hit`, `frost-hit` in `tools/shotset.mjs`), and these two use it. The
other two shots and all four references are the same as before.

| Moment                            | Reference              | Ours | Reference | Votes for ours |
| --------------------------------- | ---------------------- | ---- | --------- | -------------- |
| Day battle, skill lands (level 1) | Dead Cells, combat     | 15.0 | 38.7      | 0 of 3         |
| Night battle, skill lands (lvl 6) | Dead Cells, combat     | 14.3 | 37.7      | 0 of 3         |
| Overloaded reaction               | Noita, explosion       | 21.3 | 35.0      | 0 of 3         |
| Boss fight (level 4)              | Blasphemous, boss duel | 20.7 | 41.3      | 0 of 3         |
| **Mean**                          |                        | 17.8 | 38.2      | 0 of 12        |

What the judges named, most often first:

- The skill banner: a white band across the top third of the screen, in letters of the 3x5 font
  scaled eight times, which break up on the white and run under the party's portraits, so it reads
  as a rendering glitch and buries the hit (6 of 12: all six day and night judges).
- The damage number and the reaction's name are stamped over the foe and its blast (3 of 12).
- The boss fight has no fight in it: the drake stands idle far from the hero, and the attack's name
  floats in the empty sky as the loudest thing on screen (3 of 12).

## Round 5 (2026-12-24): the skill banner redrawn

- Change: the skill banner was a white band across the top third of the field, in letters of the
  3x5 font scaled eight times, and it shot in from the left, so at the instant the skill landed it
  was still sliding under the party's portraits. It is now a slim dark band, 48 pixels tall, right
  of the portraits and the hero's name on a desktop and on a phone, painted at the sprites' pixel
  size: edges in the hero's colors, speed lines, the skill's name in a new 5x7 title font at three
  canvas pixels to a letter pixel, white over the hero's light tone, and under it the hero and the
  technique in the 3x5 font at half size. It stands in place from the first step, so it reads as
  the skill lands; only its letters settle in.
- Progress vote (a sheet of the four `-hit` moments, desktop): 3 of 3 for the new build, with mean
  scores of 26.0 for the new build and 15.0 for the old. All three named the old banner as its worst
  flaw ("reads as a rendering bug").
- Frame cost in a boss fight with a strike every second, in the phone view with the processor
  slowed four times, with the banner held on screen: 11.7 and 12.0 ms a frame, against 11.8 ms
  without it in the same minutes (the machine was busier than in round 4). Desktop 2.0 ms.
  `ec.music.stats.late` stayed at 0.
- Next flaw: the skill's hit has no weight. No arc of flame links the hero to the foe, the hero
  stands still, and the foe turns into a pale mush under the number (3 of 3).

## Round 6 (2026-12-24): the hit drawn at the sprites' pixel size

- Change: at the instant a skill lands, the foe was a white blob under a mush of cream and orange
  squares. Shooting the hit with one part taken away at a time showed what made it: sparks drawn as
  squares one cell wide, the skill's sign (Ember's spinning star) rasterized in cells with a see-through
  fill, and the solid white of the hit flash. The sparks are now drawn at the sprites' pixel size, a
  bright head with a tail as long as the spark is fast; the signs are laid out in cells as before but
  rasterized four times finer, with lines two pixels wide; and the white flash has a dark edge one
  pixel wide, so the foe's shape reads against a bright sky, snow or fire. The fire left on the field
  stays in cells: it is the field's own medium.
- Progress vote (a sheet of the four `-hit` moments, desktop): 2 of 3 for the new build, with mean
  scores of 22.3 for the new build and 21.3 for the old. The two who chose it named the old hit as
  "a clump of orange and cream squares" with "single squares across the sky like dead pixels"; the
  one who did not found the new hit too small and pale.
- Frame cost in a boss fight with a skill cast whenever it is ready and a strike every second, in the
  phone view with the processor slowed four times: 13.9, 14.1, 13.7 and 13.1 ms a frame, against
  12.7 and 13.8 ms for round 5 served side by side. Desktop 2.0 ms. `ec.music.stats.late` stayed
  at 0.
- Next flaw: still no flame arc. Nothing travels from Ember to the foe, and the hit is small and pale
  under the damage number and the element badges stacked on top of it (3 of 3).

## Round 7 (2026-12-24): Ember's Flame Arc drawn as an arc

- Change: all three judges of round 6 said that Flame Arc showed no arc, since nothing went from
  Ember to the foe. Her skill now draws a crescent of fire from her sword over to the side of the foe
  it strikes (`src/gfx/flamearc.ts`). Its points are one point turned around a center by a rotation
  matrix, so it also shows the technique behind the skill, 2D rotation. It is drawn at the sprites'
  pixel size: a white core in a pale band, a flame rim and a deep edge, 16 pixels at the widest,
  licks of flame on its outer side, and a white glint where it lands. It reaches the foe in three
  steps, then burns away from Ember's end.
- Progress vote (a sheet of the four `-hit` moments, desktop): 3 of 3 for the new build, with mean
  scores of 27.0 for the new build and 22.0 for the old. All three named the old one's worst flaw as
  nothing linking Ember to the foe.
- Frame cost in a boss fight with a skill cast whenever it is ready and a strike every second, in the
  phone view with the processor slowed four times: 6.8, 6.8 and 6.7 ms a frame, against 6.5, 6.4,
  6.2 and 6.4 ms for round 6 served side by side, so the arc costs about 0.35 ms a frame while it is
  on screen (the machine was less busy than when round 6 was measured). Desktop 1.4 ms.
  `ec.music.stats.late` stayed at 0.
- Next flaw: where the arc lands, the struck foe is a white blob under the damage number, the element
  badges and the shield ring, so the hit reads as a pile of interface (3 of 3). One judge also found
  the arc too smooth and even, like a guide line.

## Bar test 4 (2026-12-24, after round 7)

The same four moments and the same four references as bar test 3. The judges used the same prompt, in
a leaner setup that can only open the two images.

| Moment                            | Reference              | Ours | Reference | Votes for ours |
| --------------------------------- | ---------------------- | ---- | --------- | -------------- |
| Day battle, skill lands (level 1) | Dead Cells, combat     | 23.7 | 37.3      | 0 of 3         |
| Night battle, skill lands (lvl 6) | Dead Cells, combat     | 22.7 | 38.3      | 0 of 3         |
| Overloaded reaction               | Noita, explosion       | 21.0 | 33.7      | 0 of 3         |
| Boss fight (level 4)              | Blasphemous, boss duel | 22.0 | 41.7      | 0 of 3         |
| **Mean**                          |                        | 22.3 | 37.8      | 0 of 12        |

The best mean so far (17.8 in bar test 3), with the references level. What the judges named, most
often first:

- The struck foe is a white blob, or lost in the blast, with the damage number, the element badge,
  the star and the shield ring stacked on top of it (9 of 12).
- Ember stands idle and upright while her skill lands (4 of 12).
- Flame Arc is a thin, even, smooth curve that reads as the path of a throw, not as a slash (all
  three day judges).
- The boss fight has no clash in it: a small drake, an empty stage, floating text, a badge with
  nothing under it (3 of 12).

## Round 8 (2026-12-24): the struck foe stays in sight

- Change: at the instant of a heavy blow the foe is now the subject. The hit flash no longer paints it
  solid white: the foe is redrawn in the tones of the element that struck it, white on almost half of
  its body, with the tones given out by rank (histogram equalization, `litTones` in
  `src/gfx/foes.ts`), so its own drawing stays readable. A star in the same tones opens behind it, a
  dark heart in a burning rim that sets the bright body off against any sky. The damage number has
  its own heavy digits and is knocked out of the body on the side away from the hero, a reaction's
  stands over the blast, and the balls of fire and steam burst out from behind the foe. The element
  badge no longer doubles in size as it lands. The screen shake now moves the finished scene inside
  the canvas, so no black strip shows at the edges.
- Progress vote, first try: 0 of 3. That version also darkened the whole stage behind the blow, tinted
  the foe orange and used thin digits. All three judges saw a hazy blue wash that turned noon into
  dusk. The contrast had to come from the foe and what is right behind it, not from the scene.
- Progress vote, second try (a sheet of the day, night and frost `-hit` moments and `overloaded`,
  desktop): 3 of 3 for the new build, with mean scores of 27.7 for the new build and 24.0 for the old.
- The shot set now waits until the hero may use the skill, so the `-hit` moments no longer miss it.
- Frame cost in a boss fight with a skill cast whenever it is ready and a strike every second, in the
  phone view with the processor slowed four times: the star takes 0.25 ms a frame and the copy that
  shakes the scene 0.31 ms. Whole frames took 10.4, 10.8 and 7.0 ms, against 9.3, 6.7 and 18.4 ms for
  round 7 measured at the same moments; the machine was busy, so the parts say more than the totals.
  Desktop 1.5 ms. `ec.music.stats.late` stayed at 0.
- Next flaw: the star is a flat, hard-edged shape that reads as a sticker beside the fine flame of the
  arc, and at night the star, the shield and the foe crowd against Ember (3 of 3).

## Round 9 (2026-12-24): the blow

- Change: the hero's skill now looks like a blow. Ember lunges, feet wide and body leaning in, with her
  arm and sword stretched out, and the Flame Arc leaves the tip of the blade as a broad slash: a
  white-hot edge, then pale, orange and red flame torn into tongues that stream back to the sword. A
  foe close by gets a wide swing around her. The flat star behind the foe is now a burst of flame
  painted pixel by pixel, in every element's tones. All five heroes lunge, and their weapons are drawn
  in the hand of every pose at the sprites' pixel size, with a crescent behind every swing. The name
  of an enemy's attack no longer covers its badges.
- The shot set now stages the fire reactions with Ember's skill, as they happen in play.
- Progress vote (a sheet of `day-hit`, `night-hit`, `overloaded` and `frost-hit`, desktop): 3 of 3 for
  the new build, with mean scores of 27.3 for the new build and 22.3 for the old. The old arc read as
  "a trajectory guide or fishing line".
- Frame cost in a boss fight, in the phone view with the processor slowed four times: 11.6 and 14.0 ms
  against 11.2 and 13.4 ms for round 8 at the same moments. Desktop 1.6 ms. `ec.music.stats.late`
  stayed at 0.
- Next flaw (3 of 3): the lit foe has the same white and orange as the burst and the slash, so the two
  melt into one shape, worst at night where the foe stands next to Ember.

## Round 10 (2026-12-24): the foe stands out from the burst

- Change: at the instant of a hard blow the foe now stands dark in front of a white-hot burst, inside a
  bright edge, instead of white on orange. Its shield blinks out for that moment. The burst, the slash
  and the damage number are placed by the foe's picture and not by its smaller hit box, so the burst
  sits behind the middle of the body and the number beside it. Every skill hit counts as a hard blow.
  A stunned hero blinks at half strength and never disappears.
- Progress vote (a sheet of `day-hit`, `night-hit`, `overloaded` and `frost-hit`, desktop): 3 of 3 for
  the new build, with mean scores of 26.3 for the new build and 24.0 for the old. All three named the
  old build's cream-white foe that melts into the slash.
- Frame cost in a boss fight, in the phone view with the processor slowed four times: 14.3 ms against
  14.5 ms for round 9 at the same moment. Desktop 1.5 ms. `ec.music.stats.late` stayed at 0.
- Next flaw (2 of 3): the skill's banner and the names over the foes, with their graphics terms, are the
  loudest type on the screen and read as developer text. One judge: the slash is the same smooth
  ribbon in every scene.

## Round 11 (2026-12-24): a boss fight under an eclipse

- Why: with the foe, the hero's pose and the arc done, the boss fight was the one flaw of bar test 4
  left untouched: a small drake on an empty stage under floating text (3 of 12).
- Change: a boss now towers over the hero. Its picture is 1.5 to 1.9 times larger at the same pixel
  size (Scale2x), lit along its edges from behind, and grows up and back so the reach of every blow
  stays the same. The sky goes dark around an eclipse, the land becomes a dark cutout, and the ground
  cracks open, in a hue of its own for each region. The shrine is painted again at the sprites' pixel
  size, with tiles, courses of marble and lit windows. The names of attacks stand on small leaning
  bands, and the skill banner shrank to the same band, with the graphics technique in quiet letters.
  A frozen foe is a statue of ice and no longer a square block. Marks, glows, shields, reaction
  blasts and damage numbers follow the picture of the boss.
- New moments in the shot set: `boss-hit` (Volt's skill lands in the middle of the drake's attack) and
  `dragon-hit` (Ember's skill on the last boss).
- Progress vote, first version (a sheet of `boss`, `boss-hit`, `dragon-hit` and `day-hit`, desktop): 3
  of 3 for the new build, with mean scores of 30.7 for the new build and 25.7 for the old. All three
  said that the eclipse, larger and smoother then, competed with the boss.
- Progress vote, second version (a smaller, dimmer eclipse in hard steps; the one pushed): 3 of 3, with
  29.3 for the new build and 26.3 for the old.
- Frame cost in a boss fight, in the phone view with the processor slowed four times: 13.3 and 13.6 ms
  against 12.2 and 12.6 ms for round 10 at the same moments. Desktop 1.7 ms. `ec.music.stats.late`
  stayed at 0.
- Next flaw (3 of 3): the skill's band, "OPEN", the number and the falling ice pile up around the
  dragon's head.

## Bar test 5 (2026-12-24, after round 11)

Four pairs with the same references as before, three judges each. For the boss fight our shot is now
`boss-hit`, a real clash; bar test 4 used `boss`, so that pair is not directly comparable.

| Pair            | Ours (of 50) | Reference (of 50) | Votes for us |
| --------------- | ------------ | ----------------- | ------------ |
| Day combat      | 26, 26, 25   | 38, 37, 37        | 0 of 3       |
| Night combat    | 27, 25, 29   | 34, 37, 38        | 0 of 3       |
| Elemental blast | 25, 29, 27   | 32, 30, 33        | 0 of 3       |
| Boss fight      | 22, 24, 27   | 39, 40, 42        | 0 of 3       |

Mean 26.0 against 36.4 (bar test 4: 22.3 against 37.8): the best score so far, and in one vote on the
blast only a point apart. What the judges named:

- The skill buttons lie on the struck foe, its burst and the number (10 of 12). They belong to the
  interface, whose loop has been told.
- The Overloaded blast is a soft blob with a hairline ring and hair-thin lightning (all 3 judges of the
  blast, and 1 of the boss fight).
- The struck foe is a brown smear in the burst (4 of 12).

## Round 12 (2026-12-24): an explosion with weight

- Change: Overloaded is painted anew. Lumps of fire inside one dark, ragged edge swell and turn to
  smoke from the outside in; a shock wave flies out in three thick arcs; fat bolts and chips of rock
  with burning tails leave the ball. It is about a third larger on a plain foe. Volt's bolt has a body
  too, a white core in two violet tones with branches, and comes down behind the foe. The column of
  loose violet squares it left in the air shows only faintly now (the cells work as before).
- Progress vote (`overloaded` and `boss-hit`, whole and close up, desktop): 3 of 3 for the new build,
  with mean scores of 29.3 for the new build and 27.0 for the old. All three said that the ball was too
  white and its edge too smooth. After the vote the white heart was made smaller, the edge ragged, and
  the spikes shorter; that last touch was looked at but not voted on.
- Frame cost in a boss fight, in the phone view with the processor slowed four times, at the same
  moments (before that last touch): 7.4 ms against 9.2 ms for round 11. Desktop 1.5 ms.
  `ec.music.stats.late` stayed at 0.
- Next flaw: the struck foe in a plain level, and the flat day and night scenery beside the arenas.

## Round 13 (2026-12-24): the struck foe keeps its own face

- Why: 4 of 12 judges of bar test 5 saw a brown smear where the struck foe stood. A heavy blow painted
  it in five tones of the element, by the rank of every pixel, and that scattered over fine drawing.
- Change: the foe now keeps its own drawing and colors, sunk toward the ink, with a band of the
  element's light down the edges that face the blow. The dark herald keeps its pale mask, and the ice
  dragon stays an ice dragon.
- Progress vote (`day-hit` and `dusk-hit` close up, `dragon-hit` whole and close up, desktop): 3 of 3
  for the new build, with mean scores of 29.0 for the new build and 27.7 for the old. The old one won a
  point for impact with all three: the dragon looked untouched by the fire. After the vote the light
  was made to wash over its near side and die away toward its back; that was looked at but not voted on.
- The pictures are baked once for each enemy and element, as before, so a frame costs the same.
- Next: bar test 6.

## Bar test 6, two pairs only (2026-12-24, after round 13)

Only the two pairs that rounds 12 and 13 worked on, three judges each, with the same references.

| Pair            | Ours (of 50) | Reference (of 50) | Votes for us |
| --------------- | ------------ | ----------------- | ------------ |
| Elemental blast | 27, 25, 27   | 35, 35, 35        | 0 of 3       |
| Boss fight      | 28, 28, 30   | 41, 41, 42        | 0 of 3       |

The boss fight rose from a mean of 24.3 to 28.7; the blast stayed level (27.0 to 26.3). What the
judges named:

- Blast: the skill buttons lie on the explosion and the struck foe (3 of 3). Nobody named the drawing
  of the explosion any more.
- Boss fight: ring, spikes, fireball and bolt pile up over the drake's head and hide it (3 of 3).

## Round 14 (2026-12-24): the boss's head stands clear of the blast

- Why: all three judges of the boss pair in bar test 6 said that ring, spikes, fireball and bolt pile
  up over the drake's head and hide it.
- Change: on a long boss a reaction now goes off over its back, so its white heart shows above the
  spine and the pale head stands against the dark scene. The needles of the first moment became short
  tongues of white fire. The coarse ring of a huge blow, drawn in field cells and not at the sprites'
  pixel size, is gone wherever the blow has a burst or a blast of its own.
- First progress vote (`boss-hit`, desktop, blast behind the shoulders, needles as before): 3 of 3 for
  the new build, with mean scores of 28.7 against 27.0. Two judges called the cloud flat and the
  needles stiff, so the blast was lifted and the needles were redrawn.
- Second progress vote, final build against the old one: 3 of 3 for the new build, 31.7 against 26.7.
  This is the highest score of a round so far.
- Phone and portrait views were shot and looked at: nothing broken.
- Next: the explosion is drawn in flat, outlined bands, which three judges call a sticker beside the
  grainy sprites and the dithered sky. It needs their grain.
- Frame cost in the boss fight of level 4, two runs side by side with round 12: 9.8 and 9.1 ms against
  9.7 and 8.5 ms on a phone slowed four times, 1.2 ms on desktop, and no late notes.

## Round 15 (2026-12-24): grain on the explosion, not kept

- Tried: the bands of the explosion woven into each other with noise at two sizes and an ordered
  dither, and a burnt red edge instead of ink.
- Progress vote (`boss-hit` and `overloaded` close up, desktop): 0 of 3, with mean scores of 26.0 for
  the new build and 27.7 for the old. On the boss the bolt ran into the back of the blast with no
  point of impact, and the tongues of fire were short. The pair was not quite fair: chance gave the
  two boss shots different bolts and tongues.
- Next: let the foot of the bolt meet the heart of the blast on a boss, then test the grain again with
  the same seed in both shots.

## Round 16 (2026-12-24): every hero's skill has a shape of its own

- Why: only Ember's arc and Volt's bolt could be seen from afar. The skills of Marin, Terra and Rime
  were a few cells and the same wheel of flame. The names of skills, numbers, the word OPEN and
  falling ice were piled up around the dragon's head.
- Change: a torrent for Marin, stone fangs for Terra and a cluster of ice for Rime; no wheel of flame
  behind the foe for these three. The skill's name and its graphics technique share one line on the
  strip of earth. OPEN stands over a boss's shoulder, and attack names give way to numbers. Coarse
  rings in field cells are gone from these skills. A phantom that slips away in the step it is struck
  now stays in sight until its flash is over. New shots: `marin-hit`, `terra-hit` and `rime-hit`.
- Progress vote (these three and `dragon-hit` in one grid, desktop): 3 of 3 for the new build, with
  mean scores of 29.0 against 24.0. All three judges saw the torrent as smooth pipes that run off the
  top of the screen. After the vote it was torn into strands at the top, narrowed, and painted in
  coarser blocks; that was looked at but not voted on.
- Frame cost with Marin's skill in the boss fight of level 4, side by side with round 14: 11.9 and
  9.4 ms against 10.6 and 21.8 ms (one noisy run) on a phone slowed four times, 1.7 ms on desktop, and
  no late notes. Phone views were looked at: nothing broken. That was measured before
  the torrent was torn and narrowed.
- Frame cost of the final torrent, same fight, four runs side by side with round 14 on the slowed
  phone: 10.1, 10.0, 10.1 and 10.2 ms against 9.9, 9.5, 9.4 and 10.1 ms, so about 0.4 ms more. With
  the skill's wait taken away, so that a torrent stands nearly all the time: 16.8, 16.9 and 23.5 ms
  against 17.6, 17.6 and 23.1 ms, no slower than before. Desktop 1.4 ms, and no late notes in any run.

## Bar test 7 (2026-12-24, after round 16)

The four pairs of the earlier full tests, three judges each, with the same references. The shots show
the skills of Ember and Volt, so the new shapes of round 16 are not in them.

| Pair            | Ours (of 50) | Reference (of 50) | Votes for us |
| --------------- | ------------ | ----------------- | ------------ |
| Day fight       | 25, 26, 24   | 37, 38, 39        | 0 of 3       |
| Night fight     | 25, 25, 24   | 40, 38, 39        | 0 of 3       |
| Elemental blast | 29, 27, 28   | 29, 31, 34        | 1 of 3       |
| Boss fight      | 27, 24, 25   | 40, 40, 41        | 0 of 3       |
| **Mean**        | 25.8         | 37.2              | 1 of 12      |

What the judges named as our worst flaw:

- The name bands of skills and attacks (11 of 12). Several call them debug labels, and the new line on
  the strip of earth is named as covering the ground. So round 16 cleared the sky and the dragon's
  head, but the band in its new place is still a flaw.
- The skill buttons Q, E and R lie on the struck foe or on the boss's tail (9 of 12).

The blast came closest so far. The boss pair fell from 28.7 in bar test 6 to 25.3.

## Round 17 (2026-12-24): names without a panel, not kept

- Tried: no dark band behind the names of skills and attacks, only a thin dark edge around the
  letters, and attack names in small letters.
- Progress vote (`day-hit`, `night-hit`, `overloaded` and `boss-hit` in one grid, desktop): 0 of 3,
  with mean scores of 25.7 for the new build and 28.7 for the old. All three judges said that the bare
  letters dissolve into the sky, most of all by day.
- Two of the three also named the bands of the old build as its worst flaw, because the graphics terms
  read like a tech demo. The panel is not the cause: the terms in the middle of a fight are. They stay
  because they show the concepts behind each skill, so the next step is a choice of another place for
  them, such as beside the hero's name or in the pause menu.

## Round 18 (2026-12-25): the fight stands in a gate

- Why: judges kept naming small fighters under a wide empty sky. In the references the fighters are
  small too, but buildings, dark shapes and one large light carry the upper half of the picture.
- Change, drawing only: a round gate of broken stone stands around the whole fight, with the sun, the
  moon or the eclipse inside it, a pale bridge on high arches in the distance, and dark leaves in both
  upper corners. The day is deeper in color, so fire and light stand out. Hills have shade and catch
  the light. Two clouds instead of four. The view of the field, the ground strip and all rules are as
  before.
- First vote (`day-hit`, `night-hit`, `overloaded` and `boss-hit` in one grid, desktop): a smaller ring
  stood right behind the foes. 2 of 3, but level scores (29.3 each).
- Second vote, the same ring paler and its light smaller: 2 of 3, 29.0 against 29.3. All six judges
  said the ring competes with the hit, so its place was wrong, not its drawing.
- Third vote, the ring as a gate around the fight: 3 of 3, 28.7 against 28.3. All three still find its
  stones too detailed. After the vote they were made larger and paler; that was looked at but not
  voted on.
- Cost: nothing more per frame, the picture is painted once per stage. Painting it takes about twice
  as long as before (0.05 to 0.1 seconds on desktop), while the level loads or before a boss comes.

## Round 19 (2026-12-25): a shield is made of its element

- Why: judges kept naming "enemies in dashed circles". Those were the shields: a thin ring of plates
  in the color of the element that cracks it.
- Change, drawing only: the shield is now a ward in front of the foe, made of that element: flames, a
  running wave, cut stone, two crossing bolts or shards of ice. It is thick where it faces the hero
  and breaks away from its ends as it wears down. The bar, the element's badge and all rules stay.
- Vote (`marin-hit` above `frost-hit`, desktop): 3 of 3 for the new shields, 28.0 against 24.7. All
  three called the old ones hitboxes. In this pair a file name covered the top left corner of both
  pictures, so the judges' words on that corner do not count.
- Still named on the stronger picture: water and ice drawn through the wave's title at the top.
- Cost on a phone slowed four times, level 3 with two shields in play, new against old in pairs run
  side by side: 6.9 against 6.3 ms a frame over the last five pairs, 7.6 against 7.5 ms with the
  first boss, no late notes. The first three pairs were 12.7, 5.3 and 4.3 against 5.1, 5.2 and 3.8:
  the 12.7 did not come back. Each picture of a shield is painted once and kept (1 to 2 ms on
  desktop).

## Round 20 (2026-12-25): a boss fight has one light

- Why: the boss pair fell from 28.7 to 25.3 in bar test 7. Next to its reference our arena was one
  middle red all over, the shrine stood in it as white as by day, and the hero sank into the ground.
- Change, drawing only: the eclipse is the one light. The arena darkens away from it, the floor is
  paved with worn slabs, and the boss throws a deep shadow on them. The hero and the shrine stand
  against the light: their colors sink and the edges that face the eclipse catch it.
- Vote (`boss-hit` above `dragon-hit`, desktop): 2 of 3 for the new light, 28.0 against 27.3. The
  third found the frozen peak too dark.
- After the vote, looked at but not voted on: the frozen peak is lighter. All three judges named a
  smear of text under the ice dragon's bar: the word OPEN rose into "WEAK TO", and the badge of the
  element on the boss hid behind the bar. Both now stay below those lines.
- Cost on a phone slowed four times, against round 19 in pairs run side by side: 7.0, 9.3 and 5.4
  against 6.8, 8.6 and 5.1 ms a frame, one late note in eight runs, on the old build. A first pair
  ran while the computer was busy (29.7 against 29.3 ms). Desktop 1.2 ms.
- Painting a place takes longer than before round 18, once for each: 50 to 160 ms on desktop against
  15 to 55. The arena is painted ahead, in an idle moment before the boss comes. Not measured on a
  slow phone.

## Bar test 8 (2026-12-25), after round 20

Four pairs with the same references as before, three judges each: ours 30.4, the references 35.8, and
3 of 12 votes for ours. Test 7 was 25.8 against 37.2 with 1 vote.

| Pair       | Ours       | Reference  | Votes for ours |
| ---------- | ---------- | ---------- | -------------- |
| Day hit    | 28, 30, 28 | 36, 38, 37 | 0 of 3         |
| Night hit  | 32, 31, 31 | 37, 37, 37 | 0 of 3         |
| Blast      | 32, 30, 32 | 31, 31, 31 | 3 of 3         |
| Boss fight | 30, 32, 29 | 39, 37, 39 | 0 of 3         |

- Nobody named the empty sky, the small fighters or the dashed circles any more.
- Named most, 6 of 12: Ember's flame arc is a flat, hard-edged crescent that looks pasted on. It
  begins at the tip of a still blade, held by a hero who hardly moves.
- Next, 5 of 12: too much piles up on the foe at the hit (bolt, cloud, ring, spikes, outline), so its
  silhouette is lost. All three judges of the boss pair said so.
- The bands with the graphics terms were named by 2 of 12, after 11 of 12 in test 7.
- After round 20 the word OPEN on a boss moved again, to a place under its breast: it lay on the
  lines under the boss's bar, and on a phone behind an icon.

## Round 21 (2026-12-25): Ember's fire is a swing

- Why: 6 of 12 judges in bar test 8 named the flame arc, a flat crescent beside a still blade.
- Change, drawing only: arm and blade turn around her shoulder from over her head to low in front,
  and her body goes from upright to deep over her front foot. The fire starts at the tip of the blade,
  flies on along a spiral around the same shoulder and comes down on the foe. It is white where it
  cuts now, thins and cools behind that, and burns away from her end once the blade is down. Damage,
  timing and reach are the same.
- Votes, each with a still by day, nine moments in a row and a still of a boss (`day-hit`, `swing`
  and `dragon-hit`, desktop), new against old, three fresh judges each time:
  - Ember dashes to the foe: 0 of 3, 23.7 against 31.3. She looked pasted on its head. Thrown away.
  - She stays, with fire on the blade and a wave: 2 of 3, 29.3 against 27.7. Two shapes and slivers.
  - One shape, the blade down at once: 2 of 3, 28.3 against 28.3. The fire began behind the shrine.
  - The fire leaves the tip of a blade that takes seven steps to come down: 3 of 3, 28.7 against
    26.7. This one stays. It was the fourth try, so the vote is a little kinder than a single one.
- Still named on the stronger picture: once the blade is low, the fire hangs in the air without it.
- The shot set gains `swing`, for judging a motion (`--only swing --frames 9`).
- Cost on a phone slowed four times with the skill pressed all the time, new against old side by
  side: 15.7 against 15.0 and 15.1 against 15.0 ms a frame, no late notes. The computer was busier
  than in earlier rounds, so only the difference counts. Desktop 1.9 ms.
- Seen at 844 x 390 and 667 x 375. On the small one Ember stands behind the stick and a number at the
  right edge lies under the skill buttons, both as before.

## Round 22 (2026-12-25): one blow at a time on a boss

- Why: 5 of 12 judges in bar test 8, all three of the boss pair among them, said that too much piles
  up on the struck foe: bolt, cloud, ring, spikes and outline.
- Change, drawing only: the bolt strikes a wide boss on its head instead of the middle of its body.
  The blast of a reaction opens a moment later behind its back, as a ball of fire without the ring,
  the arcs and the spikes. The struck foe keeps its own colors, with the light of the blow on its near
  side only. Its edge is bright toward the hero and deep behind, where it was white all around.
- Votes (`boss-hit`, `dragon-hit` and `night-hit`, desktop), new against old, three fresh judges each:
  - The foe as one dark, smoothed shape: 0 of 3, 25.0 against 30.7. It looked blurred and switched off.
  - Its own crisp drawing, the bolt on the head and the fire behind: 2 of 3, 32.7 against 31.7. This
    one stays.
  - The same with a hard white star where the bolt lands: 2 of 3, 31.3 against 31.0. All three called
    the star a sticker.
  - The same with a violet burst behind the head: 1 of 3, 30.0 against 29.3. It hid the head.
- The gain is small, and the third and fourth versions scored no better. Still named on the stronger
  picture: the bolt has no clear point of contact, the foe hardly reacts, and the small foe of the
  night fight is lost in its burst.
- Cost on a phone slowed four times with the skill pressed all the time, new against old side by side:
  8.5 against 8.6 and 9.8 against 9.5 ms a frame, no late notes. Desktop 1.7 ms.
- Seen at 844 x 390 and 667 x 375: the number and the name of the reaction stay clear of the boss.

## Painting the boss arena on a slow phone (2026-12-25)

Measured on level 4 in the phone view (844 x 390, headless Chrome) with the processor slowed. Times
swing by about a third from run to run.

| What                                            | Before, 4x    | Before, 6x      | After, 4x   | After, 6x                 |
| ----------------------------------------------- | ------------- | --------------- | ----------- | ------------------------- |
| Painting one arena, all of it                   | 340 to 490 ms | 680 to 1,320 ms | the same    | the same                  |
| Longest time the game waits for it              | all of it     | all of it       | 39 ms       | 20 to 100 ms, once 153 ms |
| Longest task as the boss wave opens             | 160 to 820 ms | 2,010 ms        | under 50 ms | not measured              |
| Longest wait for a frame as the boss wave opens | 210 to 825 ms | 2,010 ms        | 283 ms      | not measured              |

- It did drop frames, so the arena is now painted in about 40 pieces, one or more in each free moment
  of the browser. The two heaviest layers, the eclipse and the stone gate, pause every 48 rows. A test
  compares the pieces with the picture painted at once: they are the same, pixel for pixel. If the
  boss comes early, what is left is painted then.
- The heroes and the shrine in the light of the eclipse are also made ahead. They took 150 to 200 ms
  in the frame in which the boss wave opened.
- The last two columns come from different runs. "Under 50 ms" is one run with the story before the
  level left open for 6 seconds. With the story skipped after 0.6 seconds and the first wave over 7
  seconds later, not everything was ready, and one task took 550 ms at 4x and 1,430 ms at 6x (measured
  before the heroes and the shrine were made ahead).
- Still there, as before this change: 450 to 650 ms at 4x when a level loads, about 340 ms at the first
  touch, when the sound starts, and in some runs one idle task of 350 ms in the first second of play,
  whose cause was not traced.

## Bar test 9 (2026-12-25), after round 22

The same four scenes, references and wording as test 8, twelve fresh judges: ours 28.4, the
references 37.3, and 0 of 12 votes for ours. Test 8 was 30.4 against 35.8 with 3 votes.

| Pair       | Ours       | Reference  | Votes for ours |
| ---------- | ---------- | ---------- | -------------- |
| Day hit    | 27, 28, 28 | 38, 38, 35 | 0 of 3         |
| Night hit  | 27, 31, 31 | 39, 37, 42 | 0 of 3         |
| Blast      | 29, 29, 27 | 35, 32, 35 | 0 of 3         |
| Boss fight | 28, 29, 27 | 40, 38, 39 | 0 of 3         |

- Lower than test 8 in every pair, so rounds 21 and 22 did not close the distance, though each won
  its vote against the build before it.
- Some of the drop is the judges and not the game: the references moved as well (by 4 points up on
  the blast), and the bands with the graphics terms, which are the same in both tests, were named by
  6 of 12 after 2 of 12.
- Boss: nobody named the bolt, ring and spikes on its body any more, but all three named what round 22
  left, a small soft cloud pasted on its back with no point of contact.
- Blast: the blast is the one of test 8. New in that picture is the swing: the blade is already low
  and the fire hangs in the air without it.
- Night: 2 of 3 say that the struck foe dissolves in the white of the burst.

## Round 23 (2026-12-25): a struck foe that keeps its shape

- Why: in bar test 9 the struck foe dissolved in the white of the burst, and the blast on a boss was a
  small soft cloud on its back. The interface session's judges named the first one too.
- Change, drawing only: the burst is white where the blow lands and orange behind the foe. A small foe
  has an inked edge while it is struck; its edge was cream on cream before. Behind a foe the ball of
  fire of Overloaded stays orange as well. On a boss it is a jagged burst of flame behind the
  shoulders, the same flame as in every other heavy blow, and no cloud.
- Votes (`boss-hit`, `night-hit`, `day-hit` and `overloaded`, desktop), new against old, three fresh
  judges each:
  - With a larger cloud behind the boss: 3 of 3, 34.0 against 32.7. Two of them called the cloud
    pasted on.
  - With the jagged flame there: 3 of 3, 34.7 against 33.0, and all three preferred the new picture
    of the boss. This one stays.
- Still named, by all three: in the explosion on a small foe the ball, the ring, the bolts and the
  swing lie on top of each other, and the foe is a dark scrap in it. That is the next thing to thin
  out.
- Not tested again against the references: bar test 9 is from before this round.
- Cost on a phone slowed four times with the skill pressed all the time, new against old side by side,
  five pairs: 9.2 against 9.4, 8.7 against 8.6 and 9.9 against 9.5 ms a frame. In the other two the
  computer was busy with something else (27.6 against 22.6 and 6.8 against 17.4). No late notes.
  Desktop 1.5 ms.
- Seen at 844 x 390 and 667 x 375. On the small one the number of a foe at the right edge still lies
  under the skill buttons.

## The boss's arrival when the story is skipped (2026-12-25)

Level 4 in the phone view, story skipped after 0.6 seconds, boss wave reached about 8 seconds later
(sooner than a real player gets there). Longest single task as the boss wave opens:

| Processor | Before           | After       |
| --------- | ---------------- | ----------- |
| 4x slower | 1,269 / 1,376 ms | 170 / 86 ms |
| 6x slower | 2,077 ms         | 224 ms      |

- Worse before than the 550 ms noted earlier, because nothing had been made ahead at all: that work
  ran only when the browser had a free moment, and a slow phone in a fight has none, so one piece ran
  every 1.5 seconds. Now a piece runs after 50 ms at the latest, between two frames.
- The boss's card is made first, then its pictures, and the arena last. An arena that is not finished
  when the boss comes is painted on for about 6 ms in every frame while the card is on screen, and the
  sky changes when it is done.
- In the first wave this costs frames: at 4x no frame over 100 ms, at 6x none either, but about 30
  frames over 50 ms.
- The longest wait for one frame is still 300 to 550 ms at 4x and 917 ms at 6x, as the card itself
  comes on screen. That is the browser drawing the card and not the game's own code.
- Left as they were: 600 to 700 ms when a level loads (right after the button is pressed) and 330 to
  490 ms at the first touch, when the sound starts.

## Round 24: one lead for a hit (2026-12-25)

- Why: rounds 21 to 23 won against the build before, yet the distance to the references grew. So this
  round takes the moment of a hit as a whole, and is judged against the references too (the same four
  scenes, three fresh judges for each).
- Three ideas were built. The first two were dropped:

| Version                                             | Against the build before | Against the references | Distance | Won     |
| --------------------------------------------------- | ------------------------ | ---------------------- | -------- | ------- |
| Before (bar test 9)                                 |                          | 28.4 against 37.3      | 8.9      | 0 of 12 |
| 1. The world goes dark for a blow, names faded      | 0 of 3, 30.3 v 34.7      | 28.2 against 37.8      | 9.6      | 1 of 12 |
| 2. Haze over the backdrop, names on small plates    | 0 of 3, 32.3 v 37.3      | 29.9 against 38.4      | 8.5      | 0 of 12 |
| 3. Deeper backdrop, names after the blow            | 1 of 3, 32.3 v 33.0      | 32.1 against 37.9      | 5.8      | 3 of 12 |
| 3b. The same with a stronger contact and less glare | 5 of 6, 34.7 v 32.5      | 32.9 against 36.8      | 3.9      | 3 of 12 |

- 3b is what stays, on the strength of the distance to the references.
- The order of the pictures matters. The first three judges of 3b all saw the new build as the second
  picture (the coin fell that way) and gave 3 of 3, 36.0 against 32.3. Three more with the order
  swapped gave 2 of 3, 33.3 against 32.7. So the win at home is real but small. Version 3 had the new
  build first for all three judges, so its 1 of 3 is probably a little too low. From now on half of
  the judges get the pictures the other way round.
- What the ideas taught: darkness for a third of a second reads as murk, and faded letters read as a
  fault. Haze makes the day look washed out. What helped most was the order in time: at the moment of
  the blow no name is on screen. In bar test 9, 6 of 12 judges called the names debug labels; with the names
  after the blow, none did.
- All three wins are the explosion of Overloaded. It has its shock wave again (without it the judges
  found it weak) but no bolts, and the swing goes out as it bursts.
- Scene by scene, version 3b (bar test 13), and the distance in bar test 9:

| Scene     | Ours | Reference | Distance | In test 9 |
| --------- | ---- | --------- | -------- | --------- |
| Day hit   | 32.0 | 38.0      | 6.0      | 9.3       |
| Night hit | 33.0 | 38.7      | 5.7      | 9.7       |
| Explosion | 34.0 | 30.0      | ours 4.0 | 5.7       |
| Boss      | 32.7 | 40.7      | 8.0      | 11.0      |

- How far to trust it: the distance shrank in all four scenes, but test 9 is from before round 23, so
  a part of this belongs to that round. Judges also differ from test to test: tests 8 and 9 were 5.4
  and 8.9 apart. In the sword and boss scenes the reference still won every vote.
- Still named: the slash is a smooth, flat crescent that lies on the scene like a sticker (6 of 6 in
  the sword scenes, in tests 12 and 13); glows are smooth where everything else is pixels; projectiles and big numbers
  crowd the boss scene; the struck foe shows little reaction of its own.
- Cost on a phone slowed four times with the skill pressed all the time, new against old side by side:
  11.0 against 11.3 and 12.3 against 12.1 ms a frame, no late notes. Desktop 1.7 ms.
- Seen at 844 x 390 and 667 x 375. The ground strip and the framing did not move; the sky is deeper in
  every region.

## Round 25: the slash as real fire, held back (2026-12-25)

- Why: in round 24 all six judges of the sword scenes called the slash a smooth, flat crescent that
  lies on the scene like a sticker, and the boss scene was the farthest from its reference.
- Two versions were built and judged like round 24, with half of the judges seeing the pictures the
  other way round. Neither came closer to the references, so **neither is in the game**. This entry
  is all that remains of the round here.

| Version                                    | Against round 24    | Against the references | Distance | Won     |
| ------------------------------------------ | ------------------- | ---------------------- | -------- | ------- |
| Round 24 (bar test 13)                     |                     | 32.9 against 36.8      | 3.9      | 3 of 12 |
| 1. Torn fire, dithered glows (bar test 14) | 4 of 4, 33.3 v 31.0 | 31.5 against 36.7      | 5.2      | 4 of 12 |
| 2. Hard tones, fine shots (bar test 15)    | 1 of 2, 32.5 v 33.0 | 31.6 against 38.2      | 6.6      | 1 of 12 |

- Version 1: flames lick up from a thin white cut and strands hang under it; it leaves sparks in the
  air and scorched ground; every glow falls off in hard steps with a dither; a struck boss rears up;
  the big numbers wait five steps, so the blow is seen first.
- Version 2, on top of it: no dither in the fire, a burning wake that joins the blade to it, light
  that colors the stone instead of lying over it, enemy shots drawn at the sprites' pixel size with
  tails of fire, and the explosion on a boss at the foot of the bolt.
- Ours less the reference, scene by scene:

| Scene     | Test 13 | Test 14 | Test 15 |
| --------- | ------- | ------- | ------- |
| Day hit   | -6.0    | -3.3    | -5.0    |
| Night hit | -5.7    | -8.7    | -9.3    |
| Explosion | +4.0    | +2.7    | -2.0    |
| Boss      | -8.0    | -10.7   | -10.0   |

- How far to trust it: the picture of the explosion hardly changed over the three tests, and it moved
  by 6 points. Three judges for a scene cannot tell 3.9 from 5.2. So the tests do not show that
  version 1 is worse; they show no sign that it is closer, and that was the bar.
- What the judges named: version 1 is a "smooth gradient" (a dither of single canvas pixels melts
  together when the picture is shown larger), and version 2 is "flat, hard vector shapes". In both
  the fire is too large for the small, stiff fighters, does not seem to come from the sword, and lies
  over the scene. In the boss scene they named mixed pixel sizes and glows in every test.
- What that suggests: the surface of the fire is not the cause, since two opposite surfaces got the
  same complaint. Next to try is its size and its source: a shorter slash, a larger movement of the
  hero's whole body, and one pixel size for lightning, glows and shots.
- Cost on a phone slowed four times, new against round 24 side by side: version 1 took 14.1 against
  12.1, 12.5 against 12.3 and 12.0 against 12.1 ms a frame. Version 2 took 14.1 against 11.6, 15.1
  against 12.3 and 15.1 against 12.4 ms, which alone would have held it back. No late notes in either.

## Round 26 (2026-12-26): Ember leaps at the foe, four versions, none kept

- Why: round 25 showed that the surface of the fire is not what makes it look like a sticker. This
  round changed its size and its source: Ember leaps at the foe, cuts through it with her whole body
  over a short slash of fire, holds the pose and springs back.
- The rule, set before the votes: a version stays only if its distance to the references is smaller
  than that of round 24. Six fresh judges for each scene, half of them with the pictures swapped.
- Distance is the reference less ours, on the two sword scenes:

| Version                                     | Vote against round 24 | Day | Night |
| ------------------------------------------- | --------------------- | --- | ----- |
| Round 24, in the game now                   |                       | 5.0 | 5.9   |
| 1. Leap, dark shadows of her along the way  | 4 of 6, 31.5 v 30.3   | 7.5 | 11.2  |
| 2. Leap, streaks of fire instead of shadows | 2 of 4, 32.3 v 32.0   | 5.8 | 8.2   |
| 3. Leap, only dust, a fuller flame          | not taken             | 6.8 | 8.2   |
| 4. Version 3, and the camera steps in       | not taken             | 7.2 | 8.2   |

- Result: no version is closer, so none is in the game. Flame Arc looks as it did in round 24. The
  references won every vote.
- What got better, by the judges' own words: from version 3 on nobody calls the fire a sticker, and
  they give our picture the same or a better score for readability than the reference (8 against 6 by
  day).
- What each version was blamed for: the shadows read as extra enemies (1); the streaks look like a
  debug overlay (2); the fight is small and crammed into the bottom right corner under an empty sky
  (3, all 12 judges); the backdrop is flat, pale and low in detail beside the figures, like a
  placeholder from another game (4, all 12 judges).
- What that suggests: the blow is no longer the weakest part of these scenes, the scenery behind it
  is. A leap also takes the fight to the edge of the field, where the foe stands, which costs more
  than the pose gains. The backdrop of day and night is worth a round of its own.
- How far to trust it: half of the votes for round 24 are from the day before. Taken only from this
  day it was 4.0 by day and 6.0 at night, with three judges each, which gives the same answer.
- Kept from this round: the shot `ember-boss` (Ember's skill on the boss of level 2).

## Round 27 (2026-12-26): the boss scene, three versions, none kept

- What changed: the arena goes dark away from the blow, enemy shots are drawn as fine as the figures,
  and the burst of a hit lies on the body of the boss with light around it.
- Same rule as round 26: six fresh judges, half of them with the pictures swapped, and a version
  stays only if its distance to the reference is smaller. Round 24 was judged again on the same day.

| Version                                             | Ours | Reference | Distance |
| --------------------------------------------------- | ---- | --------- | -------- |
| Round 24, in the game now                           | 31.5 | 40.5      | 9.0      |
| 1. The whole arena dark                             | 31.0 | 40.8      | 9.8      |
| 2. Dark only away from the blow, the shrine lit     | 31.2 | 41.2      | 10.0     |
| 3. A small burst on the body, light from it on both | 31.5 | 40.7      | 9.2      |

- Result: none is closer, so none is in the game. Side by side with round 24, version 1 won 3 of 4
  votes, version 2 won 4 of 4, and version 3 won 1 of 2. A change that wins against our own build can
  still be no closer to the reference.
- What nearly all named: mixed pixel sizes and styles (smooth glows, thick lightning, large letters),
  and a murky backdrop with little contrast.
- Found on the way: the burned cells behind the fire slash on a flying boss form a blocky shape that
  two voters took for a rendering bug. It is in the game now and still to be fixed.

## Round 28 (2026-12-26): a new land behind the fight, five versions, none kept

- Why: rounds 25 and 26 pointed at the scenery. The new land has twelve layers of distance with haze by
  depth, one light from the sun or the moon with lit edges, an aqueduct, ruined towers, pine woods,
  mountains, a road, and trees and walls near the frame, for day, dusk, night and frost.
- Same rule: six fresh judges for each scene and version, half of them with the pictures swapped. A
  version stays only if it is closer to the references by day and at night. Distance is the reference
  less ours:

| Version                                               | Day | Night | Boss |
| ----------------------------------------------------- | --- | ----- | ---- |
| Round 24, in the game now                             | 5.0 | 5.9   | 9.0  |
| 1. The new land                                       | 4.2 | 5.8   |      |
| 2. A calmer night, the same land in the boss arenas   |     | 6.3   | 10.2 |
| 3. Fire that streams off the blade, light on the land | 0.7 | 6.0   |      |
| 4. The fire dithered like the land, finer digits      | 5.2 | 5.7   |      |
| 5. A trail of the blade, a lunge, a shorter fire      | 4.7 | 6.2   |      |

- Versions 3 to 5 have the new land, with the old painting in the boss arenas.
- Result: nothing is in the game from this round. By day most versions are a little closer. At night
  none is: 5.7 to 6.3 against 5.9 is a tie.
- How far to trust it: the 0.7 of version 3 is most likely luck. All six of its judges chose the
  picture they saw second, and the next six, on nearly the same scene, gave 5.2. The reference itself
  moved from 35.5 to 38.0 between the two. With six judges, differences of a point or two mean
  nothing, and with five versions tried, one good number was to be expected.
- One more test, outside the rule: version 5 side by side with round 24, six judges, half swapped.

| Build     | Votes  | Total | Readability | Craft | Impact | Cohesion | Finish |
| --------- | ------ | ----- | ----------- | ----- | ------ | -------- | ------ |
| Version 5 | 4 of 6 | 32.0  | 6.0         | 6.7   | 6.7    | 6.0      | 6.7    |
| Round 24  | 2 of 6 | 30.2  | 7.8         | 5.3   | 6.5    | 5.8      | 4.7    |

- So the new land looks richer and more finished, and five of six call the old one flat, empty or
  unfinished. But all six also find the new picture harder to read, and this round was not allowed to
  cost any readability. That alone would have held it back.
- What was blamed on version 5: the middle ground is as bright and busy as the fighters (6 of 6), and
  the trail of the blade and the fire near the foe look like two effects that have nothing to do with
  each other (6 of 6). In the arenas the new land was too warm and busy behind the boss.
- What that suggests: keep the shapes of the new land, but take contrast and detail out of the band
  behind the fighters, and keep the slash one unbroken line from the sword to the foe. Ask for the
  score in readability first, side by side with round 24, before going back to the references.
- Cost on a phone slowed four times, new against round 24 side by side: the land alone took 13.7
  against 13.1, 13.6 against 13.6 and 13.9 against 14.5 ms a frame. Version 5 took 12.3 against 11.7,
  13.4 against 12.7 and 12.5 against 12.3 ms, but its slowest frame was 168 to 184 ms against 95 to
  110, so the first swing would have to be prepared ahead. No late notes in either.

## Round 29 (2026-12-26): the new land, quiet behind the fighters

- Change of the rule, made by the lead of the project on 2026-12-26, before any vote of this round:
  readability is judged first, side by side with round 24, by six fresh judges with half of the pairs
  swapped and day and night together. Only if readability is at least equal and the total is better
  does the version go to the references. It stays if it is then no farther from them than round 24 in
  both scenes (day 5.0, night 5.9) and clearly better side by side. A tie with the references and a
  better picture counts as progress.
- What changed against round 24: only the scenery. The slash and everything else are as they were, and
  the boss arenas keep the old painting. The land has the shapes of round 28. Behind the fighters and
  their shots it is now almost flat, in a few tones with no lit edges. The detail lies over their
  heads, at the sides and close to the eye.
- Side by side with round 24, six judges, half swapped, day and night together:

| Build        | Votes  | Total | Readability | Craft | Impact | Cohesion | Finish |
| ------------ | ------ | ----- | ----------- | ----- | ------ | -------- | ------ |
| The new land | 6 of 6 | 33.8  | 6.8         | 6.8   | 6.7    | 6.7      | 6.8    |
| Round 24     | 0 of 6 | 30.5  | 7.7         | 5.2   | 6.7    | 5.8      | 5.2    |

- Result: not kept. All six prefer the new land by day, at night and overall, and it gains in craft,
  cohesion and finish. But its readability is lower for five of six and equal for one, and the rule
  asked for at least the same. So it was not taken to the references, and there is no distance to
  report. The land is not in the game.
- Quieting the band helped: in round 28 the gap in readability was 1.8 points, now it is 0.8. The two
  numbers come from different judges, and version 5 of round 28 had another slash as well.
- What all six still name: the scenery competes with the fighters. Three point at the large bright sun
  or moon, two at the stone gate, and four at the haze. One finds the ruins at night all
  of one value.
- What they say of round 24, all six: flat hills and an empty sky that look like a placeholder.
- Cost on a phone slowed four times, in a boss fight, new against round 24 side by side: 13.7 against
  12.4 and 10.7 against 10.8 ms a frame. No late notes.

### Also on this day: the burned cells behind Flame Arc

- Flame Arc sets a band of cells alight, five rows high and as wide as the foe. On a boss in the air
  nothing hid it, and it looked like a block of squares or like letters. This is the bug that round 27
  found. The picture now lets the cells catch one after another, from the middle outward, within 22
  steps (`src/gfx/kindle.ts`). The cells themselves, and with them the rules and the damage, are the
  same.
- A bug, so there was no vote. Films of the bosses of level 2 and of the ice dragon from before and
  after show the block gone.

## Round 30 (2026-12-26): the new land with dimmer lights and a value of its own behind the fight

- The rule, written down before the votes: first six fresh judges side by side with round 24, half of
  the pairs swapped, day and night together. Readability must be at least equal and the total better.
  Then six judges against the references, three for each scene, half swapped. The lead of the project
  set on 2026-12-26 that the land stays if it is no farther from the references than round 24 (day
  5.0, night 5.9) within about a point, the noise that round 28 showed, in both scenes.
- What changed against round 29: the sun and the moon are about a third smaller and dimmer, with less
  glow around them; the far haze by day is darker; the stone gate is fainter; at night the ruins
  differ more in value. The slash is the one of the live build.
- Checked by numbers before any vote: how far the value of the figures lies from the value of the band
  behind them, as a mean over their pixels, on a scale of 0 to 255.

| Scene and figure | Round 24 | New land |
| ---------------- | -------- | -------- |
| Day, hero        | 85.6     | 91.0     |
| Day, foe         | 98.2     | 106.4    |
| Night, hero      | 53.8     | 55.8     |
| Night, foe       | 96.3     | 105.0    |

- A darker haze right behind the fighters by day made this worse, since the figures are dark by day
  themselves (80.7 against 83.5 for the hero in the first try). So the band is a little lighter by day
  and much darker at night. Its own detail, the mean step from one pixel to the next, went from 10.6
  to 3.9 by day and from 6.9 to 3.1 at night.
- Side by side with round 24, six judges, half swapped, day and night together:

| Build        | Votes  | Total | Readability | Craft | Impact | Cohesion | Finish |
| ------------ | ------ | ----- | ----------- | ----- | ------ | -------- | ------ |
| The new land | 6 of 6 | 34.2  | 6.7         | 7.0   | 6.7    | 6.8      | 7.0    |
| Round 24     | 0 of 6 | 30.0  | 7.7         | 5.2   | 6.7    | 5.5      | 5.0    |

- Result: not kept. All six prefer the new land by day, at night and overall, by 4.2 points (3.3 in
  round 29). But each of the six gives it exactly one point less for readability, so the rule stops
  it. It was not taken to the references.
- The numbers and the judges do not agree. By value the fighters stand out more than in round 24 in
  all four cases, and the band behind them has less than half of the detail. The judges still name a
  busy background, most often at night. So what they see is likely the whole picture and not the band:
  above the fight the new land has far more in it than the old one. That is a guess, not a test.
- One number goes the other way: at night only 26 percent of the pixels of the hero lie more than 40
  steps from the band, against 30 in round 24. Her dark coat sinks into the darker land, and four
  judges name the dark figures at night.
- Frame time in normal waves on a phone slowed four times, against round 24 at the same moment, two
  runs each: level 1 by day 5.8 and 5.8 against 5.7 and 5.3 ms, level 6 at night 6.5 and 6.1 against
  6.0 and 5.9 ms. No late notes. The frame rate was lower, 67 to 75 against 80 to 90 a second. The
  lands of the other levels are painted in idle moments in these seconds, which may be the reason; it
  was not looked into.
- Time from the start of a level to its first picture, slowed four times: level 1 0.84 against 0.63
  seconds, level 6 1.42 against 1.02 seconds.
- Looked at by day, at dusk, at night and in frost on 844x390, 667x375 and upright: nothing is cut off
  and the fighters read well. In frost the pale bird lies on a pale sky.

## Round 31 (2026-12-26): figures that stand off the new land

- The rule stayed as set before round 30: six fresh judges, half of the pairs swapped, day and night
  together. Readability at least equal to the live build and the total better.
- The land is the one of round 30. New are the figures' edges and the ground right behind them. The
  side that faces the sun or the moon has a bright edge, the other side a deep one. Small foes, which
  had no outline while they stood, have a dark one, and a double one in front of the burst of a blow.
  Behind every fighter lies a pool on the land, always the opposite of the figure: pale mist behind a
  dark one, shade behind a pale one. The turf is brighter at night. So Ember's dark coat has a light
  behind it, and the pale bird of the frost has a dark one.
- Side by side with the live build, six judges, half swapped, day and night together:

| Build          | Votes  | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------------- | ------ | ----- | ----------- | ----- | ------ | -------- | ------ |
| The new land   | 6 of 6 | 34.7  | 6.8         | 7.0   | 6.7    | 7.2      | 7.0    |
| The live build | 0 of 6 | 29.7  | 7.8         | 5.0   | 6.7    | 5.2      | 5.0    |

- Result: not kept. All six prefer the new land by day, at night and overall, by 5.0 points, the
  largest lead so far. Each of the six again gives it exactly one point less for readability. All six
  name the detail or the close values of the land behind the fight. One of them also names glow around
  the enemy and the ground line by day, which may be the new pools.
- In rounds 29, 30 and 31 the gap in readability was 0.8, 1.0 and 1.0, although the band behind the
  fight and the figures changed a good deal. It seems to follow how much there is in the whole
  picture. That is still a guess: no round changed the upper half of the picture alone.
- Why the first seconds of a level ran slower: the lands of the other levels were painted in idle
  moments while the fight ran. A probe that adds up the time of idle work for every second showed 180
  to 260 ms a second from second 6 on, where the live build had none. They are now painted only on the
  title and results screens, after the boss of the level is ready, and the mountains and the glow of
  the sky take less time with the same picture, pixel for pixel. After 12 seconds on the title at a
  quarter of the speed neither build has idle work left in level 1, and the frame rates of the two
  overlap.
- Why level 6 came up later: its land was painted at the moment the level started. After 12 seconds on
  the title it is there already in most runs: 1.23, 1.44 and 1.87 seconds against 1.67, 1.84 and 2.08
  in the live build. After only 3 seconds on the title it is still painted at the start: 1.72 to 2.00
  against 1.51 to 1.70.
- The edges and pools have a price. Frame time in normal waves on a phone slowed four times, live and
  new in turn, three runs each: level 1 6.0 to 6.3 ms live and 6.8 to 6.9 new; level 6 8.3 to 8.6 live
  and 9.0 to 11.3 new. No late notes. This is not solved.

## Round 32 (2026-12-26): the boss fight at one pixel size

- Why: against a still of a boss fight from a released game, the judges name mixed pixel sizes almost
  every time. The live build was 9.0 points behind it when that was last measured, in round 27.
- The rule, set before the votes: six fresh judges side by side with the live build, half of the pairs
  swapped, two boss fights together, readability at least equal and the total better. Then six fresh
  judges against the still, and the distance not above 9.0. Both parts must hold.
- Version 1: shots, their tails and the glow around a boss are painted at the sprites' pixel size, the
  haze low behind the fight is lit by the eclipse, and the lightning is torn, uneven in width and runs
  out in twigs. Version 2: the lightning lands as a point, where version 1 had a white slab. Version 3:
  damage numbers with cut corners and a lit edge, the light of a blast and of a skill in dithered
  steps, no smooth haze around a swing, less white in the fire, and no column of violet cells beside
  the lightning.
- Side by side with the live build, six judges each:

| Build                | Votes  | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------------------- | ------ | ----- | ----------- | ----- | ------ | -------- | ------ |
| Version 1            | 4 of 6 | 31.8  | 6.5         | 6.3   | 7.0    | 6.3      | 5.7    |
| Live, with version 1 | 2 of 6 | 30.3  | 6.5         | 6.0   | 6.2    | 6.0      | 5.7    |
| Version 2            | 6 of 6 | 32.7  | 6.5         | 6.8   | 7.0    | 6.3      | 6.0    |
| Live, with version 2 | 0 of 6 | 29.3  | 6.3         | 5.5   | 6.0    | 6.0      | 5.5    |

- Against the still, six judges each: version 2 has 29.8 and the still 39.0, a distance of 9.2. Version
  3 has 30.3 and the still 40.8, a distance of 10.5. All twelve prefer the still.
- Result: not kept. Version 2 holds the first part of the rule and misses the second by 0.2. Version 3
  misses it by 1.5, and was not judged against the live build.
- All twelve name mixed pixel sizes, and still smooth glows in version 3, where the light of blasts
  and skills is dithered. One cause outside the painting was measured: in the pictures the judges get,
  1280x720, the canvas of 768x432 is shown 1.67 times as large, so in every group of three canvas
  pixels two are two screen pixels wide and one is one wide. That holds for the live build too. Whether
  the judges mean this is not known. The same pictures at exactly twice the size, 1536x864, would tell.
- The distance to the still also moves by itself: the still got 39.0 and then 40.8 from two groups of
  judges for the same picture. A gap of 0.2 is smaller than that.
- Version 3 also costs too much, which alone would keep it out. Frame time in boss fights with skills
  used all the time, on a phone slowed four times, live and new in turn, four runs each: level 4 3.2 to
  15.0 ms live and 13.6 to 45.0 new; level 8 19.5 to 23.0 live and 27.5 to 40.5 new. Late notes in
  three of the eight new runs (6, 1 and 1) and in none of the live ones. Which part costs the time was
  not looked into. Version 2 was measured while other work ran on the machine, so its numbers say
  nothing certain.
- Not looked at: the phone views of these versions.

## Round 33 (2026-12-26): every canvas pixel equally wide

- Why: round 32 found that at 1280x720 the canvas of 768x432 is shown 1.67 times as large, so some of
  its pixels are two screen pixels wide and some are one. The guess was that the judges mean this when
  they name mixed pixel sizes. This round tests that guess and changes nothing else in the picture.
- The rule, set before the votes: twelve fresh judges, half of the pairs swapped, six on 1280x720 and
  six on a phone picture, the same frame in both builds. More votes than the live build over all twelve
  and not fewer than half on either size; readability at least equal; frame time within the spread of
  the live build; at most 16 MB more memory on a phone; a press lands in the same cell.
- What was built: the field is enlarged by the next whole number with hard edges onto a second canvas,
  and the browser brings that down smoothly, so only the edges between pixels are blended. At 1280x720
  no column repeats any more, against 35 to 40 percent before. The brightness is the same, presses land
  in the same cells at three pixel densities, and the second canvas takes about 12 MB on a phone.
- A first batch of twelve votes does not count. The two pictures of a pair were not the same moment:
  the pale part of the health bars went on moving between them, and judges named it. The tool that
  takes the pairs now stops all motion and checks that nothing moved.
- The second batch, with clean pairs:

| Size            | Votes for even pixels | Votes for the live build |
| --------------- | --------------------- | ------------------------ |
| 1280x720        | 0 of 6                | 6 of 6                   |
| Phone, 1334x750 | 1 of 6                | 5 of 6                   |

- Every judge gives both builds the same marks, readability included. Seven see no difference at all
  and pick because they must. The five who name one all say the edges of the live build are a touch
  crisper.
- Result: not kept. The guess of round 32 is wrong: uneven pixels are not what the judges mean by mixed
  pixel sizes. More likely it is the painting itself, where numbers, shots and glows have a coarser or
  a smoother grain than the sprites. That was not tested here.
- The first version also missed the limit for frame time in four of six settings. A cheaper one, which
  paints off the page, was not measured to the end, since the votes had already settled it.

## The new land goes in (2026-12-26): an exception to the rule

- The land of rounds 28 to 31 missed the rule each time on one point: the judges read the fight a
  little worse on it, by one point of ten in round 31. All six preferred the picture as a whole, by 5.0
  points. The rule stopped it, and the choice was put to the owner of the game.
- The owner chose the new land, knowing that it reads about one point worse, on the condition that it
  gets lighter on phones first. This is an exception to the rule for this land, not a change of the
  rule: later rounds still need a readability at least equal to the live build.
- Nothing in the picture has changed since round 31, so there were no new votes.
- What made the edges and pools slow: the pictures with lit edges lay in the memory of the processor and
  had to be sent to the graphics card for every frame, and the pixels of the foes were read back from
  the card more than once. Now the edges are lit from the pixels at hand, once for each picture, and the
  result stays on the card. A test over random pictures gave the same pixels as before in every case.
- Frame time in normal waves on a phone with three screen pixels to a CSS pixel, live and new in turn,
  four runs each, as medians in ms:

| Setting                    | Live, median and range | New land, median and range |
| -------------------------- | ---------------------- | -------------------------- |
| Level 1, normal speed      | 1.05 (1.03 to 1.10)    | 1.08 (1.06 to 1.11)        |
| Level 6, normal speed      | 1.25 (1.20 to 1.74)    | 1.28 (1.27 to 1.51)        |
| Level 1, slowed four times | 5.04 (4.81 to 7.76)    | 5.11 (4.95 to 8.06)        |
| Level 6, slowed four times | 6.48 (5.85 to 14.05)   | 7.57 (6.89 to 12.39)       |

- So every median lies within the range of the live build, and there were no late notes. In the last
  row that rests on one slow run of the live build. In the measurement before it, with the edges a
  little slower still, the same row was 7.31 live and 6.92 new, so which of the two is ahead there
  changes from one measurement to the next.
- Looked at by day, at dusk, at night, in frost and in a boss fight, on 1280x720, 844x390, 667x375 and
  upright: nothing is cut off, and the names of the skills with their graphics terms stand on their own
  dark band and read well on every land.

## Round 34 (2026-12-26): version 2 of the boss fight, measured fairly

- Why again: in round 32 version 2 was preferred by all six judges side by side and then missed the limit
  against the still by 0.2, while the marks for the still itself moved by 1.8 between two groups of
  judges. A fixed limit from an older round is not a fair one.
- The rule, set before anything was measured: first the frame time of the boss fights of levels 4 and 8,
  live and new in turn, four runs each, within the range of the live build and without late notes. Then
  twelve fresh judges against the same still, all in one batch, six with the live build and six with
  version 2, half of the pictures swapped. Version 2 goes in if its distance to the still is not larger
  than that of the live build in the same batch.
- The first measurement stopped it: level 8 took 2.51 ms, and the slowest live run 2.45. The dragon's
  spinning shots were drawn pixel by pixel for every frame. Now each turning shot is painted once for
  each of 16 to 64 angles and kept, and the lines of the cube take fewer rectangles for the same
  pixels. The shots of level 8 went from 0.33 to 0.06 ms a frame, and the picture looks the same.
- Frame time after that, on a phone with three screen pixels to a CSS pixel, skills used all the time,
  medians in ms:

| Setting                    | Live, median and range | Version 2, median and range |
| -------------------------- | ---------------------- | --------------------------- |
| Level 4, normal speed      | 1.28 (1.23 to 1.31)    | 1.27 (1.25 to 1.48)         |
| Level 8, normal speed      | 1.78 (1.62 to 2.29)    | 1.75 (1.66 to 1.81)         |
| Level 4, slowed four times | 7.75 (7.40 to 8.62)    | 7.33 (6.85 to 7.73)         |
| Level 8, slowed four times | 17.84 (12.30 to 91.92) | 13.96 (12.56 to 43.13)      |

- No late notes in version 2. In the last row one run of each build was disturbed by other work on the
  machine, and the live one had late notes in it. Without that pair the row still holds.
- Against the still, on top of the new land, which a boss fight does not show:

| Build          | Total | Readability | Craft | Impact | Cohesion | Finish | Still | Distance |
| -------------- | ----- | ----------- | ----- | ------ | -------- | ------ | ----- | -------- |
| Version 2      | 30.0  | 6.5         | 5.8   | 6.7    | 5.2      | 5.8    | 40.3  | 10.3     |
| The live build | 29.0  | 6.7         | 5.5   | 6.3    | 5.0      | 5.5    | 40.8  | 11.8     |

- Result: kept. Version 2 is 1.5 points nearer to the still than the live build, and the side by side of
  round 32 stands (6 of 6, readability 6.5 against 6.3). The lead is small: single judges differ by up
  to 5 points on the same picture.
- All twelve still prefer the still, and all twelve name mixed pixel sizes or styles in ours. Round 33
  showed that the scaling is not the cause. They name the damage numbers, the smooth glows and the
  interface most often. In the still most of them name the empty black right side.
- After the votes one detail was changed: the rim of an orb is drawn with the midpoint circle algorithm
  again, since the game names that technique for Volt's orb. It moves a few pixels on the edge of a
  ball four cells wide.

## Round 35 (2026-12-27): damage numbers and light at the sprites' pixel size

- Why: the judges of round 34 named mixed pixel sizes, most often in the damage numbers and the glows.
- Tried: the digits and the names of reactions blown up by the Scale2x and Scale3x rules, leaned over
  and shaded, one canvas pixel to a pixel. The light of a blast and of a blow in flat steps with an
  ordered dither, added to the ground so that its paving stays clear.
- Rule, set before: side by side with the live build (six fresh judges, two bosses, half swapped),
  readability not lower and a better total. Then frame time, then the still.
- Result: not kept. 1 of 6 for the new version, 33.1 against 33.8, readability 7.1 for both.
- Learned: the blocky numbers are read as part of the pixel art, and the smooth, leaning ones as
  something pasted over it. All six named another flaw in both versions: a heavy blow does not land.
  The white fire opens behind the chest, and nothing marks the place on the body.
- Code: local branch battle-r35.

## Round 36 (2026-12-27): the place where a blow lands on a boss

- Tried: a star of hard spikes in front of the body where the blow lands, chips that break off, less
  white in the fire behind, and the head thrown up higher. Same rule as round 35.

| Version                                         | Side by side        | Readability | Impact    |
| ----------------------------------------------- | ------------------- | ----------- | --------- |
| 1. A large star on the chest and the shoulders  | 5 of 6, 33.2 v 32.6 | 6.5 v 6.9   | 7.3 v 6.5 |
| 2. A small one, the bolt ends on it, faces free | 5 of 6, 32.3 v 32.1 | 6.4 v 6.6   | 7.2 v 6.6 |

- Result: not kept by the rule, since readability went down in both. The judges want the clear point of
  contact and call the star a flat sticker over the head in the same breath.
- Frame time of version 2, three runs of each build in turn: at first over the limit in three of four
  settings, since the star was worked out again in every step. Painted once for each element and age it
  holds in all four, without late notes. Medians in ms, live and new: level 4 1.92 and 1.95, level 8
  3.01 and 2.81, slowed four times level 4 10.35 and 11.35, level 8 21.91 and 15.38.
- Not taken to the still, since the side by side had stopped it. The owner has the picture and may
  still choose it.
- Code: local branch battle-r36.

## Round 37 (2026-12-27): the light of a blow on the scales of a boss

- Tried: no star over the body. The boss's own scales light up around the place of the blow and fade
  into the dark body through an ordered dither, with a small spark at the point. Same rule, one try.
- Result: not kept. 3 of 6, 32.9 against 33.0, readability 6.7 against 6.8. The light bleaches the head
  into noise, though the impact is the highest of the three (7.5 against 6.7).
- A note on the judges: in rounds 35 to 37 the second picture won 18 of 24 votes. Each round had as many
  pairs one way as the other, so the results hold, but a group that is not balanced would not.
- Code: local branch battle-r37.

## Round 38 (2026-12-27): ice that holds a fighter and breaks

- Why: of twelve moments of a fight Freeze and Shatter were the weakest. Shatter does 100 damage, one of
  the largest numbers, and showed a few faint green chips. A frozen foe was a white outline that got lost
  in the pale mist.
- Tried: a frozen foe, boss or hero stands in a cluster of clear crystals that shoots up, cracks, trembles
  and breaks into shards that turn, fall and hop once. Shatter throws the same shards. For Freeze, thick
  crystals burst out behind the foe. New shot `icebound`: a boss held in ice.
- Rule, set before: six fresh judges side by side with the live build, three on Freeze and three on
  Shatter, half swapped: at least 5 of 6, readability not lower, the total at least 1 point better. Then
  frame time with these reactions going off all the time. No batch against the still, which shows a boss
  fight, since nothing changes there.

| Version        | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| The live build | 25.5  | 5.8         | 4.8   | 4.1    | 6.1      | 4.8    |
| New            | 32.6  | 7.6         | 6.1   | 6.7    | 6.2      | 6.1    |

- Result: kept. 6 of 6 for the new version, the largest lead so far.
- Frame time, four runs of each build in turn: at first over live (medians 2.09 against 1.74 ms, and
  11.93 against 8.30 slowed four times), with one frame of 54 ms at the first break. Made lighter it holds:
  2.06 against 2.12 ms, slowed 10.01 against 10.69, the longest frame 18 ms, no late notes.
- After the votes the ring of frost of a Shatter was made cheaper and shorter, and the sheet of shards is
  painted at load; the picture is the same but for the grain of that ring.
- Left over, named by the judges: the shards are too alike and lie in an even ring, the ice is smoother
  than the pixel art around it, and the foe inside is dark.

## Round 39 (2026-12-27): the other round 35 judged again, numbers and glows at one pixel size

- Why: the branch `claude/cloud-battle` kept its own round 35 (digits cut on the sprites' pixels, hard steps in
  the light of a blast, no haze around Ember's swing) with 7 of 8, but its judges had been told to look closely
  at the effects and the lettering. Here its `src` was built on top of main and judged without a hint.
- Rule, set before: six fresh judges, one moment each, the same step and the same chance in both builds, half
  swapped: readability at least equal and a better total. Then the boss still, six judges for each build in one
  batch: not lower than live.
- Side by side: 3 of 6. It passes by a hair, far inside the noise; two judges call the pictures practically or all
  but identical, a third nearly identical.

| Version        | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| The live build | 32.8  | 7.2         | 6.7   | 6.3    | 6.4      | 6.2    |
| The branch     | 32.9  | 7.2         | 6.6   | 6.7    | 6.3      | 6.2    |

- Against the still: the live build 30.5 (the still 39.3), the branch 29.3 (the still 40.0). Lower, so the rule
  fails.
- Result: not kept. Without a hint nobody named the lettering as what decided it. Frame time was not measured.

## Round 40 (2026-12-27): the whole body in Ember's blow, not kept

- What: four poses instead of one turned arm, both feet on their spots, a foe bent by the blow, the fire
  starting at the blade.
- Rule, set before: six fresh judges, one pair each, half swapped; at least 4 of 6 for the new version, more
  impact, readability not lower.

| Version          | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| The build before | 30.8  | 6.8         | 6.1   | 6.1    | 6.2      | 5.7    |
| New              | 31.3  | 6.8         | 6.1   | 6.4    | 6.1      | 5.8    |

- Result: not kept, 3 of 6. The judges missed a wind-up, found the fire too thin at the blade and the follow
  through held too long, and saw the boss hardly react. The lunge and the fire starting at the blade were what
  they liked.

## Round 41 (2026-12-27): the slow frames of a fight, with the same pictures

- Why: since the great effects came in, the first blow of each kind stuttered. The pictures of heroes, foes, ice
  and stone were painted in the very frame that first needed them, and a phone paid for that with frames of a
  quarter to half a second.
- Done: the heroes, the foes and the great effects are painted in idle moments before they are needed
  (`src/gfx/rehearsal.ts`, `heroPictures` and `smallFoePictures` in `src/gfx/overlay.ts`). Stone and ice are painted
  row by row as they rise. The painters skip empty air, look tones up in tables and no longer read a canvas
  back. A number or a title in full strength is one kept picture.
- No judges: the pictures are the same. Every painter was compared with the one before it, pixel by pixel, and
  so was every fifth frame of three whole fights (levels 1, 4 boss, 8 boss; 144 frames each) with the same clock
  and the same chance: no pixel differs.
- Frame time, the same fight frame by frame, phone view slowed six times, a skill every 45 steps and a reaction
  every 60, in milliseconds (the laptop at 55 to 58 C):

| Fight        | Build before: median, 95th, longest | Now: median, 95th, longest | Before the great effects |
| ------------ | ----------------------------------- | -------------------------- | ------------------------ |
| Level 1      | 28.7, 78.6, 416                     | 23.5, 51.6, 205            | 14.7, 28.0, 95           |
| Level 4 boss | 30.2, 100.1, 346                    | 27.5, 67.6, 196            | 16.8, 44.2, 83           |
| Level 8 boss | 30.2, 159.6, 352                    | 16.8, 55.0, 269            | 17.5, 84.5, 204          |

- On the desktop, not slowed: level 1 median 2.6 to 2.3, 95th 7.3 to 5.4, longest 45 to 22; level 4 boss 3.2 to
  3.1, 12.2 to 6.6, 43 to 23.
- Left over: the first cast of a fight is still the longest frame. It holds the laying out of Ember's fire and
  the bars and portraits being painted for the first time.

## Round 42 (2026-12-27): Ember draws back, and a foe gives way

- What: the poses of round 40 with those three faults mended. The hit counts in the step of the press, as
  before; then the fight waits for three steps while she draws back with fire on her blade, and only then the
  blow is seen. The fire is broad at the blade. A foe is driven in, thrown back and comes up again; a boss is
  shoved out of its place for a moment.
- Rule, set before: six fresh judges, one pair each, half swapped, one batch: at least 4 of 6 for the new version,
  more impact, readability not lower. The stills show both builds two steps after the blow is seen. Frame time,
  the same fight in both builds, phone view slowed six times and the desktop: median and 95th percentile not over
  the build before by more than 10 percent, the longest frame not by more than 20.
- Side by side: 6 of 6.

| Version          | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| The build before | 30.0  | 6.5         | 5.8   | 5.8    | 6.3      | 5.7    |
| New              | 32.3  | 7.0         | 6.3   | 6.8    | 6.4      | 5.8    |

- What decided it: the wind-up makes cause and effect clear, and the low lunge with the thicker fire drives the
  hit into the foe.
- The cost at first was too high: the 95th percentile rose by 23 percent on level 1 and by 78 on the level 4 boss.
  Bent foes were painted in the middle of the fight, since the ones painted ahead lacked the ring of the element
  the blow leaves. Made lighter before anything was dropped: the bent shape is worked out once and used for every
  light, Ember's keys take a quarter of the time, the fire is laid out in pieces while she draws back, only the
  part of the field it touches is copied, and the pictures that take the longest are prepared first.
- Frame time after that, the same fight in both builds, phone view slowed six times, in milliseconds (the laptop
  at 57 C):

| Fight        | Build before: median, 95th, longest | New: median, 95th, longest |
| ------------ | ----------------------------------- | -------------------------- |
| Level 1      | 23.3, 52.7, 211                     | 24.5, 56.5, 201            |
| Level 4 boss | 28.7, 72.1, 209                     | 30.2, 67.4, 209            |
| Level 8 boss | 26.4, 69.3, 286                     | 28.0, 69.1, 275            |

- Desktop, not slowed, both orders of the two builds: level 4 boss median 3.0 against 3.0 and 95th 6.5 against 6.2,
  level 8 boss 2.6 against 2.8 and 6.7 against 6.7. A first run with the new build always second had shown it 14 to
  21 percent slower; turned around, that went away.
- Changed after the votes: a bent foe no longer sways with its breath, and the sound of the blow comes with the
  picture and not with the press. The pictures were looked at again next to the judged ones.
- Result: kept.
- Left over, named by the judges: the fire reads as a flat ribbon and stays too long after the hit, the burst
  stands still over the foe, and a boss struck by lightning still hardly shows it.

## Round 43 (2026-12-27): the other four heroes strike with the whole body

- What: Marin, Terra, Volt and Rime held one lunge through their whole skill. Now each has four keys of its own,
  drawn back, the blow, carried on by it and up again. Marin crouches, fires up into the sky and is thrown back by
  the shot; Terra brings the maul down on the ground; Volt lifts the staff to the sky and throws it down toward
  the foe; Rime drives the lance at the ground. A small mark shows where the weapon does its work. The three steps
  of waiting that Ember has since round 42 hold for all: the hit counts in the step of the press as before, and what
  it does to the cells of the field is not shown before the blow is seen.
- Rule, set before: six fresh judges, one pair each, half swapped, one batch: at least 4 of 6 for the new version,
  more impact, readability not lower. The nine frames of each hero and two stills, both at the same step after
  the blow is seen. Frame time as in round 42, the desktop in both orders of the builds.
- Side by side: 6 of 6.

| Version          | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| The build before | 28.8  | 6.1         | 5.5   | 5.3    | 6.3      | 5.6    |
| New              | 31.3  | 6.6         | 6.2   | 6.2    | 6.4      | 5.9    |

- What decided it, in all six: the hero now visibly causes what happens to the foe. Before, the lightning, the spikes
  and the water seemed to come on their own beside a hero who stood still.
- Frame time, the same fight in both builds, phone view slowed six times, in milliseconds:

| Fight                        | Build before: median, 95th, longest | New: median, 95th, longest |
| ---------------------------- | ----------------------------------- | -------------------------- |
| Level 1, mean of both orders | 16.4, 36.7, 129                     | 16.7, 36.7, 88             |
| Level 4 boss                 | 30.5, 72.7, 212                     | 31.8, 71.8, 194            |
| Level 8 boss                 | 27.4, 59.7, 266                     | 21.6, 52.4, 190            |

- The gain on level 8 is not to be trusted: the laptop itself was a quarter faster in that half of the run. A first run
  of level 1, with the new build second, had shown it 12 to 41 percent slower; in both orders that went away.
- Desktop, not slowed: level 4 boss median 1.68 against 1.65 and 95th 3.9 against 3.8 (four runs of 600 frames each,
  after two shorter ones had shown 1.9 against 1.7), level 8 boss 1.7 against 1.6 and 4.5 against 4.1.
- Result: kept. Nothing was changed after the votes. Ember's swing is the same as before.
- Left over, named by the judges: the maul has no arc and no strong flash where it lands, the bolt and the ice stand
  still for many steps after the hit, and the water swamps the foes and their numbers.

## Round 44 (2026-12-27): what follows a hit lets go, not kept

- What: judges of rounds 42 and 43 had named the same flaw, the fire, the bolt and the burst stand almost still over
  the foe. In the trial the bolt struck at full force for three steps and then broke up from the sky down, and the
  fire and the burst were gone after 17 steps instead of 24. Nothing new was drawn.
- Rule, set before: six fresh judges, one pair each, half swapped, one batch, no second try: at least 4 of 6 for the
  new version, mean impact and mean readability not lower. Frame time as in round 43.
- Side by side: 3 of 6.

| Version          | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| The build before | 30.7  | 6.2         | 6.0   | 6.4    | 6.4      | 5.6    |
| New              | 31.5  | 6.8         | 6.1   | 6.2    | 6.5      | 5.9    |

- For it: Volt against a small foe and Ember's swing, both because the foe and the number are clear again sooner.
  Against it: Volt on the boss, where the bolt that stays connected gave the blow its weight and the broken one let
  it down; Ember on the dragon and at dusk, where the longer burst breaks into shards that carry the hit.
- One of the three votes for it does not count for much: in the pair at night the shrine happened to flash white in
  the first picture of the build before, and the judge decided on that. The trial had nothing to do with it.
- Frame time: not settled. One run of the level 4 boss in one order showed no loss (median 26.0 against 29.8, 95th 57.3
  against 64.9 milliseconds, phone view slowed six times); the other runs were stopped once the vote was lost.
- Result: not kept, on the votes and on impact. Nothing of it is in the game.
- For a next try: only shorten what covers the foe on a small foe, keep the bolt whole on a boss and let the burst
  end in shards. Before the votes, compare the first pictures of each pair, which must be the same.

## Round 45 (2026-12-27): the maul of Terra leaves a trail, and light where it lands

- What: since round 43 Terra brings the maul down in one step, and nothing showed the way it went. Now a torn band
  of gold follows it from behind her head to the ground, swept between the two keys of her blow, and half a star of
  light stands on the ground behind the head of the maul. The trail is gone after 9 steps and the light after 7.
  Seven small pictures in the five tones of stone, at the pixel size of the figures, painted once and kept
  (`src/gfx/maulswing.ts`). They lie behind her and behind the foes, so no foe and no number is covered.
- Rule, set before: six fresh judges, one pair each, half swapped, one batch: at least 4 of 6 for the new version, mean
  impact and mean readability not lower. Median and 95th percentile of the frame time not more than 10 percent over
  release 44, frame by frame, in both orders of the builds.
- The pictures: nine steps of Terra's skill in levels 1, 3, 6 and 7 and on the bosses of levels 4 and 8. They are
  now played with a clock and a chance of their own, so both builds show the same fight: before the blow and
  after the trail is gone the two pictures of a pair are the same, but for 4 pixels in one of them. In round 44
  they were not.
- Side by side: 6 of 6.

| Version    | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Release 44 | 28.9  | 5.9         | 5.8   | 4.8    | 6.8      | 5.7    |
| New        | 31.7  | 6.4         | 6.3   | 6.4    | 6.6      | 5.9    |

- What decided it, in all six: one sees who struck and where the spikes come from. Before, they seemed to appear by
  themselves beside a hero in a landed pose.
- Frame time, phone view slowed six times, in milliseconds, the mean of both orders:

| Fight        | Release 44: median, 95th | New: median, 95th |
| ------------ | ------------------------ | ----------------- |
| Level 1      | 27.6, 57.4               | 25.5, 53.1        |
| Level 4 boss | 31.9, 70.9               | 31.8, 72.9        |
| Level 8 boss | 29.7, 75.2               | 29.1, 80.2        |

- In two of the six single runs the 95th percentile of the new build was 12 and 14 percent higher, in the other order of the
  same fight it was 6 percent lower and the same. The desktop was not measured.
- Result: kept. Nothing was changed after the votes.
- Left over, named by the judges: the band and the light hold nearly the same shape for the steps in which the fight
  stands still after the hit, so they can read as a decal; the spikes stay at full brightness for long, and gold
  on gold makes one pale heap at dusk and at night.

## Round 46 (2026-12-27): Marin's water leaves the foe and its number to be read

- What: judges of rounds 42 and 43 said that the water swamps the foes and their numbers. The torrent stands behind the
  foe and helps its shape; what got in the way was the crown where it lands, a heap of pale beads as bright as the
  numbers and as high as the foe. It is now eight uneven tongues of blue water with a bright lip that curl away to
  both sides, with a few drops. They leap up as the torrent lands and sink soon. The foot of the torrent is white
  only behind the foe. Height, width and length in time of the torrent are the same.
- Tried on the way and dropped before the votes: a jagged wall, which read as ice, and a round swell, which read as snow.
- Rule, set before: as in round 45, with the frame time against release 44, so rounds 45 and 46 are measured together.
- The pictures: nine steps of Marin's skill in the same six fights as in round 45. Before the water lands the pairs
  differ in at most 10 pixels.
- Side by side: 6 of 6.

| Version  | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Round 45 | 27.6  | 6.2         | 5.2   | 5.7    | 5.5      | 5.1    |
| New      | 30.3  | 6.6         | 5.8   | 6.1    | 6.2      | 5.7    |

- What decided it: the tongues read as water that is pushed aside, the beads read as soap; three of the six also named
  the clearer shape or feet of the foe.
- Frame time, phone view slowed six times, in milliseconds, the mean of both orders:

| Fight        | Release 44: median, 95th | New: median, 95th |
| ------------ | ------------------------ | ----------------- |
| Level 1      | 27.1, 57.5               | 28.1, 59.9        |
| Level 4 boss | 30.0, 66.3               | 30.3, 67.7        |
| Level 8 boss | 28.5, 76.6               | 28.7, 76.0        |

- One single run of level 1 showed the 95th percentile 14 percent higher; the laptop itself was a fifth slower in that
  half. In the other order it was 4 percent lower. The desktop was not measured.
- Result: kept. The look was not changed after the votes; only a test for the new crown was added.
- Left over, named by the judges: the torrent is a flat straight strip that hardly changes for most of its time, with no
  clear peak and no collapse, and on a boss it has no point of contact, because it passes behind the body.

## Round 47 (2026-12-28): a peak, a collapse and a hit on the back for Marin's water, not kept

- What: the torrent swells and turns white as it lands, cools to blue, tears from the sky down and falls in as a heap.
  On a boss it breaks on the line of its back, in front of the body, with tongues that fall over the flanks and strands
  that run down; on one that stands upright it breaks on the head and leaves the face free. It lands and ends in the same
  steps as before.
- Tried on the way and dropped before the votes: a round heap on the back, which read as a plate, and a torrent that
  ended on the back, which was cut off flat under a boss that flies.
- Rule, set before: as in round 46, with release 46 as the version before and as the limit of the frame time.
- The pictures: nine steps of Marin's skill in the same six fights as in round 46. Before the water lands the pairs
  differ in at most 20 pixels.
- Side by side: 5 of 6.

| Version    | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Release 46 | 30.1  | 6.5         | 5.8   | 5.7    | 6.3      | 5.8    |
| New        | 31.1  | 6.25        | 6.0   | 6.6    | 6.4      | 5.8    |

- Frame time, phone view slowed six times, in milliseconds, the mean of both orders:

| Fight        | Release 46: median, 95th | New: median, 95th |
| ------------ | ------------------------ | ----------------- |
| Level 1      | 28.0, 61.7               | 27.1, 59.6        |
| Level 4 boss | 30.3, 77.2               | 31.2, 77.2        |
| Level 8 boss | 29.5, 73.6               | 30.3, 86.2        |

- Result: not kept, for two reasons that the rule names. The mean readability fell by a quarter of a point, and on the
  boss of level 8 the 95th percentile rose by 17 percent, in both orders.
- What the judges liked: the clear peak, and on both bosses that the water is seen to hit the body.
- What cost it: on the drake the breaking water is a dense white crust that hides the flames and the back (readability
  6 against 7), and with two foes the white pillars look like blown out slabs (6.5 against 7).
- For another try: less white on the back, thin blue water with gaps instead of a crust; the peak in width more than in
  white; and the second picture painted in fewer steps, or only where it changes. The trial is kept on the local branch
  `battle-r47`.

## Round 48 (2026-12-28): the gold drains out of Terra's spikes after the blow

- What: judges of round 45 said that the spikes stay bright for long and make one heap of gold with Terra and the
  numbers. They come up as bright as before, and as soon as they stand the gold drains out of them, from the tips down
  to the foot, in ten steps. What stays is plain brown stone, of the same shape, height and length in time, also on a
  boss. A few rows are repainted in every step, so no step has much to do.
- Tried on the way and changed before the votes: a start five steps later, which showed only in the last two pictures.
- Rule, set before: as in round 47, against release 46.
- The pictures: nine steps of Terra's skill in the same six fights as in round 45. Up to the blow, and until the cooling
  starts, the pairs are the same to the pixel, but for 56 and 72 pixels in two of them in the fifth picture.
- Side by side: 5 of 6. The one against is the boss of level 8.

| Version    | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Release 46 | 30.3  | 5.9         | 6.1   | 6.25   | 6.25     | 5.8    |
| New        | 30.7  | 6.6         | 6.0   | 6.25   | 6.1      | 5.75   |

- What decided it: the hit is a bright moment that is then over, and the hero, the foe and the number stand out from
  the stone. The gain is all in readability; craft, cohesion and finish are down by a tenth.
- Frame time, phone view slowed six times, in milliseconds, the mean of both orders:

| Fight        | Release 46: median, 95th | New: median, 95th |
| ------------ | ------------------------ | ----------------- |
| Level 1      | 26.7, 58.9               | 26.3, 58.0        |
| Level 4 boss | 29.4, 65.5               | 28.6, 63.3        |
| Level 8 boss | 28.2, 77.6               | 28.0, 77.6        |

- In these fights all five heroes strike in turn, so Terra strikes once in each run of 300 frames. The desktop was not
  measured.
- Result: kept. The look was not changed after the votes; only a comment and the documents were.
- Left over, named by all six judges: the plain stone is a flat, muddy brown, like cardboard or a layer that is
  switched off. It wants cracks, crumbs that fall or a last glow in its seams, so that it reads as stone that cools.

## Round 49 (2026-12-28): Marin's water a last time, thinner and bluer (not kept)

- What: the trial of round 47 again, with what the judges had said of it. The peak is in width more than in white; on a
  boss a thin blue sheet with gaps lies on the back instead of a white crust, spray is thrown up from it as drops, and
  strands run down the flanks; the picture in front of the body is painted in other steps than the torrent, and less
  often.
- Tried on the way and changed before the votes: thick tongues of water on the back, which read as blue horns.
- Rule, set before: at least 4 of 6 votes, mean impact and readability not lower, frame time not over by more than 10
  percent, all against main 385a376. If it is lost, the subject is closed.
- Side by side: 3 of 6. For it: levels 1 and 6 and the boss of level 4. Against: levels 3 and 7 and the boss of level 8.

| Version | Total | Readability | Craft | Impact | Cohesion | Finish |
| ------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Main    | 30.75 | 6.6         | 6.1   | 6.0    | 6.3      | 5.75   |
| New     | 30.75 | 6.3         | 6.1   | 6.3    | 6.25     | 5.75   |

- All six judges chose the picture that was called B, whichever version it was. With half of the pairs swapped that gives
  3 of 6, so it says that the two are too close to tell apart, not that half of the judges like the new one.
- Frame time: not measured. The votes had settled it, so the runs were taken out of the queue before they started.
- Result: not kept, and the subject is closed as the rule says. The trial is on the local branch `battle-r49`.
- Left over: every judge calls the column a stiff beam without weight, in both versions. Another try would have to change
  how the water moves, not how it is painted.

## Round 50 (2026-12-28): Terra's stone cracks as it cools

- What: all six judges of round 48 said that the cooled stone is flat, like cardboard. As the gold drains out of a spike
  it now breaks into plates, each with a light of its own, a lit edge and a dark one. In some of the seams between them
  the gold stays behind as a thin glow, which dies from the point down to the foot. A few chips break off the sides and
  fall. The shape, the height and the length in time are the same, also on a boss.
- How it stays cheap: the plates are one seamless picture of 128 by 128 pixels, worked out once at load. A stone looks up
  that picture for the few rows that cool in a step, and the glow dies in steps in which no gold drains.
- Tried on the way and changed before the votes: square chips, and seams as bright as the numbers.
- Rule, set before: as in round 49, against main 385a376. The foe and its number stay the brightest things.
- The pictures: nine steps of Terra's skill in the same six fights as in round 48. Until the cooling starts the pairs are
  the same but for at most 25 pixels.
- Side by side: 6 of 6, three of them with the new one as A and three as B.

| Version | Total | Readability | Craft | Impact | Cohesion | Finish |
| ------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Main    | 29.1  | 6.0         | 5.7   | 6.2    | 5.8      | 5.4    |
| New     | 31.25 | 6.1         | 6.4   | 6.4    | 6.25     | 6.1    |

- What decided it: every judge names the last frames, where the stone cracks and crumbles and in the old version fades
  to flat brown shapes that look like placeholders.
- Frame time, phone view slowed six times, in milliseconds, the mean of both orders:

| Fight        | Main: median, 95th | New: median, 95th | Change            |
| ------------ | ------------------ | ----------------- | ----------------- |
| Level 1      | 26.2, 58.7         | 26.2, 61.2        | 0 and +4 percent  |
| Level 4 boss | 30.1, 67.2         | 29.9, 65.6        | -1 and -2 percent |
| Level 8 boss | 28.5, 74.0         | 29.1, 79.9        | +2 and +8 percent |

- One pair of the level 4 boss was measured again. In it the laptop itself was half as fast during the run of the new
  version (its calibration took 112 ms against 46 to 54 in all others), which gave 34.1 and 119.6 against 27.5 and 75.4.
- The desktop was not measured. Terra strikes once in each run of 300 frames.
- Result: kept. Nothing was changed after the votes.
- Left over: the spikes, the hero, the foe and the number still stand in one heap, and the cracks make the stone busier
  behind them; the foe shows little of the blow; on the ice dragon the spikes do not touch the boss.

## Round 51 (2026-12-28): Electro-Charged is water that carries a current

- Why this one: the seven reactions were laid beside plain hits of the same elements. Electro-Charged was a few pale thin
  lines beside the foe, fainter than any plain hit, so only its name told that something had happened.
- A first sheet was staged wrong: Volt stood in the field and set the reaction off with his own shots, so the blow that
  was photographed was a plain Electro hit. Its purple burst was taken for the reaction. With a hero of the first element
  there is no such burst; the choice stayed, and its reason was corrected before any vote.
- What: a hoop of water bursts open around the foe and breaks into drops, which stay around its body. The current jumps
  from drop to drop, with a bolt into the foe now and then, and late the drops fall. Every later shock of the charge
  shows the drops again for half a second. On a boss it opens behind the body.
- Tried on the way and changed before the votes: drops without a hoop, a hoop that looked like a string of beads, and one
  that stood to the left of a foe that was thrown back.
- Rule, set before: as in round 50, against look/battle after round 50 for the looks and main 385a376 for the time.
- The pictures: nine steps after an Electro blow of 40 on a wet foe, in levels 1, 2, 3 and 7 and on the bosses of levels
  4 and 6. Level 2 took the place of level 6, whose foe has a shield that stops the blow.
- Side by side: 4 of 6. For it: levels 1, 2 and 7 and the boss of level 6. Against: level 3 and the boss of level 4.

| Version  | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Round 50 | 25.25 | 5.5         | 5.0   | 4.1    | 5.9      | 4.75   |
| New      | 25.7  | 5.7         | 5.1   | 5.25   | 5.0      | 4.7    |

- What decided it: the reaction now has a shape that forms, holds and breaks, where the old bolts almost vanish in the
  light behind them.
- Left over, named by all six judges: the hoop looks like a necklace of even, glossy beads, smoother than the pixel art
  around it, and not like water. Cohesion fell by nine tenths. It wants uneven water with torn edges and no round
  drops of one size.
- Frame time against main 385a376 (median and p95 in ms, mean of all runs in both orders):

| Fight        | Main          | New           | Change            |
| ------------ | ------------- | ------------- | ----------------- |
| Level 1      | 25.7 and 55.1 | 26.7 and 57.7 | +4 and +5 percent |
| Level 4 boss | 31.4 and 69.2 | 30.9 and 69.6 | -2 and +1 percent |
| Level 8 boss | 28.9 and 78.2 | 28.6 and 76.2 | -1 and -3 percent |

- On level 1 the first pair gave a p95 of 60.9 against 55.0 (+10.7 percent), over the limit. Before measuring again it was
  written down that two more pairs would run, one in each order, that no run would be dropped, and that the mean of each
  order had to stay within 10 percent. It is +6.6 and +6.6 percent with the new version first, +1.6 and +2.7 percent with
  main first. Single pairs still scatter by more than the limit (the median of one was +12.6 percent).
- One run of main on the level 8 boss had a slow calibration (77 ms against 43 to 51). Without that pair the change there is
  +1 and -4 percent.
- The desktop was not measured. The runs do not set off this reaction on purpose. Painted on its own, one picture of it takes 0.08 to 0.10 ms (before: 0.02 to 0.03; Overloaded: 0.5 to 1.4).
- Result: kept. Nothing was changed after the votes.

## Round 52 (2026-12-28): the path of an attack can be seen

- Why this one: foes were photographed as they fall and as they announce an attack. The fall is plain (the foe dims away),
  but it costs the player nothing. The warning did: its name and technique were clear, while its path was a line of dots of
  two pixels that vanished in level 1, and the charge was a small ball that a shield swallowed. The player learned that
  something would come, and not where or how soon.
- What: small arrows with a dark edge mark the path and point the way. They light up one after another from the foe to the
  target, and the last one is lit when the attack leaves. The charge at the muzzle grows over the same time. Shapes that
  fall from above have their arrows coming down, and the tide, which had no path at all, has one along the ground.
- What stays: the 0.7 seconds of warning, every rule and number, the marked spots on the ground, the names and techniques.
  The arrows are thin and stand 32 pixels apart, so the field stays free to draw on.
- Changed before the votes: larger arrows, and the path of the tide.
- Rule, set before: as in round 51, against look/battle after round 51 for the looks and main 385a376 for the time.
- The pictures: nine steps of the warning, every fifth, in levels 1, 2, 5 and 7 and on the bosses of levels 3 and 6.
- Side by side: 6 of 6.

| Version  | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Round 51 | 26.5  | 4.75        | 6.0   | 3.4    | 6.75     | 5.6    |
| New      | 28.5  | 6.4         | 5.8   | 4.4    | 6.2      | 5.7    |

- What decided it: the arrows show who is aimed at, from where, and when.
- Left over: the arrows look like a layer of interface over the scene, are still thin and dark on blue, and run on through
  the hero to the shrine; the boss does not change its pose before it strikes; nothing sharpens in the last frames.
- The other kinds of path (the arc of the cube, the three lanes of the nova, the two edges of the beam, the dive, the wheel
  and the triangle) were photographed by setting the attack by hand; all follow their path.
- Frame time against main 385a376 (median and p95 in ms, mean of both orders):

| Fight        | Main          | New           | Change            |
| ------------ | ------------- | ------------- | ----------------- |
| Level 1      | 26.0 and 55.7 | 26.5 and 57.3 | +2 and +3 percent |
| Level 4 boss | 29.6 and 68.8 | 29.8 and 68.9 | +1 and 0 percent  |
| Level 8 boss | 30.0 and 75.9 | 29.3 and 75.1 | -2 and -1 percent |

- No single pair was more than 8 percent over. The desktop was not measured.
- Result: kept. After the votes only the placing of the arrows was split into a function of its own, so that it can be
  tested.

## Round 53 (2026-12-28): the hoop of Electro-Charged is one band of water

- Why: all six judges of round 51 called the hoop a necklace of beads, and cohesion had fallen by nine tenths.
- What: one band of water runs round the foe, thick here and thin there, with tongues like small waves that lean the way it
  flows. The current runs through it. It tears into pieces, and late these fall. Its drops have all sizes, leave the band
  one after another and fall by their weight; where one lands it leaves two flecks.
- What stays: water round the foe that carries the current, the 44 steps it lasts, the water again at every later shock,
  the name and the number.
- Tried on the way and changed before the votes: tongues like thorns, a band that was gone after half its time, and thin
  dark lines at its ends.
- Rule, set before: at least 4 of 6, cohesion higher, impact and readability not lower. The frame time is held against
  release 46 (1819c3e), so that small steps do not add up, and compared with main 95bcd01.
- The pictures: as in round 51.
- Side by side: 5 of 6. Against: level 2, where the hoop that breaks into drops was the clearer change of shape.

| Version  | Total | Readability | Craft | Impact | Cohesion | Finish |
| -------- | ----- | ----------- | ----- | ------ | -------- | ------ |
| Round 52 | 24.75 | 5.3         | 4.9   | 4.5    | 5.25     | 4.75   |
| New      | 27.9  | 5.7         | 5.8   | 4.8    | 6.1      | 5.5    |

- What decided it: one body of water with weight, where the beads looked like markers.
- Left over: the hit still has no peak, neither splash nor recoil; on a long boss the band stays behind while the boss moves
  on; names and numbers pile up over it.
- After the votes: the judged version was over the limit on level 1 (against release 46 +12 and +15 percent with the new
  version first, +6 and +10 with the release first), so its other runs were stopped and it was made cheaper to paint. The
  band is worked out at every fourth place and drawn through between them, and its box is smaller. Painted side by side at
  ten ages on four sizes of foe, 4,508 of 2.6 million pixels differ, none that the eye finds, so there was no second vote.
- One picture takes 0.15 ms on a small foe and 0.42 ms on a large one (judged version: 0.22 and 0.54; the hoop: 0.08 and
  0.10; Overloaded: 0.5 and 1.4).
- Frame time of the cheaper version (median and p95 in ms, mean of both orders), against release 46, where the limit is:

| Fight        | Release 46    | New           | Change            |
| ------------ | ------------- | ------------- | ----------------- |
| Level 1      | 25.1 and 53.5 | 25.4 and 54.1 | +1 and +1 percent |
| Level 4 boss | 28.6 and 63.6 | 28.8 and 65.4 | +1 and +3 percent |
| Level 8 boss | 26.7 and 71.0 | 27.7 and 72.4 | +4 and +2 percent |

- And against main 95bcd01, for comparison only:

| Fight        | Main          | New           | Change             |
| ------------ | ------------- | ------------- | ------------------ |
| Level 1      | 25.1 and 56.4 | 24.7 and 55.0 | -2 and -3 percent  |
| Level 4 boss | 27.9 and 61.5 | 29.6 and 68.2 | +6 and +11 percent |
| Level 8 boss | 26.4 and 72.8 | 28.3 and 73.2 | +7 and +1 percent  |

- No single pair was over 10 percent against release 46 (the highest is 9.6). Against main one pair on the level 4 boss was
  14 percent over at p95. The desktop was not measured.
- Result: kept.
