# Next steps for the look

Written on 2026-12-26 from all rounds in `docs/rounds/battle.md` and `docs/rounds/interface.md`, up to interface round 33
(branch `claude/cloud-boss-cards`) and battle round 35 (branch `claude/cloud-battle`).

## What holds the look back most

**The figures do not act.** A blow is told by its effects and not by the bodies. The hero stands almost upright, the
foe hardly gives way, and between them lies a large shape that touches neither. The logs say it in many ways:

- Bar test 8: the arc "begins at the tip of a still blade, held by a hero who hardly moves" (6 of 12 judges).
- Round 24: the struck foe shows little reaction of its own, and the slash lies on the scene like a sticker.
- Round 25: two opposite surfaces for the fire got the same complaint, so the surface is not the cause.
- Round 35: with the numbers repaired, three of the seven judges who chose the new build name the idle or
  upright hero as its worst flaw. Impact was the one score that did not move (6.62 in both builds).

The second cause is **detail of different kinds side by side**. Part of it is solved: land, marks, shots, lightning,
numbers and glows now have the pixel size of the sprites. What is left is in the pictures. The bosses on their
cards are paintings made smaller, beside a simple land, and a hero with a large head stands beside a tall Herald.

How far away the references are, from the last test of each scene, in points of 50:

| Scene                | Behind by   | Measured in                             |
| -------------------- | ----------- | --------------------------------------- |
| Boss fight           | 10.3        | Battle round 34, one still, six judges  |
| Story                | 7.7         | Interface round 27                      |
| Boss card            | 7.3         | Interface round 32                      |
| Win                  | 6.3         | Interface round 31, the released screen |
| Fight, night and day | 5.9 and 5.0 | Battle round 26, before the new land    |
| Heroes               | 4.7         | Interface round 29                      |

These come from different judges and stills. The same picture moves by 2 points and more from group to group, so the
order is a guide and not a measurement.

## Before anything else

On the laptop, where the stills are: judge the boss fight of round 35 against its still, in one batch with
the live build. Judge the day and night fights again too, since their last numbers are from before the new land.

## The next three, in order

The work is a rough guess in working days for one person. The frame time is a guess from similar parts, on a phone slowed four
times, and has to be measured in turn with the live build.

### 1. A blow that goes through the bodies

- What: more poses for one hero first (Ember): wind up, cut, follow through, recover, with the feet staying where
  they are. For the foe: thrown back, bent away from the blow, and back up, as poses and not as a moved picture.
  The fire gets shorter and starts at the blade.
- Why it can work now: the leap of round 26 was the only try at this. It was blamed for its shadows, for the corner it
  took the fight to and for the flat land behind it. This one stays in place, and the land is new.
- Frame time: about 0. Each pose is a picture painted once and kept.
- Work: 2 to 3 days for Ember and two foes, then about half a day for each other hero. Drawing only, no rule changes.
- Judge: `swing` as nine frames, and `day-hit`, `night-hit` and `boss-hit`. Impact has to rise, not only the total.
- Done for Ember and for every foe in round 42 (`src/gfx/blowpose.ts`), and for the other four heroes in round 43
  (`src/gfx/blowkeys.ts`).

### 2. A blow that lights what it touches

- What: the light of a blow falls on the edges of the hero, the foe and the ground, in the hard steps of
  `src/gfx/roundlight.ts`. At night it is stronger. One clear point of contact on a boss.
- Why: the only vote against round 35 was the night, because the fire lights the world too little. Judges have also
  named the missing point of contact on a boss since round 22.
- Frame time: at most 0.3 ms. One more copy for each light, and one lit picture for each pose, painted once.
  Painting it in every frame is what stopped version 3 of round 32.
- Work: about 1 day. Best after step 1, because the lit edges depend on the poses.

### 3. Boss portraits drawn as pixel art from the start

- What: new close portraits for the title cards, as near as those of release 40, with fewer and larger patches of
  color and with room for horns and crowns. Two first, for example Ember Drake and Storm Wisp.
- Why: rounds 25, 32 and 33 all end at the source picture. Round 33 cut the same pictures smaller and lost 2 to 6:
  the face got small and the bodies turned to mush. No other cut of these pictures will repair that.
- Frame time: 0. The card shows the same number of layers.
- Work: 1 to 2 days for each portrait, drawn by hand. The owner has to decide who draws them.

## Small repair on the way

At 667x375 the skill buttons cover the damage number of a foe at the right edge. The logs have noted it since round 21.
`place` in `src/gfx/numbers.ts` could keep clear of the part of the field that the buttons cover. About half a day, no cost in a frame.

## What to leave alone

- **The land behind the fight.** Five rounds went into it, and the owner chose it. More detail there costs readability.
- **The scaling of the canvas.** Round 33 of the battle: even pixels won 1 of 12 votes.
- **The surface of the fire.** Torn or hard, it got the same complaint (round 25).
- **The place of the graphics terms.** Four other places lost (interface round 12), and the terms have to stay in play.
- **The win screen.** Six versions did not beat the released one. The hands held in a chain are what people like.
- **A closer or farther camera in the story scenes.** Lost in interface rounds 28 and 30, apart from the upright phone.
- **The cut of the boss cards.** Keep the close face until there are new pictures.
- **The darkness of the boss arena.** Three versions brought it no closer to the reference (round 27).

## How to judge

- Both pictures have to show the same moment. Round 35 did it with seeded chance and a clock that only moves when
  told. The shot set does not do this yet: in it a bolt falls differently in each run. It is worth adding.
- Do not tell judges where to look. In round 35 they were asked to look closely at effects and lettering, which
  may have made its lead larger.
- One judge for each moment gives a fair total but says little about a single moment. Three or more are needed for that.
