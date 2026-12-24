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
