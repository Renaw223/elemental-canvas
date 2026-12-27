# Audio

How the game sounds, where each sound comes from, and how to make new ones.

## Music

The soundtrack is written as note data and played by real orchestral recordings: VSCO 2 Community
Edition (CC0, github.com/sgossner/VSCO-2-CE), a few notes per instrument retuned like a sampler
(`src/audio/instruments.ts`, `src/audio/voices.ts`). While the recordings load, synthesized voices
stand in for them.

Every place on the journey has its own battle theme and boss theme (`src/audio/score.ts`), and all
of them grow from one idea: Lumi's motif, a rising major triad that falls back a step, first heard
on the flute of the title screen. It returns in the middle section of every theme, in that theme's
key and color, so the whole journey sounds like one story.

| Theme         | Where                 | Key, tempo       | Character                                                                                 |
| ------------- | --------------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| Lumi          | Title screen          | D major, 92 BPM  | Flute over harp and strings, oboe answers, piano and bells                                |
| Shrine Rondo  | Levels 1 and 2 (day)  | D minor, 140 BPM | The original dance rondo, with viola pad, horn calls, trumpet on the hook, bells          |
| Herald of Ink | Day boss              | C minor, 150 BPM | The original 3-3-2 gallop, thickened by trombones, horns, tremolo strings, gong           |
| Ember Road    | Levels 3 and 4 (dusk) | E minor, 144 BPM | A heroic march: piano drive, violins, then trumpets and a horn countermelody              |
| Iron Dusk     | Dusk boss             | G minor, 152 BPM | Galloping low strings, brass hammering Lumi's motif in E flat                             |
| Moonlit Vale  | Levels 5 to 7 (night) | A minor, 126 BPM | A nocturne: oboe over harp, bells and chimes, tremolo strings when it gets tense          |
| Hexed Moon    | Night boss            | B minor, 144 BPM | Tremolo cellos, harp, violins; Lumi's motif turned to minor, caught in the hex            |
| Frozen Peak   | Level 8 (frost)       | D minor, 132 BPM | A glassy piano ostinato and bells; the day refrain's hook returns, remembered in the cold |
| Absolute Zero | Frost boss            | F minor, 138 BPM | The whole orchestra; Lumi's motif in A flat, the last light against the cold              |

- **Layers:** every fight theme has three layers that fade in with tension: calm (rhythm and
  harmony), mid (adds the tune and drums), intense (adds brass, tremolo strings, cymbals).
- **Direction:** a large, cinematic fantasy score, written from scratch. No melody, chord
  progression, or recording from an existing soundtrack is used.
- **Mix:** strings on the left and middle, cellos and brass on the right, all in one hall reverb.
  Battle themes sit near -18 dB and boss themes near -16 dB, and nothing clips
  (`node tools/render-music.mjs levels`). Tune each voice in `SAMPLED` (`voices.ts`).
- **Phones:** only the recordings of the current place are kept, each cut to about two seconds
  (a longer note loops its steady middle), about 40 MB decoded. Notes are handed to the audio
  thread 0.3 s ahead, and up to 0.7 s ahead when the page begins to stumble (`reachAhead` in
  `music.ts`), so a short stall does not make the music stumble. `ec.music.stats` with `?debug` counts
  the notes that start late.

`tools/build-instruments.mjs` makes the recordings from the original WAV files (it measures each
pitch; `--add` adds families to the existing set). `tools/render-music.mjs` measures levels
(`levels`, `voices <theme>`) and renders preview files (`preview <dir>`).

The game can also play recorded tracks if MP3 files are listed under `music` in
`public/audio/manifest.json` (`menu`, `battleCalm`, `battleIntense`, `battleFinal`); any scene
without a file uses the built-in score.

## Sound effects

Every sound has a synthesized version in code (`src/audio/engine.ts`). A sound that has files in
`public/audio/manifest.json` plays a random recorded take instead, slightly detuned. The recordings
were generated with the ElevenLabs Sound Effects API from the prompts in
[`tools/audio-prompts.json`](../tools/audio-prompts.json).

| Event            | Sound                                                | Length   |
| ---------------- | ---------------------------------------------------- | -------- |
| Painting fire    | Soft airy crackle, filtered noise with random pops   | loop     |
| Painting water   | Gentle bubbling, filtered noise with a rising blip   | loop     |
| Painting electro | Thin buzzing zaps, fast square wave bursts           | loop     |
| Painting stone   | Dull stony tick, short low noise burst               | per cell |
| Out of ink       | Muted two-note descending tick                       | 150 ms   |
| Steam Burst      | Hissing whoosh plus a glassy chime on top            | 400 ms   |
| Chain Shock      | Crackling arc, descending zap with a bright shimmer  | 500 ms   |
| Overblast        | Deep thump plus a rising crystal shimmer, then tail  | 600 ms   |
| Enemy hit        | Sharp whack: a bright noise click over a quick knock | 80 ms    |
| Heavy hit        | Under big blows: a crack and a low thump             | 180 ms   |
| Enemy defeated   | Rising sparkle arpeggio, then soft pop               | 700 ms   |
| Shrine hit       | Low dull crack, short shake rumble                   | 300 ms   |
| UI tap           | Soft wooden click                                    | 60 ms    |

To make or redo a sound:

```powershell
npm run audio:plan                       # shows what would be generated, sends nothing
$env:ELEVENLABS_API_KEY = "<your key>"   # in your own shell only, never in a file
npm run audio:generate -- steamBurst --force
```

Then run `npm run dev`, tap once (browsers need that), and listen. Prompts describe the material,
motion, and feeling, never a game, composer, or character (a test checks this).

**Volume:** takes come out at very different levels, so the manifest has a per-take `gains` list
that brings each peak to about -8 dBFS, plus a per-sound `gain` that turns frequent sounds down.
After regenerating a sound, decode it in the browser, take the largest sample, and set its gain to
`10 ** ((-8 - peakDb) / 20)`.

## Character voice lines

Each hero has a line for switching in, the skill, and the burst
([`tools/voice-lines.json`](../tools/voice-lines.json), 15 lines, 2 takes each), made with the Text
to Speech API (`eleven_v3`, premade voices). With no file, the line is simply not played.

```powershell
node tools/generate-voice.mjs --dry-run
node tools/generate-voice.mjs voice_pyro_burst --force
```

## Rules and terms

1. Every generated file has a row in [`ASSETS.md`](../ASSETS.md): tool, plan, date, prompt, terms.
2. The sounds and voices were made on the ElevenLabs **free plan**: it requires credit to
   elevenlabs.io (shown on the start panel) and has no commercial license. Regenerate on a paid plan
   before any commercial release.
3. itch.io asks creators to disclose generated content: **Sound** is ticked on the project page.
4. Never feed another game's audio into a tool, and never name one in a prompt.
