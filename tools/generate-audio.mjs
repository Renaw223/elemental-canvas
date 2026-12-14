// Generates sound effects with the ElevenLabs Sound Effects API and saves them as MP3 files.
//
//   $env:ELEVENLABS_API_KEY = "<your key>"      (PowerShell; the key stays in your own shell)
//   node tools/generate-audio.mjs --dry-run      show what would be generated
//   node tools/generate-audio.mjs                generate everything that is missing
//   node tools/generate-audio.mjs steamBurst     generate one sound (all its variants)
//   node tools/generate-audio.mjs --force        regenerate files that already exist
//
// Entries with a "library" field use recorded CC0 files instead and are always skipped.
//
// Prompts live in tools/audio-prompts.json. Results go to public/audio/sfx and are listed in
// public/audio/manifest.json, which the game reads at startup. Sounds with no file keep using the
// built-in synthesized version. Log every generated file in ASSETS.md and check the plan terms.

import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "audio", "sfx");
const manifestPath = join(root, "public", "audio", "manifest.json");
const endpoint = "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128";

const args = process.argv.slice(2);
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");
const only = args.filter((a) => !a.startsWith("--"));

const exists = (p) =>
  access(p).then(
    () => true,
    () => false,
  );

const config = JSON.parse(await readFile(join(root, "tools", "audio-prompts.json"), "utf8"));
const items = config.sfx.filter((s) => only.length === 0 || only.includes(s.name));
if (items.length === 0) {
  console.error(`No sound matches: ${only.join(", ")}`);
  process.exit(1);
}

let manifest = { sfx: {} };
if (await exists(manifestPath)) manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.sfx ??= {};

const jobs = [];
for (const item of items) {
  // Sounds taken from a CC0 library (see ASSETS.md) are never regenerated, even with --force.
  if (item.library) continue;
  for (let i = 1; i <= item.variants; i++) {
    const file = `${item.name}_${i}.mp3`;
    if (!force && (await exists(join(outDir, file)))) continue;
    jobs.push({ item, file, index: i });
  }
}

console.log(`${jobs.length} file(s) to generate${dryRun ? " (dry run)" : ""}:`);
for (const j of jobs) console.log(`  ${j.file}  ${j.item.seconds}s  "${j.item.prompt}"`);
if (dryRun || jobs.length === 0) process.exit(0);

const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error("Set ELEVENLABS_API_KEY in your shell first. Nothing was sent.");
  process.exit(1);
}

/** Runs a request up to 3 times on network errors. Returns null if every attempt failed. */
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

await mkdir(outDir, { recursive: true });
let failed = 0;
for (const { item, file } of jobs) {
  const text = `${item.prompt}. ${config.style}`;
  const response = await requestWithRetry(() =>
    fetch(endpoint, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        duration_seconds: item.seconds,
        prompt_influence: item.promptInfluence ?? 0.5,
        model_id: config.model,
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
    console.error(`  ${file}: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
    if (response.status === 401 || response.status === 429) break; // bad key or rate limit: stop
    continue;
  }
  await writeFile(join(outDir, file), Buffer.from(await response.arrayBuffer()));
  const entry = (manifest.sfx[item.name] ??= { files: [], gain: item.gain ?? 1 });
  if (!entry.files.includes(file)) entry.files.push(file);
  entry.files.sort();
  entry.prompt = item.prompt;
  entry.generated = new Date().toISOString().slice(0, 10);
  entry.model = config.model;
  console.log(`  ${file}: saved`);
}

await mkdir(dirname(manifestPath), { recursive: true });
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(failed ? `Done with ${failed} failure(s).` : "Done. Log the new files in ASSETS.md.");
process.exit(failed ? 1 : 0);
