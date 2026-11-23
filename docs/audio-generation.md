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

## Character voice lines

Each party member has a short line for switching in, using the skill, and using the burst
([`tools/voice-lines.json`](../tools/voice-lines.json), 12 lines, 2 takes each). They are made with
the Text to Speech API and the `eleven_v3` model, which understands tags such as `[shouting]` and
`[calm]`, using premade voices (Jessica, Sarah, Lily, Harry). Voices keep their natural pitch and
have no synthesized fallback: with no file, the line is simply not played.

```powershell
$env:ELEVENLABS_API_KEY = "<your key>"
node tools/generate-voice.mjs --dry-run
node tools/generate-voice.mjs voice_pyro_burst --force   # redo one line
```

Edit the text or the `[tag]` in the JSON to change the delivery, then regenerate that line.

## Account status (checked 2026-11-23)

- Sound effects and voice lines work on the account's **free plan**.
- The Music API answered `402 paid_plan_required`: music generation is not available to free
  accounts, even with the permission enabled on the key.
- Free-plan output needs attribution to elevenlabs.io and has no commercial license. The start panel
  shows the credit. Before any commercial release, regenerate on a paid plan.

## Music

The built-in music is synthesized from note data (`src/audio/musicData.ts`) and always works. Recorded
tracks can replace it, one scene at a time:

| Track           | Used when                                  | Length |
| --------------- | ------------------------------------------ | ------ |
| `menu`          | Start screen                               | 60 s   |
| `battleCalm`    | Fighting, low tension                      | 60 s   |
| `battleIntense` | Fighting, reactions or low health          | 60 s   |
| `battleFinal`   | The last wave (falls back to intense/calm) | 75 s   |

The style target is a cinematic anime-fantasy orchestral score: harp and flute for the menu, a
pizzicato string ostinato with hand drums for calm fighting, brass, timpani, and wordless choir for
intense fighting, and a grand finale. The prompts in [`tools/music-prompts.json`](../tools/music-prompts.json)
describe that mood without naming any game or composer.

```powershell
npm run music:plan                    # shows the tracks and total seconds, sends nothing
$env:ELEVENLABS_API_KEY = "<your key>"
npm run music:generate -- menu        # one track first
npm run music:generate                # the rest
```

- The API key needs the **music generation** permission. A key made only for sound effects is
  refused with `missing_permissions`. Create a restricted key with `sound_generation` and
  `music_generation` only, and delete any key that was ever pasted into a chat.
- Tracks are streamed (not decoded), so each costs little memory on a phone. All tracks of a scene
  play together and the game crossfades between them, which keeps the crossfade at the same spot in
  the music. Aim for the same tempo and key in the battle prompts so the blend sounds natural.
- The MP3s go to `public/audio/music`. At 96 kbps a minute is about 720 KB, so four tracks are
  about 3.3 MB. Keep the whole game under 5 MB.
- Music has its own terms, stricter for games than sound effects. Read the
  [Eleven Music terms](https://elevenlabs.io/music-terms) and the
  [model-specific terms](https://elevenlabs.io/eleven-music-model-specific-terms) for your plan
  before publishing; some plans do not allow games, or only certain kinds of games.
- Phones: browsers start streamed audio only after a tap. The game starts it after your first tap,
  but test on a real iPhone and an Android phone before publishing.
