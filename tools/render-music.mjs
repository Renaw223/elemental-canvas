// Measures the soundtrack and writes preview files. Needs the dev server and Google Chrome.
//
//   node tools/render-music.mjs levels         loudness of every voice, recorded vs synthesized
//   node tools/render-music.mjs preview <dir>  menu.wav and battle.wav (all layers), 30 s each

import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const MODE = process.argv[2] ?? "levels";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9334;
const profile = mkdtempSync(join(tmpdir(), "ec-music-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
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
    const voices = {
      menu: ["strings", "harp", "flute"],
      battle: ["harp", "cello", "violin", "snare", "flute", "timpani"],
    };
    for (const [scene, list] of Object.entries(voices)) {
      for (const v of list) {
        const row = await ev(`
          const a = m.measure(await m.render({ scene: "${scene}", seconds: 16, only: ["${v}"], wet: 0 }));
          const b = m.measure(await m.render({ scene: "${scene}", seconds: 16, only: ["${v}"], wet: 0, sampled: false }));
          return [a.rmsDb.toFixed(1), a.peak.toFixed(2), b.rmsDb.toFixed(1), b.peak.toFixed(2)];`);
        console.log(
          `${scene.padEnd(7)}${v.padEnd(9)} recorded ${row[0]} dB (peak ${row[1]})   synth ${row[2]} dB (peak ${row[3]})`,
        );
      }
      const all = await ev(`const a = m.measure(await m.render({ scene: "${scene}", seconds: 16 }));
        const b = m.measure(await m.render({ scene: "${scene}", seconds: 16, sampled: false }));
        return [a.rmsDb.toFixed(1), a.peak.toFixed(2), b.rmsDb.toFixed(1), b.peak.toFixed(2)];`);
      console.log(
        `${scene.padEnd(7)}MIX      recorded ${all[0]} dB (peak ${all[1]})   synth ${all[2]} dB (peak ${all[3]})`,
      );
    }
  } else {
    const dir = resolve(process.argv[3] ?? "preview");
    mkdirSync(dir, { recursive: true });
    for (const scene of ["menu", "battle"]) {
      const b64 = await ev(
        `return m.wavBase64(await m.render({ scene: "${scene}", seconds: 33 }));`,
      );
      writeFileSync(join(dir, `${scene}.wav`), Buffer.from(b64, "base64"));
      console.log("saved", join(dir, `${scene}.wav`));
    }
  }
} finally {
  ws.close();
  chrome.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true });
}
