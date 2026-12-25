// The scenes behind the Heroes screen: each hero stands on a canvas painted in their own element, a
// wall of flame, a rising sea, a fan of crystal, a storm, a range of ice. All are painted here at the
// hero's pixel size, in the three tones of the element and shades of them, with hard edges between
// the tones, once when a page is turned to for the first time.

import type { CharacterId } from "../game/party/characters";
import { mix } from "../gfx/color";
import type { Tone } from "../gfx/palette";
import { el } from "./dom";
import { stepped } from "./pixelstage";

export const STAGE = {
  w: 480,
  h: 270,
  /** The column the hero stands at, and the row of the ground under their feet. */
  x: 150,
  ground: 200,
} as const;

const NIGHT = 0x0b0a1c;

/** The element's tones, from the dark of the sky to its brightest light. */
interface Shades {
  ink: number;
  dusk: number;
  low: number;
  deep: number;
  main: number;
  hi: number;
}

function shadesOf(tone: Tone): Shades {
  return {
    ink: mix(tone.deep, NIGHT, 0.86),
    dusk: mix(tone.deep, NIGHT, 0.68),
    low: mix(tone.deep, NIGHT, 0.4),
    deep: tone.deep,
    main: tone.main,
    hi: tone.hi,
  };
}

/** A fixed number from 0 to 1 for a pair of whole numbers. */
function fixed(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** A saw of teeth from 0 to 1 and back, one tooth to each `long` columns. */
export function teeth(x: number, long: number, shift: number): number {
  const at = x / long + shift;
  return 1 - Math.abs((at - Math.floor(at)) * 2 - 1);
}

type Put = (x: number, y: number, color: number) => void;

/** Columns of flame: tall at the sides and behind the hero, each leaning in the draught. */
function flames(put: Put, s: Shades): void {
  const layers = [
    { tall: 158, color: s.low, rim: mix(s.low, s.deep, 0.5), long: 47, shift: 0.2, sway: 9 },
    { tall: 122, color: mix(s.low, s.deep, 0.75), rim: s.main, long: 37, shift: 0.55, sway: 8 },
    { tall: 84, color: mix(s.deep, s.main, 0.6), rim: s.main, long: 29, shift: 0.1, sway: 6 },
    { tall: 40, color: s.main, rim: s.hi, long: 23, shift: 0.7, sway: 4 },
  ];
  for (const { tall, color, rim, long, shift, sway } of layers)
    for (let x = 0; x < STAGE.w; x++)
      for (let up = 0; up < tall; up++) {
        const lean = x + Math.sin(up * 0.055 + shift * 9) * sway * (up / tall);
        const tooth = Math.floor(lean / long + shift);
        const own = 0.52 + 0.48 * fixed(tooth, tall);
        const lick = teeth(lean, long, shift) ** 1.35 * own + teeth(lean, long / 2.7, shift) * 0.12;
        const under = lick * tall - up;
        if (under <= 0) continue;
        // A bright rim, and streaks of the rim's color running up through the flame.
        const streak =
          under > 9 && teeth(lean, 11, tall / 7) > 0.82 && fixed(tooth, up >> 4) > 0.45;
        put(x, STAGE.ground - up, under < 5 || streak ? rim : color);
      }
  for (let k = 0; k < 90; k++) {
    const x = Math.floor(fixed(k, 1) * STAGE.w);
    const y = Math.floor(fixed(k, 2) * (STAGE.ground - 20));
    const color = k % 3 === 0 ? s.hi : s.main;
    put(x, y, color);
    if (k % 4 === 0) {
      put(x + 1, y, color);
      put(x, y + 1, s.deep);
      put(x + 1, y + 1, s.deep);
    }
  }
}

/** Seas one behind the other, with pointed crests, foam along them and lines of the current. */
function seas(put: Put, s: Shades): void {
  const layers = [
    { base: 92, high: 54, long: 118, shift: 0.12, body: s.low, line: s.deep, foam: s.main },
    { base: 58, high: 46, long: 92, shift: 0.62, body: s.deep, line: s.main, foam: s.hi },
    { base: 20, high: 34, long: 70, shift: 0.3, body: s.main, line: s.hi, foam: 0xffffff },
  ];
  for (const { base, high, long, shift, body, line, foam } of layers) {
    // A crest leans over to one side: its back is long and its face is short.
    const crest = (x: number): number => {
      const at = x / long + shift;
      const u = at - Math.floor(at);
      const own = 0.7 + 0.3 * fixed(Math.floor(at), long);
      return base + high * own * (u < 0.72 ? (u / 0.72) ** 2.1 : ((1 - u) / 0.28) ** 1.5);
    };
    for (let x = 0; x < STAGE.w; x++) {
      const top = Math.round(crest(x));
      for (let up = 0; up <= top; up++) {
        const under = top - up;
        const bubble = under < 7 && fixed(x >> 1, (up >> 1) + long) > 0.35 + under * 0.09;
        const current = under > 7 && (under + (x >> 4)) % 13 === 0 && fixed(x >> 3, under) > 0.3;
        put(x, STAGE.ground - up, under < 2 || bubble ? foam : current ? line : body);
      }
      // Spray flies off the crest.
      if (fixed(x, long) > 0.86) put(x, STAGE.ground - top - 3 - Math.floor(fixed(x, 7) * 9), foam);
    }
  }
}

/** Crystals growing out of the ground in a fan around the hero, each cut into three faces. */
function crystals(put: Put, s: Shades): void {
  const shard = (at: number, wide: number, tall: number, lean: number, faces: number[]): void => {
    for (let up = 0; up < tall; up++) {
      const t = up / tall;
      const half = wide * (t < 0.74 ? 0.72 + t * 0.38 : (1 - t) * 3.85);
      const middle = at + lean * up;
      for (let x = Math.ceil(middle - half); x <= middle + half; x++) {
        const u = (x - middle) / Math.max(1, half);
        const ridge = Math.abs(x - (middle - half * 0.25)) < 0.6;
        const edge = x - (middle - half) < 1 || (t > 0.74 && u < -0.6);
        const face = u < -0.25 ? 0 : u < 0.45 ? 1 : 2;
        put(x, STAGE.ground - up, edge || ridge ? faces[3]! : faces[face]!);
      }
    }
  };
  for (let k = 0; k < 17; k++) {
    const x = k * 30 + fixed(k, 3) * 12;
    shard(x, 13 + fixed(k, 4) * 7, 70 + fixed(k, 5) * 62, (x - STAGE.x) / 520, [
      s.low,
      s.dusk,
      s.ink,
      s.deep,
    ]);
  }
  for (const [dx, wide, tall, lean] of [
    [-6, 17, 168, -0.03],
    [-44, 14, 138, -0.26],
    [38, 15, 146, 0.24],
    [-84, 12, 96, -0.42],
    [82, 12, 104, 0.42],
    [-122, 10, 60, -0.5],
    [126, 11, 66, 0.5],
    [176, 13, 88, 0.2],
    [232, 11, 64, 0.3],
    [286, 14, 98, 0.16],
  ] as const)
    shard(STAGE.x + dx, wide, tall, lean, [s.main, s.deep, s.low, s.hi]);
}

/** Banks of cloud, and lightning running from them into the ground. */
function storm(put: Put, s: Shades): void {
  const bolt = (from: number, to: number, start: number, end: number, seed: number): void => {
    let x = from;
    for (let y = start; y <= end; y++) {
      // A new turn every few rows, always drawn back toward the foot of the bolt.
      const leg = Math.floor(y / 9);
      const pull = (to - x) / Math.max(4, end - y);
      x += pull + (fixed(leg, seed) - 0.5) * 3.4;
      const wide = seed < 10 ? 3 : 1;
      for (let k = -wide; k <= wide; k++)
        put(Math.round(x) + k, y, Math.abs(k) < wide ? (seed < 10 ? 0xffffff : s.hi) : s.main);
      if (seed < 10 && y % 41 === 20 && y < end - 30)
        bolt(x, x + (fixed(y, seed) - 0.5) * 130, y, y + 34 + fixed(seed, y) * 26, seed + 10 + y);
    }
  };
  const hill = (x: number): number => 34 + teeth(x, 96, 0.3) * 26 + teeth(x, 31, 0.1) * 7;
  for (let x = 0; x < STAGE.w; x++)
    for (let up = 0; up < hill(x); up++)
      put(x, STAGE.ground - up, up > hill(x) - 2 ? s.deep : s.low);
  bolt(122, 92, 24, STAGE.ground, 1);
  bolt(184, 214, 22, STAGE.ground, 4);
  bolt(330, 316, 34, STAGE.ground - 30, 6);
  bolt(52, 22, 40, STAGE.ground - 40, 2);
  const banks = [
    { low: 70, color: s.dusk, edge: s.low, size: 44 },
    { low: 48, color: s.low, edge: s.deep, size: 34 },
    { low: 28, color: mix(s.low, s.deep, 0.6), edge: s.main, size: 26 },
  ];
  banks.forEach(({ low, color, edge, size }, n) => {
    for (let x = 0; x < STAGE.w; x++) {
      const at = x / size + n * 0.37;
      const u = (at - Math.floor(at)) * 2 - 1;
      const foot = low - 16 + Math.sqrt(1 - u * u) * (10 + fixed(Math.floor(at), n) * 12);
      for (let y = 0; y < foot; y++) put(x, y, y > foot - 2 ? edge : color);
    }
  });
}

/** Ranges of ice, the side toward the light bright and the other in shade, under falling snow. */
function ice(put: Put, s: Shades): void {
  const ranges = [
    { tall: 150, long: 122, shift: 0.02, lit: s.deep, dark: s.low, cap: s.main },
    { tall: 98, long: 83, shift: 0.52, lit: s.main, dark: s.deep, cap: s.hi },
    { tall: 40, long: 47, shift: 0.2, lit: s.hi, dark: s.main, cap: 0xffffff },
  ];
  for (const { tall, long, shift, lit, dark, cap } of ranges)
    for (let x = 0; x < STAGE.w; x++) {
      const at = x / long + shift;
      const peak = Math.floor(at);
      const own = 0.62 + 0.38 * fixed(peak, long);
      const rough = teeth(x, 13, shift) * 0.05 + teeth(x, 5, 0) * 0.025;
      const top = Math.round((teeth(x, long, shift) * own + rough) * tall);
      for (let up = 0; up < top; up++) {
        // The ridge between light and shade runs down from the peak in a zigzag.
        const under = own * tall - up;
        const ridge = 0.5 + ((teeth(up, 22, 0) - 0.5) * 9) / long;
        const left = at - peak < ridge;
        const snow = under < 20 + teeth(x, 9, shift) * 14;
        const crack = !left && (up + x) % 17 === 0 && fixed(x >> 2, up >> 2) > 0.5;
        put(x, STAGE.ground - up, snow && left ? cap : left || crack ? lit : dark);
      }
    }
  for (let k = 0; k < 150; k++) {
    const x = Math.floor(fixed(k, 8) * STAGE.w);
    const y = Math.floor(fixed(k, 9) * STAGE.ground);
    put(x, y, s.hi);
    if (k % 5 === 0)
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        put(x + a, y + b, s.main);
  }
}

const SCENES: Record<CharacterId, (put: Put, s: Shades) => void> = {
  pyro: flames,
  hydro: seas,
  geo: crystals,
  electro: storm,
  cryo: ice,
};

/** How much of the dark lies over the whole scene. */
const BEHIND = 0.42;
/** The calm light around the hero: how far it reaches, and how far it swallows what stands in it. */
const CALM = { from: 34, to: 92, share: 0.66 } as const;

const kept = new Map<CharacterId, HTMLCanvasElement>();

/** The scene of a hero. It is painted once and kept. */
export function heroScene(id: CharacterId, tone: Tone): HTMLCanvasElement {
  const had = kept.get(id);
  if (had) return had;
  const { w, h, ground } = STAGE;
  const canvas = el("canvas", "hero-scene");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const s = shadesOf(tone);
  const pixels = new Uint32Array(w * h);
  const put: Put = (x, y, color) => {
    if (x >= 0 && y >= 0 && x < w && y < h) pixels[y * w + x] = color;
  };
  // The sky: dark on top, with the element's light low over the ground and in a disc behind the hero.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const far = Math.hypot(x + 0.5 - STAGE.x, y + 0.5 - (ground - 66));
      const sky = mix(s.ink, s.dusk, stepped(y / ground, x, y, 5));
      put(x, y, far < 78 ? s.deep : far < 82 ? s.low : far < 112 ? mix(s.dusk, s.low, 0.5) : sky);
    }
  SCENES[id](put, s);
  // The ground: a lit edge, then earth that goes dark in a few steps.
  for (let y = ground; y < h; y++)
    for (let x = 0; x < w; x++) {
      const deep = y - ground;
      const edge = deep < 2 + (fixed(x >> 1, 21) > 0.6 ? 1 : 0);
      const stone = fixed(x >> 2, (y >> 1) + 40) > 0.94;
      const earth = mix(s.low, s.ink, stepped(deep / 34, x, y, 5));
      put(x, y, edge ? s.main : stone && deep < 30 ? mix(earth, s.deep, 0.45) : earth);
    }
  const glow = mix(s.deep, s.main, 0.3);
  const image = ctx.createImageData(w, h);
  for (let k = 0; k < pixels.length; k++) {
    // The scene stays a step behind the hero, who is the brightest thing in it, and sinks into the
    // dark away from them.
    const x = k % w;
    const away = Math.max(0, Math.abs(x - STAGE.x) - 96) / 230;
    const y = Math.floor(k / w);
    let color = mix(pixels[k]!, s.ink, Math.min(0.78, BEHIND + away));
    if (y < ground) {
      const far = Math.hypot(x + 0.5 - STAGE.x, y + 0.5 - (ground - 50));
      const near = 1 - (far - CALM.from) / (CALM.to - CALM.from);
      color = mix(color, glow, CALM.share * stepped(near, x, y, 3));
    }
    image.data[k * 4] = (color >> 16) & 255;
    image.data[k * 4 + 1] = (color >> 8) & 255;
    image.data[k * 4 + 2] = color & 255;
    image.data[k * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  kept.set(id, canvas);
  return canvas;
}

/** Small pictures of 12 by 12 pixels: `o` is the light tone, `#` the main one, `x` the deep one. */
const ICON_ROWS = {
  pyro: ".....o......|....oo......|....o#......|...o##.#....|..o###.##...|..o#####x...|.o##oo##x...|.o#oooo#xx..|.##oooo##x..|.x#oooo#xx..|..x#oo#xx...|...xxxxx....",
  hydro:
    ".....o......|.....o#.....|....oo#.....|....o##.....|...oo##x....|...o###x....|..oo###xx...|..o####xx...|..o#o##xx...|..##o##xx...|...####x....|....xxx.....",
  geo: "....oooo....|...oo##xx...|..oo####xx..|.oo#oo##xxx.|.o##oo##xxx.|.o#######xx.|.########xx.|.########xx.|..######xx..|...####xx...|....##xx....|.....xx.....",
  electro:
    "......ooo...|.....oo#....|....oo#.....|...oo#......|..oo#oooo...|..ooooo#x...|.....o#x....|....o#x.....|....o#......|...o#.......|...#x.......|..x.........",
  cryo: ".....oo.....|..o..##..o..|..##.##.##..|...##oo##...|..#.#oo#.#..|oo##oooo##oo|oo##oooo##oo|..#.#oo#.#..|...##oo##...|..##.##.##..|..o..##..o..|.....oo.....",
  burst:
    ".....oo.....|.....oo.....|....o##o....|....o##o....|..oo####oo..|oo########oo|oo########oo|..oo####oo..|....o##o....|....o##o....|.....oo.....|.....oo.....",
  charge:
    ".....oo.....|....oo##....|...oo####...|..oo######..|.oo##oo####.|....oo##....|....o###....|....o##x....|............|....x##x....|............|....x##x....",
  brush:
    ".........oo.|........oo#.|.......oo#..|......oo#...|.....oo#....|...xxo#.....|..#xxx......|.####x......|.o###.......|o###........|oo..........|............",
} as const;
export type IconName = keyof typeof ICON_ROWS;

export function iconRows(name: IconName): string[] {
  return ICON_ROWS[name].split("|");
}

export function pixelIcon(name: IconName, tone: Tone): HTMLCanvasElement {
  const canvas = el("canvas", "pixel-icon");
  canvas.width = canvas.height = 12;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const colors: Record<string, number> = { o: tone.hi, "#": tone.main, x: tone.deep };
  iconRows(name).forEach((row, y) =>
    [...row].forEach((dot, x) => {
      const color = colors[dot];
      if (color === undefined) return;
      ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}
