// Generates short character voice lines with the ElevenLabs Text to Speech API.
//
//   $env:ELEVENLABS_API_KEY = "<your key>"      (PowerShell; the key stays in your own shell)
//   node tools/generate-voice.mjs --dry-run      show what would be generated
//   node tools/generate-voice.mjs                generate every line that is missing
//   node tools/generate-voice.mjs voice_pyro_burst   generate one line (all its takes)
//   node tools/generate-voice.mjs --force        regenerate files that already exist
//
// Lines live in tools/voice-lines.json. Results go to public/audio/sfx next to the sound effects
// and are listed in public/audio/manifest.json. The game plays a line only when its file exists.
// Free-plan output needs attribution to ElevenLabs; see docs/audio-generation.md.

import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "audio", "sfx");
const manifestPath = join(root, "public", "audio", "manifest.json");

const args = process.argv.slice(2);
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");
const only = args.filter((a) => !a.startsWith("--"));

const exists = (p) =>
  access(p).then(
    () => true,
    () => false,
  );

const config = JSON.parse(await readFile(join(root, "tools", "voice-lines.json"), "utf8"));
const lines = config.lines.filter((l) => only.length === 0 || only.includes(l.id));
if (lines.length === 0) {
  console.error(`No line matches: ${only.join(", ")}`);
  process.exit(1);
}

const jobs = [];
for (const line of lines) {
  for (let i = 1; i <= line.takes; i++) {
    const file = `${line.id}_${i}.mp3`;
    if (!force && (await exists(join(outDir, file)))) continue;
    jobs.push({ line, file });
  }
}

console.log(`${jobs.length} file(s) to generate${dryRun ? " (dry run)" : ""}:`);
for (const j of jobs)
  console.log(`  ${j.file}  ${config.voices[j.line.voice].name}  "${j.line.text}"`);
if (dryRun || jobs.length === 0) process.exit(0);

const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error("Set ELEVENLABS_API_KEY in your shell first. Nothing was sent.");
  process.exit(1);
}

let manifest = { sfx: {}, music: {} };
if (await exists(manifestPath)) manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.sfx ??= {};

async function requestWithRetry(send) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await send();
    } catch (error) {
      const code = error?.cause?.code ?? error?.message ?? "unknown";
      console.error(`  network error (${code}), attempt ${attempt} of 3`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  return null;
}

function speak(voiceId, text, model) {
  return requestWithRetry(() =>
    fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: model, voice_settings: config.settings }),
    }),
  );
}

/** The fallback model does not understand [tags], so they are removed for it. */
const plain = (text) => text.replace(/\[[^\]]*\]\s*/g, "");

await mkdir(outDir, { recursive: true });
let failed = 0;
for (const { line, file } of jobs) {
  const voice = config.voices[line.voice];
  let response = await speak(voice.voiceId, line.text, config.model);
  let model = config.model;
  if (response && !response.ok && response.status === 422) {
    // The main model refused this request: try the fallback once, without tags.
    response = await speak(voice.voiceId, plain(line.text), config.fallbackModel);
    model = config.fallbackModel;
  }
  if (!response) {
    failed++;
    console.error(`  ${file}: network error, giving up on this run`);
    break;
  }
  if (!response.ok) {
    failed++;
    console.error(`  ${file}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
    if ([401, 402, 429].includes(response.status)) break;
    continue;
  }
  await writeFile(join(outDir, file), Buffer.from(await response.arrayBuffer()));
  const entry = (manifest.sfx[line.id] ??= { files: [], gain: 1 });
  if (!entry.files.includes(file)) entry.files.push(file);
  entry.files.sort();
  delete entry.gains; // measured again after the files change
  entry.text = line.text;
  entry.voice = voice.name;
  entry.model = model;
  entry.generated = new Date().toISOString().slice(0, 10);
  console.log(`  ${file}: saved (${model})`);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}

console.log(failed ? `Done with ${failed} failure(s).` : "Done. Log the new files in ASSETS.md.");
process.exit(failed ? 1 : 0);
