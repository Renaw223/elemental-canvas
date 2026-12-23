# Judging changes

Every change meant to make the game look, sound or feel better is judged blind before it ships.
Whoever made a change never decides alone that it is better.

## Shots

`tools/shotset.mjs` plays the game in a headless browser and saves the same moments every time.

```
node tools/shotset.mjs --list
node tools/shotset.mjs --url http://localhost:5174 --out <dir>/after
node tools/shotset.mjs --url http://localhost:5174 --out <dir>/after --view phone --only battle,boss
node tools/shotset.mjs --url http://localhost:5174 --out <dir>/after --only boss --frames 6
```

`--view phone` (844x390, touch) and `--view portrait` (390x844) show phones; `--frames 6` saves a
contact sheet of six frames to show motion. New shots for an area go at the end of `SHOTS` in
the tool, each starting from a fresh page so `--only` keeps working.

To get the build before a change, run the shot set against a second copy of the game made from
the previous commit (`git worktree add <tmp> HEAD~1`, `npm ci`, `npx vite --port <p>`), or keep
the shots from the previous round.

## Two blind tests

1. **Progress** (the gate to ship): the new build against the build before it, same shots.
2. **Bar** (how far there is to go): our shot against a still from a comparable released game,
   the same kind of moment (a boss fight against a boss fight, a menu against a menu). Stills
   come from official trailers or store pages: `node tools/shotset.mjs --page <url> --at 12,40`.

## Making a pair blind

- Copy the two images into a new folder as `A.png` and `B.png`, the order chosen by a coin flip.
  Keep the key in a file outside that folder.
- Scale both to 1280x720 (letterbox, never stretch) so size gives nothing away.
- Each judge is fresh: it has never seen this project or its code. It gets only the two image
  paths, the kind of moment and the rubric below. Never say which image is ours, that one of them
  is ours, or what changed.
- Three judges per pair, each asked to be a harsh art director at a top studio. The majority
  decides.

## Rubric

Score each image from 1 to 10 on:

- **Readability**: at a glance, what is happening and what matters?
- **Craft**: drawing, animation and effects; one pixel scale and one palette.
- **Impact**: does the moment hit, through weight, contrast and timing?
- **Cohesion**: does everything look like one world made by one hand?
- **Finish**: no glitches, nothing that looks unfinished, clean type and layout.

Then answer: which image is better overall, A or B, and what is the one flaw that hurts the
weaker image most?

## Rules

- Ship only after winning the progress test (at least two of three judges) and passing
  `npm run check`. Check desktop and phone shots for anything the change broke.
- References set the bar; they are never copied. No asset, character, layout, palette or look is
  taken from another game. Reference stills stay outside the repository and are never published.
- Log every round in `docs/rounds/<area>.md`: the date, the change, the progress vote and the
  bar scores.
