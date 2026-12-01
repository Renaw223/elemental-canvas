# Audio brief

Source of truth for the soundtrack and sound effects. Use it as the input for any music
generator or composing tool, and keep it updated when the direction changes.

## Current state

The soundtrack is written as note data in `src/audio/musicData.ts` and played by real orchestral
recordings: VSCO 2 Community Edition (CC0, github.com/sgossner/VSCO-2-CE), a few notes per
instrument retuned like a sampler (`src/audio/instruments.ts`, `src/audio/voices.ts`). They weigh
about 800 KB in `public/audio/inst`. `tools/build-instruments.mjs` makes them from the original WAV
files (it measures each pitch), and `tools/render-music.mjs` measures voice levels and renders
preview files. While the recordings load, the old synthesized voices play. Recorded tracks replace it when they exist (see
`docs/audio-generation.md`); this brief says what they must match.

- **Menu** (92 BPM, D major, 8 bars): a flute sings the melody over a harp arpeggio and a soft
  string pad. Only three instruments. Bars 5 and 6 repeat bars 1 and 2.
- **Battle** (140 BPM, D minor, 16 bars): a rondo, the court dance form, so a fight feels like a
  dance number on a stage. Refrain (bars 1-4, a dotted dance tune) / "flowers" (5-8, lyrical, in
  F, softer) / refrain again (9-12) / "rapiers" (13-16, a fencing duel: repeated thrusts, snare in
  3-3-2, a falling bass G F E to A). Two chords per bar with secondary dominants (E7, A7). The
  refrain has an oom-pah accompaniment (cello on the downbeat, harp on the offbeat), flute runs in
  the gaps of the tune, and bounced (spiccato) string chords. A harp glissando or a drum roll leads
  into each section, and everything stops for one beat before the duel. Three layers share tempo,
  key, and length and fade in by tension: calm (cello and harp), mid (adds the violin tune and
  snare), intense (adds flute, string chords, timpani). Six instruments in total.
- **Boss** (150 BPM, C minor, 8 bars): darker and heavier, and it never lets up. Low strings
  gallop in eighth notes in a 3-3-2 pulse with the octave on the accents, violins bounce a
  sixteenth-note ostinato, timpani hit every bar with a roll into each phrase. The theme is long
  heroic notes on the violins with a climb to A flat in the second phrase (i - VI - iv - V, then
  i - VI - VII - V). Mid (always on in a boss fight) adds the theme and a marching snare; intense
  doubles the theme with flute above and brass below, adds a choir pad and big drums.
- **Direction:** inspired by the feel of theatrical, French-flavored fantasy battle music (dance
  forms, woodwind flourishes, fast bowed strings). Written from scratch: no melody, chord
  progression, or recording from any existing soundtrack is used.
- **Why so few:** an earlier version used many instruments and a wandering melody, which felt
  busy and generic. A test now fails if the instrument count grows or the hook stops returning.
- **Sound:** the instruments sit like a small orchestra (violins left, cellos right) and share one
  hall reverb whose highs fade first. Levels were measured with an offline render: the melody
  (violin, flute) is loudest, harp and plucks sit below it, and the mix does not clip.
- Tune each voice in `SAMPLED` (`voices.ts`) and `LAYER_LEVEL` in `music.ts` after listening.

## Mood and style

Two moods blended into one identity:

- **Airy fantasy-orchestral**: modal or pentatonic melodies, warm harp and flute-like leads,
  soft strings, spacious pads, a sense of wonder and a little melancholy.
- **Playful retro-game character**: bright pulse and triangle timbres, short catchy motifs that can
  be reused, sudden but musical dynamic shifts, a wink of humor.

Reference by _description_ (mood, instruments, tempo, mode). Never name a copyrighted game,
composer, or song in a prompt, and never feed copyrighted audio into a tool as a reference.
The goal is original music with a similar feeling, not a replica.

## Rules for generated audio

1. Every file gets a row in [`ASSETS.md`](../ASSETS.md): tool, plan, date, prompt, license terms.
2. Check the terms of the plan you generated with. Many free tiers limit use to non-commercial
   or require credit; a public itch.io page may count as public release.
3. itch.io asks creators to disclose generative content (Graphics, Sound, Text and dialog, Code).
   Tick **Sound** on the project page when any shipped audio is generated.
4. Keep the exact prompt and settings next to the file so a track can be regenerated or replaced.
5. Prefer replacing a generated track with a hand-composed one later (BeepBox, Bosca Ceoil Blue,
   Furnace) if the license is unclear.

## Technical spec

| Item         | Value                                                                   |
| ------------ | ----------------------------------------------------------------------- |
| Tempo        | 124 BPM for every battle layer (needed so layers can crossfade in sync) |
| Key and mode | D minor with dorian color (battle), D major (menu and victory)          |
| Loop length  | 16 bars (battle), 8 bars (menu); the end must flow into the start       |
| Format       | Master in WAV 44.1 kHz stereo, ship as **MP3 128 kbps** (safe on iOS)   |
| Loudness     | About -16 LUFS integrated, true peak below -1 dBTP                      |
| Size budget  | At most 700 KB per loop, about 3 MB for all music                       |
| Loading      | Load music after the first tap (browsers block audio before a gesture)  |
| File names   | `music_menu.mp3`, `music_battle_calm.mp3`, `music_battle_mid.mp3`, ...  |

Adaptive music: the three battle files share tempo, key, and length. The game plays them
together and moves their volumes: calm always, mid when a reaction chain is active, intense when
the enemy is below 30% HP or the shrine is below 30% HP.

## Track list

| Track          | Length  | Purpose                                           |
| -------------- | ------- | ------------------------------------------------- |
| Menu           | 8 bars  | Calm, wonder, harp and soft pad                   |
| Battle calm    | 16 bars | Steady rhythm, light arpeggios                    |
| Battle mid     | 16 bars | Same harmony, added percussion and counter-melody |
| Battle intense | 16 bars | Same harmony, driving rhythm, lead melody on top  |
| Victory        | 4 s     | Short rising fanfare, resolves on the tonic       |
| Defeat         | 4 s     | Soft falling phrase, unresolved                   |

## Prompt templates

Fill in the brackets. One prompt per track, keep the tempo, key, and length identical across
the three battle layers.

**Menu**

> Original instrumental game menu theme, airy fantasy-orchestral with a retro-game charm.
> Harp arpeggios, soft flute-like lead, warm pad, gentle pulse-wave counter melody.
> 96 BPM, D major pentatonic, 8 bars, seamless loop, no vocals, spacious and hopeful.

**Battle calm**

> Original instrumental battle loop for a 2D fantasy elemental game. Steady 128 BPM, D Dorian,
> 16 bars, seamless loop, no vocals. Plucked strings and harp ostinato, light triangle-wave
> bass, soft hand percussion. Focused and determined, not aggressive.

**Battle mid**

> Same harmony, tempo, and structure as the calm battle loop (128 BPM, D Dorian, 16 bars).
> Add a snappy drum pattern, pulse-wave counter melody, and brighter strings. Energetic.

**Battle intense**

> Same harmony, tempo, and structure as the calm battle loop (128 BPM, D Dorian, 16 bars).
> Driving percussion, soaring flute-like lead melody with pulse-wave doubling, urgent strings.
> High tension, heroic, still melodic.

**Victory and defeat**

> 4 second game victory sting, bright rising harp and brass-like pulse waves, resolves on D major.
> / 4 second game defeat sting, soft falling flute phrase over a quiet pad, unresolved ending.

## Sound effects

Core effects are synthesized in code with the Web Audio API (zero file size, easy to tune per
element). Descriptions below are the target, not a recording.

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
