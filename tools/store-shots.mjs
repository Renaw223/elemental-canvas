// Store page images for itch.io: real screenshots of the game and a pixel-art cover built from a
// game frame. Needs the dev server (`npm run dev`) and Google Chrome.
//
//   node tools/store-shots.mjs [outDir]
//
// It drives a headless Chrome through the DevTools protocol: opens the game with ?debug, plays
// the scenes it needs (story, drawing, burst, boss), freezes each moment, and saves PNG files.

import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const OUT = resolve(process.argv[2] ?? "store");
const URL = "http://localhost:5173/?debug&notutorial";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9333;
const W = Number(process.env.WIDTH ?? 1280);
const H = Number(process.env.HEIGHT ?? 720);

mkdirSync(OUT, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "ec-shots-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`,
    "--autoplay-policy=no-user-gesture-required",
    "--mute-audio",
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
    expression: `(async () => { ${expr} })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval");
  return r.result.value;
}
async function shot(name) {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, name), Buffer.from(data, "base64"));
  console.log("saved", name);
}

// Helpers that run inside the page.
const PAGE_HELPERS = `
  window.$t = (sel, text) =>
    [...document.querySelectorAll(sel)].find((e) => e.innerText.toLowerCase().includes(text.toLowerCase()));
  // The frame rate counter that ?debug shows does not belong in a store image.
  const style = document.createElement("style");
  style.textContent = ".fps { display: none !important; }";
  document.head.append(style);
  window.$stroke = (pts, lift) => {
    const c = document.getElementById("game");
    const r = c.getBoundingClientRect();
    // Strokes are given in cells; the field is 192 cells wide.
    const s = r.width / 192;
    const at = (p) => ({ clientX: r.left + (p[0] + 0.5) * s, clientY: r.top + (p[1] + 0.5) * s,
      pointerId: 1, bubbles: true, isPrimary: true, pointerType: "mouse", buttons: 1 });
    c.dispatchEvent(new PointerEvent("pointerdown", at(pts[0])));
    for (const p of pts.slice(1)) c.dispatchEvent(new PointerEvent("pointermove", at(p)));
    if (lift) c.dispatchEvent(new PointerEvent("pointerup", { ...at(pts[pts.length - 1]), buttons: 0 }));
  };
  window.$key = (key) => window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  window.$freeze = () => { ec.effects.hitStop = 100000; };
  window.$thaw = () => { ec.effects.hitStop = 0; };
  return true;
`;

/** Points along straight segments between corners, one every grid pixel or so. */
function polyline(corners) {
  const pts = [];
  for (let i = 0; i < corners.length - 1; i++) {
    const [a, b] = [corners[i], corners[i + 1]];
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let k = 0; k < n; k++)
      pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  pts.push(corners[corners.length - 1]);
  return pts;
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: W,
    height: H,
    deviceScaleFactor: 1,
    mobile: false,
  });
  // Unlock every level in this throwaway profile so any stage can be shown.
  await send("Page.navigate", { url: URL });
  await sleep(1500);
  await ev(
    `localStorage.setItem("ec-progress", JSON.stringify({ unlocked: 8, stars: {} })); return 1;`,
  );
  await send("Page.navigate", { url: URL });
  await sleep(2000);
  await ev(PAGE_HELPERS);

  // The cover, drawn by tools/store-cover.ts with the game's own pixel graphics.
  const cover = await ev(
    `const m = await import("/tools/store-cover.ts"); return (await m.drawCover()).toDataURL("image/png");`,
  );
  writeFileSync(join(OUT, "cover.png"), Buffer.from(cover.split(",")[1], "base64"));
  console.log("saved cover.png");
  if (process.env.ONLY === "cover") throw new Error("done");

  // 1. Title screen, at a moment when the eyes in the mist are open (see gaze() in titleart.ts).
  await ev(`while ((performance.now() / 1000) % 13 < 6 || (performance.now() / 1000) % 13 > 6.3)
    await new Promise((r) => setTimeout(r, 50)); return 1;`);
  await ev(`$key("Enter"); return 1;`);
  await sleep(1800);
  await shot("1-title.png");

  // 2. Story: the Herald arrives.
  await ev(`ec.play(1); return 1;`);
  await sleep(800);
  for (let i = 0; i < 3; i++) {
    await ev(`$key("Enter"); return 1;`);
    await sleep(100);
    await ev(`$key("Enter"); return 1;`);
    await sleep(300);
  }
  await sleep(3200);
  await shot("2-story.png");
  await ev(`document.querySelector(".story-skip").click(); return 1;`);
  await sleep(400);
  const LEVEL = Number(process.env.LEVEL ?? 4);
  await ev(`ec.play(${LEVEL}); return 1;`);
  await sleep(500);
  await ev(`document.querySelector(".story-skip").click(); return 1;`);
  await sleep(1500);

  // 3. Drawing a triangle in slow motion, with the focus frame.
  await ev(`ec.advance(120); return 1;`);
  await sleep(300);
  const tri = polyline([
    [70, 70],
    [86, 44],
    [102, 70],
    [70, 70],
  ]);
  await ev(`$stroke(${JSON.stringify(tri.slice(0, -6))}, false); return 1;`);
  await sleep(900);
  await shot("3-drawing.png");

  // 4. The shape is recognized: Perfect!
  await ev(`$stroke(${JSON.stringify(tri.slice(-8))}, true); return 1;`);
  await sleep(250);
  await ev(`$freeze(); return 1;`);
  await sleep(200);
  await shot("4-perfect.png");
  await ev(`$thaw(); return 1;`);
  await sleep(1500);

  // 5. Burst cut-in.
  await ev(`ec.abilities.addEnergy(100); $key("q"); return 1;`);
  await sleep(420);
  await ev(`$freeze(); return 1;`);
  await sleep(200);
  await shot("5-burst.png");
  await ev(`$thaw(); return 1;`);
  await sleep(1500);

  // 6. The boss intro, with the name written.
  await ev(`ec.bossIntro(); return 1;`);
  await sleep(4700);
  await shot("6-boss.png");

  // 7 and 8. Two signature attacks, stepped by hand so the picture is the same every time.
  for (const [level, kind, steps, name] of [
    [6, "tide", 92, "7-tide.png"],
    [8, "snap", 40, "8-cold-snap.png"],
  ]) {
    await send("Page.navigate", { url: URL });
    await sleep(1500);
    await ev(PAGE_HELPERS);
    await ev(`ec.play(${level}); return 1;`);
    await sleep(900);
    await ev(`document.querySelector(".story-skip")?.click(); return 1;`);
    await sleep(900);
    await ev(`const b = ec.battle; b.wave = b.waves - 1; for (const f of b.foes) f.hp = 0;
      for (let k = 0; k < 40 && !b.isBossWave; k++) ec.advance(20); return 1;`);
    await sleep(600);
    for (let i = 0; i < 2; i++) {
      await ev(`$key("Enter"); return 1;`);
      await sleep(400);
    }
    await sleep(1200);
    await ev(`document.querySelector(".story-skip")?.click(); return 1;`);
    await sleep(500);
    await ev(`window.requestAnimationFrame = () => 0; const b = ec.battle; b.skipEntrance();
      b.enemy.attackSteps = 1e6; b.enemy.burstIn = 1e6; b.enemy.ultIn = -1;
      ec.effects.clear(); ec.advance(130); ec.hero.x = 62;
      b.startSignature(b.enemy, "${kind}"); ec.advance(${steps}); return 1;`);
    await shot(name);
  }
} catch (e) {
  if (e.message !== "done") throw e;
} finally {
  // Closing through the protocol ends every process of the browser, so the profile can be removed.
  void send("Browser.close");
  await sleep(1500);
  ws.close();
  chrome.kill();
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    // The browser still holds a file; the system clears its temporary folder by itself.
  }
}
