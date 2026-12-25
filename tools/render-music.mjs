// Measures the soundtrack and writes preview files. Needs the dev server and Google Chrome.
//
//   node tools/render-music.mjs levels         loudness of every theme, recorded vs synthesized
//   node tools/render-music.mjs voices <theme> loudness of each instrument of one theme
//   node tools/render-music.mjs preview <dir>  one WAV per theme (all layers), 33 s each

import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const MODE = process.argv[2] ?? "levels";
const CHROME = process.env.CHROME ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const THEMES = [
  "menu",
  ...["day", "dusk", "night", "frost"].flatMap((r) => [`battle:${r}`, `boss:${r}`]),
];
const PORT = 9334;
const profile = mkdtempSync(join(tmpdir(), "ec-music-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    // Without background updates: they can hold a page without a window at one frame a second.
    "--disable-component-update",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-default-apps",
    "about:blank",
  ],
  { stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Chrome is still starting.
    }
    await sleep(200);
  }
  throw new Error("Chrome did not start");
}

const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let nextId = 1;
const waiting = new Map();
ws.addEventListener("message", (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
  }
});
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) =>
    waiting.set(id, (msg) => (msg.error ? rej(new Error(msg.error.message)) : res(msg.result))),
  );
}
async function ev(expr) {
  const r = await send("Runtime.evaluate", {
    expression: `(async () => { const m = await import("/tools/render-music.ts"); ${expr} })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval");
  return r.result.value;
}

try {
  await send("Page.navigate", { url: "http://localhost:5173/?notutorial" });
  await sleep(2000);
  if (MODE === "levels") {
    for (const scene of THEMES) {
      const row = await ev(`
        const calm = m.measure(await m.render({ scene: "${scene}", seconds: 16, layers: ["calm"] }));
        const all = m.measure(await m.render({ scene: "${scene}", seconds: 16 }));
        const synth = m.measure(await m.render({ scene: "${scene}", seconds: 16, sampled: false }));
        return [calm, all, synth].flatMap((x) => [x.rmsDb.toFixed(1), x.peak.toFixed(2)]);`);
      console.log(
        `${scene.padEnd(13)} calm ${row[0]} dB (peak ${row[1]})   full ${row[2]} dB (peak ${row[3]})   synth ${row[4]} dB (peak ${row[5]})`,
      );
    }
  } else if (MODE === "voices") {
    const scene = process.argv[3] ?? "menu";
    const voices = await ev(`
      const { voicesOf } = await import("/src/audio/score.ts");
      return [...voicesOf(m.scoreNamed("${scene}"))];`);
    for (const v of voices) {
      const [db, peak] = await ev(`
        const a = m.measure(await m.render({ scene: "${scene}", seconds: 16, only: ["${v}"], wet: 0 }));
        return [a.rmsDb.toFixed(1), a.peak.toFixed(2)];`);
      console.log(`${v.padEnd(10)} ${db} dB (peak ${peak})`);
    }
  } else {
    const dir = resolve(process.argv[3] ?? "preview");
    mkdirSync(dir, { recursive: true });
    for (const scene of process.argv[4] ? [process.argv[4]] : THEMES) {
      const b64 = await ev(
        `return m.wavBase64(await m.render({ scene: "${scene}", seconds: 33 }));`,
      );
      const file = join(dir, `${scene.replace(":", "-")}.wav`);
      writeFileSync(file, Buffer.from(b64, "base64"));
      console.log("saved", file);
    }
  }
} finally {
  ws.close();
  chrome.kill();
  await sleep(500);
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    // The browser may still hold its profile for a moment; the temp folder is cleaned later.
  }
}
