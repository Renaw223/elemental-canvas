// Generates music tracks with the ElevenLabs Music API and saves them as MP3 files.
//
//   $env:ELEVENLABS_API_KEY = "<your key>"      (PowerShell; the key stays in your own shell)
//   node tools/generate-music.mjs --dry-run      show what would be generated
//   node tools/generate-music.mjs                generate every track that is missing
//   node tools/generate-music.mjs menu           generate one track
//   node tools/generate-music.mjs --force        regenerate files that already exist
//
// Prompts live in tools/music-prompts.json. Results go to public/audio/music and are listed under
// "music" in public/audio/manifest.json, which the game reads at startup. Music costs more credits
// than sound effects and has its own terms: read docs/audio-generation.md before generating.

import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "audio", "music");
const manifestPath = join(root, "public", "audio", "manifest.json");
const endpoint = "https://api.elevenlabs.io/v1/music?output_format=mp3_44100_96";

const args = process.argv.slice(2);
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");
const only = args.filter((a) => !a.startsWith("--"));

const exists = (p) =>
  access(p).then(
    () => true,
    () => false,
  );

const config = JSON.parse(await readFile(join(root, "tools", "music-prompts.json"), "utf8"));
const tracks = config.tracks.filter((t) => only.length === 0 || only.includes(t.name));
if (tracks.length === 0) {
  console.error(`No track matches: ${only.join(", ")}`);
  process.exit(1);
}

const jobs = [];
for (const t of tracks) {
  const file = `${t.name}.mp3`;
  if (!force && (await exists(join(outDir, file)))) continue;
  jobs.push({ track: t, file });
}

const total = jobs.reduce((sum, j) => sum + j.track.seconds, 0);
console.log(`${jobs.length} track(s), ${total} seconds in total${dryRun ? " (dry run)" : ""}:`);
for (const j of jobs) console.log(`  ${j.file}  ${j.track.seconds}s`);
if (dryRun || jobs.length === 0) process.exit(0);

const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error("Set ELEVENLABS_API_KEY in your shell first. Nothing was sent.");
  process.exit(1);
}

let manifest = { sfx: {}, music: {} };
if (await exists(manifestPath)) manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.music ??= {};

/** Runs a request up to 3 times on network errors. Returns null if every attempt failed. */
async function requestWithRetry(send) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await send();
    } catch (error) {
      const code = error?.cause?.code ?? error?.message ?? "unknown";
      console.error(`  network error (${code}), attempt ${attempt} of 3`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  return null;
}

await mkdir(outDir, { recursive: true });
let failed = 0;
for (const { track, file } of jobs) {
  const response = await requestWithRetry(() =>
    fetch(endpoint, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: `${track.prompt} ${config.style}`,
        music_length_ms: Math.round(track.seconds * 1000),
        force_instrumental: true,
      }),
    }),
  );
  if (!response) {
    failed++;
    console.error(`  ${file}: network error, giving up on this run`);
    break;
  }
  if (!response.ok) {
    failed++;
    console.error(`  ${file}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
    if (response.status === 401 || response.status === 429 || response.status === 402) break;
    continue;
  }
  await writeFile(join(outDir, file), Buffer.from(await response.arrayBuffer()));
  manifest.music[track.name] = {
    file,
    gain: manifest.music[track.name]?.gain ?? 1,
    prompt: track.prompt,
    generated: new Date().toISOString().slice(0, 10),
  };
  console.log(`  ${file}: saved`);
  // Save after every track so a later failure does not lose earlier results.
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}

console.log(failed ? `Done with ${failed} failure(s).` : "Done. Log the new files in ASSETS.md.");
process.exit(failed ? 1 : 0);
