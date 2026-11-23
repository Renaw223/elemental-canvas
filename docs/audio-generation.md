# Generating sound with ElevenLabs

The game ships with synthesized sound effects, which work but sound plain. This pipeline replaces
any of them with generated recordings, one by one, with no code change: a sound that has files in
`public/audio/manifest.json` plays a random variant (slightly detuned), and a sound without files
keeps its synthesized version.

## Steps

1. Look at the plan (nothing is sent):

   ```powershell
   npm run audio:plan
   ```

2. Put your own API key in your own shell. Never paste a key into a file or a chat:

   ```powershell
   $env:ELEVENLABS_API_KEY = "<your key>"
   ```

3. Generate what is missing, or one sound at a time while you tune the prompt:

   ```powershell
   npm run audio:generate
   npm run audio:generate -- steamBurst
   npm run audio:generate -- steamBurst --force
   ```

4. Run `npm run dev`, press a key or tap once (browsers need that), and listen. Edit the prompt in
   [`tools/audio-prompts.json`](../tools/audio-prompts.json) and regenerate with `--force` until it
   sounds right. Add `"gain": 0.8` to an entry in the manifest to turn one sound down.
5. Log the new files in [`ASSETS.md`](../ASSETS.md) (tool, plan, date, prompt) and tick **Sound**
   under generative content on the itch.io page.

The script uses `POST /v1/sound-generation` with `text`, `duration_seconds` (0.5 to 30 seconds per
the official reference), `prompt_influence`, and a model id. A 401 or 429 stops the run so one bad
key does not burn through the list. Files are MP3, 44.1 kHz.

## Volume balance

Generated takes come out at very different levels (the quietest were 40 dB under the loudest). The
manifest therefore has a per-take `gains` list that brings every take's peak to about -8 dBFS, plus a
per-sound `gain` that turns frequent sounds (painting, hits) down. Takes whose peak was under -24 dBFS
were left out of the manifest, though their files are still on disk. After regenerating a sound,
measure again: in the browser console of `npm run dev`, decode each file with `AudioContext`, take
the largest sample, and set `gains` to `10 ** ((-8 - peakDb) / 20)`. Then adjust `gain` by ear.

## Terms to check before release

ElevenLabs' own pages disagree a little, so read the current terms yourself:

- The help center says the **free plan has no commercial license** and requires attribution to
  ElevenLabs when published.
- Marketing pages say **paid plans** need no attribution and can be used in commercial projects.
- The output may not be used to build a competing sound tool or sold as standalone sound packs.

Safest: generate and download the files while on a paid plan, keep the receipt or plan name in
`ASSETS.md`, and re-check the terms before publishing. A class project on a free itch.io page is
still a public release.

Sources: [ElevenLabs API reference](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert),
[can I publish content I generate](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform),
[sound effects terms](https://elevenlabs.io/sound-effects-terms).

## Writing good prompts

- Describe the sound and the feeling, not a game. Do not name a game, a composer, or a character.
  A test in the repo fails if a prompt does.
- Short and concrete wins: material, motion, brightness, and length ("a dull stone tap with a faint
  crystal ring, short").
- Ask for "no music, no voice" and a clean tail (already in the shared `style` line).
- Generate 2 or 3 variants for sounds that repeat a lot (painting, hits) so they do not sound
  machine-gunned.
- Pick the loudness by ear against the music; use the manifest `gain` to balance.

## References to study (YouTube)

Sound design breakdowns, to watch and then describe what you like in your own words:

- [Break down of a fantasy resonance sound effect](https://www.youtube.com/watch?v=V7mAmppz26A), David Dumais Audio, 17:40
- [Combat sound design, part 1](https://www.youtube.com/watch?v=7lRJIkTkMLc), Eric Moen, 1:01:45
- [Combat sound design, part 2](https://www.youtube.com/watch?v=BE_2zDheLR8), Eric Moen, 1:52:56
- [Game UI sound redesign](https://www.youtube.com/watch?v=KGS-5imgDbA), Basilr, 0:19
- Elemental burst showcases with sound: [Pyro](https://www.youtube.com/watch?v=UJg1ojtME7M),
  [Hydro](https://www.youtube.com/watch?v=LNgbFX4j4zI), [Electro](https://www.youtube.com/watch?v=XCipGuBbbdA),
  [Geo](https://www.youtube.com/watch?v=AHYkYyCzoOg)

These are for listening only. Never copy, rip, or feed another game's audio into a tool.

## Music

The music is still synthesized from note data (`src/audio/musicData.ts`). ElevenLabs also offers
music generation, but its layers would not line up the way the three battle layers do now. If you
try it, generate one loopable track per scene (menu, battle calm, battle intense), keep the tempo
and key from [`audio-brief.md`](audio-brief.md), and crossfade between them. That needs a small
loader, which is not written yet.
