// Reaction blasts: each elemental reaction on a foe drawn at the sprites' own pixel size (four
// canvas pixels to a cell), with a shape and a light of its own. Overloaded bursts into a ball of
// fire in hard bands of color that cools into smoke, Vaporize boils into puffs of steam, Melt
// spills molten drops, Electro-Charged closes a band of water round it that carries the current,
// Freeze grows crystals behind the foe, Shatter cracks it in a ring of frost (the ice itself is in
// icetomb.ts), and Crystallize raises a ring of gold crystals.
// The light is added on top of the scene, so the foe, the ground, and the sky around it brighten.
//
// Pixels go into one shared buffer and reach the screen at one canvas pixel each, so a blast is as
// fine as the sprites around it. The shapes come from the seed and the age alone, nothing is
// allocated per frame, and nothing here changes the game.

import { CONFIG } from "../config";
import { Rng } from "../core/rng";
import type { ReactionName } from "../game/battle/reactions";

/** Canvas pixels to a cell. */
const S = CONFIG.grid.renderScale;
/** Side of the shared pixel buffer, in canvas pixels. */
export const BUF = 256;
const HALF_MAX = BUF / 2 - 2;
const MAX_BLASTS = 4;
const MAX_SPARKS = 240;

/** 4x4 ordered dither, 0 to 15. */
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t) * (1 - t);
/** Overshoots a little before it settles: crystals and spikes snap into place. */
const easeBack = (t: number): number => {
  const u = t - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};

/** A random number in [0, 1) from a seed and an index, with no state to keep. */
export function hash(seed: number, i: number): number {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A color as the buffer holds it (RGBA bytes, so 0xAABBGGRR on a little-endian machine). */
function pix(rgb: number, alpha = 255): number {
  return ((alpha << 24) | ((rgb & 0xff) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 0xff)) >>> 0;
}
const bands = (list: readonly (readonly [number, number])[]): Uint32Array =>
  Uint32Array.from(list.map(([rgb, a]) => pix(rgb, a)));

// Bands of each blast, hottest (or brightest) first.
const FIRE = bands([
  [0xffffff, 255],
  [0xfff6d8, 255],
  [0xffdf8a, 255],
  [0xffaa55, 255],
  [0xff6a50, 255],
  [0xe04058, 255],
  [0x9c2a50, 255],
]);
const MELT = bands([
  [0xffffff, 255],
  [0xffe6f6, 255],
  [0xffb3e3, 255],
  [0xff8fd8, 255],
  [0xe0559f, 255],
  [0xa8327a, 255],
  [0x6a2058, 255],
]);
const MELT_STEAM = bands([
  [0xf4eef6, 230],
  [0xdcd3e4, 210],
  [0xbfb4cc, 180],
  [0x9e94ae, 140],
]);
const BOIL = bands([
  [0xffffff, 255],
  [0xffe7c4, 255],
  [0xffbe7a, 255],
]);
const STEAM = bands([
  [0xffffff, 255],
  [0xf6f8fb, 250],
  [0xe3e9f0, 240],
  [0xc9d3de, 220],
  [0xaebaca, 180],
]);
const ICE = {
  hi: pix(0xf2fdff),
  light: pix(0xdff8ff),
  mid: pix(0x9fe6f2),
  deep: pix(0x3a6f9a),
  rim: pix(0x0c1c38),
};
const MIST = pix(0xd8f6ff, 150);
const GEM = {
  hi: pix(0xffffff),
  light: pix(0xfff1c4),
  mid: pix(0xffe14d),
  deep: pix(0x8a5a12),
};
const BOLT = { core: pix(0xffffff), glow: pix(0xb98cff, 235) };
const CRACK = { core: pix(0xffffff), glow: pix(0x7dffb8, 235) };

interface Recipe {
  /** Steps the blast lasts. */
  life: number;
  /** Color of its light. */
  light: number;
  /** Strongest light, 0 to 1. */
  peak: number;
  /** Reach of the light, as a multiple of the blast's radius. */
  reach: number;
}

const RECIPES: Record<ReactionName, Recipe> = {
  Overloaded: { life: 46, light: 0xff7a4a, peak: 0.75, reach: 2.6 },
  Vaporize: { life: 50, light: 0xffb26b, peak: 0.5, reach: 2.4 },
  Melt: { life: 44, light: 0xff8fd8, peak: 0.55, reach: 2.6 },
  "Electro-Charged": { life: 44, light: 0xb98cff, peak: 0.5, reach: 2.2 },
  Freeze: { life: 52, light: 0x6fe3ff, peak: 0.5, reach: 2 },
  Shatter: { life: 44, light: 0x7dffb8, peak: 0.55, reach: 2.2 },
  Crystallize: { life: 52, light: 0xffe14d, peak: 0.45, reach: 2 },
};

/** One reaction on screen. Positions are in cells, sizes in canvas pixels. */
export interface Blast {
  readonly name: ReactionName;
  readonly x: number;
  readonly y: number;
  /** Half the foe's width and height. */
  readonly rx: number;
  readonly ry: number;
  /** The blast's main radius. */
  readonly r: number;
  readonly seed: number;
  readonly life: number;
  /**
   * On a boss, a blow comes first and the blast follows it: a ball of fire that opens behind the
   * figure a moment later, without the arcs, bolts and points that would cross the body.
   */
  readonly calm: boolean;
  /** Its ball of fire is painted elsewhere (see strike.ts). */
  readonly bare: boolean;
  /** Below zero it has not gone off yet. */
  age: number;
}

/** Steps between the blow on a boss and its blast. */
const AFTER_BLOW = 1;

/** The main radius of a reaction on a foe of this half size (canvas pixels). */
function radiusOf(name: ReactionName, rx: number, ry: number): number {
  const base = Math.max(rx, ry);
  switch (name) {
    case "Overloaded":
      return Math.min(76, Math.max(40, base * 0.9 + 24));
    case "Melt":
      return Math.min(56, Math.max(16, base * 0.6 + 8));
    default:
      return Math.min(66, Math.max(14, base));
  }
}

// Shared noise: a 64 by 64 tile of smooth value noise in two octaves, built on first use.
const NOISE = 64;
let noiseTile: Float32Array | null = null;
export function tile(): Float32Array {
  if (noiseTile) return noiseTile;
  const rng = new Rng(0x5eed);
  const lattice = (step: number): Float32Array => {
    const n = NOISE / step;
    const v = new Float32Array(n * n);
    for (let i = 0; i < v.length; i++) v[i] = rng.next();
    const out = new Float32Array(NOISE * NOISE);
    const at = (i: number, j: number): number => v[((j + n) % n) * n + ((i + n) % n)]!;
    for (let y = 0; y < NOISE; y++) {
      for (let x = 0; x < NOISE; x++) {
        const gx = Math.floor(x / step);
        const gy = Math.floor(y / step);
        let ax = (x % step) / step;
        let ay = (y % step) / step;
        ax = ax * ax * (3 - 2 * ax);
        ay = ay * ay * (3 - 2 * ay);
        const top = at(gx, gy) + (at(gx + 1, gy) - at(gx, gy)) * ax;
        const bottom = at(gx, gy + 1) + (at(gx + 1, gy + 1) - at(gx, gy + 1)) * ax;
        out[y * NOISE + x] = top + (bottom - top) * ay;
      }
    }
    return out;
  };
  const coarse = lattice(8);
  const fine = lattice(4);
  noiseTile = new Float32Array(NOISE * NOISE);
  for (let i = 0; i < noiseTile.length; i++) noiseTile[i] = coarse[i]! * 0.65 + fine[i]! * 0.35;
  return noiseTile;
}

/** Noise at any point, smoothly between the tile's samples; it wraps around. */
export function noise(tex: Float32Array, x: number, y: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const ax = x - fx;
  const ay = y - fy;
  const x0 = fx & (NOISE - 1);
  const y0 = fy & (NOISE - 1);
  const x1 = (x0 + 1) & (NOISE - 1);
  const y1 = (y0 + 1) & (NOISE - 1);
  const a = tex[y0 * NOISE + x0]!;
  const b = tex[y0 * NOISE + x1]!;
  const c = tex[y1 * NOISE + x0]!;
  const d = tex[y1 * NOISE + x1]!;
  return a + (b - a) * ax + (c - a) * ay + (a - b - c + d) * ax * ay;
}

// Painting into the buffer. Every painter works around the box's center (h, h), in canvas pixels.

function put(o: Uint32Array, h: number, x: number, y: number, color: number): void {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px >= 0 && py >= 0 && px < 2 * h && py < 2 * h) o[py * BUF + px] = color;
}

/** A line of one pixel; with a glow, the empty pixels beside it take the glow color. */
function line(
  o: Uint32Array,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  core: number,
  glow = 0,
): void {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const dy = -Math.abs(ty - y);
  const sx = x < tx ? 1 : -1;
  const sy = y < ty ? 1 : -1;
  let err = dx + dy;
  const side = 2 * h;
  for (;;) {
    if (x >= 1 && y >= 1 && x < side - 1 && y < side - 1) {
      const i = y * BUF + x;
      o[i] = core;
      if (glow) {
        if (o[i - 1] === 0) o[i - 1] = glow;
        if (o[i + 1] === 0) o[i + 1] = glow;
        if (o[i - BUF] === 0) o[i - BUF] = glow;
        if (o[i + BUF] === 0) o[i + BUF] = glow;
      }
    }
    if (x === tx && y === ty) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/**
 * A filled triangle. `fade` from 0 to 1 thins it out in the dither pattern, so a shape can
 * dissolve instead of just vanishing.
 */
function tri(
  o: Uint32Array,
  h: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  color: number,
  fade = 0,
): void {
  const side = 2 * h;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const maxX = Math.min(side - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const maxY = Math.min(side - 1, Math.ceil(Math.max(ay, by, cy)));
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 0.01) return;
  const cut = fade * 16;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const w0 = (bx - px) * (cy - py) - (by - py) * (cx - px);
      const w1 = (cx - px) * (ay - py) - (cy - py) * (ax - px);
      const w2 = (ax - px) * (by - py) - (ay - py) * (bx - px);
      const inside = area > 0 ? w0 >= 0 && w1 >= 0 && w2 >= 0 : w0 <= 0 && w1 <= 0 && w2 <= 0;
      if (inside && BAYER[(((y - h) & 3) << 2) | ((x - h) & 3)]! >= cut) o[y * BUF + x] = color;
    }
  }
}

/** Points of a jagged bolt, by halving it four times (17 points in a shared scratch array). */
const BOLT_PTS = new Float32Array(34);
function bolt(
  o: Uint32Array,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  look: { core: number; glow: number },
  rough = 0.45,
): void {
  const p = BOLT_PTS;
  p[0] = x0;
  p[1] = y0;
  p[32] = x1;
  p[33] = y1;
  for (let step = 16; step >= 2; step >>= 1) {
    const half = step >> 1;
    for (let i = half; i < 17; i += step) {
      const ax = p[(i - half) * 2]!;
      const ay = p[(i - half) * 2 + 1]!;
      const bx = p[(i + half) * 2]!;
      const by = p[(i + half) * 2 + 1]!;
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const off = (hash(seed, i * 7 + step) - 0.5) * len * rough;
      p[i * 2] = (ax + bx) / 2 - (dy / len) * off;
      p[i * 2 + 1] = (ay + by) / 2 + (dx / len) * off;
    }
  }
  for (let i = 0; i < 16; i++) {
    line(o, h, p[i * 2]!, p[i * 2 + 1]!, p[i * 2 + 2]!, p[i * 2 + 3]!, look.core, look.glow);
  }
}

/**
 * A ball of fire in hard bands that grows fast, then cools from the edge inward, rises, breaks
 * into holes, and turns to smoke (or steam).
 */
function fireball(
  o: Uint32Array,
  h: number,
  b: Blast,
  hot: Uint32Array,
  cooled: Uint32Array,
): void {
  const tex = tile();
  const t = b.age / b.life;
  const r = b.r * (0.35 + 0.65 * easeOut(clamp01(t / 0.16)));
  const cool = clamp01((t - 0.16) / 0.84);
  const lift = Math.round(cool * cool * b.r * 0.75);
  const ext = Math.ceil(r * 1.45);
  const ox = hash(b.seed, 1) * 64;
  const oy = hash(b.seed, 2) * 64;
  const side = 2 * h;
  for (let y = -ext; y <= ext; y++) {
    const row = h + y - lift;
    if (row < 0 || row >= side) continue;
    // Noise changes slowly, so one sample serves a block of two by two pixels.
    if (((y + ext) & 1) === 0 || y === -ext) {
      for (let x = -ext, k = 0; x <= ext; x += 2, k++) {
        NOISE_A[k] = noise(tex, (x + ox) * 0.17, (y + oy) * 0.17 + b.age * 0.2);
        NOISE_B[k] =
          cool > 0.05 ? noise(tex, (x + oy) * 0.15 + 17, (y + ox) * 0.15 - b.age * 0.12) : 1;
      }
    }
    for (let x = -ext; x <= ext; x++) {
      const col = h + x;
      if (col < 0 || col >= side) continue;
      const d = Math.sqrt(x * x + y * y) / r;
      if (d > 1.5) continue;
      const n = NOISE_A[(x + ext) >> 1]!;
      const dither = (BAYER[((y & 3) << 2) | (x & 3)]! - 7.5) * 0.004;
      const heat = 1.1 - d + (n - 0.5) * 0.9 - cool * 1.1 + dither;
      if (heat < 0.1) continue;
      if (NOISE_B[(x + ext) >> 1]! < cool * 1.1 - 0.25) continue;
      const k =
        heat > 0.95 ? 0 : heat > 0.8 ? 1 : heat > 0.66 ? 2 : heat > 0.52 ? 3 : heat > 0.38 ? 4 : 5;
      const band = heat > 0.24 ? k : 6;
      // The cool edge turns to smoke first, then the smoke eats in toward the core.
      const smokeFrom = cool < 0.1 ? 7 : cool < 0.22 ? 5 : cool < 0.34 ? 4 : cool < 0.5 ? 3 : 2;
      o[row * BUF + col] =
        band >= smokeFrom ? cooled[Math.min(cooled.length - 1, band - smokeFrom)]! : hot[band]!;
    }
  }
}

/** The ink around an explosion, its smoke from lit to dark, its rubble, and its bolts. */
const INK = pix(0x2a1226);
const SOOT = bands([
  [0xb45a5a, 255],
  [0x7a4058, 255],
  [0x503049, 255],
  [0x38213a, 255],
]);
const RUBBLE = { hi: pix(0xffd9a0), mid: pix(0xb06a4a), deep: pix(0x5a3040) };

/** A disc of one color, clipped to the box, filled row by row. */
function disc(o: Uint32Array, h: number, cx: number, cy: number, r: number, color: number): void {
  const side = 2 * h;
  const y1 = Math.min(side - 1, Math.floor(h + cy + r));
  for (let y = Math.max(0, Math.ceil(h + cy - r)); y <= y1; y++) {
    const dy = y - h - cy;
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    const x0 = Math.max(0, Math.ceil(h + cx - half));
    const x1 = Math.min(side - 1, Math.floor(h + cx + half));
    if (x1 >= x0) o.fill(color, y * BUF + x0, y * BUF + x1 + 1);
  }
}

/** Coarse noise in blocks of two pixels, for the ragged edges between the tones of a fire. */
let grainKept: Float32Array | null = null;
const GRAIN = 128;
function grain(): Float32Array {
  if (grainKept) return grainKept;
  const tex = tile();
  const out = new Float32Array(GRAIN * GRAIN);
  for (let y = 0; y < GRAIN; y++) {
    for (let x = 0; x < GRAIN; x++) {
      out[y * GRAIN + x] =
        0.65 * noise(tex, x * 0.22, y * 0.22) + 0.35 * noise(tex, x * 0.55 + 9, y * 0.55 + 21);
    }
  }
  return (grainKept = out);
}

/**
 * A shock wave in three broken arcs, each thick in its middle and pointed at its ends, so it reads
 * as a wave of air and not as a drawn circle.
 */
function shock(o: Uint32Array, h: number, b: Blast, radius: number, width: number): void {
  const arcs = 3;
  for (let i = 0; i < arcs; i++) {
    const mid = ((i + 0.35 + 0.3 * hash(b.seed, 110 + i)) / arcs) * Math.PI * 2;
    const half = 0.72 + 0.26 * hash(b.seed, 120 + i);
    const steps = Math.ceil(half * 3.4 * radius);
    for (let k = 0; k <= steps; k++) {
      const u = (k / steps) * 2 - 1;
      const w = width * Math.sqrt(1 - u * u) * (1 - 0.35 * Math.abs(u));
      if (w < 1) continue;
      const ca = Math.cos(mid + u * half);
      const sa = Math.sin(mid + u * half);
      for (let d = 0; d < w; d += 0.7) {
        const color = d < w * 0.55 ? FIRE[0]! : d < w * 0.8 ? FIRE[2]! : FIRE[3]!;
        put(o, h, h + ca * (radius - d), h + sa * (radius - d), color);
      }
    }
  }
}

/** A chip of rock: a turning triangle with a notch, dark at its edge and lit from the fire. */
function chip(o: Uint32Array, h: number, x: number, y: number, r: number, turn: number): void {
  for (let pass = 0; pass < 3; pass++) {
    const k = pass === 0 ? r + 1.5 : pass === 1 ? r : r * 0.55;
    const color = pass === 0 ? INK : pass === 1 ? RUBBLE.mid : RUBBLE.hi;
    const cx = h + x - (pass === 2 ? r * 0.2 : 0);
    const cy = h + y - (pass === 2 ? r * 0.25 : 0);
    const px = (a: number, d: number): number => cx + Math.cos(turn + a) * k * d;
    const py = (a: number, d: number): number => cy + Math.sin(turn + a) * k * d;
    tri(o, h, px(0, 1.2), py(0, 1.2), px(1.7, 0.9), py(1.7, 0.9), px(3.6, 1), py(3.6, 1), color);
    tri(o, h, px(0, 1.2), py(0, 1.2), px(3.6, 1), py(3.6, 1), px(5, 0.8), py(5, 0.8), color);
  }
}

/** How far the edge of a lump of fire licks in and out, as a part of its radius. */
const RAGGED = 1.05;
const PUFFS = 13;
const PX = new Float32Array(PUFFS);
const PY = new Float32Array(PUFFS);
const PR = new Float32Array(PUFFS);

/**
 * Overloaded: an explosion with a body. Points of white heat, then lumps of fire with an inked
 * edge that swell, darken to smoke from the outside in and shrink away; a shock wave in thick
 * arcs, fat bolts, and rubble with burning tails fly out of it.
 */
function overloaded(o: Uint32Array, h: number, b: Blast): void {
  const t = b.age / b.life;
  if (!b.calm && t > 0.03 && t < 0.33) {
    const k = (t - 0.03) / 0.3;
    shock(o, h, b, b.r * (1.05 + 0.62 * easeOut(k)), b.r * 0.13 * (1 - k * k) + 1.5);
  }
  // Rubble: thrown out hard, falling back, each piece with a tail of fire while it is hot.
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI * (0.02 + (0.96 * (i + hash(b.seed, 60 + i))) / 10);
    const v = b.r * (0.12 + 0.08 * hash(b.seed, 70 + i));
    const size = 1.5 + b.r * 0.085 * (0.35 + 1.1 * hash(b.seed, 80 + i) ** 2);
    const spot = (age: number, y: boolean): number => {
      const run = (1 - Math.pow(0.94, age)) / 0.06;
      return y ? Math.sin(a) * v * run + 0.06 * age * age : Math.cos(a) * v * run;
    };
    if (t < 0.55) {
      for (let k = 6; k >= 1; k--) {
        const age = b.age - k * 0.8;
        if (age < 0) continue;
        const r = size * (1.45 - k * 0.19) * (1 - t * 1.1);
        if (r > 0.6)
          disc(o, h, spot(age, false), spot(age, true), r, FIRE[k < 2 ? 2 : k < 4 ? 3 : 4]!);
      }
    }
    const left = size * (t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4);
    if (left < 1.2) continue;
    const turn = hash(b.seed, 130 + i) * 6 + b.age * 0.22;
    chip(o, h, spot(b.age, false), spot(b.age, true), left, turn);
  }
  // The points of the first moment: tongues of white fire in an orange rim, no two alike.
  if (!b.calm && t < 0.08) {
    const n = 11;
    const reach = b.r * (1.1 + 0.28 * easeOut(clamp01(t / 0.07)));
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.8 * hash(b.seed, 90 + i)) / n) * Math.PI * 2;
        const len = reach * (0.55 + 0.6 * hash(b.seed, 140 + i)) * (pass ? 0.86 : 1);
        const half = b.r * (0.24 + 0.16 * hash(b.seed, 160 + i)) * (pass ? 0.6 : 1);
        const cx = Math.cos(a);
        const cy = Math.sin(a);
        const color = pass ? FIRE[0]! : FIRE[3]!;
        tri(
          o,
          h,
          h + cx * len,
          h + cy * len,
          h - cy * half,
          h + cx * half,
          h + cy * half,
          h - cx * half,
          color,
        );
      }
    }
  }
  // On a boss the fire is a wheel of flame instead (see strike.ts), which effects.ts sets off.
  if (!b.bare) lumps(o, h, b, t);
}

/** The burning lumps of an explosion, one dark edge around them all. */
function lumps(o: Uint32Array, h: number, b: Blast, t: number): void {
  const rough = grain();
  const grow = easeOut(clamp01((t + 0.03) / 0.16));
  const cool = clamp01((t - 0.1) / 0.62);
  const shrink = 1 - clamp01((t - 0.4) / 0.58) ** 1.6;
  const lift = cool * cool * b.r * 0.7;
  for (let i = 0; i < PUFFS; i++) {
    const outer = i < 9;
    const count = outer ? 9 : 4;
    const a = ((i + 0.8 * hash(b.seed, 10 + i)) / count) * Math.PI * 2;
    const far = outer ? 0.5 + 0.42 * hash(b.seed, 170 + i) : 0.3;
    const away = far * b.r * (0.45 + 0.55 * grow) * (1 + 0.3 * cool);
    PX[i] = Math.cos(a) * away * 1.08;
    PY[i] = Math.sin(a) * away * 0.9 - lift * (0.5 + hash(b.seed, 20 + i));
    const size = outer ? 0.15 + 0.36 * hash(b.seed, 30 + i) ** 1.4 : 0.44;
    PR[i] = b.r * size * (0.4 + 0.6 * grow) * shrink;
  }
  const side = 2 * h;
  const rise = b.age >> 1;
  // First the ink under every lump, then the lumps: the ink shows only around them all. Both
  // follow the same noise, so the edge licks out in tongues and is never a clean circle.
  for (let i = 0; i < PUFFS; i++) {
    const r = PR[i]!;
    if (r <= 1) continue;
    const full = r * 1.22 + 2;
    const y1 = Math.min(side - 1, Math.ceil(h + PY[i]! + full));
    const x1 = Math.min(side - 1, Math.ceil(h + PX[i]! + full));
    for (let y = Math.max(0, Math.floor(h + PY[i]! - full)); y <= y1; y++) {
      const dy = y - h - PY[i]!;
      const row = (((y >> 1) + rise) & (GRAIN - 1)) * GRAIN;
      for (let x = Math.max(0, Math.floor(h + PX[i]! - full)); x <= x1; x++) {
        const dx = x - h - PX[i]!;
        const edge = r * (1 + (rough[row + (x >> 1)]! - 0.5) * RAGGED) + 2;
        if (dx * dx + dy * dy <= edge * edge) o[y * BUF + x] = SOOT[3]!;
      }
    }
  }
  for (let i = 0; i < PUFFS; i++) {
    const r = PR[i]!;
    if (r <= 1) continue;
    const x0 = Math.max(0, Math.floor(h + PX[i]! - r * 1.22));
    const x1 = Math.min(side - 1, Math.ceil(h + PX[i]! + r * 1.22));
    const y0 = Math.max(0, Math.floor(h + PY[i]! - r * 1.22));
    const y1 = Math.min(side - 1, Math.ceil(h + PY[i]! + r * 1.22));
    // Each lump has a heat of its own, and is lit on the side that faces the heart of the blast.
    const tox = -PX[i]!;
    const toy = -(PY[i]! + lift * 0.6);
    const off = Math.hypot(tox, toy) || 1;
    const own = (i < 9 ? 0.34 : 0.74) + 0.22 * hash(b.seed, 180 + i) - cool * 1.3;
    for (let y = y0; y <= y1; y++) {
      const dy = y - h - PY[i]!;
      const row = (((y >> 1) + rise) & (GRAIN - 1)) * GRAIN;
      for (let x = x0; x <= x1; x++) {
        const dx = x - h - PX[i]!;
        const d2 = (dx * dx + dy * dy) / (r * r);
        const n = rough[row + (x >> 1)]! - 0.5;
        const edge = 1 + n * RAGGED;
        if (d2 > edge * edge) continue;
        const facing = (dx * tox + dy * toy) / (off * r);
        // White on the side of the blow only: behind the foe it stays orange, so its shape is seen.
        const behind = clamp01((x - h) / b.r + 0.62) * 0.42;
        const heat = own + facing * 0.26 - d2 * 0.22 + n * 1.25 - behind;
        o[y * BUF + x] =
          heat > 0.8
            ? FIRE[0]!
            : heat > 0.66
              ? FIRE[1]!
              : heat > 0.5
                ? FIRE[2]!
                : heat > 0.3
                  ? FIRE[3]!
                  : heat > 0.08
                    ? FIRE[4]!
                    : heat > -0.1
                      ? FIRE[5]!
                      : SOOT[heat > -0.25 ? 0 : heat > -0.5 ? 1 : heat > -0.8 ? 2 : 3]!;
      }
    }
  }
}

/** Vaporize: puffs of steam boil out of a hot core, drift apart and up, and thin away. */
function vaporize(o: Uint32Array, h: number, b: Blast): void {
  const tex = tile();
  const t = b.age / b.life;
  const spread = easeOut(clamp01(t / 0.3));
  const cool = clamp01((t - 0.3) / 0.7);
  const rise = t * b.r * 0.7;
  const base = b.r;
  const n = 7;
  const cx = PUFF_X;
  const cy = PUFF_Y;
  const cr = PUFF_R;
  let ext = 0;
  for (let i = 0; i < n; i++) {
    const a = ((i + hash(b.seed, 60 + i) * 0.6) / n) * Math.PI * 2;
    const dist = i === 0 ? 0 : (base * (0.35 + 0.5 * hash(b.seed, 70 + i)) + 6) * spread;
    cx[i] = Math.cos(a) * dist;
    cy[i] = Math.sin(a) * dist * 0.7 - rise;
    const r0 = i === 0 ? base * 0.6 + 6 : base * (0.32 + 0.22 * hash(b.seed, 80 + i)) + 5;
    cr[i] = r0 * (0.65 + 0.55 * spread);
    ext = Math.max(ext, Math.abs(cx[i]!) + cr[i]! * 1.3, Math.abs(cy[i]!) + cr[i]! * 1.3);
  }
  ext = Math.min(h - 1, Math.ceil(ext));
  const ox = hash(b.seed, 3) * 64;
  // The nearest puff at each pixel, found by visiting each puff's own square once.
  const side = 2 * ext + 1;
  for (let y = 0; y < side; y++) BEST.fill(99, y * BUF, y * BUF + side);
  for (let i = 0; i < n; i++) {
    const span = cr[i]! * 1.52;
    const inv = 1 / (cr[i]! * cr[i]!);
    const x0 = Math.max(-ext, Math.floor(cx[i]! - span));
    const x1 = Math.min(ext, Math.ceil(cx[i]! + span));
    const y0 = Math.max(-ext, Math.floor(cy[i]! - span));
    const y1 = Math.min(ext, Math.ceil(cy[i]! + span));
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy[i]!;
      const at = (y + ext) * BUF + ext;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx[i]!;
        const m = (dx * dx + dy * dy) * inv;
        if (m < BEST[at + x]!) {
          BEST[at + x] = m;
          NEAR[at + x] = i;
        }
      }
    }
  }
  for (let y = -ext; y <= ext; y++) {
    const row = h + y;
    const at = (y + ext) * BUF + ext;
    if (((y + ext) & 1) === 0) {
      for (let x = -ext, k = 0; x <= ext; x += 2, k++) {
        NOISE_A[k] = noise(tex, (x + ox) * 0.2, (y + ox) * 0.2 + b.age * 0.2);
        NOISE_B[k] = cool > 0.05 ? noise(tex, (x - ox) * 0.2 + 9, (y + ox) * 0.2) : 1;
      }
    }
    for (let x = -ext; x <= ext; x++) {
      const col = h + x;
      const best = BEST[at + x]!;
      if (best > 2.3) continue;
      const near = NEAR[at + x]!;
      const nz = NOISE_A[(x + ext) >> 1]!;
      // Lit from the upper left, so each puff has a bright side and a shaded one.
      const shade = (cx[near]! - x + (cy[near]! - y)) * (0.45 / cr[near]!);
      const dither = (BAYER[((y & 3) << 2) | (x & 3)]! - 7.5) * 0.005;
      const heat = 1.05 - Math.sqrt(best) + (nz - 0.5) * 0.55 - cool * 0.95 + shade + dither;
      if (heat < 0.12) continue;
      if (NOISE_B[(x + ext) >> 1]! < cool * 1.05 - 0.3) continue;
      if (near === 0 && t < 0.2 && heat > 0.62) {
        o[row * BUF + col] = BOIL[heat > 0.95 ? 0 : heat > 0.82 ? 1 : 2]!;
        continue;
      }
      o[row * BUF + col] =
        STEAM[heat > 0.85 ? 0 : heat > 0.7 ? 1 : heat > 0.52 ? 2 : heat > 0.34 ? 3 : 4]!;
    }
  }
}
/** Noise samples for one row of a fire or steam box, one for each pair of pixels. */
const NOISE_A = new Float32Array(BUF);
const NOISE_B = new Float32Array(BUF);
const PUFF_X = new Float32Array(7);
const PUFF_Y = new Float32Array(7);
const PUFF_R = new Float32Array(7);
/** For each pixel of a steam box: how near the nearest puff is, and which puff that is. */
const BEST = new Float32Array(BUF * BUF);
const NEAR = new Uint8Array(BUF * BUF);

/** The water of a charged foe: edge, shade, body, light and gleam. */
const WATER = [0x16375e, 0x2a68ab, 0x3f8fd0, 0x9ddcf8, 0xffffff].map((c) => pix(c));
/** How far the water of a charged foe may fly beyond the foe's box, in pixels. */
const SPRAY = 42;
const LEG = 4;
const TONGUES = 6;
const DRIPS = 16;
/** Places on the band between which the current jumps. */
const POSTS = 9;
/** The tongues of a charged foe's water at the age being painted: where each stands, and how high. */
const TONGUE = new Float32Array(TONGUES * 2);
/** What `band` last worked out: the point on the middle of the water, its normal, its two edges. */
const AT = { x: 0, y: 0, nx: 0, ny: 0, from: 0, to: 0 };

/** Works out the tongues of a charged foe's water for this age, for `band`. */
function tongues(b: Blast): void {
  for (let k = 0; k < TONGUES; k++) {
    const born = k < 3 ? 2 * hash(b.seed, 20 + k) : 5 + 9 * hash(b.seed, 20 + k);
    const life = (b.age + 2 - born) / (14 + 12 * hash(b.seed, 25 + k));
    const up = life <= 0 || life >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(life));
    TONGUE[k * 2] =
      ((k * 2 + 0.9 * hash(b.seed, 30 + k)) / TONGUES) * Math.PI * (k < 3 ? 2 : 2.3) + b.age * 0.1;
    TONGUE[k * 2 + 1] = up * (5 + 13 * hash(b.seed, 35 + k));
  }
}

/**
 * The band of water round a charged foe at angle `a`: where it runs, and how thick it is there. The
 * water runs round the foe in waves of different length, throws tongues that lean the way it flows,
 * and thins out until only the thick parts are left, which then drop.
 */
function band(b: Blast, a: number): void {
  const t = clamp01(b.age / b.life);
  const flow = b.age * 0.055;
  const p = hash(b.seed, 1) * Math.PI * 2;
  const long2 = Math.sin(2 * (a - flow) + p);
  const long3 = Math.sin(3 * (a - flow * 1.4) + p * 3);
  const wave = 0.5 + 0.28 * long2 + 0.17 * long3 + 0.12 * Math.sin(7 * (a - flow * 0.8) + p * 5);
  const full = (12 + 0.07 * Math.max(b.rx, b.ry)) * clamp01((b.age + 3) / 5) * (1 - 0.35 * t);
  const thick = full * (0.25 + Math.max(0, wave)) - 7 * clamp01((t - 0.15) / 0.75);
  let tongue = 0;
  for (let k = 0; k < TONGUES; k++) {
    const high = TONGUE[k * 2 + 1]!;
    if (high <= 0) continue;
    let d = (a - TONGUE[k * 2]!) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    if (d < -0.6 || d > 0.2) continue;
    // A long hollow back and a round front, like a wave about to break.
    const u = d <= 0 ? 1 + d / 0.6 : Math.sqrt(1 - (d / 0.2) ** 2);
    tongue = Math.max(tongue, high * (d <= 0 ? u * u * (1.6 - 0.6 * u) : u));
  }
  // It is no circle: it bulges where the water is thick.
  const out = (0.5 + 0.5 * easeOut(clamp01((b.age + 1) / 6))) * (1 + 0.05 * long3 + 0.04 * long2);
  const rx = Math.min(b.rx + 14, HALF_MAX - 34) * out;
  const ry = Math.min(b.ry + 10, HALF_MAX - 34) * out;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const fall = clamp01((t - 0.6) / 0.4);
  AT.x = cos * rx;
  AT.y = sin * ry + fall * fall * (38 + 18 * long3);
  const long = Math.hypot(cos / rx, sin / ry);
  AT.nx = cos / rx / long;
  AT.ny = sin / ry / long;
  AT.from = -0.45 * thick;
  AT.to = 0.55 * thick + tongue * clamp01(thick / 3);
}

/**
 * Electro-Charged: water that carries a current. A band of it closes round the foe, thick here and
 * thin there, with tongues that break off into drops, and the current runs through it, jumps from
 * place to place and now and then into the foe. It tears into pieces, and late these fall.
 */
function charged(o: Uint32Array, h: number, b: Blast): void {
  const t = clamp01(b.age / b.life);
  const side = 2 * h;
  // The ground stops the water.
  const floor = b.ry - 2;
  const flick = b.seed + (b.age >> 1) * 101;
  // All of it is lit at first, and less and less after that.
  const lit = b.age < 11 ? 0.9 : 0.8 - t * 0.85;
  const put = (x: number, y: number, color: number): void => {
    const px = Math.round(h + x);
    const py = Math.round(h + Math.min(y, floor));
    if (px >= 0 && py >= 0 && px < side && py < side) o[py * BUF + px] = color;
  };

  tongues(b);
  // The band is worked out at every fourth place, and drawn straight through between them.
  const legs = Math.ceil((Math.max(b.rx, b.ry) * 8.5 + 150) / LEG);
  const low = h + floor;
  band(b, 0);
  for (let leg = 0; leg < legs; leg++) {
    const cell = Math.floor((leg / legs) * 40);
    const live = hash(flick, 60 + (cell >> 1)) < lit * 0.5;
    const gleam = hash(b.seed, 90 + cell) > 0.55;
    const { x: x0, y: y0, nx: nx0, ny: ny0, from: from0, to: to0 } = AT;
    band(b, ((leg + 1) / legs) * Math.PI * 2);
    if (to0 - from0 < 2 && AT.to - AT.from < 2) continue;
    for (let k = 0; k < LEG; k++) {
      const u = k / LEG;
      const from = from0 + (AT.from - from0) * u;
      const to = to0 + (AT.to - to0) * u;
      const y = y0 + (AT.y - y0) * u;
      const deep = to - from;
      // What lies under the ground is gone, and so is what has run thin.
      if (deep < 2 || y > floor + 4) continue;
      const x = x0 + (AT.x - x0) * u;
      const nx = nx0 + (AT.nx - nx0) * u;
      const ny = ny0 + (AT.ny - ny0) * u;
      // Light comes from the upper left: it lies on the outer edge there, and on the inner one below.
      const light = -0.55 * nx - 0.83 * ny;
      const above = light > 0.1;
      const shine = 1.4 + deep * 0.3;
      const heart = deep * 0.45;
      // A thread of water is too thin for an edge on both sides.
      const rim = deep > 4.5 ? 1.1 : 0;
      for (let inner = 0; inner <= deep; inner += 0.8) {
        const outer = deep - inner;
        let tone = 2;
        if (outer < 1.4 || inner < rim) tone = 0;
        else if (live && Math.abs(inner - heart) < 0.8) tone = 4;
        else if (above ? outer < shine : inner < 1.1 + deep * 0.22)
          tone = above && gleam && light > 0.45 && outer < 2.8 ? 4 : 3;
        else if (above ? inner < 1.1 + deep * 0.25 : outer < shine) tone = 1;
        // A tongue leans the way the water runs.
        const e = from + inner;
        const lean = e > 0.6 * deep ? (e - 0.6 * deep) * 0.7 : 0;
        const px = Math.round(h + x + nx * e - ny * lean);
        const py = Math.round(Math.min(h + y + ny * e + nx * lean, low));
        if (px >= 0 && py >= 0 && px < side && py < side) o[py * BUF + px] = WATER[tone]!;
      }
    }
  }

  const far = Math.min(Math.max(b.rx, b.ry) + SPRAY, HALF_MAX) - 3;
  for (let k = 0; k < DRIPS; k++) {
    // They leave the band one after another, small ones more often than large ones.
    const born = 1 + 22 * hash(b.seed, 100 + k);
    const age = b.age - born;
    if (age <= 0) continue;
    const a = ((k + hash(b.seed, 115 + k)) / DRIPS) * Math.PI * 2;
    const size = 1.1 + 6 * hash(b.seed, 130 + k) ** 2.4;
    const rx = Math.min(b.rx + 14, HALF_MAX - 34) + 5;
    const ry = Math.min(b.ry + 10, HALF_MAX - 34) + 5;
    const speed = 0.5 + 1.1 * hash(b.seed, 145 + k);
    const vx = Math.cos(a) * speed - Math.sin(a) * 0.7;
    const vy = Math.sin(a) * speed + Math.cos(a) * 0.7 - 0.7;
    // Heavy drops fall sooner than fine spray.
    const pull = 0.09 + 0.012 * size;
    const x = Math.cos(a) * rx + vx * age;
    const y = Math.sin(a) * ry + vy * age + 0.5 * pull * age * age;
    const r = size * (1 - 0.35 * t);
    if (Math.abs(x) + r + 2 > far || y - r - 2 < -far) continue;
    if (y + r > floor) {
      // Where it lands it leaves two flecks for a moment.
      const since = (y + r - floor) / Math.max(0.5, vy + pull * age);
      if (since < 5)
        for (const s of [-1, 1]) {
          put(x + s * (2 + since * 1.3), floor - 1 - since * (4 - since) * 0.6, WATER[3]!);
          put(x + s * (3 + since * 1.3), floor - 1 - since * (4 - since) * 0.6, WATER[2]!);
        }
      continue;
    }
    const down = Math.min(2.2, Math.max(0, vy + pull * age));
    if (r > 1.9) {
      // A tail over it, longer the faster it falls.
      disc(o, h, x - vx * 0.8, y - down * 1.7, r * 0.5 + 1, WATER[0]!);
      disc(o, h, x, y, r + 1.1, WATER[0]!);
      disc(o, h, x - vx * 0.8, y - down * 1.7, r * 0.5, WATER[2]!);
      disc(o, h, x, y, r, WATER[2]!);
      disc(o, h, x + r * 0.2, y + r * 0.35, r * 0.6, WATER[1]!);
      disc(o, h, x - r * 0.2, y - r * 0.15, r * 0.55, WATER[3]!);
      put(x - r * 0.35, y - r * 0.35, WATER[4]!);
    } else {
      disc(o, h, x, y, r + 0.6, WATER[2]!);
      put(x, y, WATER[3]!);
    }
  }

  for (let i = 0; i < POSTS; i++) {
    if (hash(flick, i) >= lit * 0.75) continue;
    const a = ((i + 0.6 * hash(b.seed, 160 + i)) / POSTS) * Math.PI * 2 + b.age * 0.035;
    band(b, a);
    const x0 = AT.x + AT.nx * AT.to * 0.6;
    const y0 = Math.min(floor, AT.y + AT.ny * AT.to * 0.6);
    band(b, a + 0.55 + 0.35 * hash(flick, 20 + i));
    const x1 = AT.x + AT.nx * AT.to * 0.6;
    const y1 = Math.min(floor, AT.y + AT.ny * AT.to * 0.6);
    bolt(o, h, h + x0, h + y0, h + x1, h + y1, flick + i * 17, BOLT, 0.6);
    // Now and then it strikes into the foe.
    if (t < 0.6 && hash(flick, 40 + i) < 0.35)
      bolt(o, h, h + x0, h + y0, h + x0 * 0.25, h + y0 * 0.25, flick + 50 + i, BOLT, 0.6);
  }
}

/** Freeze: a frost mist rings the foe, and thick crystals burst out behind it and snap still. */
function freeze(o: Uint32Array, h: number, b: Blast): void {
  const tex = tile();
  const t = b.age / b.life;
  const fade = clamp01((t - 0.68) / 0.32);
  // The mist: a thin, broken ring just outside the body that spreads and thins.
  const spread = easeOut(clamp01(t / 0.4));
  const outer = 1 + 0.55 * spread;
  const ext = Math.min(h - 1, Math.ceil(Math.max(b.rx, b.ry) * (outer + 0.2)));
  const ox = hash(b.seed, 4) * 64;
  // The cheap tests come first, and the noise is read only where the mist can be.
  for (let y = -ext; y <= ext; y++) {
    const v = (y * y) / (b.ry * b.ry);
    if (v > outer * outer) continue;
    for (let x = -ext; x <= ext; x++) {
      if (BAYER[((y & 3) << 2) | (x & 3)]! < 6) continue;
      const e2 = (x * x) / (b.rx * b.rx) + v;
      if (e2 < 0.9 || e2 > outer * outer) continue;
      const nz = noise(tex, (x + ox) * 0.3, (y + ox) * 0.3 - b.age * 0.15);
      if (nz < 0.45 + fade * 0.5 + (Math.sqrt(e2) - 1) * 0.4) continue;
      o[(h + y) * BUF + h + x] = MIST;
    }
  }
  // Behind the foe: thick crystals that burst out of the ground and out of its back.
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.94 + 1.12 * ((i + 0.5 + (hash(b.seed, 90 + i) - 0.5) * 0.6) / n));
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const grow = easeBack(clamp01((t - hash(b.seed, 100 + i) * 0.05) / 0.09)) * (1 - fade * 0.3);
    if (grow <= 0) continue;
    const edge = Math.hypot(ca * b.rx, sa * b.ry);
    const len = (edge * (0.62 + 0.3 * hash(b.seed, 110 + i)) + 14) * grow;
    const wide = 9 + hash(b.seed, 120 + i) * 8;
    const bx = h + ca * edge * 0.5;
    const by = h + sa * edge * 0.5 + b.ry * 0.25;
    const tx = bx + ca * len;
    const ty = by + sa * len;
    const lx = bx + sa * wide * 0.5;
    const ly = by - ca * wide * 0.5;
    const qx = bx - sa * wide * 0.5;
    const qy = by + ca * wide * 0.5;
    tri(o, h, lx, ly, bx, by, tx, ty, ICE.light, fade);
    tri(o, h, bx, by, qx, qy, tx, ty, ICE.mid, fade);
    if (fade < 0.5) {
      line(o, h, lx, ly, tx, ty, ICE.rim);
      line(o, h, qx, qy, tx, ty, ICE.rim);
      line(o, h, bx, by, tx, ty, ICE.hi);
    }
  }
}

/** Steps in which the ring of frost of a Shatter flies out. */
const FROST_RING = 20;

/** Shatter: bright cracks split the foe. Its shards fly on their own (see icetomb.ts). */
function shatter(o: Uint32Array, h: number, b: Blast): void {
  const t = b.age / b.life;
  const base = Math.max(b.rx, b.ry);
  if (t < 0.12) {
    for (let i = 0; i < 7; i++) {
      const a = ((i + hash(b.seed, 130 + i) * 0.7) / 7) * Math.PI * 2;
      const len = base * (0.8 + 0.4 * hash(b.seed, 140 + i)) * easeOut(clamp01(t / 0.08));
      bolt(o, h, h, h, h + Math.cos(a) * len, h + Math.sin(a) * len, b.seed + i * 29, CRACK, 0.22);
    }
  }
  // Then a ring of fine frost flies out and thins, and is gone before the shards are.
  if (b.age >= FROST_RING) return;
  const tex = tile();
  const spread = easeOut(b.age / FROST_RING);
  const outer = Math.min(h - 1, base * (0.5 + 1.1 * spread));
  const inner = outer * (0.55 + 0.4 * spread);
  const middle = ((inner + outer) / 2) ** 2;
  const thin = (b.age / FROST_RING) * 0.75;
  for (let y = -Math.floor(outer); y <= outer; y++) {
    const from = Math.floor(Math.sqrt(Math.max(0, inner * inner - y * y)));
    const to = Math.floor(Math.sqrt(Math.max(0, outer * outer - y * y)));
    for (let k = from; k <= to; k++) {
      const color = k * k + y * y > middle ? ICE.hi : ICE.light;
      for (const x of [-k, k]) {
        // The noise is read a sample at a time, four pixels wide.
        const grain = tex[(((y + 128) >> 2) & 63) * NOISE + (((x + 128) >> 2) & 63)]! * 1.3;
        if (grain - thin < BAYER[((y & 3) << 2) | (x & 3)]! / 16) continue;
        o[(h + y) * BUF + h + x] = color;
      }
    }
  }
}

/** Crystallize: gold crystals pop up in a ring around the foe, catch a gleam, and dissolve. */
function crystallize(o: Uint32Array, h: number, b: Blast): void {
  const t = b.age / b.life;
  const fade = clamp01((t - 0.72) / 0.28);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = ((i + (hash(b.seed, 200 + i) - 0.5) * 0.4) / n) * Math.PI * 2 - Math.PI / 2;
    const grow = easeBack(clamp01((t - i * 0.012) / 0.1));
    if (grow <= 0) continue;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const edge = Math.hypot(ca * b.rx, sa * b.ry) * 0.75;
    const len = (14 + hash(b.seed, 210 + i) * 10) * grow;
    const wide = (8 + hash(b.seed, 220 + i) * 4) * grow;
    const bx = h + ca * edge;
    const by = h + sa * edge;
    const tx = bx + ca * len;
    const ty = by + sa * len;
    const kx = bx - ca * len * 0.35;
    const ky = by - sa * len * 0.35;
    const lx = bx - sa * wide * 0.5;
    const ly = by + ca * wide * 0.5;
    const qx = bx + sa * wide * 0.5;
    const qy = by - ca * wide * 0.5;
    tri(o, h, kx, ky, tx, ty, lx, ly, GEM.light, fade);
    tri(o, h, kx, ky, tx, ty, qx, qy, GEM.mid, fade);
    if (fade < 0.5) {
      line(o, h, lx, ly, tx, ty, GEM.deep);
      line(o, h, tx, ty, qx, qy, GEM.deep);
      line(o, h, qx, qy, kx, ky, GEM.deep);
      line(o, h, kx, ky, lx, ly, GEM.deep);
      // The gleam: a white bar sweeps from the base to the tip.
      const g = (t - 0.3 - i * 0.02) / 0.2;
      if (g > 0 && g < 1) {
        const mx = kx + (tx - kx) * g;
        const my = ky + (ty - ky) * g;
        const w = wide * 0.45 * (1 - Math.abs(g - 0.5));
        line(o, h, mx - sa * w, my + ca * w, mx + sa * w, my - ca * w, GEM.hi);
      }
      put(o, h, tx, ty, GEM.hi);
    }
  }
}

/** Melt: a smaller, pink blast that cools into steam. */
function melt(o: Uint32Array, h: number, b: Blast): void {
  fireball(o, h, b, MELT, MELT_STEAM);
}

const PAINTERS: Record<ReactionName, (o: Uint32Array, h: number, b: Blast) => void> = {
  Overloaded: overloaded,
  Vaporize: vaporize,
  Melt: melt,
  "Electro-Charged": charged,
  Freeze: freeze,
  Shatter: shatter,
  Crystallize: crystallize,
};

/** Half the side of the box a blast paints in now, in canvas pixels: no larger than its shape. */
export function reachOf(b: Blast): number {
  const big = Math.max(b.rx, b.ry);
  const t = b.age / b.life;
  // A fireball's edge at this age, plus how far it has risen.
  const ball = (): number => {
    const r = b.r * (0.35 + 0.65 * easeOut(clamp01(t / 0.16)));
    const cool = clamp01((t - 0.16) / 0.84);
    return r * 1.45 + cool * cool * b.r * 0.75;
  };
  let reach = HALF_MAX;
  switch (b.name) {
    case "Overloaded":
      reach = HALF_MAX; // its rubble flies far
      break;
    case "Melt":
      reach = ball();
      break;
    case "Vaporize": {
      const spread = easeOut(clamp01(t / 0.3));
      const puff = (b.r * 0.6 + 6) * (0.65 + 0.55 * spread) * 1.3;
      reach = (b.r * 0.85 + 6) * spread + puff + t * b.r * 0.7;
      break;
    }
    case "Electro-Charged":
      reach = big + SPRAY;
      break;
    case "Freeze":
      reach = big * 1.8 + 12;
      break;
    case "Shatter":
      reach = b.age < FROST_RING ? big * 1.6 : 0;
      break;
    case "Crystallize":
      reach = big * 0.75 + 30;
      break;
  }
  return Math.min(HALF_MAX, Math.ceil(reach + 3));
}

/** Paints a blast as it looks now into `out` (side BUF), centered in a box of half side `h`. */
export function paintBlast(b: Blast, out: Uint32Array, h: number): void {
  for (let y = 0; y < 2 * h; y++) out.fill(0, y * BUF, y * BUF + 2 * h);
  PAINTERS[b.name](out, h, b);
}

// Sparks: fine bits thrown out by a blast, one canvas pixel each.

const Kind = {
  /** A streak along its motion. */
  Streak: 0,
  /** A drop, two pixels tall. */
  Drop: 1,
  /** A glint that blinks as a small cross. */
  Glint: 2,
} as const;
type Kind = (typeof Kind)[keyof typeof Kind];

interface SparkPlan {
  count: number;
  colors: readonly number[];
  kind: Kind;
  speed: [number, number];
  /** Upward push (cells per step, negative is up). */
  lift: number;
  gravity: number;
  life: [number, number];
}

const SPARKS: Record<ReactionName, readonly SparkPlan[]> = {
  Overloaded: [
    {
      count: 14,
      colors: [0xffffff, 0xffdf8a, 0xffaa55, 0xc9a4ff],
      kind: Kind.Streak,
      speed: [0.6, 1.6],
      lift: -0.2,
      gravity: 0.03,
      life: [16, 32],
    },
  ],
  Vaporize: [
    {
      count: 16,
      colors: [0xe2f5ff, 0x62b9e4, 0xffffff],
      kind: Kind.Drop,
      speed: [0.3, 0.9],
      lift: -0.3,
      gravity: 0.035,
      life: [20, 36],
    },
    {
      count: 10,
      colors: [0xffbe7a, 0xffe7c4],
      kind: Kind.Streak,
      speed: [0.2, 0.6],
      lift: -0.4,
      gravity: -0.004,
      life: [18, 30],
    },
  ],
  Melt: [
    {
      count: 14,
      colors: [0xff8fd8, 0xffc6ea, 0xffaa55],
      kind: Kind.Drop,
      speed: [0.2, 0.7],
      lift: -0.2,
      gravity: 0.04,
      life: [22, 40],
    },
    {
      count: 10,
      colors: [0xbfeeff, 0xf2fdff],
      kind: Kind.Streak,
      speed: [0.6, 1.2],
      lift: -0.1,
      gravity: 0.02,
      life: [14, 24],
    },
  ],
  "Electro-Charged": [
    {
      count: 12,
      colors: [0xffffff, 0xd9c4ff, 0xb98cff],
      kind: Kind.Streak,
      speed: [0.8, 1.6],
      lift: 0,
      gravity: 0.01,
      life: [8, 16],
    },
    {
      count: 10,
      colors: [0x62b9e4, 0xe2f5ff],
      kind: Kind.Drop,
      speed: [0.2, 0.5],
      lift: -0.2,
      gravity: 0.03,
      life: [20, 34],
    },
  ],
  Freeze: [
    {
      count: 16,
      colors: [0xffffff, 0xdff8ff, 0x9fe6f2],
      kind: Kind.Glint,
      speed: [0.05, 0.3],
      lift: -0.05,
      gravity: 0,
      life: [30, 50],
    },
  ],
  Shatter: [
    {
      count: 14,
      colors: [0xffffff, 0x7dffb8],
      kind: Kind.Streak,
      speed: [0.7, 1.5],
      lift: -0.15,
      gravity: 0.025,
      life: [14, 26],
    },
  ],
  Crystallize: [
    {
      count: 14,
      colors: [0xffffff, 0xfff1c4, 0xffe14d],
      kind: Kind.Glint,
      speed: [0.05, 0.25],
      lift: -0.12,
      gravity: 0,
      life: [30, 50],
    },
  ],
};

/** A blast's painted picture: its canvas, its pixels, and which age it shows. */
interface Slot {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  readonly image: ImageData;
  readonly pixels: Uint32Array;
  owner: Blast | null;
  frame: number;
  h: number;
}

/**
 * The blasts that burst out from behind the foe, so its figure stands against the fire instead of
 * being lost in it. The others grow on its body (ice, crystals, bolts) and lie over it.
 */
const BEHIND: ReadonlySet<ReactionName> = new Set([
  "Overloaded",
  "Vaporize",
  "Melt",
  "Freeze",
  "Shatter",
]);

/** The reaction blasts on screen and their sparks. */
export class Blasts {
  private readonly list: Blast[] = [];
  private readonly x = new Float32Array(MAX_SPARKS);
  private readonly y = new Float32Array(MAX_SPARKS);
  private readonly vx = new Float32Array(MAX_SPARKS);
  private readonly vy = new Float32Array(MAX_SPARKS);
  private readonly gravity = new Float32Array(MAX_SPARKS);
  private readonly life = new Uint16Array(MAX_SPARKS);
  private readonly maxLife = new Uint16Array(MAX_SPARKS);
  private readonly color = new Uint8Array(MAX_SPARKS);
  private readonly kind = new Uint8Array(MAX_SPARKS);
  private sparks = 0;
  /** Spark colors as CSS strings, indexed by `color`. */
  private readonly css: string[] = [];
  private readonly cssOf = new Map<number, number>();
  /** One painted picture for each blast on screen, kept until the blast changes. */
  private readonly slots: Slot[] = [];
  private readonly lights = new Map<number, CanvasGradient>();
  private lightsFor: CanvasRenderingContext2D | null = null;

  /** With reduced motion the light is half as strong. */
  constructor(private readonly reduced = false) {
    // Build the noise and a first picture now, at load, so the first reaction never waits.
    tile();
    this.newSlot();
  }

  /** The blasts on screen, oldest first. */
  get all(): readonly Blast[] {
    return this.list;
  }

  get sparkCount(): number {
    return this.sparks;
  }

  /**
   * A reaction on a foe whose box is centered at (x, y) and w by h cells. One that is `late` starts that
   * many steps on, and throws no sparks: the aftermath without the blow.
   */
  add(
    name: ReactionName,
    x: number,
    y: number,
    w: number,
    h: number,
    seed: number,
    calm = false,
    bare = false,
    late = 0,
  ): void {
    // What is still there needs no second one.
    if (
      late > 0 &&
      this.list.some((b) => b.name === name && Math.abs(b.x - x) < 20 && b.age < b.life / 2)
    )
      return;
    if (this.list.length >= MAX_BLASTS) this.list.shift();
    const rx = Math.max(6, (w * S) / 2);
    const ry = Math.max(6, (h * S) / 2);
    const life = RECIPES[name].life;
    this.list.push({
      name,
      x,
      y,
      rx,
      ry,
      r: radiusOf(name, rx, ry),
      seed,
      life,
      calm,
      bare,
      age: late > 0 ? late : calm ? -AFTER_BLOW : 0,
    });
    if (late > 0) return;
    let k = 0;
    for (const plan of SPARKS[name]) {
      for (let i = 0; i < plan.count; i++, k++) {
        const a = hash(seed, 300 + k) * Math.PI * 2;
        const v = plan.speed[0] + (plan.speed[1] - plan.speed[0]) * hash(seed, 400 + k);
        const span = plan.life[0] + (plan.life[1] - plan.life[0]) * hash(seed, 500 + k);
        const from = 0.3 + 0.5 * hash(seed, 600 + k);
        this.spark(
          x + Math.cos(a) * (rx / S) * from,
          y + Math.sin(a) * (ry / S) * from,
          Math.cos(a) * v,
          Math.sin(a) * v + plan.lift,
          plan.gravity,
          Math.round(span),
          plan.colors[k % plan.colors.length]!,
          plan.kind,
        );
      }
    }
  }

  private spark(
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    life: number,
    rgb: number,
    kind: Kind,
  ): void {
    if (this.sparks >= MAX_SPARKS) return;
    let c = this.cssOf.get(rgb);
    if (c === undefined) {
      c = this.css.length;
      this.css.push(`#${rgb.toString(16).padStart(6, "0")}`);
      this.cssOf.set(rgb, c);
    }
    const i = this.sparks++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.gravity[i] = gravity;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.color[i] = c;
    this.kind[i] = kind;
  }

  step(): void {
    for (const b of this.list) b.age++;
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i]!.age >= this.list[i]!.life) this.list.splice(i, 1);
    }
    for (let i = this.sparks - 1; i >= 0; i--) {
      if (--this.life[i]! <= 0) {
        const last = --this.sparks;
        this.x[i] = this.x[last]!;
        this.y[i] = this.y[last]!;
        this.vx[i] = this.vx[last]!;
        this.vy[i] = this.vy[last]!;
        this.gravity[i] = this.gravity[last]!;
        this.life[i] = this.life[last]!;
        this.maxLife[i] = this.maxLife[last]!;
        this.color[i] = this.color[last]!;
        this.kind[i] = this.kind[last]!;
        continue;
      }
      this.vx[i] = this.vx[i]! * 0.95;
      this.vy[i] = this.vy[i]! * 0.95 + this.gravity[i]!;
      this.x[i] = this.x[i]! + this.vx[i]!;
      this.y[i] = this.y[i]! + this.vy[i]!;
    }
  }

  clear(): void {
    this.list.length = 0;
    this.sparks = 0;
    for (const slot of this.slots) slot.owner = null;
  }

  /** Under the fighters: the light of every blast on the stage, and the balls of fire and steam. */
  drawBehind(ctx: CanvasRenderingContext2D): void {
    if (this.list.length === 0) return;
    this.drawLights(ctx);
    for (const b of this.list)
      if (b.age >= 0 && (b.calm || BEHIND.has(b.name))) this.drawBody(ctx, b);
  }

  /** Over the fighters: the other blasts, and all the sparks. */
  draw(ctx: CanvasRenderingContext2D): void {
    if (this.list.length === 0 && this.sparks === 0) return;
    for (const b of this.list) if (!b.calm && !BEHIND.has(b.name)) this.drawBody(ctx, b);
    this.drawSparks(ctx);
  }

  private drawBody(ctx: CanvasRenderingContext2D, b: Blast): void {
    const slot = this.slotOf(b);
    if (!slot) return;
    // A blast is painted again only when it has changed: every step while it bursts, every
    // other step once it slows down to cool and drift. A fast screen never paints it twice.
    const frame = b.age < 10 ? b.age : b.age & ~1;
    if (slot.frame !== frame) {
      slot.h = reachOf(b);
      paintBlast(b, slot.pixels, slot.h);
      slot.context.putImageData(slot.image, 0, 0, 0, 0, 2 * slot.h, 2 * slot.h);
      slot.frame = frame;
    }
    const h = slot.h;
    const left = Math.round(b.x * S - h) / S;
    const top = Math.round(b.y * S - h) / S;
    ctx.drawImage(slot.canvas, 0, 0, 2 * h, 2 * h, left, top, (2 * h) / S, (2 * h) / S);
  }

  /** The blast's own picture, or a free one (null where there is no document to draw in). */
  private slotOf(b: Blast): Slot | null {
    let free: Slot | null = null;
    for (const slot of this.slots) {
      if (slot.owner === b) return slot;
      if (!free && (slot.owner === null || !this.list.includes(slot.owner))) free = slot;
    }
    free ??= this.slots.length < MAX_BLASTS ? this.newSlot() : null;
    if (free) {
      free.owner = b;
      free.frame = -1;
    }
    return free;
  }

  private newSlot(): Slot | null {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = BUF;
    canvas.height = BUF;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const image = context.createImageData(BUF, BUF);
    const slot: Slot = {
      canvas,
      context,
      image,
      pixels: new Uint32Array(image.data.buffer),
      owner: null,
      frame: -1,
      h: 0,
    };
    this.slots.push(slot);
    return slot;
  }

  /** Each blast lights the scene around it: added light, strongest at the start, then fading. */
  private drawLights(ctx: CanvasRenderingContext2D): void {
    if (this.lightsFor !== ctx) {
      this.lights.clear();
      this.lightsFor = ctx;
    }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const b of this.list) {
      if (b.age < 0) continue;
      const recipe = RECIPES[b.name];
      const t = b.age / b.life;
      let glow =
        recipe.peak *
        (b.age < 2 ? (b.age + 1) / 3 : Math.exp(-(b.age - 2) / (b.life * 0.22))) *
        (1 - t);
      if (b.name === "Electro-Charged") glow *= 0.6 + 0.4 * hash(b.seed, 700 + (b.age >> 1));
      if (this.reduced) glow *= 0.5;
      if (glow < 0.01) continue;
      let gradient = this.lights.get(recipe.light);
      if (!gradient) {
        gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        const rgb = recipe.light;
        const c = `${(rgb >> 16) & 0xff}, ${(rgb >> 8) & 0xff}, ${rgb & 0xff}`;
        gradient.addColorStop(0, `rgba(${c}, 1)`);
        gradient.addColorStop(0.22, `rgba(${c}, 0.55)`);
        gradient.addColorStop(0.55, `rgba(${c}, 0.16)`);
        gradient.addColorStop(1, `rgba(${c}, 0)`);
        this.lights.set(recipe.light, gradient);
      }
      const reach = (b.r * recipe.reach) / S;
      ctx.globalAlpha = Math.min(1, glow);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(reach, reach);
      ctx.fillStyle = gradient;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSparks(ctx: CanvasRenderingContext2D): void {
    const p = 1 / S;
    for (let i = 0; i < this.sparks; i++) {
      const fade = this.life[i]! / this.maxLife[i]!;
      ctx.globalAlpha = fade < 0.35 ? fade / 0.35 : 1;
      ctx.fillStyle = this.css[this.color[i]!]!;
      const x = Math.round(this.x[i]! * S) / S;
      const y = Math.round(this.y[i]! * S) / S;
      switch (this.kind[i]) {
        case Kind.Streak: {
          // A short tail behind it, as long as it is fast, up to four pixels.
          const vx = this.vx[i]!;
          const vy = this.vy[i]!;
          const speed = Math.hypot(vx, vy);
          const n = Math.min(4, Math.max(1, Math.round(speed * S * 1.5)));
          for (let k = 0; k < n; k++) {
            const back = speed > 0 ? k / (S * speed) : 0;
            ctx.fillRect(
              Math.round((x - vx * back) * S) / S,
              Math.round((y - vy * back) * S) / S,
              p,
              p,
            );
          }
          break;
        }
        case Kind.Drop:
          ctx.fillRect(x, y, p, 2 * p);
          break;
        default:
          ctx.fillRect(x, y, p, p);
          if ((this.life[i]! >> 2) % 3 === 0) {
            ctx.fillRect(x - p, y, p, p);
            ctx.fillRect(x + p, y, p, p);
            ctx.fillRect(x, y - p, p, p);
            ctx.fillRect(x, y + p, p, p);
          }
      }
    }
    ctx.globalAlpha = 1;
  }
}
