import { CONFIG } from "../config";
import { Rng } from "../core/rng";
import { mix, pack } from "./color";

export type Stage = "day" | "dusk" | "night" | "frost";

/** Day for the first waves, then golden hour, then night for the last ones. */
export function stageForWave(wave: number, waves: number): Stage {
  const t = wave / waves;
  if (t <= 0.4) return "day";
  if (t <= 0.8) return "dusk";
  return "night";
}

export interface Scenery {
  stage: Stage;
  /**
   * The backdrop and the floor, painted at the sprites' pixel size: `scale` pixels to a grid cell
   * each way, row by row. Empty cells of the grid and the floor show it.
   */
  picture: Uint32Array;
  /** Pixels of the picture to one grid cell, each way. */
  scale: number;
  /** The picture at one pixel per grid cell, each the mean of its block, for small copies. */
  background: Uint32Array;
  /** The same for the floor, the rows from groundY down. */
  floor: Uint32Array;
  /** Color for small drifting lights, matching the stage. */
  moteColor: string;
  /** The color the sky sinks into during a boss fight (see Renderer.setMood). */
  moodColor: string;
}

interface Palette {
  skyTop: number;
  skyBottom: number;
  cloud: number;
  cloudShade: number;
  rock: number;
  rockLit: number;
  hillFar: number;
  hillNear: number;
  treeDark: number;
  treeLight: number;
  grass: number;
  grassDark: number;
  dirt: number;
  dirtDark: number;
  /** Small flowers in the grass. */
  flowers: readonly number[];
  moteColor: string;
  moodColor: string;
}

// Colors follow docs/art-direction.md: bright painterly day, warm golden hour, navy and teal night.
const PALETTES: Record<Stage, Palette> = {
  day: {
    skyTop: 0x6aa6e2,
    skyBottom: 0xf7f2e6,
    cloud: 0xffffff,
    cloudShade: 0xdbe3f0,
    rock: 0x8c9db6,
    rockLit: 0xbccbde,
    hillFar: 0x93c38a,
    hillNear: 0x6ca872,
    treeDark: 0x3d7a62,
    treeLight: 0x6fae7c,
    grass: 0x8bc470,
    grassDark: 0x6faa62,
    dirt: 0xa08060,
    dirtDark: 0x806548,
    flowers: [0xfff3a0, 0xffffff, 0xffb3c8],
    moteColor: "#fff59d",
    moodColor: "#7a2440",
  },
  dusk: {
    skyTop: 0x4a3a8c,
    skyBottom: 0xf6ab5c,
    cloud: 0xffd2a0,
    cloudShade: 0xc9788a,
    rock: 0x5b4a7a,
    rockLit: 0x8a6a8f,
    hillFar: 0x58704f,
    hillNear: 0x3a5a46,
    treeDark: 0x243b3a,
    treeLight: 0x3f6a50,
    grass: 0x6a9a4a,
    grassDark: 0x4f7f42,
    dirt: 0x7a5236,
    dirtDark: 0x5a3b2a,
    flowers: [0xffd166, 0xff9f7a],
    moteColor: "#ffd166",
    moodColor: "#7a2440",
  },
  night: {
    skyTop: 0x0a1030,
    skyBottom: 0x2b4080,
    cloud: 0x3a4a85,
    cloudShade: 0x242f5e,
    rock: 0x1c2549,
    rockLit: 0x2f3d70,
    hillFar: 0x1c3b45,
    hillNear: 0x12292f,
    treeDark: 0x0d1c24,
    treeLight: 0x1a3a3f,
    grass: 0x2f7a5a,
    grassDark: 0x246650,
    dirt: 0x3f3047,
    dirtDark: 0x2c2234,
    flowers: [0x9fe6f2, 0xb98cff],
    moteColor: "#ffab40",
    moodColor: "#7a2440",
  },
  // The last level: a pale winter sky over snow, ice-blue rock, frosted trees.
  frost: {
    skyTop: 0x7d9cc4,
    skyBottom: 0xe8f1fa,
    cloud: 0xf4f8ff,
    cloudShade: 0xc8d6e8,
    rock: 0x8fa6c4,
    rockLit: 0xe6eef8,
    hillFar: 0xc9d8ea,
    hillNear: 0xa9bfd8,
    treeDark: 0x3d5a6e,
    treeLight: 0xdfeaf5,
    grass: 0xf2f7fc,
    grassDark: 0xd3e1ef,
    dirt: 0x8796ad,
    dirtDark: 0x66748a,
    flowers: [],
    moteColor: "#ffffff",
    moodColor: "#2c4f86", // the dragon's cold, not a red dusk
  },
};

/**
 * Builds the painted backdrop and the floor once per stage, at the sprites' pixel size: the sky in
 * hard bands with dithered seams, lumpy clouds lit from the upper left, a far range in the haze,
 * rock spires with strata, moss and a waterfall, two rows of hills, trees in leafy clumps, and a
 * floor of turf over layered dirt. Everything keeps the old layout, so nothing in the field moves.
 * Each stage is painted once and kept.
 */
export function buildScenery(
  stage: Stage,
  width: number,
  height: number,
  groundY: number,
  scale: number = CONFIG.grid.renderScale,
): Scenery {
  const key = `${stage}:${width}x${height}:${groundY}:${scale}`;
  const kept = painted.get(key);
  if (kept) return kept;
  const pal = PALETTES[stage];
  const k = scale;
  const p: Pic = { px: new Uint32Array(width * k * height * k), w: width * k, h: height * k };
  const rng = new Rng(9001);
  const ground = groundY * k;
  const horizon = (groundY - 8) * k;

  sky(p, pal, ground);
  if (stage === "night") {
    stars(p, rng, horizon);
    moon(p, 78 * k, 20 * k, 7 * k);
  } else if (stage === "dusk") {
    sun(p, 112 * k, (groundY - 18) * k, 9 * k, 0xfff1c9, 0xffd98f, 0xffc07a);
  } else if (stage === "frost") {
    sun(p, 140 * k, 22 * k, 8 * k, 0xfbfdff, 0xe3eefb, 0xffffff);
    snow(p, rng, horizon);
  }

  const clouds: [number, number, number][] = [
    [30, 22, 10],
    [96, 14, 12],
    [150, 26, 9],
    [186, 12, 7],
  ];
  for (const [cx, cy, r] of clouds) cloud(p, cx * k, cy * k, r * k, pal, rng);

  range(p, pal, horizon, ground, stage);
  const spires: [number, number, number][] = [
    [88, 22, 54],
    [118, 14, 36],
    [58, 12, 30],
  ];
  spires.forEach(([cx, w, h], i) => spire(p, cx * k, w * k, h * k, horizon, pal, 40 + i * 7));
  if (stage === "day" || stage === "dusk") {
    waterfall(p, 83 * k - 2, (groundY - 52) * k, horizon, stage === "day" ? 0xe9f7ff : 0xffe3c8);
  }

  hills(p, pal, k, groundY);
  for (const [tx, th] of [
    [44, 16],
    [132, 13],
    [186, 18],
    [6, 20],
  ] as const) {
    tree(p, tx * k, (groundY - 4) * k, th * k, pal, tx);
  }
  floor(p, pal, ground, stage, rng);

  const scenery: Scenery = {
    stage,
    picture: p.px,
    scale: k,
    background: cells(p, k, 0, height),
    floor: cells(p, k, groundY, height - groundY),
    moteColor: pal.moteColor,
    moodColor: pal.moodColor,
  };
  painted.set(key, scenery);
  return scenery;
}

/** Stages already painted, by stage and size. */
const painted = new Map<string, Scenery>();

// Painting -----------------------------------------------------------------------------------------

interface Pic {
  px: Uint32Array;
  w: number;
  h: number;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** The ordered-dither threshold of a pixel, from 0 to 1. */
const bayer = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;

/** A stable random number from 0 to 1 for two whole numbers and a seed. */
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise along one line, from 0 to 1, changing about once per unit. */
function wave(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return hash(i, 0, seed) * (1 - s) + hash(i + 1, 0, seed) * s;
}

function put(p: Pic, x: number, y: number, rgb: number): void {
  if (x >= 0 && y >= 0 && x < p.w && y < p.h) p.px[y * p.w + x] = pack(rgb);
}

/** Moves a pixel toward a color by t (0 to 1). */
function tint(p: Pic, x: number, y: number, rgb: number, t: number): void {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
  const v = p.px[y * p.w + x]!;
  put(p, x, y, mix(((v & 255) << 16) | (v & 0xff00) | ((v >>> 16) & 255), rgb, t));
}

/** A heap of round blobs: for each pixel of its box, how deep it lies in the deepest blob over it
 * (0 outside, 1 at a center) and which way that blob's surface faces there. */
interface Heap {
  x0: number;
  y0: number;
  w: number;
  h: number;
  depth: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
}

function heap(blobs: readonly (readonly [number, number, number])[], squash = 1): Heap {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [bx, by, br] of blobs) {
    x0 = Math.min(x0, Math.floor(bx - br));
    x1 = Math.max(x1, Math.ceil(bx + br));
    y0 = Math.min(y0, Math.floor(by - br / squash));
    y1 = Math.max(y1, Math.ceil(by + br / squash));
  }
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const depth = new Float32Array(w * h);
  const nx = new Float32Array(w * h);
  const ny = new Float32Array(w * h);
  for (const [bx, by, br] of blobs) {
    for (let y = Math.ceil(by - br / squash); y <= by + br / squash; y++) {
      for (let x = Math.ceil(bx - br); x <= bx + br; x++) {
        const dx = x - bx;
        const dy = (y - by) * squash;
        const d = 1 - Math.sqrt(dx * dx + dy * dy) / br;
        const i = (y - y0) * w + (x - x0);
        if (d > depth[i]!) {
          depth[i] = d;
          nx[i] = dx / br;
          ny[i] = dy / br;
        }
      }
    }
  }
  return { x0, y0, w, h, depth, nx, ny };
}

/** Sky: hard bands of color, each dithering into the next over its last rows. */
function sky(p: Pic, pal: Palette, bottom: number): void {
  const bands = 14;
  const colors: number[] = [];
  for (let i = 0; i <= bands; i++) colors.push(pack(mix(pal.skyTop, pal.skyBottom, i / bands)));
  for (let y = 0; y < bottom; y++) {
    const level = (y / (bottom - 1)) * bands;
    const base = Math.floor(level);
    const seam = (level - base - 0.55) / 0.45;
    for (let x = 0; x < p.w; x++) {
      const next = seam > bayer(x, y) ? 1 : 0;
      p.px[y * p.w + x] = colors[Math.min(bands, base + next)]!;
    }
  }
}

/** Stars thinning toward the horizon; a few bright ones wear a small cross. */
function stars(p: Pic, rng: Rng, horizon: number): void {
  for (let i = 0; i < 300; i++) {
    const x = rng.int(p.w);
    const y = Math.floor(Math.pow(rng.next(), 1.6) * horizon * 0.85);
    const b = rng.next();
    if (b > 0.94) {
      put(p, x, y, 0xffffff);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        tint(p, x + dx, y + dy, 0xc8d6ff, 0.55);
      }
    } else {
      tint(p, x, y, b > 0.6 ? 0xeef2ff : 0xa9bbee, b > 0.6 ? 0.85 : 0.55);
    }
  }
}

/** A crescent moon with a few craters, the dark part faintly lit, in a soft halo. */
function moon(p: Pic, cx: number, cy: number, r: number): void {
  const halo = r * 1.7;
  const cutX = cx + r * 0.45;
  const cutY = cy - r * 0.3;
  const cut = r * 0.86;
  const craters: [number, number, number][] = [
    [-0.55, 0.12, 0.16],
    [-0.32, -0.5, 0.1],
    [-0.7, -0.22, 0.09],
    [-0.22, 0.58, 0.12],
    [-0.48, 0.45, 0.07],
  ];
  for (let y = Math.floor(cy - halo); y <= cy + halo; y++) {
    for (let x = Math.floor(cx - halo); x <= cx + halo; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > halo) continue;
      if (d > r) {
        const a = 1 - (d - r) / (halo - r);
        if (a * a > bayer(x, y)) tint(p, x, y, 0x6f80c0, d < r + 3 ? 0.4 : 0.22);
        continue;
      }
      const inCut = Math.hypot(x - cutX, y - cutY) < cut;
      if (inCut) {
        tint(p, x, y, 0x3a4c8a, 0.45);
        continue;
      }
      let c = d > r - 1.5 ? 0xfffbe6 : 0xf3efd0;
      if (Math.hypot(x - cutX, y - cutY) < cut + 2.5) c = 0xd9d2ae;
      for (const [ox, oy, or] of craters) {
        if (Math.hypot(x - (cx + ox * r), y - (cy + oy * r)) < or * r) c = 0xd6cea6;
      }
      put(p, x, y, c);
    }
  }
}

/** A low sun: a bright core, a warmer rim, and a halo dithered out into the sky. */
function sun(
  p: Pic,
  cx: number,
  cy: number,
  r: number,
  core: number,
  rim: number,
  glow: number,
): void {
  const halo = r * 2;
  for (let y = Math.floor(cy - halo); y <= cy + halo; y++) {
    for (let x = Math.floor(cx - halo); x <= cx + halo; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > halo) continue;
      if (d > r) {
        const a = 1 - (d - r) / (halo - r);
        if (a * a * 0.9 > bayer(x, y)) tint(p, x, y, glow, 0.3 + 0.25 * a);
      } else {
        put(p, x, y, d > r - 3 ? rim : core);
      }
    }
  }
}

/** Snow hanging in the air, mostly single flakes, a few bigger ones. */
function snow(p: Pic, rng: Rng, bottom: number): void {
  for (let i = 0; i < 420; i++) {
    const x = rng.int(p.w);
    const y = rng.int(bottom);
    if (rng.chance(0.12)) {
      put(p, x, y, 0xffffff);
      tint(p, x + 1, y, 0xffffff, 0.5);
      tint(p, x, y + 1, 0xffffff, 0.5);
    } else {
      tint(p, x, y, 0xffffff, 0.75);
    }
  }
}

/**
 * A cumulus cloud: a heap of round puffs, each with its own lit cap, over a flat underside that
 * sinks into shade.
 */
function cloud(p: Pic, cx: number, cy: number, r: number, pal: Palette, rng: Rng): void {
  const puffs: [number, number, number][] = [
    [0, 0, r],
    [-0.95 * r, 0.22 * r, 0.68 * r],
    [0.95 * r, 0.26 * r, 0.62 * r],
    [0.28 * r, -0.42 * r, 0.66 * r],
    [-0.42 * r, -0.28 * r, 0.56 * r],
  ];
  for (let i = 0; i < 6; i++) {
    const t = rng.next() * 2 - 1;
    puffs.push([t * 1.25 * r, -0.12 * r - rng.next() * 0.42 * r, (0.24 + rng.next() * 0.2) * r]);
  }
  const tones = [
    mix(pal.cloud, 0xffffff, 0.5),
    pal.cloud,
    mix(pal.cloud, pal.cloudShade, 0.5),
    pal.cloudShade,
    mix(pal.cloudShade, pal.skyTop, 0.35),
  ].map(pack);
  const base = Math.floor(cy + 0.4 * r);
  const hp = heap(
    puffs.map(([px, py, pr]) => [cx + px, cy + py, pr] as const),
    1.15,
  );
  for (let j = 0; j < hp.h; j++) {
    const y = hp.y0 + j;
    if (y > base || y < 0 || y >= p.h) continue;
    for (let i = 0; i < hp.w; i++) {
      const x = hp.x0 + i;
      const at = j * hp.w + i;
      if (hp.depth[at]! <= 0 || x < 0 || x >= p.w) continue;
      let light = -0.5 * hp.nx[at]! - 0.85 * hp.ny[at]!;
      light -= Math.max(0, (y - (base - 0.3 * r)) / (0.3 * r)) * 0.9;
      const v = light + (bayer(x, y) - 0.5) * 0.25;
      p.px[y * p.w + x] = tones[v > 0.6 ? 0 : v > 0.15 ? 1 : v > -0.3 ? 2 : v > -0.7 ? 3 : 4]!;
    }
  }
}

/** A far mountain range in the haze: a lit rim on the ridge, paler toward its foot. */
function range(p: Pic, pal: Palette, horizon: number, bottom: number, stage: Stage): void {
  const snowy = stage === "frost";
  // Darker than the sky at night, paler than the rock by day.
  const far = mix(pal.skyBottom, pal.rock, stage === "night" ? 0.62 : snowy ? 0.5 : 0.32);
  const rim = pack(mix(far, 0xffffff, 0.2));
  const body = pack(far);
  const foot = pack(mix(far, pal.skyBottom, 0.35));
  const cap = pack(0xf4f8ff);
  for (let x = 0; x < p.w; x++) {
    const n = wave(x / 90, 11) * 0.62 + wave(x / 31, 12) * 0.28 + wave(x / 9, 13) * 0.1;
    const top = Math.round(horizon - 14 - n * 50);
    const capDepth = snowy ? 2 + Math.round(wave(x / 7, 14) * 5 + n * 6) : 0;
    for (let y = top; y < bottom; y++) {
      const d = y - top;
      const haze = (y - (horizon - 30)) / 40;
      let c = d < 1 ? rim : haze > bayer(x, y) ? foot : body;
      if (d < capDepth) c = d < capDepth - 1 || bayer(x, y) < 0.5 ? cap : c;
      p.px[y * p.w + x] = c;
    }
  }
}

/** A tall tower of rock: rough sides, lit from the left, strata seams, moss on top and on ledges. */
function spire(
  p: Pic,
  cx: number,
  w: number,
  h: number,
  base: number,
  pal: Palette,
  seed: number,
): void {
  const edge = mix(pal.rockLit, 0xffffff, 0.22);
  const dark = mix(pal.rock, 0x000000, 0.2);
  const seamDark = mix(pal.rock, 0x000000, 0.34);
  const moss = pal.grass;
  const mossDark = pal.grassDark;
  const lefts: number[] = [];
  const rights: number[] = [];
  // Seams at uneven heights, so the rock reads as layers laid down over time.
  const seam = new Uint8Array(h + 8);
  for (let i = 4; i < h; i += 7 + Math.floor(hash(i, 4, seed) * 10)) seam[i] = 1;
  for (let i = 0; i < h; i++) {
    const y = base - i;
    const half = (w / 2) * (1 - 0.5 * (i / h));
    const ledge = wave(i / 6, seed + 5) > 0.84 ? 4 : 0;
    const left = Math.round(cx - half - ledge + (wave(i / 9, seed) - 0.5) * 7);
    const right = Math.round(cx + half + ledge / 2 + (wave(i / 9, seed + 1) - 0.5) * 7);
    lefts.push(left);
    rights.push(right);
    for (let x = left; x <= right; x++) {
      const u = (x - left) / Math.max(1, right - left);
      // Facets: the light boundary steps around blocks of rock.
      const facet =
        (hash(Math.floor((x - left) / 6), Math.floor((i + (x & 3)) / 9), seed + 6) - 0.5) * 0.3;
      const v = u + facet + (bayer(x, y) - 0.5) * 0.1;
      let c = v < 0.06 ? edge : v < 0.42 ? pal.rockLit : v < 0.8 ? pal.rock : dark;
      const row = i + Math.round((wave(x / 14, seed + 2) - 0.5) * 4);
      if (row >= 0 && seam[row] && wave(x / 8 + row, seed + 7) > 0.28) c = seamDark;
      else if (row >= 1 && seam[row - 1] && v < 0.8) c = mix(c, 0xffffff, 0.12);
      if (hash(x, y, seed) < 0.05) c = mix(c, 0x000000, 0.12);
      put(p, x, y, c);
    }
  }
  // A few cracks running down the face.
  for (let n = 0; n < 4; n++) {
    let i = Math.floor(h * (0.2 + 0.7 * hash(n, 9, seed)));
    let x = Math.round(lefts[i]! + (rights[i]! - lefts[i]!) * (0.25 + 0.5 * hash(n, 8, seed)));
    const len = 8 + Math.floor(hash(n, 7, seed) * 18);
    for (let j = 0; j < len && i > 0; j++, i--) {
      put(p, x, base - i, seamDark);
      if (hash(j, n, seed + 3) < 0.3) x += hash(j, n, seed + 4) < 0.5 ? -1 : 1;
    }
  }
  // Moss on the top, with strands hanging down the sides.
  const top = base - h + 1;
  const tl = lefts[h - 1]!;
  const tr = rights[h - 1]!;
  for (let x = tl - 1; x <= tr + 1; x++) {
    const tuft = Math.floor(hash(x, 1, seed) * 3);
    for (let y = top - tuft; y < top + 4; y++)
      put(p, x, y, y < top - tuft + 1 ? mix(moss, 0xffffff, 0.2) : y > top + 2 ? mossDark : moss);
    if (hash(x, 2, seed) < 0.22) {
      const len = 3 + Math.floor(hash(x, 3, seed) * 12);
      for (let y = top + 4; y < top + 4 + len; y++) put(p, x, y, mossDark);
    }
  }
  // Moss on the ledges.
  for (let i = 1; i < h - 1; i++) {
    const jut = lefts[i - 1]! - lefts[i]!;
    if (jut >= 3) {
      for (let x = lefts[i]!; x < lefts[i]! + jut + 2; x++) {
        put(p, x, base - i, moss);
        put(p, x, base - i + 1, mossDark);
      }
    }
  }
}

/** Water falling from a ledge in streaks, with spray at its foot. */
function waterfall(p: Pic, x: number, top: number, bottom: number, color: number): void {
  const mid = mix(color, 0x88b8e8, 0.35);
  const deep = mix(color, 0x5a86c0, 0.45);
  for (let y = top; y < bottom; y++) {
    for (let c = 0; c < 6; c++) {
      const v = (y + c * 7 + Math.floor(hash(c, 3, 77) * 9)) % 10;
      put(p, x + c, y, c === 0 || c === 5 ? deep : v < 3 ? mid : color);
    }
  }
  for (let c = -1; c < 7; c++) put(p, x + c, top, 0xffffff);
  for (let i = 0; i < 90; i++) {
    const a = hash(i, 1, 78) * Math.PI;
    const d = hash(i, 2, 78) * 12;
    tint(
      p,
      Math.round(x + 3 + Math.cos(a) * d * 1.4),
      Math.round(bottom - Math.sin(a) * d * 0.7),
      0xffffff,
      0.7,
    );
  }
}

/** Two rows of hills: far ones with small trees on the ridge, near ones with grass strokes. */
function hills(p: Pic, pal: Palette, k: number, groundY: number): void {
  const ground = groundY * k;
  const farTop: number[] = [];
  for (let x = 0; x < p.w; x++) {
    const xc = x / k;
    const far = Math.round(
      (groundY - 14 + 4 * Math.sin(xc / 17) + 2 * Math.sin(xc / 7 + 1)) * k +
        (wave(x / 6, 21) - 0.5) * 2,
    );
    farTop.push(far);
    for (let y = far; y < ground; y++) {
      const d = y - far;
      let c =
        d < 1
          ? mix(pal.hillFar, 0xffffff, 0.22)
          : d < 3
            ? mix(pal.hillFar, 0xffffff, 0.1)
            : pal.hillFar;
      if (d > 3 && hash(x, y, 22) < 0.03 + d * 0.002) c = mix(pal.hillFar, 0x000000, 0.1);
      put(p, x, y, c);
    }
  }
  // Small trees along the far ridge.
  const bush = mix(pal.hillFar, pal.treeDark, 0.45);
  const bushLit = mix(bush, pal.treeLight, 0.35);
  for (let x0 = 4; x0 < p.w; x0 += 7 + Math.floor(hash(x0, 0, 23) * 12)) {
    if (hash(x0, 1, 23) < 0.45) continue;
    const r = 2 + Math.floor(hash(x0, 2, 23) * 3);
    const cy = farTop[x0]! - r + 1;
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r + 1) continue;
        put(p, x0 + x, cy + y, x + y < -r * 0.6 ? bushLit : bush);
      }
    }
  }
  for (let x = 0; x < p.w; x++) {
    const xc = x / k;
    const near = Math.round(
      (groundY - 6 + 3 * Math.sin(xc / 11 + 2)) * k + (wave(x / 5, 24) - 0.5) * 2,
    );
    for (let y = near; y < ground; y++) {
      const d = y - near;
      let c = d < 1 ? mix(pal.hillNear, 0xffffff, 0.16) : pal.hillNear;
      const s = hash(x, y >> 1, 25);
      if (d > 1 && s < 0.08) c = mix(pal.hillNear, 0xffffff, 0.08);
      else if (d > 1 && s > 0.9) c = mix(pal.hillNear, 0x000000, 0.1);
      put(p, x, y, c);
    }
  }
}

/** A tree: a trunk with bark, and a crown of leafy clumps lit from the upper left. */
function tree(p: Pic, x: number, baseY: number, h: number, pal: Palette, seed: number): void {
  const bark = mix(pal.dirtDark, pal.treeDark, 0.45);
  const barkLit = mix(bark, 0xffffff, 0.15);
  const barkDark = mix(bark, 0x000000, 0.25);
  const trunkH = Math.round(h * 0.45);
  const tw = Math.max(4, Math.round(h * 0.1));
  for (let y = 0; y < trunkH; y++) {
    const flare = y < 3 ? 3 - y : 0;
    for (let dx = -flare; dx < tw + flare; dx++) {
      const c =
        dx <= 0
          ? barkLit
          : dx >= tw - 1
            ? barkDark
            : hash(dx, y >> 2, seed) < 0.2
              ? barkDark
              : bark;
      put(p, x + dx, baseY - y, c);
    }
  }
  const r = Math.max(14, Math.round(h * 0.36));
  const cx = x + tw / 2;
  const cy = baseY - trunkH - r * 0.45;
  const clumps: [number, number, number][] = [
    [0, 0, r],
    [-0.72 * r, 0.15 * r, 0.6 * r],
    [0.75 * r, 0.2 * r, 0.58 * r],
    [-0.3 * r, -0.7 * r, 0.6 * r],
    [0.38 * r, -0.62 * r, 0.56 * r],
    [0.05 * r, 0.42 * r, 0.6 * r],
  ];
  for (let i = 0; i < 5; i++) {
    const a = hash(i, 5, seed) * Math.PI * 2;
    clumps.push([
      Math.cos(a) * r * 0.95,
      Math.sin(a) * r * 0.8,
      (0.28 + 0.12 * hash(i, 6, seed)) * r,
    ]);
  }
  const mid = mix(pal.treeDark, pal.treeLight, 0.5);
  const deep = mix(pal.treeDark, 0x000000, 0.25);
  const light = pack(pal.treeLight);
  const midP = pack(mid);
  const darkP = pack(pal.treeDark);
  const deepP = pack(deep);
  const hp = heap(clumps.map(([ox, oy, or]) => [cx + ox, cy + oy, or] as const));
  for (let j = 0; j < hp.h; j++) {
    const y = hp.y0 + j;
    if (y < 0 || y >= p.h) continue;
    for (let i = 0; i < hp.w; i++) {
      const x = hp.x0 + i;
      const at = j * hp.w + i;
      if (hp.depth[at]! <= 0 || x < 0 || x >= p.w) continue;
      const below = j + 1 < hp.h && hp.depth[at + hp.w]! > 0;
      const v = -0.55 * hp.nx[at]! - 0.83 * hp.ny[at]! + (hash(x >> 1, y >> 1, seed) - 0.5) * 0.5;
      p.px[y * p.w + x] = !below
        ? deepP
        : v > 0.45
          ? light
          : v > -0.1
            ? midP
            : v > -0.55
              ? darkP
              : deepP;
    }
  }
}

/** The floor: a turf of grass (or snow) with blades over the line, then layered dirt and pebbles. */
function floor(p: Pic, pal: Palette, ground: number, stage: Stage, rng: Rng): void {
  const rows = p.h - ground;
  const hi = mix(pal.grass, 0xffffff, stage === "night" ? 0.12 : 0.22);
  const lip = mix(pal.grassDark, 0x000000, 0.2);
  const snowy = stage === "frost";
  for (let x = 0; x < p.w; x++) {
    const turf = 6 + Math.round(wave(x / 5, 31) * 3) + (hash(x, 1, 31) < 0.15 ? 2 : 0);
    for (let y = 0; y < rows; y++) {
      let c: number;
      if (y < turf) {
        c = y === 0 ? hi : y < 3 ? pal.grass : pal.grassDark;
        const s = hash(x, y >> 1, 32);
        if (!snowy && y > 0 && s < 0.18) c = mix(pal.grass, 0xffffff, 0.1);
        else if (!snowy && y > 1 && s > 0.86) c = mix(pal.grassDark, 0x000000, 0.1);
        if (y === turf - 1) c = lip;
      } else {
        const wobble = (wave(x / 23, 33) - 0.5) * 6;
        const layer = Math.floor((y + wobble) / 7);
        const seam = (y + wobble) / 7 - layer;
        c = layer % 2 ? pal.dirtDark : pal.dirt;
        if (seam > 0.8 && seam - 0.8 > bayer(x, y) * 0.2) c = layer % 2 ? pal.dirt : pal.dirtDark;
        if (y > rows - 8 && bayer(x, y) < (y - (rows - 8)) / 10) c = mix(c, 0x000000, 0.2);
        if (hash(x, y, 34) < 0.03) c = mix(c, 0xffffff, 0.12);
      }
      put(p, x, ground + y, c);
    }
    // Blades of grass over the line, or lumps of snow.
    const b = hash(x, 0, 35);
    if (snowy) {
      const lump = Math.round(wave(x / 4, 36) * 2.4);
      for (let i = 1; i <= lump; i++) put(p, x, ground - i, i === lump ? 0xffffff : pal.grass);
      if (b < 0.04) put(p, x, ground - lump - 1, 0xffffff);
    } else if (b < 0.55) {
      const bh = 1 + Math.floor(b * 7);
      for (let i = 1; i <= bh; i++) put(p, x, ground - i, i === bh ? hi : pal.grass);
      if (b < 0.035 && pal.flowers.length) {
        put(p, x, ground - bh - 1, pal.flowers[Math.floor(hash(x, 2, 35) * pal.flowers.length)]!);
      }
    }
  }
  // Pebbles in the dirt.
  const stone = mix(pal.dirt, 0xffffff, 0.22);
  const stoneLit = mix(pal.dirt, 0xffffff, 0.42);
  const stoneDark = mix(pal.dirtDark, 0x000000, 0.2);
  for (let i = 0; i < 70; i++) {
    const x = rng.int(p.w);
    const y = ground + 12 + rng.int(Math.max(1, rows - 14));
    const rw = 1 + rng.int(3);
    const rh = 1 + rng.int(2);
    for (let dy = -rh; dy <= rh; dy++) {
      for (let dx = -rw; dx <= rw; dx++) {
        if ((dx * dx) / (rw * rw + 0.5) + (dy * dy) / (rh * rh + 0.5) > 1) continue;
        put(p, x + dx, y + dy, dy === rh ? stoneDark : dx + dy < -1 ? stoneLit : stone);
      }
    }
  }
}

/** The picture at one pixel per cell: each cell gets the mean color of its block. */
function cells(p: Pic, k: number, fromRow: number, rows: number): Uint32Array {
  const cols = p.w / k;
  const out = new Uint32Array(cols * rows);
  const n = k * k;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let y = 0; y < k; y++) {
        for (let x = 0; x < k; x++) {
          const v = p.px[((fromRow + cy) * k + y) * p.w + cx * k + x]!;
          r += v & 255;
          g += (v >>> 8) & 255;
          b += (v >>> 16) & 255;
        }
      }
      out[cy * cols + cx] =
        (0xff000000 | (Math.round(b / n) << 16) | (Math.round(g / n) << 8) | Math.round(r / n)) >>>
        0;
    }
  }
  return out;
}
