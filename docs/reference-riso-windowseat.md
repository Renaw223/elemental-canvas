# Reference: riso-windowseat

Notes from reading <https://github.com/sevenevesai/riso-windowseat> (MIT). It is a set of
procedural animated films and prints made of one HTML file each: Canvas 2D and Web Audio only, no
libraries, plus craft docs on drawing, motion, sound, and a quality bar. Its look (risograph print)
is different from this game's look, but several techniques carry over.

Nothing from the repo is copied yet. If code is copied later, keep its MIT notice, and credit any
sampled recordings the way its `AUDIO-SOURCES.md` files do.

## What is worth taking

### Sound (best fit)

| Idea                                                                                                                 | Why it helps here                                                            |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Struck sounds as exciter, resonator, body: noise burst into a few decaying partials                                  | Stone, metal, and wood hits sound like contact instead of beeps              |
| Material sets the timbre: wood near-harmonic and short, metal inharmonic and long, stone low and brief               | Geo walls, shrine hits, and blocked shots get distinct sounds                |
| A synthesized room (reverb) on a send bus                                                                            | Gives music and effects the same space, less "dry synth"                     |
| One static loudness gain at the end (about -16 LUFS, true peak under -1 dB), no compressor                           | Balanced volume across menu, battle, and effects                             |
| Start the source and its envelope at the same moment                                                                 | Avoids clicks that set the peak and force the whole mix quieter              |
| Sound follows a visible event: late up to about 40 ms fuses, early over about 20 ms reads wrong                      | Rule for hit stop, reactions, and burst cut-in timing                        |
| Three to five true sync points, the rest breathes under the bed                                                      | Do not put a loud sound on every pixel of motion                             |
| Sampled instruments from CC0 libraries (VSCO 2 Community Edition, VCSL): harp, flute, glockenspiel, strings, mallets | Real instruments for the music layers, much closer to the airy fantasy brief |
| Keep one motif per minute and transform it by register, rhythm, or harmony                                           | Fits the three battle layers: same harmony, new texture                      |
| Modes: dorian bittersweet, lydian open, mixolydian pastoral, pentatonic calm                                         | Already used (D Dorian battle, D pentatonic menu)                            |

### Visual craft

- No pure black: darks are overprints of two inks. In this game: outlines and shadows should be a
  deep tinted navy, which the sprites already use.
- Texture pinned to objects, never recomputed per frame, so it cannot swim or flicker. Applies to
  any grain or dither added later.
- Restraint: a third of the frame can be empty and the focus still reads. Check the battlefield
  is not too busy; the enemy and shots must read as silhouettes in about 0.25 s.
- Small imperfections sell the print: a slightly off-register edge, speckled light voids in solid
  areas, cloudy paper instead of flat color.
- Optional later: a "print mode" toggle that screens the backdrop into halftone dots at a fixed
  pitch (about 4 to 5 device pixels) with a static paper texture and a slight plate offset. It
  would need to run at device resolution, not the 192x108 grid, and it would change the elegant
  anime look, so it stays an experiment.

### Process

- Each work has a design record (`FILM.md`) with decisions, measurements, and a list of remaining
  weaknesses. Worth copying for the class: a short `docs/design-record.md` with the same three parts.
- Everything is a pure function of time, so any moment can be inspected exactly. The simulation
  here is already seeded and deterministic. Keep render code free of unseeded randomness (screen
  shake is the one deliberate exception).
- Measure a symptom before redesigning: share of pixels changing between frames for "flashing",
  largest frame-to-frame jump for "choppy", and read the fastest frame at 1:1 for "strobing".
- Judge fine detail at 1:1 crops, not on small contact sheets.

## What is not taken

- The Claude Code skills, rules, and hooks in its `.claude/` folder, and its `CLAUDE.md`: they are
  instructions for another project and are not used here.
- The film and video render harness (Playwright, ffmpeg): this project is a realtime game.
- Its piano recordings (CC BY 3.0) and wing data (CC BY-SA 4.0): terms beyond MIT.

## Suggested order if adopted

1. Sound pass: room reverb bus, a modal "contact" helper for Geo and shrine sounds, a loudness
   check of the whole mix, then retime sync points.
2. Sampled instruments for the music layers, packed small (aim for under 2 MB), with an
   `AUDIO-SOURCES` entry in `ASSETS.md`.
3. Optional print-mode experiment on the backdrop.
