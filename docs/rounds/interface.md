# Interface rounds

Blind-judged rounds for the interface and presentation: the title and its screens, the battle HUD,
the win, loss and pause panels, story scenes, the boss intro and tutorial cards (see
`docs/judging.md`). Scores are the mean of three fresh judges, out of 50 (five scores from 1 to
10). Shots come from `tools/shotset.mjs`; reference stills come from official store pages and stay
outside the repository.

## Bar test 1 (2026-12-24)

| Moment               | Reference                     | Ours | Reference | Votes for ours |
| -------------------- | ----------------------------- | ---- | --------- | -------------- |
| Battle HUD           | Sea of Stars, battle          | 18.7 | 39.0      | 0 of 3         |
| Story dialog         | Hades, dialog                 | 23.0 | 43.0      | 0 of 3         |
| Character title card | Hollow Knight, name card      | 31.3 | 38.0      | 0 of 3         |
| Win screen           | Sea of Stars, level up        | 19.7 | 40.0      | 0 of 3         |
| Heroes screen        | Sea of Stars, party equipment | 20.0 | 40.7      | 0 of 3         |
| **Mean**             |                               | 22.5 | 40.1      | 0 of 15        |

What the judges named, worst first:

- Win screen: "a generic web-app modal dropped over the game", with the fight's HUD, boss bar and
  skill buttons still lit around it, and no celebration.
- Heroes screen: the Main Menu button sits on the last hero card, which is cut off.
- Battle HUD and story: mixed pixel scales in the scene (chunky clouds beside fine sprites), the
  rings around foes reading as stickers. These belong to the battle scene, not the interface.
- Title card: the pixel drake sits on a smooth, blurred backdrop with a vector ring, so it looks
  pasted on.

## Round 1 (2026-12-24): panels over the fight take the stage

- Change: a win, loss or pause panel now dims the field to a vignette behind it, and the fight's
  controls (bars, party, buttons, stick, hints, pause) and the turn-your-phone hint step away.
- Progress vote (win screen, desktop): 3 of 3 for the new build, 27.3 against 21.3.
- Next flaw named by all three judges: the stars are small text glyphs in a flat stack of copy of
  one size, so the win has no celebration.

## Round 2 (2026-12-24): a win is celebrated, a loss is felt

- Change: the end of a fight has a screen of its own (`src/ui/results.ts`) in place of the text
  panel. Three cut stars land one after another, the whole party cheers around the hero who was
  fighting, and time, reactions, bursts and damage stand as four numbers. After a loss the party
  kneels in a dim red light. Phones on their side get two columns, upright phones one.
- Progress vote (win screen, desktop): 3 of 3 for the new build, 31.3 against 20.3.
- Next flaws named by the judges: the five heroes stand in nearly the same pose, so the cheer looks
  stiff (3 of 3), and the hero on the field still shows through at the lower left (2 of 3).

## Round 3 (2026-12-24): the Heroes screen shows one hero at a time

- Change: in place of five cards of small text, with the last one cut off under the Main Menu
  button, each hero has a page of their own (`src/ui/heropages.ts`): drawn large in front of a ring
  painted in one sweep of the brush, with their skill, burst, charge and drawing perk beside them.
  Five portraits turn the pages by click, touch or arrow keys. Phones on their side put the
  portraits in a column, upright phones put the hero on top.
- Progress vote (Heroes screen, desktop): 3 of 3 for the new build, 31.3 against 17.7.
- Next flaw named by all three judges: the ring is flat and muddy, "a hoop, not fire".

## Bar test 2 (2026-12-24, after round 3)

| Moment               | Reference                     | Ours | Reference | Votes for ours |
| -------------------- | ----------------------------- | ---- | --------- | -------------- |
| Battle HUD           | Sea of Stars, battle          | 20.0 | 40.7      | 0 of 3         |
| Story dialog         | Hades, dialog                 | 23.3 | 43.3      | 0 of 3         |
| Character title card | Hollow Knight, name card      | 32.0 | 42.0      | 0 of 3         |
| Win screen           | Sea of Stars, level up        | 25.7 | 41.0      | 0 of 3         |
| Heroes screen        | Sea of Stars, party equipment | 27.7 | 39.7      | 0 of 3         |
| **Mean**             |                               | 25.7 | 41.3      | 0 of 15        |

The two screens rebuilt since bar test 1 gained the most: the win screen 6.0 points and the Heroes
screen 7.7. What the judges named, worst first:

- Smooth serif type, thin rules and pill buttons on pixel art: "a web page with game art dropped on
  it" (win, Heroes, battle HUD and title card).
- Story: a black gradient cuts the Herald off at the waist, so he has no ground and no weight.
- Title card: the pixel drake on a smooth glow, a vector ring and blurred fog, "a sticker on a
  wallpaper".
- Heroes: the ring is flat and muddy. Win: five nearly equal poses.

## Round 4 (2026-12-24): the interface is set in the game's own pixel type

- Change: a typeface drawn for the game on a pixel grid (`src/ui/pixelface.ts`), built into a font
  by the page itself, sets every word of the interface at whole multiples of 16 px. Buttons, chips
  and panels have square pixel frames in place of pills and rounded cards. The logo is set in the
  same type. On a phone on its side the two boxes of Options stand side by side, so the way back is
  in sight.
- Progress vote (desktop): win screen 3 of 3, 31.3 against 27.3; title menu 3 of 3, 33.7 against
  30.3.
- All six judges named one flaw of the new build: small text thin and dim. It was made bold and
  brighter after the vote, checked by eye in the shots and not judged again.

## Round 5 (2026-12-24): the speaker of a story scene stands in the world, over a framed box

- Change: the black gradient over the lower half is gone. The world stays in sight, dimmed as a
  whole, and turns to dusk while the Herald speaks. The speaker is drawn larger, with a light in
  their color behind them, and stands behind a framed box with their name on a plate. On screens in
  landscape the field moves up while someone speaks, so its ground is seen above the box.
- Progress vote (desktop): 3 of 3, 32.0 against 24.3. A first draft with a brighter day behind the
  Herald had won 3 of 3 with a mean of 27.7 against 25.7.
- All three judges named one flaw of the new scene: the box cut the hero on the field off at the
  neck. The field moves up since then, checked by eye in the shots and not judged again.
- All 89 story lines were measured in the box on the three views: none runs out of it.

## Round 6 (2026-12-24): the boss title card is painted in the boss's own pixels

- Change: the eclipse, the mist and the far backdrop behind a boss were smooth and out of focus.
  They are now painted on the pixel grid of the boss's sprite, with their light cut into a few steps
  that meet in a dither pattern (`src/ui/pixelstage.ts`). The light of the eclipse lies on the water
  in short strokes, and the name is set in the large bold pixel type.
- Progress vote (desktop): 3 of 3, 31.7 against 26.3.
- All three judges named one flaw of the new card: a straight seam where the water cut the mist, and
  a boss with no ground under its feet. The mist now drifts over the shore, and the boss stands on a
  flat black rock with a lit edge. That was checked by eye in the shots of all eight bosses and not judged
  again on its own.
- Painting the layers takes 45 ms in place of 39 ms on the development machine, still ahead of time
  and in small pieces.

## Bar test 3 (2026-12-24, after round 6)

| Moment               | Reference                     | Ours | Reference | Votes for ours |
| -------------------- | ----------------------------- | ---- | --------- | -------------- |
| Battle HUD           | Sea of Stars, battle          | 22.0 | 41.7      | 0 of 3         |
| Story dialog         | Hades, dialog                 | 29.0 | 43.0      | 0 of 3         |
| Character title card | Hollow Knight, name card      | 32.0 | 38.7      | 0 of 3         |
| Win screen           | Sea of Stars, level up        | 26.7 | 40.0      | 0 of 3         |
| Heroes screen        | Sea of Stars, party equipment | 27.0 | 40.3      | 0 of 3         |
| **Mean**             |                               | 27.3 | 40.7      | 0 of 15        |

The mean of ours over the three bar tests: 22.5, 25.7, 27.3. The gap: 17.6, 15.6, 13.4. The story
scene gained the most since bar test 2, 5.7 points. What the judges named, worst first:

- One pixel scale: smooth round portraits and skill buttons on the battle HUD (3 of 3), round
  avatar frames on the Heroes screen (3 of 3), a smooth ring on the title card (3 of 3), and in the
  story scene a finely drawn Herald before a flat, coarse tower, clouds and trees (3 of 3).
- Win: one narrow column "stacked like a web page", with two blocks of small text (3 of 3).
- Heroes: the ring is a "muddy crescent", not fire (3 of 3), and the texts float without a frame.

## Round 7 (2026-12-24): portraits and skill buttons are square pixel tiles

- Change: the smooth round portraits, skill buttons, tags and hero tabs are square tiles in the open
  pixel frame of the other buttons. A burst's energy runs around the edge of its tile. On phones the
  number tags are gone, so every face can be seen.
- Progress vote (desktop, battle HUD): 3 of 3, 23.3 against 21.7.
- All three judges named one flaw of the new HUD: a crowded hero column in which the active hero is
  hard to find. Since then the tiles stand further apart, the bench is a step darker and the active
  hero has a wide frame in their color, checked by eye in the shots and not judged again.

## Round 8 (2026-12-24): the win and loss screens are a place, not a column

- Change: the whole results screen is new. The camera stands close to the party in the level's own
  world, with world, stars and heroes at one pixel size. A boss brings an eclipse, so a win brings
  the sun back: it rises behind the party in flat rings and rays, lights the heroes along their edge,
  and drops of paint fall. The party stands in an arrow with different poses, in the grass, each on
  a shadow. The words, numbers and buttons stand on the earth under their feet. After a loss the same
  world is nearly dark. On a phone on its side the words stand beside the party.
- First draft (five shafts of light, a framed band): 3 of 3, 31.3 against 26.7, but only 27.7 against
  40.0 for the reference. The judges named soft light, heroes like stickers, a stiff even line and a
  band like the foot of a web page, so it was reworked before the push.
- Progress vote of the reworked screen (desktop, win): 3 of 3, 33.7 against 26.7.
- Against the reference (Sea of Stars, level up): 0 of 3, 29.3 against 39.7. The gap of this screen
  went from 13.3 to 10.4, and impact is now 6.7 against 7.0.
- After the vote the light on the heroes moved inside their dark outline, because it broke the shape
  in front of the sun. Checked by eye, not judged again.
- What all six judges still name: the heroes are drawn finer than the world and the title around
  them, and they stand rather than celebrate.
- Win and loss were checked on levels 1, 2, 5 and 7 with large numbers, on desktop, phone and
  portrait: nothing is cut off or covered, and every button can be reached. Keyboard and touch were
  walked through on the three views as well, from the menu to the boss card (18 steps each).

## Round 9 (2026-12-24): each hero stands on a canvas painted in their element

- Change: the Heroes screen is new. The hero stands large in a scene that fills the screen, painted in
  code at their own pixel size and in the tones of their element: a wall of flame, a rising sea, a
  fan of crystal, a storm, a range of ice. What they do stands beside them in one frame, with a small
  pixel picture for each ability, names in large type and the key on the picture. The muddy ring is
  gone. On a phone on its side the portraits stand in a column at the edge.
- Progress vote (desktop, Ember): 3 of 3, 36.0 against 25.7, the widest margin so far.
- Against the reference (Sea of Stars, party equipment): 0 of 3, 33.0 against 38.0. The gap of this
  screen went from 13.3 to 5.0, and on impact ours leads, 8.0 against 5.0.
- All three judges of the progress vote found the flames as loud as the hero. Since then every scene
  lies a step behind the hero and the brightest flames are lower and darker. Checked by eye on all
  five pages and three views, not judged again.
- What the bar judges still name: small, dense descriptions, and a scene drawn flatter than the hero.
- Painting the results stage of round 8 now takes 61 to 109 ms in place of 84 to 163 on the
  development machine. A hero's scene takes 20 to 60 ms, once.

## Bar test 4 (2026-12-24): five screens against the references

Three fresh judges per pair, scores out of 50, ours against the reference.

| Screen     | Bar test 3   | Bar test 4   | Votes  |
| ---------- | ------------ | ------------ | ------ |
| Battle     | 22.0 to 41.7 | 20.3 to 39.7 | 0 of 3 |
| Story      | 29.0 to 43.0 | 26.7 to 41.7 | 0 of 3 |
| Title card | 32.0 to 38.7 | 30.3 to 39.3 | 0 of 3 |
| Win        | 26.7 to 40.0 | 29.3 to 39.7 | 0 of 3 |
| Heroes     | 27.0 to 40.3 | 33.0 to 38.0 | 0 of 3 |
| Mean       | 27.3 to 40.7 | 27.9 to 39.7 |        |

- No screen has won a vote yet. The mean gap went from 13.4 to 11.7. The two screens rebuilt since the
  last test closed in by 2.9 and 8.3 points; the three left alone scored a little lower than before,
  which also shows how far fresh judges differ on the same picture.
- The Heroes score is of the first version of round 9, before its scenes were darkened.
- Named by all nine judges of battle, story and title card: several pixel scales in one picture. In
  the story the speaker is finer than the scene behind and is cut off flat by the dialog box. On the
  title card a smooth ring and soft fog stand behind a pixel boss. In the battle the shrine and the
  clouds are coarser than the hand, the bell and the heroes.
- Next: the story scene painted at the pixel size of the speaker, who stands on its ground.

## Round 10 (2026-12-24): the story is told by two people on one stage

- Change: story scenes no longer lay a dark veil and half a portrait over the field. Two people stand
  whole on the ground of the level's own world, beside the shrine, all at one pixel size. The one who
  speaks is lit, with a round light in their color in the sky behind them, and the other listens in
  the half dark. The words stand in a box that points at the speaker; on an upright phone the box
  stands under their feet. Lumi and the Herald always have a hero to talk to.
- Progress vote (desktop, the Herald arrives): 3 of 3, 33.3 against 22.3. A first version won 3 of 3
  as well, 32.0 against 23.7, but a grey veil still lay over its world, so the colors are now dimmed
  and not washed over.
- Against the reference (Hades, a talk): 0 of 3, 28.7 against 41.7. The gap of this screen went from
  15.0 in bar test 4 to 13.0.
- Every one of the 89 lines of the story fits its box in two rows on desktop, phone and upright phone.
  The walk by keyboard and touch passed all 18 steps on the three views.
- A second walk with real key presses and then real touches went through Journey, Heroes, Shapes,
  Options, a level's story, pause, win and loss: all 39 steps passed on desktop and on a phone.
- Fixed on the way: on dusk levels the results screen of round 8 found no open sky, so the rings and
  rays of its sun were dim. The sky is now found in all four worlds.
- What the bar judges still name: the Herald is drawn with far more detail than the heroes, the shrine
  and the backdrop. The pixel size is the same now, the density of the drawing is not.

## Round 11 (2026-12-24): the controls of a fight on one pixel grid, clear of the fight

- Change: the skill buttons no longer lie on the struck foe. On a wide window the party and the
  abilities stand in one bar on the earth under the fight, where no fighter ever is. On a phone held
  sideways the abilities stand in one column in the band beside the field, and the band itself is now
  the frame the field hangs in. Every tile, bar, sign and the thumb stick is painted on one pixel
  grid, close to the pixel of the field; the smooth rings and line icons are gone. The bar of a boss
  is wider, and what was just lost stays white for a moment.
- Pause and sound are pictures now, with their names for screen readers and as tooltips.
- Touch targets are as large as before or larger in area: burst 72, skill 60, parry 52, party 58 by 48.
- Progress vote (two judges on a hit on a boss at dusk, one on a hit by day): 3 of 3, 32.7 against
  27.7. After the vote the bench got brighter and the bar two pixels lower, for the flaw the judges
  named: a cramped, dim strip close to the hero's feet.
- Against the reference (Sea of Stars, a fight): 0 of 3, 23.3 against 39.7. In bar test 4 it was 20.3
  against 39.7.
- What the bar judges still name: a wide empty sky over small fighters, foes in dashed circles, and no
  moment in a plain fight. All three are drawn by the field.
- The walk by keyboard and touch passed all 18 steps on the three views. The longer walk passed 38 of
  39 on desktop and phone: the last tap, on Try again, came through late, because the test browser
  had stopped giving the page frames. See the next part.
- After the merge with battle round 16, which writes the skill's name on the earth in the middle, the
  bar covered that name. The abilities now stand at the right end of the same strip of earth, the
  party at the left end, and the name has the middle. This came after the vote and was not judged.

## The fall to one frame a second (2026-12-24): the test browser, not the game

After about 30 seconds of the long walk the page fell to 1 or 2 frames a second. What was measured, at
844 by 390 on one Windows computer without a window (headless), one restart of level 3 about every 4 seconds:

| Page                             | Browser                      | Input | Frames a second                  |
| -------------------------------- | ---------------------------- | ----- | -------------------------------- |
| Game                             | Edge                         | touch | 119, then 6 at 36 s and 1 after  |
| Game                             | Edge                         | none  | 119, then 4 at 29 s and 1 after  |
| Blank page with one plain canvas | Edge                         | touch | 120, then 23 at 28 s and 1 after |
| Blank page                       | Edge, background updates off | touch | 120 for 50 s                     |
| Game                             | Edge, background updates off | touch | 117 to 119, once 105, for 78 s   |
| Game                             | Chrome                       | touch | 118 to 119 for 78 s              |
| Game before round 8 (3bce65c)    | Chrome                       | touch | 119 to 120 for 102 s             |

- While it was slow the page had nothing to do: the profile shows 97 percent idle, the main thread at 2 to
  4 percent, the GPU at 2 percent, no long tasks and one animation loop. Nothing asked for a frame late;
  the browser did not hand them out.
- Nothing in the game grows. The heap stays between 5 and 7 MB. After a cleaning at about 20, 40 and 60 seconds
  there were 48, 50 and 40 live audio nodes, 171, 171 and 171 canvases, and 239, 239 and 266 elements.
- Ruled out: touches (it falls without them too) and the browser's check for covered windows (turned
  off, it still falls).
- The switches that turn off the background updates went in together, so which one of them matters is
  not known. They are now in
  `tools/shotset.mjs`. With them the long walk passed all 39 steps on desktop and on a phone.
- Not measured: a real phone. These numbers say the game does not slow down with time or touches; they do
  not say how fast a phone draws it.

## Round 12 (2026-12-25): the graphics terms beside the hero, tried four ways and not kept

Bar judges named the term under the skill's name ("Midpoint Circle") as the worst flaw of a fight, so it
was moved to the hero on the field, with the skill's name alone in the middle. Each design met the build
before it at the same moment: Marin's and Volt's skill at 1280 by 720, and Volt's on a phone.

| Design                                            | Votes  | Mean, new against old | What the judges named                 |
| ------------------------------------------------- | ------ | --------------------- | ------------------------------------- |
| A picture and the term between two portraits      | 0 of 3 | 24.0 against 27.7     | a debug tooltip that splits the party |
| The hero's tile grows into a card: skill and term | 0 of 3 | 26.7 against 29.7     | the skill's name stands there twice   |
| The same card with the hero's name and the term   | 0 of 3 | 27.0 against 29.0     | a swollen card, a crowded lower edge  |
| Name and term without a box, a shorter bar        | 0 of 3 | 26.7 against 28.0     | a label that splits the party         |

- On desktop the last design came close, 29 against 29 and 29 against 30. On the phone it lost 22 against 25.
- The old place is still named: "debug-like", "developer jargon", in the way of the blow. The judges object
  to the term itself wherever it stands, and to an announcement in two places more than to one.
- Nothing of it is in the game: the terms stand where they stood. The field's own terms (the attack over a
  foe, the drawn solids, the burst) were not touched.
- Not a matter for this vote: how well a player reads the terms. All four designs had them on screen all the
  time, legible at 1280x720, 1060x640, 1720x968, 844x390, 667x375 and upright.
- The two other tools that start a browser now do it without background updates, like the shot set.

## Round 13 (2026-12-25): the boss card, with an omen that can be read

The judges had called the ring and the mist smooth filters over pixel art. Three designs met the build
before them, two pairs on the Ember Drake and one on the Ice Dragon, at 1280 by 720.

| Design                                                                        | Votes  | Mean, new against old | What the judges named                      |
| ----------------------------------------------------------------------------- | ------ | --------------------- | ------------------------------------------ |
| The light in flat tones with a ragged edge                                    | 1 of 3 | 32.0 against 33.0     | a paper cut-out, a stain                   |
| The light in fine rays, one pixel wide                                        | 1 of 3 | 30.7 against 32.0     | a line effect pasted behind the sprite     |
| The old round light in finer steps, the omen in the size of the line above it | 3 of 3 | 34.3 against 31.7     | the boss is dim at the feet and stands low |

- All three judges of the last vote named the tiny third line as the old card's worst flaw, so most of the
  win is the lettering. The omen now has the size of the line over it, in the boss's color.
- The mist lies on the boss's own pixel grid in every strip; the front one had pixels twice as large.
- Still named: the glow and the haze look softer than the boss. Drawing the light harder lost twice, so
  the next try should be the boss itself: larger, and brighter at the feet.
- The words of the omens did not change.

## Round 14 (2026-12-25): the light behind the speaker is back

The new backdrops have leaves along the top and a bridge across the sky. The search for open sky began at
the top row and stopped at every edge, so it found leaves instead of sky, and the light behind the one who
speaks shrank to a pink sliver at the top of the picture.

- The search now begins on a row that is mostly sky and follows the sky's color row by row, up and down.
  Checked by eye on the day, dusk, night and frost backdrops, and by a test with leaves, a hill and a
  pattern of two tones. The rays after a win use the same search.
- The vote, the opening scene against the build before it at 1280 by 720: 3 of 3, 32.0 against 28.7.
- Still named: the hero is small and round where the Herald is tall and finely drawn, so the two look
  drawn for different games (two of three), and the hard rings of the light (one of three).
- Around the moon the search still leaves a dark patch, so a speaker's light there has a ragged edge.

## Round 15 (2026-12-25): one light on the boss card, and a boss that owns it

The new backdrops brought a sun or a moon of their own, so the card showed two discs. The card's copy of
the backdrop now loses that one: the disc and its halo are filled with the sky of their row
(`src/ui/onelight.ts`). In the same card the boss is larger (66 instead of 60 percent of the window's
height, small ones up to a third more), stands a little higher, and a low pool of light over the water
sets its feet off. In a tall window the eclipse is as wide as the window allows.

| Pair at 1280 by 720 | New | Old | The old card's worst flaw, as named               |
| ------------------- | --- | --- | ------------------------------------------------- |
| Ember Drake         | 35  | 28  | the boss is a prop, a second disc over the first  |
| Dark Herald         | 34  | 32  | a small, distant figure whose robes sink in black |
| Pale Phantom        | 37  | 33  | a stray crescent that collides with the halo      |

- 3 of 3, 35.3 against 31.0 on average.
- Looked at: all eight bosses on desktop, five of them upright, one on each of the other sizes.
- After the vote only the limit for wide bosses in a tall window changed, so no tail is cut off there.
- Still named: the ring is too smooth for the pixels around it, the ledge is thin, and the name and the two
  lines under it are a flat block of nearly equal rows.
- The words did not change.

## Round 16 (2026-12-25): the hero and the Herald drawn by one hand

In a story scene the hero of the field, 88 pixels tall with a large head and a thick black outline, stood
next to the Herald, 160 pixels tall and finely drawn. The heroes now have figures of their own for these
scenes (`tools/story-heroes.py`, from the same pictures in `art/heroes/`): 106 pixels tall, a smaller
head, an outline one pixel wide in a dark shade of the color beside it, and turned toward the other person.
The light behind the speaker falls on the edges of both people, on the side it comes from.

| Design                                               | Votes  | Mean, new against old | What the judges named                         |
| ---------------------------------------------------- | ------ | --------------------- | --------------------------------------------- |
| New figures, facing the viewer, light on the outline | 2 of 3 | 28.3 against 28.7     | soft edges, too dim, no reaction to the other |
| Turned, light inside the outline, listener brighter  | 3 of 3 | 31.0 against 29.0     | no contact shadows, a flat backdrop           |

- The first design won the vote but not the scores, so it was worked over before the push.
- The level's own sun or moon is out while people speak (`src/ui/onelight.ts`), so the light behind the
  speaker is the only one, and its ragged edge around the moon is gone. It falls off in fine steps with a
  pattern in the seams in place of the hard rings. At night it also passes over the far bridge.
- Looked at: five pairs of speakers over four skies on desktop and upright, the opening scene in all six
  sizes.
- Still named: the hero, the Herald and the backdrop differ in density, and nobody casts a shadow on the
  ground.

## Bar test 5 (2026-12-25): five screens against the references

Three fresh judges per pair, scores out of 50, ours against the reference, all at 1280x720.

| Screen     | Bar test 4   | Bar test 5   | Votes  |
| ---------- | ------------ | ------------ | ------ |
| Battle     | 20.3 to 39.7 | 25.7 to 39.3 | 0 of 3 |
| Story      | 26.7 to 41.7 | 32.0 to 43.0 | 0 of 3 |
| Title card | 30.3 to 39.3 | 37.3 to 36.7 | 3 of 3 |
| Win        | 29.3 to 39.7 | 31.3 to 38.3 | 0 of 3 |
| Heroes     | 33.0 to 38.0 | 32.0 to 40.0 | 0 of 3 |
| Mean       | 27.9 to 39.7 | 31.7 to 39.5 |        |

- The mean gap went from 11.7 to 7.8. Heroes was not worked on and scored about the same.
- The title card is the first screen to win its votes, but the evidence is thin: the reference still shows
  a talk in a shop with a name in the corner, not a card that presents a boss, and the judges said so. Its
  craft is still rated higher than ours. A fairer still is needed before this counts as passed.
- Named most: figures, scenery and small text in different pixel densities (all five screens); a fight in
  which nothing hits anything; heroes in a stiff row on the win screen with thin black lines down their
  sides; "40%" that reads as "40z".

## Round 17 (2026-12-25): a party that cheers, and no lines through it

- Flaw: the pose with raised arms cut the hanging arms out of the body in a straight line and outlined
  the cut, so a black line ran down each cheering hero, and the raised arms lay flat against the hair.
- Change (`src/ui/cheer.ts`, win screen only): the arms go up and out in a V, and the side of the coat
  behind them is drawn in from shoulder to waist to hem. Each hero has a pose of their own.
- The level's own sun is out on this screen too, so only the one behind the party shines. The stars hang
  clear of the heads. At 667x375 the party closes ranks and no longer covers the numbers.
- The percent sign has room for its two rings and reads as one.
- Vote: 3 of 3 against the build before, 32.3 against 30.3.
- Looked at: win in all six sizes, loss on desktop and upright. Keyboard and touch walk 18 of 18 on
  desktop, phone and upright.
- Still named: the arms are thin and tangle with hair and neighbors, and Rime does not join in. The fight
  itself still uses the old raised arm (`heroSprite`).

## Round 18 (2026-12-25): five raised hands in one chain

- Flaw: the raised arms were the hanging arms turned over, thin and lost in the hair, and Rime stood by.
- Change: a raised arm is drawn anew from shoulder over elbow to hand, with a sleeve in three shades, a
  cuff and a hand in the hero's own colors. The three in the middle raise both arms and the two at the
  ends the inner one, so the line holds hands whoever leads it. The party hops, the shadows stay down.
- The sparks over the hands are gone: they fell on the faces of the neighbors on small screens.
- Vote: 3 of 3 against round 17, 34.0 against 28.7.
- Looked at: all six sizes. Walk 18 of 18 on desktop, phone and upright.
- Still named by all three: the faces and the legs do not take part in the cheer.

## Round 19 (2026-12-25): the whole party laughs and dances

- Flaw, named by all three judges of round 18: hands up, but calm faces and stiff legs.
- Change: closed eyes, an open mouth and a blush for each hero, drawn over the calm face of the same
  picture. The feet stand apart, and three of the five kick one up to the side.
- Vote: 3 of 3 against round 18, 34.3 against 31.3.
- Against the reference (Sea of Stars, a level gained): 0 of 3, 34.0 against 41.0. In bar test 5 it was
  31.3 against 38.3, so our score rose and the gap did not close: these judges rated both higher. Impact
  is now ahead, 7.7 against 6.3. Craft (6.0 against 8.0) and cohesion (6.0 against 9.0) are behind.
- Looked at: all six sizes, and each of the five heroes leading. Walk 18 of 18 on desktop, phone and
  upright.
- Named by all three against the reference: the outlined heroes, the soft scenery and the plain bar with
  its buttons look like three layers. The bar and its buttons are next.

## Round 20 (2026-12-25): buttons of brass and stone

- Flaw, named by all judges of the win screen: the bar under the party and its buttons look like a web
  page laid over the game.
- Change, in every menu: the buttons are slabs drawn on a grid of twelve pixels with a dark outline, cut
  corners, two nails and a thick lower edge, brass for the way on and dark stone for the rest. They sink
  when pressed. The numbers of a run stand on a sunken slab, each under a small picture
  (`src/ui/staticons.ts`). Phones on their side keep the plain numbers, as there is no room.
- Vote: 3 of 3 against round 19, 35.3 against 33.0 (one judge gave both 33 and still chose the new one).
- Looked at: win in six sizes; loss, pause, options, tutorial, heroes and the title menu on desktop,
  phone and upright. Every level's result fits without scrolling at 1060x640, 667x375 and upright.
  Walk 18 of 18 on desktop, phone and upright.
- Named by all three: the words, the numbers and the buttons are three blocks of different heights.

## Round 21 (2026-12-25): one row of slabs under the party

- Flaw, named by all judges of round 20: the words, the numbers and the buttons under the party are three
  blocks of different heights, and the words have no frame.
- Change, on wide screens: the three are slabs of one height with one gap between them, the main button
  has its large words at every wide size, and the middle star keeps clear of the title.
- Vote: 3 of 3 against round 20, 36.0 against 33.7.
- Against the Sea of Stars still: 0 of 3, 33.7 against 40.0. The gap was 7.0 after round 19. Impact is
  ahead (7.3 against 6.0), cohesion is far behind (5.3 against 8.3): all three call the slabs heavy, flat
  and web-like, and the story words too small.
- Looked at: win in six sizes, loss at 1280x720 and 667x375 (Rime no longer reaches the numbers). Every
  level's result fits without scrolling at 1280x720 and 1060x640. Walk 18 of 18 on desktop, phone and
  upright.

## Round 22 (2026-12-25): a frame of its own for every hero

- Flaw, named by all judges of the Heroes screen: the words stand in a flat dark box with a thin line
  around it, one stack of small text without an order.
- Change: a frame painted dot by dot in the tones of the hero's element, with a cut stone on every corner
  and a band of color behind the name (`src/ui/heroframe.ts`). Skill and burst lie on a slab each, charge
  and drawing share the row under them. Phones on their side keep the plain rows inside the frame, and
  the frame has more of the width there.
- Vote: 3 of 3 against round 21, 34.3 against 28.3.
- Against the Sea of Stars still: 0 of 3, 32.3 against 38.3. The gap was 8.0 in bar test 5. Impact is
  ahead (6.3 against 5.0), craft and cohesion are behind (6.0 against 8.0 for both).
- Looked at: all five heroes in six sizes. Every page fits without scrolling at 1280x720, 1060x640 and
  844x390. At 667x375 only Rime's page scrolls, as it did before, and its frame reaches under the sound
  button. Walk 18 of 18 on desktop, phone and upright.
- Named by all six judges: the hero is small and stiff, and stands before flames as bright as she is.

## Round 23 (2026-12-25): heroes who hold their weapons

- Flaw, named by all six judges of round 22: the hero is small and stiff, and sinks into flames as bright
  as she is.
- First try, not shipped: the lunge of the fight with the weapon of the fight in front of it. It took 2 of 3
  votes, but only 30.3 against 29.7, and lost ground to the reference (31.0 against 39.7). All six judges
  called the sword pasted on: the hand was hidden behind the grip.
- Change: every hero stands at five pixels to one instead of four, feet apart, with a fist drawn over the
  grip of a weapon in finer detail (`src/ui/herofigure.ts`, `src/ui/heroarms.ts`). Maul, staff and lance
  stand on the ground, sword and pistol are held up, and some have the other hand on the hip. A calm light
  in the tone of the element lies behind them, and the scene around it is darker. The title moved to the
  corner, clear of the weapons.
- Vote: 3 of 3 against round 22, 33.3 against 28.0.
- Against the Sea of Stars still: 0 of 3, 32.0 against 39.0. The gap was 6.0 after round 22, so this round
  brought nothing there. Impact is ahead (6.7 against 5.0), craft and cohesion are behind (6.0 against 8.0
  and 5.7 against 8.3).
- Looked at: all five heroes at 1280x720, and some of them in the other five sizes. On phones held on their
  side the tall weapons reach past the upper edge. Fight and win look as before. Walk 18 of 18 on desktop,
  phone and upright.
- Still named: the sword is smoother than the figure, and hero, scenery and small text differ in grain.

## Fix after round 23 (2026-12-25): the way out of the Heroes screen, upright

- Since round 22 the page is longer than an upright phone, and the Main Menu button had gone below the fold.
  It now stays at the lower edge while the words scroll under it. No vote: this is a repair.
- Looked at: Ember and Rime at 390x844; the button is in view on all five pages. Walk 18 of 18 upright.

## Round 24 (2026-12-25): the story scene as one picture

- Flaws from bar test 5: figures, scenery and text of different grain, and nobody casts a shadow.
- One grain: with the Herald, the world, the people, the box and its letters share one pixel size, three
  screen pixels at 1280x720 (`--px` and `--bit` in `src/style.css`). Between heroes the world is a step larger.
  The letters grew from 32 to 48 pixels there, and from 16 to 32 on phones held on their side.
- One light: it comes from behind the speaker, runs along hills, trees and the shrine, lies on the grass and
  throws the shadows of people and shrine toward the viewer. Away from it the evening closes in.
- The words stand on a stone in the grass in front of the people (`src/ui/storyground.ts`), with a small peak
  under the speaker. "Tap to continue" is now an arrow in the same pixels; its words stay in the page.
- The words of the story did not change. All 89 lines fit in all six sizes: two rows, four when upright.

| Version                                   | Votes  | New against old | Ours against Hades | Gap  |
| ----------------------------------------- | ------ | --------------- | ------------------ | ---- |
| Before (bar test 5)                       |        |                 | 32.0 to 43.0       | 11.0 |
| Stone, ground, shadows, one grain         | 2 of 3 | 33.3 to 31.3    | 33.3 to 42.7       | 9.3  |
| The light also shapes hills, trees, tower | 3 of 3 | 34.0 to 29.7    | 33.3 to 43.0       | 9.7  |

- Shipped is the second, with two repairs after its vote that no judge has seen: the two people moved to the
  middle, since two judges named an empty right side, and the light behind the speaker is brighter.
- Against Hades it is still 0 of 3, and a change of 1.3 points with three judges is small. All six judges
  there named the same thing: the Herald is painted richly, the hero is simpler, and the tower, trees
  and hills are plain. That is a matter of how the scenery is drawn, not of pixel size. It needs a richer backdrop.
- On low screens the people stand behind the stone up to their shins, so that the horns stay in the picture.
- Not solved: a change of speaker takes about 100 ms of painting on the test computer, some of it new in this
  round. A picture that was painted before is reused (about 20 ms). Not measured on a real, slow phone.

## Round 25 (2026-12-25): the boss card from close by

- A fairer bar: the old reference for this card was a name card without a boss in view. The new one is a boss
  card of Enter the Gungeon (Mine Flayer), pixel art like ours. The still is a screenshot of its picture in the
  official wiki, kept outside the repository; our shot went through the same compression. The old card lost
  0 of 3, 32.7 against 42.0. All three judges: a small boss, seen from the side, standing still.
- Change: when the name is written, the camera now cuts to the face of the boss in front of the eclipse, with
  the name large beside it (upright: below it). The eight close-ups are cut from our own pictures in
  `art/enemies/` by `tools/boss-closeups.py`; sky, eclipse, sparks and the light on the edges are painted on the
  same pixels in `src/ui/bosscloseup.ts`. The first shot, the timing and all words stayed as they were.

| Version                                                | Against old  | Ours against Gungeon | Gap  |
| ------------------------------------------------------ | ------------ | -------------------- | ---- |
| Old card                                               |              | 32.7 to 42.0         | 9.3  |
| 1: 180 rows, mixed tones, soft eclipse                 | 38.3 to 31.7 | 33.7 to 42.3         | 8.7  |
| 2: 108 rows, few colors, everything on one coarse grid | 36.7 to 32.3 | 31.0 to 42.0         | 11.0 |
| 3: 180 rows, few colors, clean outline, flat rings     | 34.7 to 32.7 | 34.7 to 41.0         | 6.3  |

- Every version won 3 of 3 against the old card and lost 0 of 3 against the reference. Shipped is the third,
  since it comes closest to the reference; the first had the higher score against the old card. After its vote
  two sparks moved away from the words, and upright the dark begins lower; no judge has seen that.
- Still named by all six judges of the third version: the boss looks like a painting made smaller, richer than the
  flat sky behind it. That is the source picture; a portrait drawn as pixel art from the start would answer it.
- Without the picture (a slow network) the card stays with its first shot. Painting the close shot takes 15 to
  30 ms on the test computer in two pieces, each no heavier than the layers of the first shot, and is done
  ahead of time during the fight. Not measured on a real phone.

## Round 26 (2026-12-25): a land behind the story, and a change of speaker without a halt

- All six judges of round 24 named the plain scenery beside the Herald. New (`src/ui/storyland.ts`): mountains,
  a forest, the ruins of an aqueduct and of three sister towers with ivy, a wall of field stones, markers,
  trees with leaf clusters, tall grass, and boughs in the upper corners. The sky keeps the colors of the level.
- Every pixel of the land knows how far away it is, so the light behind the speaker finds the edge of every
  ridge and stone, and the far layers sink into its glow.
- The shrine is old now: ivy, moss, missing tiles. The lamp in its upper window is lit, the only one left, as
  the Herald says. The side of a person that is turned away from the light goes dark.

| Compared with              | Votes  | Ours against it | Gap                 |
| -------------------------- | ------ | --------------- | ------------------- |
| Round 24                   | 3 of 3 | 33.0 to 29.3    |                     |
| Hades, the still of before | 0 of 3 | 33.3 to 42.7    | 9.3 (round 24: 9.7) |

- The gap to Hades hardly moved, but no judge names the scenery as plain any more. All six now name one
  thing: the Herald, the hero and the tower are drawn with different amounts of detail. Two also miss a
  close view of the one who speaks. More scenery will not help; the figures come next.
- While a line is read, the pictures for the next speaker are painted in bands of 48 rows, one every 40 ms.
  Measured in the browser with the processor slowed down four times, on the opening scene of level 1:

| Four times slower                        | Before        | Now          |
| ---------------------------------------- | ------------- | ------------ |
| Change of speaker, 1.8 s after the line  | 400 to 530 ms | 15 to 70 ms  |
| Change of speaker, tapped on after 0.5 s | 420 to 480 ms | 20 to 300 ms |
| Opening of the scene                     | 0.95 s        | 1.25 s       |

- The opening got slower by about 0.3 s there (about 0.1 s on the test computer), the price of the land.
  Not measured on a real phone.

## Round 27 (2026-12-26): everyone in the story drawn on one grid

- All six judges of round 26 named the same thing: the Herald, the hero and the tower had different amounts of
  detail. The cause: the pictures in `art/` are pixel art with a grid of their own, and both had been made smaller,
  the hero by a quarter and the Herald by a third, each at its own rate. Small ornament broke into noise.
- `tools/story-heroes.py` now finds the grid of each picture and reads one color for each cell. Nothing is
  scaled. A hero is 138 to 175 pixels tall, the Herald 242, all with an outline of one pixel and about 52
  colors. The plain cloth of the heroes also gets folds and a band of ornament along its trim.
- The shrine of these scenes is painted anew (`src/ui/storyshrine.ts`): laid stones, scaled tiles, a carved band,
  a lattice before the lamp, bells on the eaves. The tower on the field is unchanged. The grass has blades.
- At the old pixel size the people are larger now, so the camera is closer: the stone with the words hides their
  legs, except upright, where they stand in full view. The light stands behind the head of the speaker.

| Compared with              | Votes  | Ours against it | Gap                 |
| -------------------------- | ------ | --------------- | ------------------- |
| Round 26                   | 3 of 3 | 32.7 to 29.7    |                     |
| Hades, the still of before | 0 of 3 | 34.7 to 42.3    | 7.7 (round 26: 9.3) |

- Three of the six judges had the pictures swapped. All of them now name one flaw: the stone cuts the
  people off at the legs, as if they stood behind the interface. Two also say that a hero with a large head and the
  Herald come from different games; that is how the pictures were drawn. Both are for the close view, next.
- Opening the scene, processor four times slower, both versions measured in turn, three times each: 1.23 to 1.35 s
  before, 1.25 to 1.33 s now. A change of speaker is as fast as in round 26. Not measured on a real phone.

## Round 28 (2026-12-26): a close view of the speaker, lost twice and not kept

Six judges for each try, half with the pictures swapped. The code of round 27 stays.

| Try                                                                 | Against round 27     | Against Hades        | Gap  |
| ------------------------------------------------------------------- | -------------------- | -------------------- | ---- |
| 1: the speaker drawn 1.6 to 2 times larger, in front of the stone   | 1 of 3, 32.7 to 33.0 | 0 of 3, 30.7 to 42.7 | 12.0 |
| 2: the speaker at the same size, at the front edge beside the stone | 0 of 3, 28.0 to 34.0 | 0 of 3, 30.3 to 43.0 | 12.7 |

- Try 1 hit harder (impact 8, against 6 for round 27), but the judges saw a cut-out laid over the words, with
  larger pixels than the hero and the shrine.
- Try 2 kept the pixels and the stone whole. It pushed the speaker against the side of the screen, with a gap to
  the hero: "the confrontation is lost".
- What it teaches: the two people belong close together, on one ground and at one pixel size. The flaw that
  stays in round 27 is the stone that hides their legs.

## Round 29 (2026-12-26): the heroes of the Heroes screen in a land of their own

- The judges called the old backdrop "placeholder wallpaper": repeated spikes, as bright and as warm as the hero.
- The screen now shows the hero of the story scenes, at one pixel size, in the land of those scenes: hills,
  trees and ruins under a sky in the tones of the element, one round light behind the head, a shadow in the grass.
- Each hero lifts the weapon in a fist with a bent arm. Three stand a staff, a maul or a lance on the ground.
- The five old scenes are gone from `src/ui/herostage.ts`, which keeps only the small pictures.

| Try                               | Against the version before | Against Sea of Stars, party menu | Gap |
| --------------------------------- | -------------------------- | -------------------------------- | --- |
| Before this round                 |                            | 32.0 to 39.0                     | 7.0 |
| 1: weapon in the lowered hand     | 1 of 3, 31.7 to 32.7       | 0 of 3, 33.0 to 38.3             | 5.3 |
| 2: bent arm, weapon lifted        | 3 of 3, 33.7 to 29.7       | 0 of 3, 32.7 to 39.3             | 6.7 |
| 2 as it ships, after small repair | 1 of 1, 32.0 to 27.0       | 0 of 3, 33.7 to 38.3             | 4.7 |

- The small repair: the hint moved from the top edge to a place under the frame, and the soles got a dark shadow.
  Half of the judges had the pictures swapped. The gap moves by a point or two from one set of judges to the next.
- What they still name: the panel is heavy with small text and competes with the hero, and one judge finds
  the stance stiff and the hand small for the sword. The reference is the calmer menu but shows a small portrait.
- The land is painted in steps after the hero is there, and the other heroes while the page is read. Processor four
  times slower, both versions measured in turn, one or two runs each:

| Time                        | Before         | Now            |
| --------------------------- | -------------- | -------------- |
| Opening the screen          | 0.59 to 0.70 s | 0.70 to 0.80 s |
| Until the land is there too |                | 0.2 to 0.26 s  |
| The page of the next hero   | 0.30 to 0.53 s | 0.09 to 0.15 s |

- Turning pages faster than about one in half a second can still meet a hero whose land is not painted yet; it
  fades in. On a phone held sideways at 667 by 375 the frame of Rime runs past the lower edge, as it did
  before; the button stays in view. Not measured on a real phone.

## Round 30 (2026-12-26): the story on a phone, closer when upright; sideways tried and not kept

- Noted after round 27: upright there is unused sky over the Herald; sideways the stone cuts Ember at the hip and
  the top of the shrine leaves the screen.
- A phone has two or three real pixels for each one of the page, so a painted pixel can be 1.5 or 2.5 wide and
  stay sharp. Upright the scenes with the Herald go from 2 to 2.5 (2.33 on a density of 3), from 800 pixels of height
  on. The horns now reach the top of the picture and both people stand in full view, feet included.
- Stills at a density of 2, half of the pairs swapped. The reference is a wide picture beside an upright one.

| Version, against             | Votes  | Ours against it | Gap  |
| ---------------------------- | ------ | --------------- | ---- |
| Upright, round 29            | 3 of 3 | 33.0 to 31.3    |      |
| Upright, Hades               | 0 of 2 | 34.0 to 42.0    | 8.0  |
| Upright before, Hades        | 0 of 2 | 32.0 to 43.0    | 11.0 |
| Sideways from further, r. 29 | 2 of 3 | 32.3 to 30.3    |      |
| Sideways from further, Hades | 0 of 4 | 32.5 to 42.3    | 9.8  |
| Sideways before, Hades       | 0 of 4 | 32.8 to 42.0    | 9.3  |

- Sideways the painted pixel went from 2 to 1.5: the whole shrine, and Ember down to the knee. Two judges liked it
  better than before, one saw the speakers "shrink into a wide band of scenery". The gap to the reference did
  not get smaller, so it is not kept. Two judges for each version came first, then two more, all four counted.
- What they still name in both: the stone cuts the people off, and a hero with a large head beside the Herald
  looks like two games.
- Looked at upright at 360x800, 390x844, 412x915 and 430x932, and 360x700, which keeps the old size. Not tried on
  a real phone.

## Round 31 (2026-12-26): a scene of its own after a loss; the win screen tried six times and not kept

- After a loss the hero stood in the middle of a dark party over three boxes. Now they stand alone and large in the
  land of the story scenes, under the eclipse, eyes shut, the weapon dragging on the grass. The title and the
  words are in the dark sky beside them, and a low stone holds the numbers and the ways on.
- The win screen was tried in the same family, six versions, judged one after the other. None of them got a
  majority, so the released one stays as it was.

| Win, version                                   | Against released | Scores       | Against Sea of Stars | Gap |
| ---------------------------------------------- | ---------------- | ------------ | -------------------- | --- |
| Released, before this round                    |                  |              | 33.7 to 40.0         | 6.3 |
| 1. The hero alone, words on a dark fade        | 2 of 3           | 33.7 to 34.3 | 0 of 3, 34.3 to 39.3 | 5.0 |
| 2. The hero alone, words in a tall stone       | 0 of 3           | 33.0 to 35.7 | 0 of 3, 34.7 to 39.7 | 5.0 |
| 3. The hero alone, words in the sky, low stone | 0 of 6           | 31.3 to 36.0 | 0 of 3, 32.7 to 37.7 | 5.0 |
| 4. The whole party around the hero, one stone  | 2 of 6           | 33.3 to 34.8 | 1 of 3, 34.0 to 39.0 | 5.0 |
| 5. The same, stars apart, lower stone          | 3 of 6           | 33.7 to 34.3 | 0 of 4, 33.8 to 39.3 | 5.5 |
| 6. Bare fists and laughing, buttons beside it  | 0 of 6           | 31.0 to 34.5 | 0 of 4, 33.3 to 39.3 | 6.0 |

- Version 1 had two votes of three but the lower mean, and its layout was the crowded one, so it was not taken as a win.
- What the judges like in the released one is that the five hold hands: "a shared celebration". The new ones read
  as a lineup, however they held their arms. What they dislike in it is the murky world behind the party with its
  strips and flat trees, and the small text of the story.

| Loss, version                               | Against released | Scores       |
| ------------------------------------------- | ---------------- | ------------ |
| 1. Words on a dark fade at the right        | 3 of 3           | 37.0 to 26.0 |
| 2. Words in a tall stone                    | 3 of 3           | 36.0 to 25.3 |
| 3. Words in the sky, a low stone (released) | 6 of 6           | 36.2 to 25.5 |

- There is no still of a lost fight among the references, so the loss was judged only against the released screen.
- What the judges still name: the numbers and the buttons are tight in the stone, with small labels.
- The land is painted after the screen opens. At four times slower the screen is up at once and the land follows
  0.7 to 1.0 s later, with single steps of up to 0.25 s; the old screen had none of that. The opening of the
  story did not change beyond the spread of the measurement (1.48 to 1.68 s, before 1.41 to 1.62 s).
- Small ones: in Heroes the sword of Ember touched her name on upright phones, now the hero is measured up to the
  tip of the weapon. At 667x375 the portraits are smaller and stay clear of the weapons, and the frame of Rime ends
  inside the screen.
- Left as it is: the stone over the legs in the sideways story scene. The people and the stone together are taller
  than the screen, and showing them from further away lost in round 30.

## Round 32 (2026-12-26): a place behind the bosses on their title cards

- Behind the boss there were rings of flat color around the eclipse. Now there is the land of the story scenes: hills,
  pines, the shrine and the aqueduct in the light of the boss, long clouds, and grass at its feet. Sparks rise in
  front of it, and the eclipse lights its edges inside the disc too. The words and the pictures of the bosses are
  the same as before.

| Version                                      | Against released | Scores       | Against Enter the Gungeon | Gap |
| -------------------------------------------- | ---------------- | ------------ | ------------------------- | --- |
| Released, judged again today                 |                  |              | 0 of 6, 33.2 to 41.0      | 7.8 |
| 1. Heaps of cloud, the land before the disc  | 4 of 6           | 34.5 to 32.3 | 0 of 3, 35.3 to 41.3      | 6.0 |
| 2. Calm land in haze, long clouds            | 5 of 6           | 34.5 to 32.2 | 0 of 3, 33.7 to 41.0      | 7.3 |
| 3. The eclipse whole, firmer land (released) | 6 of 6           | 34.2 to 31.3 | 0 of 6, 33.7 to 41.0      | 7.3 |

- Three bosses were judged against the released card (Ember Drake, Dark Herald, Ice Dragon), and the drake against the
  reference.
- The step toward the reference is small. The first three judges gave version 3 a gap of 7.7 against 8.0, too close
  to tell, so three more were asked for each card. The rule was set before they answered: it ships only if the gap over
  all six is smaller. Half a point is still within the spread of single judges (5 to 11).
- Version 1 had the smallest gap, but from three judges only, and two of six liked the released card better: its land
  was busy and cut the eclipse off.
- What the judges still name: the boss is a still bust, cut by the edge of the screen, and drawn finer than the land.
  In the reference the figure lunges at the player. That needs new pictures of the bosses, not a new background.
- The land is painted ahead, one step at a time, like the other layers of the card. At four times slower the longest
  step is as long as before (0.17 to 0.18 s); all steps together take about 0.1 s more.
- On upright phones the picture now ends in the dark of the page without an edge.

## Round 33 (2026-12-26): the bosses rear up on their title cards

- Why: in round 32 the judges named the boss as a still bust, cut by the edge of the screen and drawn finer than
  the land behind it.
- What changed: the same pictures of the bosses are cut again (`tools/boss-closeups.py`), from further away and
  turned, so that the figure rears up or leans toward the player. They have 26 colors in place of 44, and away
  from the face patches in place of single pixels. The boss comes at the player as the name is written. After that
  the face breathes, and wings, cloth and flames swing after it, in whole pixels. The words are the same.
- The rule, set before any vote: eight fresh judges, one for each boss, each with one pair of stills at 1280x720,
  the new card and the card of release 40 at the same moment. Four pairs are swapped, chosen by chance. The new
  card stays if it has at least five of the eight votes, a better mean total, and a mean readability at least equal.
  Stills do not show the motion, so no vote speaks about it.

| Card       | Votes  | Total | Readability | Craft | Impact | Cohesion | Finish |
| ---------- | ------ | ----- | ----------- | ----- | ------ | -------- | ------ |
| New        | 2 of 8 | 35.9  | 7.75        | 6.88  | 7.25   | 7.38     | 6.62   |
| Release 40 | 6 of 8 | 39.6  | 8.50        | 7.75  | 8.50   | 7.75     | 7.12   |

| Boss         | Vote       | New | Release 40 |
| ------------ | ---------- | --- | ---------- |
| Dark Herald  | new        | 40  | 37         |
| Storm Wisp   | release 40 | 36  | 41         |
| Dusk Brute   | new        | 41  | 38         |
| Ember Drake  | release 40 | 31  | 38         |
| Pale Phantom | release 40 | 38  | 41         |
| Tide King    | release 40 | 32  | 40         |
| Hex Witch    | release 40 | 33  | 42         |
| Ice Dragon   | release 40 | 36  | 40         |

- Result: not kept. It misses all three parts of the rule: votes, total and readability. The card of release 40
  stays. The code is on the branch `look/ui-r33` (fcab0f4), which merges into the main of release 40 without a
  conflict; it is not merged here.
- What the judges blame in the new card: from further away the face, which carries the menace, is small, and the
  bodies turn to mush: four of the six who voted against it call them muddy, mushy, noisy or smeared. The wave of
  the Tide King runs into the last word, and the hand of the witch is cut at the edge.
- What they blame in the card of release 40: horns and crowns cut by the top edge, speckled cloth on the phantom,
  the last words of the brute on his shoulder armor, and a boss drawn finer than its background.
- The two bosses that won are the herald and the brute, whose cloak and armor stay readable from further away. One
  vote for each boss is too little to keep these two alone; that would need a round of its own.
- Looked at by eye before the votes: all eight cards at 1280x720, 844x390, 667x375 and 390x844. At 667x375 the
  wave of the Tide King lies under the last word, which stays readable. The motion was looked at for the herald only.
- Work of the main thread while the close shot is up, level 4, phone view, four times slower, in turn, three runs
  each: 6.6 to 7.5 ms a frame for release 40 and 6.9 to 7.2 new. Speed was not the problem.
- Still open: the comparison with the reference. Its stills are not in the repository and were not at hand. Not
  tried on a real phone.

## Round 34 (2026-12-27): the people of the story scenes act

- Why: two people stood still before each other while the words went by, and the judges of earlier rounds named
  stiff figures as what keeps the scene behind the reference.
- What changed: a hero holds out a hand, bows with the eyes shut, blinks and breathes. The Herald levels his brush,
  leans in and bows, and his cloak stirs. When he threatens, the hero he speaks to wakes their own element over the
  open hand. 60 lines of `src/game/campaign/script.ts` carry an `act`; the words are the same. The heroes face the
  one they speak to and have a smaller head in the story only. All of it is made in `src/ui/storyacting.ts` by
  moving whole pixels of the figures that were there.
- The rule, set before any vote: six fresh judges compare the new scene with the released one (a line of the
  Herald, of Ember and of Marin, each both ways), and it needs four votes. Twelve more compare the new and the
  released scene with a still of Hades, six each, and the gap of the new one must be smaller. Less than 0.5 smaller
  counts as no step toward the reference. One repair and one more vote at most.

| Vote                             | Against the released scene | Gap to Hades, new | Gap to Hades, released | Result   |
| -------------------------------- | -------------------------- | ----------------- | ---------------------- | -------- |
| First, with the weapon raised    | 3 of 6                     | 8.2               | 6.7                    | not kept |
| Second, with the element in hand | 6 of 6 (32.2 v 29.7)       | 7.67              | 7.83                   | kept     |

- What lost the first vote: the raised sword of Ember was huge, pale and flat, sat loose in her hand and took the
  eye from the faces. Marin, who only held out an open hand, won both of her pairs. So no weapon is drawn in the
  story any more, and the open hand carries the element.
- Result: kept, because it beats the released scene by all six votes. It is **not** a step toward the reference:
  the gap is smaller by 0.17, far under the 0.5 set before.
- What the judges still blame: a small hero with a big head beside a finely drawn Herald, and the box of words that
  cuts the legs.
- Gate A, the first aims: the five heroes and the Herald carry the story of the shrine. No rule, skill or name is
  touched. Canvas 2D without an engine.
- Gate B, frame time: the first build failed. It painted three pictures for each person and pose (held, a breath
  later, halfway in), and on the slowed phone view the median frame took about twice as long as in the released
  build. Now one picture is painted for each pose. The breath and the way into a pose move slices of that picture
  by a row, and the closed eyes are a small piece laid over it. Six lines of the first scene, both builds in turn,
  five runs each, on the graphics chip inside the processor:

| View                    | Build            | Median frame    | 95 of 100 under | Slowest frame | First letter    |
| ----------------------- | ---------------- | --------------- | --------------- | ------------- | --------------- |
| Phone, slowed six times | released         | 26.4 to 79.9 ms | 122 to 165 ms   | 786 to 975 ms | 1406 to 2322 ms |
| Phone, slowed six times | new, first build | 54.4 to 81.5 ms | 132 to 166 ms   | 811 to 940 ms | 1296 to 2148 ms |
| Phone, slowed six times | new              | 33.4 to 65.3 ms | 124 to 157 ms   | 799 to 987 ms | 1348 to 2063 ms |
| Desktop, not slowed     | released         | 8.3 ms          | 9.4 to 9.6 ms   | 108 to 608 ms | 237 to 343 ms   |
| Desktop, not slowed     | new              | 8.3 ms          | 9.4 to 10.0 ms  | 126 to 137 ms | 240 to 336 ms   |

The first build was measured in a batch of its own, where the released build had a median of 25.0 to 43.6 ms. The
slowest frame is the opening of the scene. On the phone view one run of the new build is 12 ms over the slowest
one of the released build; everything else lies within its range.

- The stills the judges saw are of the first build. The way of painting changed after the vote, the held poses did
  not. Stills do not show the motion, so no vote speaks about it.

## A walk through every screen (2026-12-27)

- No vote, only faults. Title, menu, levels, Heroes, Shapes, Options, a fight, pause, tutorial card, boss card,
  story, win and loss at 1280x720, 844x390, 667x375 and 390x844. At each one a script looked for words that are cut
  or lie on each other, things off the screen and buttons that cannot be pressed, and the stills were looked at.
- Mended: on a phone on its side the levels 7 and 8 lay half under the button, now all eight stand in two rows.
  In Shapes the list showed again below the button, and on a desktop the last two shapes were cut; now the edge
  under the button is plain, and at 1280x720 all eight shapes stand without scrolling.
- Left as it is: on phones Shapes scrolls, with its button always in sight. Escape on a screen opened from the
  pause menu goes back to the fight, not to the pause menu.
- Keys and touch through the menu, its screens, a level, pause, win and loss: no fault at 1280x720, 844x390 and
  390x844, and at 667x375 after the mending.

## Round 35 (2026-12-27): a window into every level on the Journey screen

- The level select was eight dark boxes with small text, and the screen before every fight. Now it fills the
  screen, and every level is a window: its place in a light of its own, the eclipse, and the boss who waits there.
  A boss that is not beaten yet is only a dark shape with lit edges, a beaten one stands in full color, a closed
  level lies in the dark. The level that is next has a bright frame. Names are twice as large as before.
- Everything is painted in code from the land of the story scenes and the bosses of the field
  (`src/ui/journey.ts`). The words, the order, the keys and what is locked did not change.
- The rule was written before the vote: at least 4 of 6 against the released screen, and a smaller gap to the party
  menu of Sea of Stars than the released screen has. Eighteen fresh judges, half of the pairs swapped, 1280x720,
  levels 1 to 3 won, 4 next, 5 to 8 locked.

| Vote                              | New               | Released           | Result           |
| --------------------------------- | ----------------- | ------------------ | ---------------- |
| New against released, mean of 50  | 36.3              | 20.7               | 6 of 6, kept     |
| Gap to the reference, mean of six | 4.0 (33.7 v 37.7) | 13.8 (25.7 v 39.5) | a step toward it |

- The new screen has more impact than the reference (6.5 v 4.3) and less finish (7.0 v 9.0). No judge put it over
  the reference yet.
- What the judges still blame, nearly all of them: the hints, "Locked" and the rules for the stars are small and
  thin. Then: eight windows with one composition, and a dark row of closed levels.
- Gate A, the first aims: the eight levels and their bosses are the journey of the five heroes. No rule and no
  unlock is touched. Canvas 2D without an engine.
- Gate B, the frame time, first failed: the first opening stood still for 509 ms on the phone view slowed six
  times (released: 129 to 151 ms). It was made cheaper in steps, nothing was dropped:
  - the land and the windows are painted in turns of 16 ms, one per frame, after the screen has been shown;
  - the title screen behind the full panel is no longer drawn, and work for free moments waits for the windows;
  - `color-mix()` in the card gradients stalled the built in graphics for 150 ms: plain colors, mixed in code;
  - the gradient clipped to the letters of the title did the same: the big titles of Journey and Heroes are now
    painted from the letters of the game's own type (`src/ui/littitle.ts`).
- Measured in turn with the released build, on the built in graphics, five runs each. All windows of the first visit
  are there after 0.3 s on the desktop and after 2.2 to 2.7 s on the slowed phone, later visits show them at once.

| Opening the Journey, then four seconds in it | New           | Released      |
| -------------------------------------------- | ------------- | ------------- |
| Phone view x6, first: shown after            | 286 to 362 ms | 290 to 432 ms |
| Phone view x6, first: median frame           | 13.0 ms       | 56.4 ms       |
| Phone view x6, first: slowest frame          | 66 to 115 ms  | 141 to 170 ms |
| Phone view x6, again: median frame           | 10.5 ms       | 55.6 ms       |
| Phone view x6, again: slowest frame          | 67 to 136 ms  | 102 to 154 ms |
| Desktop, first: shown after                  | 22 to 31 ms   | 33 to 40 ms   |
| Desktop, first: median frame                 | 8.3 ms        | 8.3 ms        |
| Desktop, first: slowest frame                | 41 to 50 ms   | 47 to 56 ms   |

- After the vote the picture changed in three small ways only: the colors of the cards by at most 2 of 255, the edges
  of the title, which are sharp now, and on upright phones the level that is next shows its hint.
- Checked at 1280x720, 844x390, 667x375 and 390x844: every button in view, 39 of 39 steps with keys and touch at each
  size, 661 quick tests.

## Round 36 (2026-12-27): the small words of the Journey screen

- Nearly every judge of round 35 blamed the small thin words: the hint in each card, "Locked" and the rules for the
  stars. No card has small words now. The hint of the next level stands large at the foot of the screen, and changes
  to the level under the pointer or the focus. "Locked" is a painted padlock where the stars are, and the foot says
  the word when a closed level is pointed at. The rules stand large on the other side of the button, with the same
  gold stars as in the windows. The windows are a little taller. On phones the small type is bold.
- The rule was written before the vote: at least 4 of 6 against the screen of round 35, a higher mean, and a mean for
  readability that is higher by 0.5 or more. One batch of six fresh judges, half of the pairs swapped, 1280x720.

| Vote                     | New  | Round 35 | Result        |
| ------------------------ | ---- | -------- | ------------- |
| Better                   | 6    | 0        | kept          |
| Mean of 50               | 34.8 | 34.2     | a small step  |
| Readability, mean of ten | 7.3  | 6.7      | higher by 0.7 |

- All six named the same flaw in the new screen: the foot is three separate pieces, the hint on the left, the button
  and the rules in two lines on the right, and only the number ties the hint to its card. Cohesion went from 7.0 to
  6.8. That is the next thing to repair here; it was not touched after the vote.
- No vote against the reference this time, to save the budget: the gap of 4.0 is that of round 35.
- Gate A, the first aims: the hint says how to fight the next boss before the fight, on phones on their side too, where
  it was missing until now. No rule, no unlock and no hint changed its words.
- Gate B, measured in turn with the released build on the built in graphics, five runs each:

| Opening the Journey, then four seconds in it | New          | Released     |
| -------------------------------------------- | ------------ | ------------ |
| Phone view x6, first: median frame           | 17.4 ms      | 55.3 ms      |
| Phone view x6, first: slowest frame          | 62 to 119 ms | 91 to 195 ms |
| Phone view x6, again: slowest frame          | 51 to 129 ms | 70 to 194 ms |
| Desktop, first: median frame                 | 8.3 ms       | 8.3 ms       |
| Desktop, first: slowest frame                | 47 to 54 ms  | 48 to 56 ms  |

- Checked at seven sizes from 360x700 to 1720x968: every button in view. 39 of 39 steps with keys and touch at
  1280x720, 844x390, 667x375 and 390x844, 663 quick tests.

## Round 37 (2026-12-27): one foot for the Journey screen

- All six judges of round 36 called the foot three loose pieces. Now the hint and the rules for the stars stand on one
  line in one bar, as wide as the windows and framed like them. The bar takes the light of the level it speaks of, so
  its frame and the number at its head have the color of the frame around the chosen window. The button stands under
  it, and in the bar on a phone on its side. The words are the same.
- The rule was written before the vote: at least 4 of 6 against release 42, a higher mean, cohesion not lower, and
  the frame time gate. One batch of six fresh judges, half of the pairs swapped, 1280x720.

| Vote                  | New  | Release 42 | Result        |
| --------------------- | ---- | ---------- | ------------- |
| Better                | 6    | 0          | kept          |
| Mean of 50            | 35.3 | 31.5       | higher by 3.8 |
| Cohesion, mean of ten | 7.2  | 6.2        | higher by 1.0 |

- What the judges still blame: the small flat Main menu button under the bar looks like it comes from another kit
  (five of six), and the bar is a little heavy beside the chosen window (three).
- After the vote the windows on a phone on its side became 8 px lower, to keep clear of the sound button.
- Gate A, the first aims: only the frame around the same words changed. No rule, no key and no unlock.
- Gate B, opening the Journey on the phone view slowed six times, six runs each, in both orders, in turn with
  release 42 on the built in graphics, with other programs open on the laptop: shown after 232 to 301 ms (release 42:
  199 to 373), median frame 36 to 40 ms (36 to 44), slowest frame 56 to 70 ms (56 to 86).
- Checked at seven sizes from 360x700 to 1720x968: every button in view. 39 of 39 steps with keys and touch at
  1280x720, 844x390, 667x375 and 390x844, 682 quick tests.

## Round 38 (2026-12-27): the Main menu button of the Journey screen

- Five of six judges of round 37 said the small flat button came from another kit. On this screen it now has the type
  of the level names and a dark plate with a gold frame like the windows. The word, the place and the size for a
  finger are the same, and no other screen changed.
- The rule was written before the vote: at least 4 of 6 against release 43, a higher mean, cohesion not lower. One
  batch of six fresh judges, half of the pairs swapped, 1280x720.

| Vote                  | New  | Release 43 | Result        |
| --------------------- | ---- | ---------- | ------------- |
| Better                | 6    | 0          | kept          |
| Mean of 50            | 36.5 | 33.8       | higher by 2.7 |
| Cohesion, mean of ten | 7.8  | 6.3        | higher by 1.5 |

- What the judges still blame: the bar and the button are a stack of thin strips (three), and the closed levels and
  the next boss are dark (three).
- Gate A: nothing but the look of one button. Gate B: no filter and no layer was added, so the frame time was not
  measured again. 39 of 39 steps with keys and touch at the four sizes, 685 quick tests.

## Round 39 (2026-12-27): the pause screen

- Win, loss, Heroes, pause, Options, Shapes, the fight and the title were looked at side by side on desktop and on a
  phone on its side. Pause, Options and Shapes were still the small boxes of the first weeks. The pause is seen in
  every fight, so it went first.
- The rule was written before the vote: at least 4 of 6 against release 44, a higher mean, readability not lower,
  and opening the pause on the phone view slowed six times at most 10 percent over release 44 (median and p95).
  1280x720, level 4 in its first wave, half of the pairs swapped.
- **First version, lost.** The window of the level, five plates and a bar stood free over the dimmed fight. All six
  judges preferred it, but readability fell: the edges did not line up and the fight showed between the parts.
- **Second version, kept.** The same limits and six other judges. One framed window holds the painted title, the
  window of the level with its name, its wave and its hint, and the ways on in bold type at the same height. Resume is
  the one light plate. Upright, the ways stand under the level. The labels, their order and the keys are the same.

| Vote                     | First version | Release 44 | Second version | Release 44 |
| ------------------------ | ------------- | ---------- | -------------- | ---------- |
| Better                   | 6             | 0          | 6              | 0          |
| Mean of 50               | 31.7          | 27.0       | 34.7           | 27.3       |
| Readability, mean of ten | 7.2           | 8.0        | 7.8            | 7.8        |
| Impact, mean of ten      | 6.7           | 3.2        | 7.0            | 3.7        |
| Result                   | lost          |            | kept           |            |

- What the judges still blame: the window is large and hides much of the fight (six), and the plain plates look
  poorer than the picture beside them (four).
- Gate A: the pause says where the party stands and what helps there, in the words of the Journey screen. No rule of
  the game changed.
- Gate B: at first the picture of the level came late on a slow phone, because the fight that stood still behind the
  pause was drawn again in every frame. It is not drawn while the window is painted. Phone view slowed six times, six
  runs each in both orders: median frame 22.0 ms (release 44: 22.6), p95 31.8 (31.8), slowest frame 43 (74), shown
  after 132 ms (143). The picture is there after 0.9 s at that speed, and at once from the second time on. Desktop view, not
  slowed, four runs each: median 8.3 ms (8.3), p95 9.1 (8.9).
- 685 quick tests, 39 of 39 steps with keys and touch at the four sizes, and the names of all eight bosses fit at
  360 pixels. Not tried on a real phone.

## Round 40 (2026-12-27): the Shapes screen

- After the pause, Shapes was the weakest screen that teaches something: drawing is the attack, and on a phone on its
  side only two of the eight shapes were in view.
- The rule was written before the vote: at least 4 of 6 against release 44, a higher mean, readability not lower,
  and opening the screen on the phone view slowed six times at most 10 percent over release 44 (median and p95).
  1280x720, half of the pairs swapped, two versions at most.
- The screen now has the frames of the Journey. Eight windows show the stroke on the left and what it becomes on the
  right, painted by the painter of the fight in the element of the hero who is active. The bar under them tells what
  the chosen shape does and what it costs. Pointing, tapping or the Tab key chooses one. All eight are in view at every
  size, without scrolling.
- A test draws each stroke of the screen for the game: it takes every one for the shape the screen names.

| Vote                     | New  | Release 44 | Result        |
| ------------------------ | ---- | ---------- | ------------- |
| Better                   | 6    | 0          | kept          |
| Mean of 50               | 35.3 | 25.5       | higher by 9.8 |
| Readability, mean of ten | 8.0  | 5.8        | higher by 2.2 |
| Impact, mean of ten      | 6.3  | 3.5        | higher by 2.8 |

- What the judges still blame: the arrows and the dots of the strokes are as loud as what they become (five), the
  windows stand on a flat, empty ground (four), and the boomerang and the mirror are hard to read (two).
- Gate A: the first aim of the game, drawing is the attack, is shown and no longer only described. The words are the
  same, no rule changed.
- Gate B: the screen covers everything, so the title behind it is not drawn. Phone view slowed six times, six runs
  each in both orders: median frame 8.9 ms (release 44: 54.8), p95 18.1 (73.1), slowest frame 52 (86), shown after
  210 ms (234), all pictures there after 0.7 s and at once from the second time on.
- 701 quick tests, 39 of 39 steps with keys and touch at the four sizes, all seven sizes without words cut off. Not
  tried on a real phone.

### Repair of round 40: the Journey after the Shapes screen

- Round 40 left a fault: a panel dropped the names of the screens before it one by one, and `shapes` was missing from
  that list. After a visit to Shapes the Journey showed its windows twice as close, with the heads of the bosses cut
  off, until the page was loaded again. The checks of the round opened every screen from a fresh start or in one order,
  so they did not see it.
- A panel now starts without any of those names, so no later screen can leave its style behind. Checked by opening the
  Journey, Shapes, Heroes and Options after each other.

## Round 41 (2026-12-28): Options, and the question before leaving a fight

- Both open from the new pause and still had the old blue box with small type.
- The rule was written before anything was built: two votes, one for each screen, each at least 4 of 6 against release
  46 with a higher mean and readability not lower; 1280x720, half of the pairs swapped, two versions at most. No
  setting, button or Tab stop may be lost, and what a finger touches is at least 44 pixels high. Opening them on the
  phone view slowed six times at most 10 percent over release 46 (median and p95).
- Options is now the window of the pause with two cards in the light of the level: the volumes as gauges of ten cells
  with their number, and the keys as caps of a keyboard. The plates for full screen and the way back are as wide as the
  cards over them.
- The question before leaving shows the window of the level that is left, with its wave and "This level starts over.",
  and the two ways under it at one size.

| Vote                     | Options, new | Release 46 | Leaving, new | Release 46 |
| ------------------------ | ------------ | ---------- | ------------ | ---------- |
| Better                   | 6            | 0          | 6            | 0          |
| Mean of 50               | 33.8         | 24.7       | 34.3         | 26.3       |
| Readability, mean of ten | 8.0          | 6.0        | 7.8          | 7.5        |
| Impact, mean of ten      | 6.0          | 4.0        | 7.0          | 3.3        |

- What the judges still blame: the windows are large and hide the fight (all twelve), and the orange frames of level 4
  are too loud (all six on Options).
- Found and repaired while the vote ran, without a change to the pictures that were judged: at 667x375 the widest line
  of keys ran over the edge of its card, and Options opened from the title took the light of the last level played.
- New check for every round, because round 40 let a style stay behind: all menu and pause screens are opened after each
  other in one page (34 openings, title and pause, desktop and phone) and compared with the same screen from a fresh
  page, part by part. No difference.
- Gate A: the same settings and words, one heading more ("Sound"). No rule changed.
- Gate B: opened from the pause of level 4 on the phone view slowed six times, six runs each in both orders. Options:
  median frame 17.4 ms (release 46: 17.6), p95 43.2 (42.2), shown after 103 ms (113). The question before leaving:
  median 15.7 (15.8), p95 35.4 (37.0), shown after 56 ms (41), so 15 ms later. Desktop view, not slowed, three runs
  each: median 8.3 and p95 8.8 for both screens and both builds.
- 710 quick tests, 39 of 39 steps with keys and touch at the four sizes, the gauges pulled by mouse, finger and arrow
  keys, all seven sizes without words cut off. Not tried on a real phone.

## Round 42 (2026-12-28): quieter strokes on the Shapes screen

- In round 40 five of six judges said the strokes are as loud as what they become. On a phone on its side the white
  start of the star was cut at the top.
- The rule was written before anything was built: at least 4 of 6 against release 46, a higher mean, readability not
  lower, 1280x720, half of the pairs swapped, two versions at most; the game still takes every shown stroke for its
  shape; opening the screen on the phone view slowed six times at most 10 percent over release 46 (median and p95).
- First version: thin dashed strokes, dimmer than before, and a disc of light behind what they become. It lost. The
  judges said the strokes, which the screen is there to teach, sink into the card, and the discs steal the eye.
- Second version: the strokes are whole again and as clear as before, but pale violet, while what they become keeps the
  color of the hero. No discs. The boomerang and the mirror are two pixels wider, and the boomerang points the way its
  V is drawn.

| Vote                     | First version | Release 46 | Second version | Release 46 |
| ------------------------ | ------------- | ---------- | -------------- | ---------- |
| Better                   | 1             | 5          | 6              | 0          |
| Mean of 50               | 30.0          | 32.7       | 31.0           | 29.2       |
| Readability, mean of ten | 6.3           | 7.5        | 7.5            | 7.0        |
| Impact, mean of ten      | 4.8           | 5.2        | 4.2            | 4.2        |

- Kept, but by less than the rounds before: one judge gave both the same points, and impact did not move. All six name
  the old boomerang, which looked like a 7, or the shared color of strokes and things as the flaw of release 46.
- What they still blame: eight equal boxes without one that leads (five), and the boomerang and the mirror are bare
  lines beside the solid cube and sword (one).
- The star is two rows smaller, so its start is whole at 844x390. The test now holds every stroke to that height.
- Gate A: words, order and shapes are the same. The names of the graphics techniques were never on this screen.
- Only the color of fire was judged. Opened from the pause the screen takes the color of the hero in play, so all five
  were looked at on one sheet: strokes and things stay apart, least with lightning, which is violet too.
- Gate B: first opening on the phone view slowed six times. Six runs each gave a p95 of 19.4 ms against 17.7, close to
  the limit, so six more were taken and all twelve count: median frame 8.8 ms (release 46: 8.8), p95 15.4 (18.5), all
  windows painted after 738 ms (786). Opened again: median 8.6 (8.6), p95 11.9 (12.1). Desktop view, not slowed, three
  runs each: median 8.3 (8.3), p95 9.0 (8.9).
- 710 quick tests, 39 of 39 steps with keys and touch at the four sizes, 34 openings in one page without a difference
  on desktop and phone, all seven sizes without words cut off. Not tried on a real phone.

## Round 43 (2026-12-28): the ink and the shrine in a fight

- The weakest part of the fight screen was the pair of bars at the top left. The ink is what every drawing costs and
  the shrine is what loses the level, and both were hairlines without a number, while the field and the Shapes screen
  speak of "36 ink". On a phone on its side the first portrait touched the sign of the shrine.
- The rule was written before anything was built: two votes at the same frozen moment of the boss of level 4 (ink 104
  of 240, shrine 126 of 200), six new judges each, half of the pairs swapped, two versions at most. Desktop 1280x720
  decides with 4 of 6, a higher mean and readability not lower; the phone at 844x390 must not lose. Frame times of a
  running fight at most 10 percent over the build before (385a376).
- Both bars now stand on one plate of the same make as the bench of the party: the picture, ten cells, the number. A
  shrine under 30 percent turns red, bar and number. Ink under 15 percent, less than one cube, turns only its number
  red and stays blue, so that nobody takes it for health.

| Vote                     | Desktop, new | Before | Phone, new | Before |
| ------------------------ | ------------ | ------ | ---------- | ------ |
| Better                   | 6            | 0      | 6          | 0      |
| Mean of 50               | 32.7         | 29.3   | 30.3       | 27.8   |
| Readability, mean of ten | 6.8          | 5.8    | 7.0        | 6.0    |
| Impact, mean of ten      | 5.0          | 4.8    | 4.0        | 4.0    |

- All twelve name the bars without frame and number as the flaw of the build before.
- What they still blame belongs to the field: the sign with the name of the attack lies over the eclipse and is louder
  than the small shot itself (all six on desktop), and a small hero before a boss that stands still (all six on the
  phone).
- Repaired before the vote: at 667x375 the gem of the enemy bar lay on the numbers, so the cells are narrower there,
  and the portraits on a phone begin 6 pixels lower. No button changed its size.
- Gate A: nothing new to learn, no rule changed. The cost of a shape can now be compared with what is left.
- Gate B: six seconds of a running fight on the phone view slowed six times, while the ink refills over and over. The
  version that was judged was too slow: mean frame 44.7 ms against 37.0. The number and the bar changed in nearly every
  frame. Now the number of the ink waits until the bar moves by a pixel, and the plate is a layer of its own; the
  picture is the same, pixel by pixel. Ten runs each, in both orders: median 33.4 ms (before: 33.3), mean 40.2 (39.0),
  p95 75.0 (75.0), slowest 133 (129). Desktop view, not slowed, with the slower version, three runs each: median 8.3
  (8.3), p95 8.5 (8.5).
- 712 quick tests, 39 of 39 steps with keys and touch at the four sizes, 34 openings in one page without a difference on
  desktop and phone, all seven sizes looked at. Not tried on a real phone.

## Round 44 (2026-12-28): the frame of the Heroes screen, two versions, both not taken

- Why: the frame with a stone on every corner, the slabs inside it and the brown button are older than the windows of
  Journey, Shapes, pause and Options.
- The rule was written before anything was built: Ember at 1280x720 against 385a376, six new judges, half of the pairs
  swapped, 4 of 6, a higher mean, readability not lower, two versions at most.
- First version: a flat window with thin lines in the color of the hero, and the dark button with a gold line. 0 of 6,
  30.8 against 34.0. All six: a web page laid over a painted scene. What carries Options, a window over a dimmed fight,
  does not carry a panel that stands in the painting itself.
- Second version: a painted frame, slimmer and with smaller stones, one painted wall with grooves instead of four
  slabs, and the gold button of the pause. 3 of 6, 33.5 against 33.5. All six chose the second picture they saw, so
  this vote says only that the two are about as good. 4 of 6 were asked for, so the screen stays as it is.
- To remember for the next try: nobody praised or blamed the button. In both builds the judges blame the same three
  things: the panel is louder than the hero, the text is small, and the hero stands stiff on an empty field.
- Seen in the screen as it is: the frames of Rime and Volt reach 4 pixels under the sound button at 1280x720, and those
  of Rime, Terra and Volt touch it at 667x375. It covers no words.

## Round 45 (2026-12-28): the screens after a win and after a loss, two versions, both not taken

- Why: the purple slabs of the buttons are older than the windows of the last rounds, and the small text after a win is
  hard to read.
- The rule was written before anything was built: each screen has its own vote, level 4 at 1280x720 against 385a376,
  six new judges, half of the pairs swapped, 4 of 6, a higher mean, readability not lower, two versions at most.
- First version: plum slabs with a brass edge, the closing words large on the ground above the boxes, the names of the
  numbers at the size of the other text. Win 0 of 6, 32.0 against 34.8, readability 7.0 against 8.0: the words float
  loose and make one strip more. Loss 3 of 6, 33.0 against 32.8: the names can be read, but they run into each other.
- Second version: after a win one stone in the ground holds everything, as after a loss; the numbers stand two by two on
  both screens. Win 0 of 6, 33.2 against 34.8, readability 6.7 against 8.2: too much in one tray. Loss 1 of 6, 33.0
  against 34.0, readability 7.2 against 7.7: four pairs of uneven width read as a list. Both screens stay as they are.
- To remember for the next try: three calm boxes and one row of four numbers are what makes these screens easy to
  read, so keep both. What the judges blame in the screens as they are is smaller than what was rebuilt here: the
  closing words after a win and the names of the numbers after a loss are too small, and the boxes after a win look
  like a web page. No judge named the purple of the buttons, and it was never judged without the other changes.
- The judges were told "a menu screen outside of battle" for both pictures, not "the screen after a fight". It was the
  same for both sides.
- The party with its hands joined, the stars and the hero after a loss were not touched.

## Round 46 (2026-12-28): the words of the main menu can be read over the painting

- Looked at beside Options, Shapes, Journey and pause at 1280x720, 844x390, 667x375 and 390x844: the painting, the name,
  the stroke of paint behind the chosen line, the sound button and the credit fit the new screens, so none of them was
  touched.
- The one thing: on a wide screen the lines of the menu were the thin cut of the game type with a soft glow, over the
  busiest part of the picture, and the line about the chosen entry had half their size. They have the strong cut with a
  hard dark edge now, as in Options and on phones, and the line about the chosen entry is as large as they are, in gold.
  Words, order, places and the stroke are the same. Phones only get the hard edge and the gold.
- Vote: 1280x720 against 385a376, rule written before it was built. 6 of 6, 33.0 against 30.2, readability 8.0 against
  6.7. Three judges saw the new one first, three second.
- All six blame the same thing in the new one: the gold line "Level 8, Frozen Peak" stands under Options as if it were a
  seventh entry, far from Continue. It was taken as it was judged. The place of that line is the next thing to try here.
- Found on the way: in low laptop windows (1280x600, 1180x570) that line ran into the words at the foot, by 2 and 14
  pixels before this round. The lines stand closer there now, which leaves 27 and 13 pixels. This part was built after
  the vote; it changes nothing at 1280x720.
- Every line about an entry was measured at eight sizes: inside the window, clear of the foot. The credit "Sound effects
  and voices generated with elevenlabs.io" is in view at all of them.
- Frame times in turn with 385a376, while the choice moves. Phone view six times slower: median 145 to 156 ms against
  149 to 170, 95th 193 to 196 against 196 to 201, slowest 210 to 271 against 211 to 226. Desktop: median 8.3 against
  8.3 to 8.4, 95th 13.5 against 13.3, slowest 69 to 71 against 67. The one slowest frame of 271 ms is over the range of
  the base; the other two runs are within it.
- Keyboard and touch walks at four sizes, 45 screens clean, 34 screens opened in turn the same as on a fresh page. In
  the full run two picture tests ran out of their five seconds on the busy machine; alone they pass. Not tried on a real
  phone.
