# Audio

How the game sounds, where each sound comes from, and how to make new ones.

## Music

The score is note data in `src/audio/musicData.ts`, played by real orchestral recordings: VSCO 2
Community Edition (CC0, github.com/sgossner/VSCO-2-CE), a few notes per instrument retuned like a
sampler (`src/audio/instruments.ts`, `src/audio/voices.ts`). They weigh about 800 KB in
`public/audio/inst`. `tools/build-instruments.mjs` makes them from the original WAV files (it
measures each pitch), and `tools/render-music.mjs` measures voice levels and renders preview files.
While the recordings load, synthesized voices play.

- **Menu** (92 BPM, D major, 8 bars): a flute sings the melody over a harp arpeggio and a soft
  string pad. Only three instruments.
- **Battle** (140 BPM, D minor, 16 bars): a rondo, the court dance form, so a fight feels like a
  dance on a stage. Refrain / "flowers" (lyrical, in F) / refrain / "rapiers" (a fencing duel with
  repeated thrusts and a snare in 3-3-2). Three layers share tempo, key, and length and fade in by
  tension: calm (cello and harp), mid (adds the violin tune and snare), intense (adds flute, string
  chords, timpani).
- **Boss** (150 BPM, C minor, 8 bars): low strings gallop in a 3-3-2 pulse, violins bounce a
  sixteenth-note ostinato, timpani hit every bar. The intense layer doubles the theme with flute
  and brass and adds a choir pad.
- **Direction:** theatrical, dance-like fantasy battle music, written from scratch. No melody, chord
  progression, or recording from an existing soundtrack is used. A test fails if the instrument
  count grows.
- **Mix:** violins sit left, cellos right, all in one hall reverb. The melody is loudest, harp and
  plucks sit below it, and the mix does not clip. Tune each voice in `SAMPLED` (`voices.ts`) and
  `LAYER_LEVEL` (`music.ts`).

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
