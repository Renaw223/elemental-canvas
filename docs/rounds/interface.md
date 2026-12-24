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
