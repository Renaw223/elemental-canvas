// Shot set: the eyes of anyone improving this game. It plays the game in a headless browser,
// stops at fixed moments and saves each one as a PNG, so a change can be looked at, compared
// with the build before it, and judged blind (see docs/judging.md).
//
//   node tools/shotset.mjs --list
//   node tools/shotset.mjs [--out shots] [--url http://localhost:5173] [--view desktop|phone|small|portrait]
//                          [--only menu,battle] [--frames 6] [--every 150]
//   node tools/shotset.mjs --page <url> [--at 12,40] [--wait 6000] [--name sea] [--out refs]
//
// --url     a running copy of the game: `npm run dev` (vite prints the port) or `npx vite preview`.
// --view    desktop 1280x720, phone 844x390 and small 667x375 (landscape, touch) or
//           portrait 390x844 (touch).
// --frames  instead of one still, take N frames (`--every` ms apart, or a few simulation steps
//           apart for stepped shots) and save them as one contact sheet `<shot>-strip.png`.
// --page    stills of any web page. For a YouTube link each `--at` second opens the embedded
//           player at that time. Stills of other games are for comparison only: keep them out of
//           the repository and never publish them.
//
// Microsoft Edge is used when it is installed, otherwise Google Chrome (BROWSER=path to choose).
// Several copies can run at once: each one gets its own browser and debugging port.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};
const has = (name) => args.includes(`--${name}`);

const VIEWS = {
  desktop: { width: 1280, height: 720, mobile: false },
  phone: { width: 844, height: 390, mobile: true },
  small: { width: 667, height: 375, mobile: true },
  portrait: { width: 390, height: 844, mobile: true },
};
const VIEW = VIEWS[opt("view", "desktop")];
if (!VIEW) throw new Error(`unknown --view; use ${Object.keys(VIEWS).join(", ")}`);
const OUT = resolve(opt("out", "shots"));
const BASE = opt("url", "http://localhost:5173").replace(/\/+$/, "");
const GAME = `${BASE}/?debug&notutorial`;
const FRAMES = Math.max(1, Number(opt("frames", 1)));
const EVERY = Number(opt("every", 150));
const PAGE = opt("page", null);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Points along straight segments between corners, one every grid cell or so. */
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
const TRIANGLE = polyline([
  [70, 70],
  [86, 44],
  [102, 70],
  [70, 70],
]);

/** Cryo as a cell of the grid (see src/core/elements.ts). */
const ICE = 7;

// Helpers that run inside the page.
const PAGE_HELPERS = `
  const style = document.createElement("style");
  style.textContent = ".fps { display: none !important; }"; // the ?debug frame counter
  document.head.append(style);
  window.$stroke = (pts, lift) => {
    const c = document.getElementById("game");
    const r = c.getBoundingClientRect();
    const s = r.width / 192; // strokes are given in cells; the field is 192 cells wide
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

// Each shot starts from a fresh page, so shots do not depend on each other and `--only` works.
// `still(name, step)` saves the picture; `step` (page code) moves a stepped scene between frames.
const SHOTS = {
  title: {
    about: "title screen with the eyes in the mist open",
    async run({ fresh, ev, still }) {
      await fresh();
      await ev(`while ((performance.now() / 1000) % 13 < 6 || (performance.now() / 1000) % 13 > 6.3)
        await new Promise((r) => setTimeout(r, 50)); return 1;`);
      await still("title");
    },
  },
  menu: {
    about: "main menu over the title scene",
    async run({ fresh, ev, still }) {
      await fresh();
      await ev(`$key("Enter"); return 1;`);
      await sleep(1800);
      await still("menu");
    },
  },
  story: {
    about: "the opening story scene (the Herald arrives)",
    async run({ fresh, ev, still }) {
      await fresh();
      await ev(`ec.play(1); return 1;`);
      await sleep(800);
      for (let i = 0; i < 3; i++) {
        await ev(`$key("Enter"); return 1;`);
        await sleep(100);
        await ev(`$key("Enter"); return 1;`);
        await sleep(300);
      }
      await sleep(3200);
      await still("story");
    },
  },
  battle: {
    about: "a plain battle moment in level 4 (dusk), heroes and foes on the field",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await ev(`ec.advance(240); return 1;`);
      await sleep(400);
      await still("battle");
    },
  },
  drawing: {
    about: "a triangle half drawn, with the slow-motion focus frame",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await ev(`ec.advance(120); return 1;`);
      await sleep(300);
      await ev(`$stroke(${JSON.stringify(TRIANGLE.slice(0, -6))}, false); return 1;`);
      await sleep(900);
      await still("drawing");
    },
  },
  perfect: {
    about: "the triangle recognized (Perfect!), frozen",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await ev(`ec.advance(120); return 1;`);
      await sleep(300);
      await ev(`$stroke(${JSON.stringify(TRIANGLE.slice(0, -6))}, false); return 1;`);
      await sleep(900);
      await ev(`$stroke(${JSON.stringify(TRIANGLE.slice(-8))}, true); return 1;`);
      await sleep(250);
      if (FRAMES === 1) await ev(`$freeze(); return 1;`);
      await sleep(200);
      await still("perfect");
    },
  },
  burst: {
    about: "a hero burst cut-in, frozen",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await ev(`ec.advance(120); ec.abilities.addEnergy(100); $key("q"); return 1;`);
      await sleep(420);
      if (FRAMES === 1) await ev(`$freeze(); return 1;`);
      await sleep(200);
      await still("burst");
    },
  },
  bossintro: {
    about: "the boss intro card of level 4, with the name written",
    run: (t) => bossCard(4, t, "bossintro"),
  },
  boss: {
    about: "the boss fight of level 4, stepped by hand",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await toBoss(ev);
      await ev(
        `window.requestAnimationFrame = () => 0; ec.battle.skipEntrance(); ec.advance(200); return 1;`,
      );
      await still("boss", "ec.advance(10)");
    },
  },
  "boss-hit": {
    about: "the boss fight of level 4, as Volt's skill lands in the middle of the boss's attack",
    run: (t) => bossBlow("boss-hit", 4, 3, t),
  },
  "ember-boss": {
    about: "the boss fight of level 2, as Ember's skill lands in the middle of the boss's attack",
    run: (t) => bossBlow("ember-boss", 2, 0, t),
  },
  "dragon-hit": {
    about: "the last boss, as Ember's skill lands in the middle of the boss's attack",
    run: (t) => bossBlow("dragon-hit", 8, 0, t),
  },
  tide: {
    about: "signature attack: the tide of level 6",
    async run({ fresh, level, ev, still }) {
      await signature(6, "tide", 92, { fresh, level, ev, still });
    },
  },
  coldsnap: {
    about: "signature attack: the cold snap of level 8",
    async run({ fresh, level, ev, still }) {
      await signature(8, "snap", 40, { fresh, level, ev, still });
    },
  },
  // Interface: the screens around the fight. The HUD itself is the `battle` shot on each view.
  journey: {
    about: "the Journey screen (level select), opened from the title menu",
    async run(tools) {
      await titleScreen(tools, 1, "journey");
    },
  },
  heroes: {
    about: "the Heroes screen (the party guide), opened from the title menu",
    async run(tools) {
      await titleScreen(tools, 2, "heroes");
    },
  },
  options: {
    about: "the Options screen, opened from the title menu",
    async run(tools) {
      await titleScreen(tools, 5, "options");
    },
  },
  pause: {
    about: "the pause screen over a fight in level 4",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await ev(`ec.advance(240); return 1;`);
      await sleep(300);
      await ev(`$key("Escape"); return 1;`);
      await sleep(700);
      await still("pause");
    },
  },
  // The results panels show the numbers of a run; the shots give them those of a typical one.
  win: {
    about: "the level clear panel after level 4, once its story scene is skipped",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await ev(`Object.assign(ec.stats, { steps: 60 * 222, reactions: 18, bursts: 3, damage: 4860 });
        const b = ec.battle; b.wave = b.waves; for (const f of b.foes) f.hp = 0;
        for (let k = 0; k < 40 && b.phase !== "won"; k++) ec.advance(10); return 1;`);
      await sleep(900);
      await ev(`document.querySelector(".story-skip")?.click(); return 1;`);
      await sleep(1400);
      await still("win");
    },
  },
  lose: {
    about: "the defeat panel in level 4",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(4);
      await ev(`ec.advance(240);
        Object.assign(ec.stats, { steps: 60 * 95, reactions: 6, bursts: 1, damage: 1730 });
        ec.battle.baseHp = 0; ec.advance(2); return 1;`);
      await sleep(1400);
      await still("lose");
    },
  },
  tutorial: {
    about: "the first tutorial card of level 1",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await ev(`ec.tutorial.restart(); return 1;`);
      await level(1);
      await ev(`ec.advance(200); return 1;`);
      await sleep(900);
      await still("tutorial");
    },
  },
  // The battle scene: one plain moment per region, every reaction, a heavy hit and a killing blow.
  day: {
    about: "region: a plain battle moment in level 1 (day)",
    async run(t) {
      await region(1, "day", t);
    },
  },
  dusk: {
    about: "region: a plain battle moment in level 3 (dusk)",
    async run(t) {
      await region(3, "dusk", t);
    },
  },
  night: {
    about: "region: a plain battle moment in level 6 (night)",
    async run(t) {
      await region(6, "night", t);
    },
  },
  frost: {
    about: "region: a plain battle moment in level 8 (frost)",
    async run(t) {
      await region(8, "frost", t);
    },
  },
  "day-hit": {
    about: "region: the hero's skill landing on a foe in level 1 (day)",
    async run(t) {
      await regionHit(1, "day-hit", t);
    },
  },
  "dusk-hit": {
    about: "region: the hero's skill landing on a foe in level 3 (dusk)",
    async run(t) {
      await regionHit(3, "dusk-hit", t);
    },
  },
  "night-hit": {
    about: "region: the hero's skill landing on a foe in level 6 (night)",
    async run(t) {
      await regionHit(6, "night-hit", t);
    },
  },
  "frost-hit": {
    about: "region: the hero's skill landing on a foe in level 8 (frost)",
    async run(t) {
      await regionHit(8, "frost-hit", t);
    },
  },
  "marin-hit": {
    about: "hero: Marin's skill landing on the foes of level 3 (dusk)",
    async run(t) {
      await regionHit(3, "marin-hit", t, 1);
    },
  },
  "terra-hit": {
    about: "hero: Terra's skill landing on a foe in level 1 (day)",
    async run(t) {
      await regionHit(1, "terra-hit", t, 2);
    },
  },
  "rime-hit": {
    about: "hero: Rime's skill landing on a foe in level 6 (night)",
    async run(t) {
      await regionHit(6, "rime-hit", t, 4);
    },
  },
  vaporize: {
    about: "reaction: Vaporize (Hydro, then Pyro) on a foe in level 1",
    async run(t) {
      await reaction("vaporize", "water", "fire", t);
    },
  },
  overloaded: {
    about: "reaction: Overloaded (Electro, then Pyro) on a foe in level 1",
    async run(t) {
      await reaction("overloaded", "electro", "fire", t);
    },
  },
  charged: {
    about: "reaction: Electro-Charged (Hydro, then Electro) on a foe in level 1",
    async run(t) {
      await reaction("charged", "water", "electro", t);
    },
  },
  melt: {
    about: "reaction: Melt (Cryo, then Pyro) on a foe in level 1",
    async run(t) {
      await reaction("melt", "ice", "fire", t);
    },
  },
  freeze: {
    about: "reaction: Freeze (Hydro, then Cryo) on a foe in level 1",
    async run(t) {
      await reaction("freeze", "water", "ice", t);
    },
  },
  shatter: {
    about: "reaction: Shatter (Cryo, then Electro) on a foe in level 1",
    async run(t) {
      await reaction("shatter", "ice", "electro", t);
    },
  },
  "field-melt": {
    about: "field: a stroke of fire on a painted wall of ice, far from any foe",
    async run(t) {
      await field(
        "field-melt",
        ICE,
        (c) => `for (let y = ${c.top}; y < ${c.ground}; y++)
        for (let x = ${c.x} - 5; x < ${c.x}; x++) ec.grid.set(x, y, 2, 60);`,
        t,
      );
    },
  },
  "ball-melt": {
    about: "field: a drawn ball of fire flying through a painted wall of ice",
    async run(t) {
      await field(
        "ball-melt",
        ICE,
        (c) => `ec.battle.conjure("circle", "fire", ${c.x} - 16, ${c.ground} - 16, 14, 14);`,
        t,
        14,
      );
    },
  },
  "frozen-melt": {
    about: "reaction: Melt on a foe that Freeze has locked in ice",
    async run(t) {
      await reaction(
        "frozen-melt",
        "water",
        "fire",
        t,
        40,
        6,
        `b.strikeEnemy("ice", 8, b.enemy, false); ec.advance(40);`,
      );
    },
  },
  icebound: {
    about: "the boss of level 2 held in ice by Rime's burst",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(2);
      await toBoss(ev);
      await ev(`window.requestAnimationFrame = () => 0; ec.battle.skipEntrance(); ec.advance(200);
        ec.battle.freezeAll(240); ec.effects.clear(); ec.advance(20); return 1;`);
      await still("icebound", "ec.advance(8)");
    },
  },
  crystallize: {
    about: "reaction: Crystallize (Pyro, then Geo) on a foe in level 1",
    async run(t) {
      await reaction("crystallize", "fire", "geo", t);
    },
  },
  hit: {
    about: "a huge plain hit (no reaction) on a foe in level 1",
    async run(t) {
      await reaction("hit", null, "geo", t, 90);
    },
  },
  defeat: {
    about: "the killing blow on the last foe of a wave in level 1",
    async run(t) {
      await reaction("defeat", null, "fire", t, 60, 3);
    },
  },
  swing: {
    about: "motion: Ember's skill from the step before it, level 1 (use --frames 9)",
    async run({ fresh, level, ev, still }) {
      await fresh();
      await level(1);
      await ev(`window.requestAnimationFrame = () => 0; ec.advance(240);
        for (let k = 0; k < 600 && !ec.abilities.skillReady; k++) ec.advance(1);
        $freeze(); return 1;`); // only the steps asked for
      await still(
        "swing",
        "if (window.$swung) ec.advance(2); else { window.$swung = true; ec.abilities.useSkill(); ec.advance(1); }",
      );
    },
  },
  // Every boss on its title card; the numbers are the levels.
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => [
      `bossintro${lvl}`,
      {
        about: `the boss intro card of level ${lvl}, with the name written`,
        run: (t) => bossCard(lvl, t),
      },
    ]),
  ),
};

/** The title card of the boss of a level, once its name is written. */
async function bossCard(lvl, { fresh, level, ev, still }, name = `bossintro${lvl}`) {
  await fresh();
  await level(lvl);
  await ev(`ec.bossIntro(); return 1;`);
  await sleep(4700);
  await still(name);
}

/** Opens the title menu and the screen at line `index` of it. */
async function titleScreen({ fresh, ev, still }, index, name) {
  await fresh();
  await ev(`$key("Enter"); return 1;`);
  await sleep(1400);
  await ev(`document.querySelectorAll(".title-item")[${index}].click(); return 1;`);
  await sleep(900);
  await still(name);
}

/** A plain battle moment of one level, stepped by hand so it is the same every time. */
async function region(lvl, name, { fresh, level, ev, still }) {
  await fresh();
  await level(lvl);
  await ev(`window.requestAnimationFrame = () => 0; ec.advance(240); return 1;`);
  await still(name, "ec.advance(10)");
}

/**
 * A battle moment of one level at the instant the hero's skill lands: the plain moment, then the
 * skill, then step by step until a foe loses health, then two steps more so the hit is in full
 * swing.
 */
async function regionHit(lvl, name, { fresh, level, ev, still }, who = 0) {
  await fresh();
  await level(lvl);
  await ev(`window.requestAnimationFrame = () => 0; ec.advance(240); const b = ec.battle;
    const health = () => b.foes.reduce((sum, f) => sum + f.hp, 0);
    ${who ? `ec.abilities.select(${who}); ec.advance(40);` : ""}
    // The skill may have to wait (a gap between skills, or a seal from the enemy), and it may do no
    // harm (the enemy has just slipped away): then the next one counts.
    for (let tries = 0, landed = false; tries < 6 && !landed; tries++) {
      for (let k = 0; k < 600 && !ec.abilities.skillReady; k++) ec.advance(1);
      const before = health();
      ec.abilities.useSkill();
      for (let k = 0; k < 3 && health() > before - 4; k++) ec.advance(1);
      landed = health() <= before - 4;
    }
    ec.advance(2); return 1;`);
  await still(name, "ec.advance(4)");
}

/**
 * One element on the foe in front, then a second one that reacts with it (fire comes with Ember's
 * skill, as it does in play), then a few steps so the reaction is in full swing. `first` null skips the aura (a plain hit). `hp` set leaves the foe
 * that much health, so the hit is the killing blow.
 */
async function reaction(
  name,
  first,
  second,
  { fresh, level, ev, still },
  amount = 40,
  steps = 6,
  between = "",
) {
  await fresh();
  await level(1);
  await ev(`window.requestAnimationFrame = () => 0; ec.advance(150); const b = ec.battle;
    for (const f of b.foes) { f.attackSteps = 1e6; f.burstIn = 1e6; }
    ${first ? `b.strikeEnemy("${first}", 8, b.enemy, false); ec.advance(40);` : ""}
    ${between}
    ec.effects.clear();
    ${name === "defeat" ? "for (const f of b.foes) f.hp = 20;" : ""}
    ${
      second === "fire" && first
        ? "for (let k = 0; k < 240 && !ec.abilities.useSkill(); k++) ec.advance(1);"
        : `b.strikeEnemy("${second}", ${amount});`
    }
    ec.advance(${FRAMES > 1 ? 1 : steps}); return 1;`);
  await still(name, "ec.advance(4)");
}

/** A painted wall in the open field of level 1, and what is done to it (`act` gives page code). */
async function field(name, element, act, { fresh, level, ev, still }, steps = 5) {
  await fresh();
  await level(1);
  const place =
    await ev(`window.requestAnimationFrame = () => 0; ec.advance(150); const b = ec.battle;
    for (const f of b.foes) { f.attackSteps = 1e6; f.burstIn = 1e6; }
    const ground = b.groundY; const x = 84; const top = ground - 34;
    for (let y = top; y < ground; y++) for (let k = 0; k < 7; k++) ec.grid.set(x + k, y, ${element});
    ec.advance(4); ec.effects.clear();
    return { x, top, ground };`);
  await ev(`${act(place)} ec.advance(${FRAMES > 1 ? 1 : steps}); return 1;`);
  await still(name, "ec.advance(4)");
}

/** The boss of a level in the middle of an attack of its own, as a hero's skill lands on it. */
async function bossBlow(name, lvl, who, { fresh, level, ev, still }) {
  await fresh();
  await level(lvl);
  await toBoss(ev);
  await ev(`window.requestAnimationFrame = () => 0; ec.battle.skipEntrance(); ec.advance(200);
    ec.abilities.select(${who}); ec.advance(40);
    for (let k = 0; k < 600 && !ec.abilities.skillReady; k++) ec.advance(1);
    const hp = () => ec.battle.enemy.hp;
    const before = hp(); ec.abilities.useSkill();
    for (let k = 0; k < 40 && hp() > before - 8; k++) ec.advance(1);
    ec.advance(2); return 1;`);
  await still(name, "ec.advance(4)");
}

/** Ends the normal waves of the current level and lets the boss arrive. */
async function toBoss(ev) {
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
}

async function signature(lvl, kind, steps, { fresh, level, ev, still }) {
  await fresh();
  await level(lvl);
  await toBoss(ev);
  await ev(`window.requestAnimationFrame = () => 0; const b = ec.battle; b.skipEntrance();
    b.enemy.attackSteps = 1e6; b.enemy.burstIn = 1e6; b.enemy.ultIn = -1;
    ec.effects.clear(); ec.advance(130); ec.hero.x = 62;
    b.startSignature(b.enemy, "${kind}"); ec.advance(${FRAMES > 1 ? Math.max(0, steps - 30) : steps}); return 1;`);
  await still(kind === "snap" ? "coldsnap" : kind, "ec.advance(8)");
}

if (has("list")) {
  for (const [name, s] of Object.entries(SHOTS)) console.log(`${name.padEnd(12)} ${s.about}`);
  process.exit(0);
}

function findBrowser() {
  const candidates = [
    process.env.BROWSER,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/microsoft-edge",
    "/usr/bin/google-chrome",
  ];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error("no Edge or Chrome found; set BROWSER to its path");
  return found;
}

mkdirSync(OUT, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "ec-shotset-"));
const browser = spawn(
  findBrowser(),
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    `--window-size=${VIEW.width},${VIEW.height}`,
    "--autoplay-policy=no-user-gesture-required",
    "--mute-audio",
    "--hide-scrollbars",
    "--no-first-run",
    // Edge looks for updates of its parts in the first minute. While it does, a page without a window
    // can fall to one frame a second and stay there, with the page itself idle.
    "--disable-component-update",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-default-apps",
    // More switches for the browser, for example --force_high_performance_gpu to draw on the graphics
    // card of a laptop with two chips. Measure frame time without it: most players have no such card.
    ...(process.env.EC_BROWSER_ARGS ?? "").split(" ").filter(Boolean),
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const [port] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n");
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // The browser is still starting.
    }
    await sleep(200);
  }
  throw new Error("the browser did not start");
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
async function capture() {
  return (await send("Page.captureScreenshot", { format: "png" })).data;
}
function save(name, base64) {
  writeFileSync(join(OUT, name), Buffer.from(base64, "base64"));
  console.log("saved", join(OUT, name));
}
/** Several frames side by side at half size, three to a row. */
async function sheet(frames) {
  const url = await ev(`
    const srcs = ${JSON.stringify(frames.map((b) => "data:image/png;base64," + b))};
    const imgs = await Promise.all(srcs.map((s) => new Promise((ok) => {
      const i = new Image(); i.onload = () => ok(i); i.src = s; })));
    const w = Math.round(imgs[0].width / 2), h = Math.round(imgs[0].height / 2);
    const cols = Math.min(3, imgs.length), rows = Math.ceil(imgs.length / cols), gap = 4;
    const c = document.createElement("canvas");
    c.width = cols * w + (cols - 1) * gap; c.height = rows * h + (rows - 1) * gap;
    const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
    imgs.forEach((im, k) => g.drawImage(im, (k % cols) * (w + gap), Math.floor(k / cols) * (h + gap), w, h));
    return c.toDataURL("image/png");`);
  return url.split(",")[1];
}
async function still(name, step) {
  if (FRAMES === 1) return save(`${name}.png`, await capture());
  const frames = [];
  for (let i = 0; i < FRAMES; i++) {
    if (i) {
      if (step) await ev(`${step}; return 1;`);
      else await sleep(EVERY);
    }
    frames.push(await capture());
  }
  save(`${name}-strip.png`, await sheet(frames));
}
async function waitFor(cond, ms = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await ev(`return !!(${cond});`).catch(() => false)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${cond}`);
}
async function fresh() {
  await send("Page.navigate", { url: GAME });
  await waitFor("window.ec && window.ec.play");
  await sleep(400);
  await ev(PAGE_HELPERS);
}
async function level(n) {
  await ev(`ec.play(${n}); return 1;`);
  await sleep(600);
  await ev(`document.querySelector(".story-skip")?.click(); return 1;`);
  await sleep(900);
}

let failed = 0;
try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: VIEW.width,
    height: VIEW.height,
    deviceScaleFactor: 1,
    mobile: VIEW.mobile,
  });
  if (VIEW.mobile)
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  // A headless tab can count as hidden, which pauses the game; this keeps it in focus.
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });

  if (PAGE) {
    const yt = PAGE.match(
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/,
    );
    const stops = (opt("at", "") || "").split(",").filter(Boolean).map(Number);
    for (const s of stops.length ? stops : [0]) {
      const url = yt
        ? `https://www.youtube.com/embed/${yt[1]}?start=${s}&autoplay=1&mute=1&controls=0&rel=0&playsinline=1`
        : PAGE;
      await send("Page.navigate", { url });
      await sleep(Number(opt("wait", yt ? 6000 : 3000)));
      save(`${opt("name", yt ? yt[1] : "page")}-${s}.png`, await capture());
    }
  } else {
    // Unlock every level in this throwaway profile so any stage can be shown.
    await send("Page.navigate", { url: GAME });
    await waitFor("window.ec");
    await ev(
      `localStorage.setItem("ec-progress", JSON.stringify({ unlocked: 8, stars: {} })); return 1;`,
    );
    const only = opt("only", null)?.split(",").filter(Boolean);
    for (const name of only ?? Object.keys(SHOTS)) {
      const s = SHOTS[name];
      if (!s) {
        console.error(`unknown shot "${name}" (see --list)`);
        failed++;
        continue;
      }
      try {
        await s.run({ fresh, level, ev, still });
      } catch (e) {
        console.error(`shot ${name} failed: ${e.message}`);
        failed++;
      }
    }
  }
} finally {
  // Closing through the protocol ends every process of the browser, so the profile can go.
  void send("Browser.close");
  await sleep(1500);
  ws.close();
  browser.kill();
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    // The browser still holds a file; the system clears its temporary folder by itself.
  }
}
process.exit(failed ? 1 : 0);
