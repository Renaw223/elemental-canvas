import { bayer, hash, heap, put, wave, type Heap, type Pic } from "./brush";
import { mix, pack } from "./color";
import type { Stage } from "./scenery";

/*
 * The land behind the fight, from the mountains to the wall behind the fighters. Every layer is
 * painted in its own full colors, and every pixel remembers how far away it is. One pass at the
 * end lays the air between the layers and lets the sun or the moon find the edge of every ridge,
 * stone and crown, so the whole picture is lit by one light.
 */

/** How far away the layers are, from the sky to the leaves close to the eye. */
export const FAR = {
  sky: 9,
  peaks: 8,
  range: 7.4,
  pines: 6.6,
  bridge: 7,
  rocks: 5,
  meadow: 4.4,
  gate: 3.6,
  slope: 2.8,
  trees: 2.4,
  wall: 2,
  leaves: 1,
} as const;

/** Five tones of a stuff, from its shadow to its light. The shadows are cool, the lights warm. */
type Ramp = readonly [number, number, number, number, number];

export interface Tones {
  skyTop: number;
  skyBottom: number;
  stone: Ramp;
  leaf: Ramp;
  earth: Ramp;
  peak: Ramp;
  cloud: Ramp;
  /** The color the distance fades into. */
  air: number;
  /** The light of the sun or the moon. */
  lamp: number;
  /** How thick the air is. */
  haze: number;
  /** What lies behind the fighters is drawn in tones between these two, from near to far. */
  lane: readonly [number, number];
  /** A window in which somebody still lives. */
  window: number;
}

export const TONES: Record<Stage, Tones> = {
  day: {
    skyTop: 0x1f5cb4,
    skyBottom: 0x82c2d8,
    stone: [0x33395c, 0x4f587e, 0x7d7f98, 0xbba98f, 0xf4dda4],
    leaf: [0x16363e, 0x22564c, 0x3b7c4c, 0x72a84c, 0xc0d468],
    earth: [0x2c2b36, 0x4b4045, 0x745a4c, 0x9e7d58, 0xd0b17c],
    peak: [0x47689c, 0x5f84b4, 0x86a8c8, 0xc3d2d2, 0xf6ecd0],
    cloud: [0x6f93c0, 0x93b2d2, 0xbdd1df, 0xe8e8de, 0xfff6dc],
    air: 0x64a2c6,
    lamp: 0xffe9a6,
    haze: 0.94,
    lane: [0x4a838c, 0x7cafbe],
    window: 0xffd890,
  },
  dusk: {
    skyTop: 0x43358a,
    skyBottom: 0xf4a062,
    stone: [0x2b1f46, 0x483162, 0x764a73, 0xb8746c, 0xffc07e],
    leaf: [0x191f32, 0x29383c, 0x48583c, 0x897e40, 0xe2b456],
    earth: [0x241a30, 0x42293c, 0x6c4042, 0xa2664a, 0xe8a666],
    peak: [0x4a3a7c, 0x66498c, 0x925c8e, 0xd4847e, 0xffc48a],
    cloud: [0x6a4a8e, 0x96588c, 0xcc7480, 0xf4a070, 0xffd8a0],
    air: 0xc87a80,
    lamp: 0xffd48e,
    haze: 1,
    lane: [0x5a3a5c, 0xb87478],
    window: 0xffd890,
  },
  night: {
    skyTop: 0x0a0d30,
    skyBottom: 0x6656b4,
    stone: [0x0f1335, 0x1b224c, 0x2d386c, 0x4a5b96, 0x93abdf],
    leaf: [0x081522, 0x0d2633, 0x153c46, 0x235a5c, 0x559a8c],
    earth: [0x0e0d20, 0x1b1834, 0x2d284a, 0x453e66, 0x726a98],
    peak: [0x171f50, 0x202b66, 0x2d3d82, 0x41559c, 0x667fc6],
    cloud: [0x18204e, 0x222d62, 0x303f7c, 0x485b9e, 0x8096d0],
    air: 0x3c4796,
    lamp: 0xc4d2ff,
    haze: 1.06,
    lane: [0x050819, 0x202a5e],
    window: 0xffc268,
  },
  frost: {
    skyTop: 0x5f86bd,
    skyBottom: 0xe2e6ea,
    stone: [0x3a476c, 0x586b93, 0x8397ba, 0xb4c5dc, 0xf4f8ff],
    leaf: [0x213c58, 0x355a74, 0x668ba6, 0xb0c8da, 0xf2f8ff],
    earth: [0x6880aa, 0x89a1c6, 0xaec2dc, 0xd0deee, 0xf8fbff],
    peak: [0x6482b4, 0x84a0c8, 0xadc3dc, 0xdce7f1, 0xffffff],
    cloud: [0x8aa6cc, 0xa8c0dc, 0xc8d8e8, 0xe4ecf4, 0xffffff],
    air: 0xb8cde2,
    lamp: 0xfff8e8,
    haze: 0.74,
    lane: [0x728fb6, 0x9ab3cf],
    window: 0xffd890,
  },
};

/** Where the light of a picture stands, in its pixels. */
export interface Lamp {
  x: number;
  y: number;
  r: number;
}

/** How far away each pixel of a picture is. */
export class Depths {
  readonly far: Float32Array;
  private readonly was: Uint32Array;

  constructor(private readonly p: Pic) {
    this.far = new Float32Array(p.px.length).fill(FAR.sky);
    this.was = p.px.slice();
  }

  /** Everything painted since the last call lies this far away. */
  mark(far: number): void {
    const { px } = this.p;
    for (let i = 0; i < px.length; i++) {
      if (px[i] === this.was[i]) continue;
      this.was[i] = px[i]!;
      this.far[i] = far;
    }
  }
}

/** A tone of a ramp, dithered between two of them. */
const shade = (ramp: Ramp, v: number, x: number, y: number): number =>
  ramp[Math.max(0, Math.min(4, Math.floor(v + bayer(x, y) * 0.7 + 0.15)))]!;

/** Puts a heap of round shapes, each lit from the side of the lamp and ragged like leaves. */
function crown(p: Pic, hp: Heap, ramp: Ramp, seed: number, toward: number, ragged: number): void {
  for (let j = 0; j < hp.h; j++) {
    const y = hp.y0 + j;
    if (y < 0 || y >= p.h) continue;
    // The crown as a whole is lit too: its head and the side of the lamp.
    const head = 1 - (2 * j) / hp.h;
    for (let i = 0; i < hp.w; i++) {
      const side = ((2 * i) / hp.w - 1) * toward;
      const x = hp.x0 + i;
      const at = j * hp.w + i;
      const deep = hp.depth[at]!;
      if (deep <= 0 || x < 0 || x >= p.w) continue;
      // Leaves in small slanted groups, not single grains.
      const leaf = hash((x + (y >> 1)) >> 1, y >> 1, seed);
      if (deep < ragged && leaf < 0.5) continue;
      const own = 0.6 * toward * hp.nx[at]! - 1.15 * hp.ny[at]!;
      const v = 1.5 + own + 0.75 * head + 0.6 * side + (leaf - 0.5) * 1.7;
      p.px[y * p.w + x] = pack(ramp[Math.max(0, Math.min(4, Math.round(v)))]!);
    }
  }
}

/** Banks of cloud that stand on the horizon, their heads in the light. */
export function cloudbank(p: Pic, k: number, t: Tones, lamp: Lamp): void {
  for (const [cx, base, wide, high, seed] of [
    [22, 62, 40, 30, 1],
    [66, 66, 30, 17, 2],
    [172, 60, 36, 32, 3],
  ] as const) {
    const blobs: [number, number, number][] = [];
    for (let i = 0; i < 34; i++) {
      const u = hash(i, 1, seed) * 2 - 1;
      const top = high * (1 - Math.abs(u) ** 1.7);
      const r = (3 + 5.5 * hash(i, 2, seed)) * (0.6 + 0.4 * (high / 38));
      blobs.push([
        (cx + u * wide) * k,
        (base - (top - r) * hash(i, 3, seed) ** 0.5) * k,
        Math.max(2, r) * k,
      ]);
    }
    const hp = heap(blobs, 1.1);
    const toward = lamp.x > cx * k ? 1 : -1;
    for (let j = 0; j < hp.h; j++) {
      const y = hp.y0 + j;
      if (y < 0 || y >= p.h) continue;
      for (let i = 0; i < hp.w; i++) {
        const x = hp.x0 + i;
        const at = j * hp.w + i;
        if (hp.depth[at]! <= 0 || x < 0 || x >= p.w) continue;
        const foot = Math.max(0, (y - (base - high * 0.55) * k) / (high * 0.55 * k));
        const v = 2.3 + 1.2 * toward * hp.nx[at]! - 1.3 * hp.ny[at]! - foot * 1.5;
        p.px[y * p.w + x] = pack(shade(t.cloud, v, x, y));
      }
    }
  }
}

/**
 * Mountains with a side in the light and a side in the dark, gullies, and snow on their heads. They
 * rise from `base`; below the row `to` the forest hides them. Pauses before each one.
 */
export function* peaks(
  p: Pic,
  k: number,
  t: Tones,
  lamp: Lamp,
  base: number,
  to: number,
  list: readonly (readonly [number, number, number])[],
  seed: number,
  snow: number,
): Generator<void, void> {
  for (const [px, high, slope] of list) {
    yield;
    const cx = px * k;
    const toward = lamp.x > cx ? 1 : -1;
    const half = Math.ceil((high * k) / slope) + 8;
    // The ridge winds down from the peak, and side ridges leave it on both sides.
    const ridges = Array.from({ length: Math.max(0, to) }, (_, y) => {
      const d = y - (base - high * k);
      return (wave(d / 17, seed + px + 2) - 0.5) * 34 + (wave(d / 6, seed + 3) - 0.5) * 8;
    });
    for (let x = Math.max(0, cx - half); x < Math.min(p.w, cx + half); x++) {
      const off = x - cx;
      const rough = (wave(x / 13, seed + px) - 0.5) * 13 + (wave(x / 4, seed + px + 1) - 0.5) * 5;
      const top = Math.round(base - high * k + Math.abs(off) * slope + rough);
      const capped = snow * k + (wave(x / 6, seed + 6) - 0.5) * 34;
      for (let y = Math.max(0, top); y < to; y++) {
        const d = y - (base - high * k);
        const ridge = ridges[y]!;
        const side = (off - ridge) * toward;
        const from = Math.abs(off - ridge);
        // The side of a rib matters for the light, and for where the snow ends.
        const rib = side > 0 || d < capped ? wave((from * 0.9 + d) / 15, seed + px + 4) : 0;
        let v =
          side > 0 ? 1.9 + rib * 1.4 : 0.1 + wave((from * 0.7 - d) / 9 + 90, seed + px + 5) * 1.2;
        if (d < capped - rib * 14) v += side > 0 ? 1.8 : 1.5;
        p.px[y * p.w + x] = pack(shade(t.peak, v, x, y));
      }
    }
  }
}

/** A row of pines on a slope, each with boughs in steps. */
export function pines(
  p: Pic,
  k: number,
  t: Tones,
  lamp: Lamp,
  foot: (xc: number) => number,
  tall: number,
  seed: number,
): void {
  for (let x = 0; x < p.w; x++) {
    for (let y = Math.round(foot(x / k) * k) - 4; y < p.h; y++) {
      if (y >= 0 && y < p.h) p.px[y * p.w + x] = pack(t.leaf[1]);
    }
  }
  for (let x0 = -8; x0 < p.w + 8; x0 += 7 + Math.floor(hash(x0, 1, seed) * 9)) {
    const h = Math.round(tall * k * (0.55 + 0.6 * hash(x0, 2, seed)));
    const y0 = Math.round(foot(x0 / k) * k);
    const toward = lamp.x > x0 ? 1 : -1;
    for (let i = 0; i < h; i++) {
      const step = i % 7;
      const half = Math.floor((h - i) * 0.24 * (1.12 - step * 0.075) + 0.4);
      for (let dx = -half; dx <= half; dx++) {
        const lit = dx * toward > half * 0.25 ? 1 : dx * toward < -half * 0.3 ? -1 : 0;
        const v = 1.4 + lit * 0.6 + (step > 4 ? 0.5 : step < 1 ? -0.5 : 0);
        put(p, x0 + dx, y0 - i, t.leaf[Math.max(0, Math.min(4, Math.round(v)))]!);
      }
    }
  }
}

/** The tone of a wall of cut stones: dark joints, a lit upper edge, and no two stones alike. */
function masonry(x: number, y: number, course: number, long: number, seed: number): number {
  const row = Math.floor(y / course);
  const v = y - row * course;
  const at = x + (row & 1) * (long >> 1) + 8000;
  const n = Math.floor(at / long);
  const u = at - n * long;
  if (v === course - 1 || u === 0) return 0.5;
  const own = 1.5 + hash(n, row, seed) * 1.2;
  return own + (v === 0 ? 0.9 : 0) + (hash(x >> 1, y >> 1, seed + 1) < 0.08 ? -0.8 : 0);
}

/** Ivy that hangs down from a place, in leaves that swing to both sides. */
function ivy(p: Pic, x: number, y: number, long: number, ramp: Ramp, seed: number): void {
  for (let n = 0; n < long; n++) {
    const sway = Math.round((wave(n / 9, seed + x) - 0.5) * 5);
    const wide = n > long * 0.75 ? 1 : n > long * 0.4 ? 2 : 3;
    for (let dx = -wide; dx <= wide; dx++) {
      const leaf = hash((x + dx) >> 1, (y + n) >> 1, seed);
      if (leaf < 0.34) continue;
      put(p, x + sway + dx, y + n, ramp[leaf > 0.9 ? 3 : leaf > 0.62 ? 2 : 1]!);
    }
  }
}

/** An aqueduct on two storeys of arches that came over the hills once. Two spans have fallen. */
export function aqueduct(
  p: Pic,
  k: number,
  t: Tones,
  lamp: Lamp,
  deck: number,
  foot: number,
): void {
  const span = 15 * k;
  const open = 5.2 * k;
  const upper = deck + 5 * k;
  const floor2 = deck + 13 * k;
  for (let x = 0; x < p.w; x++) {
    const n = Math.floor(x / span);
    const off = x - n * span - span / 2;
    const gone = n === 6 || n === 7 || n === 2;
    const edge = Math.min(x - n * span, (n + 1) * span - 1 - x);
    const beside = (m: number): boolean => m === 6 || m === 7 || m === 2;
    // The ends of a broken deck crumble down.
    let bite = 0;
    if (gone) {
      const left = x - (n === 7 ? 6 : n) * span;
      const right = (n === 6 ? 8 : n + 1) * span - 1 - x;
      const near = Math.min(left, right);
      bite = near < 14 ? 14 + near * 5 + hash(x >> 2, 3, 71) * 18 : Infinity;
    } else if (edge < 10 && beside(x - n * span < span / 2 ? n - 1 : n + 1)) {
      bite = (10 - edge) * 1.6 + hash(x >> 1, 4, 71) * 5;
    }
    for (let y = deck + bite; y < foot; y++) {
      const yy = Math.round(y);
      const arch = (spring: number, low: number): boolean =>
        Math.abs(off) < open && yy > spring + open - Math.sqrt(open * open - off * off) && yy < low;
      if (arch(upper, floor2 - 3) || arch(floor2 + 2 * k, foot)) continue;
      const lip = yy - deck < 3 || (yy >= floor2 - 3 && yy < floor2);
      const face = (off * (lamp.x > x ? 1 : -1)) / open > 1.05 ? 0.8 : 0;
      put(
        p,
        x,
        yy,
        shade(t.stone, lip ? 2.6 : 1.2 + 0.4 * masonry(x, yy, 7, 13, 72) + face, x, yy),
      );
    }
  }
  for (const [xc, down, long] of [
    [30, 0, 60],
    [47, 14, 44],
    [77, 0, 70],
    [121, 0, 54],
    [138, 12, 60],
    [166, 0, 74],
    [181, 10, 40],
  ] as const)
    ivy(p, xc * k, deck + down * k * 0.25, long, t.leaf, 73);
}

/** The height of the meadow that the ruins stand on, in cells over the ground. */
export const meadowAt = (xc: number): number =>
  12.5 + 3.4 * Math.sin(xc / 19 + 0.4) + 1.5 * Math.sin(xc / 8 + 1);
/** And of the slope right behind the fight. */
export const slopeAt = (xc: number): number =>
  5.4 + 2.2 * Math.sin(xc / 13 + 2.4) + 0.8 * Math.sin(xc / 5);

/** A slope of grass (or snow): a lit edge, tufts in rows, and a cool shadow toward its foot. */
export function slope(
  p: Pic,
  k: number,
  ramp: Ramp,
  groundY: number,
  lamp: Lamp,
  high: (xc: number) => number,
  size: number,
  seed: number,
): void {
  const ground = groundY * k;
  for (let x = 0; x < p.w; x++) {
    const top = Math.round(ground - high(x / k) * k + (wave(x / 5, seed) - 0.5) * 2);
    const sun = Math.max(0, 1 - Math.abs(x - lamp.x) / (100 * k));
    for (let y = Math.max(0, top); y < ground; y++) {
      const d = y - top;
      // Each tuft is a small fan of blades over its own shadow.
      const row = Math.floor(d / size);
      const at = x + row * 7 + 900;
      const cell = Math.floor(at / (size * 1.8));
      const u = at / (size * 1.8) - cell - 0.5;
      const v = d / size - row;
      const some = hash(cell, row, seed + 1);
      const tuft =
        some < 0.5
          ? 0
          : v > 0.75
            ? Math.abs(u) < 0.3
              ? -1
              : 0
            : Math.abs(u) < 0.1 + v * 0.4 && (x + (y >> 1)) % 2 === 0
              ? 1
              : 0;
      const patch = (wave(x / 41 + d / 60, seed + 2) - 0.5) * 1.1;
      const tone = 2 + sun * 0.9 - (d / (high(x / k) * k)) * 1.3 + patch + tuft;
      put(p, x, y, d < 2 ? ramp[sun > 0.35 ? 4 : 3]! : shade(ramp, tone, x, y));
    }
  }
}

/** The road from the ruins to the fight, winding down the meadow. */
export function road(p: Pic, k: number, t: Tones, groundY: number): void {
  const from = Math.round((groundY - meadowAt(108)) * k) + 2;
  const to = groundY * k;
  for (let y = from; y < to; y++) {
    const u = (y - from) / (to - from);
    const cx = (108 - 6 * u + 8 * Math.sin(u * 5.2)) * k;
    const half = 2 + 26 * u ** 1.5;
    for (let x = Math.round(cx - half); x <= cx + half; x++) {
      const edge = Math.abs(x - cx) / half;
      if (edge > 0.82 && hash(x >> 1, y >> 1, 81) < 0.5) continue;
      const stone = hash(Math.floor(x / (3 + 5 * u)), Math.floor(y / 3), 82);
      put(p, x, y, shade(t.earth, 2.4 + (stone - 0.5) * 1.8 - (edge > 0.7 ? 0.8 : 0), x, y));
    }
  }
}

/**
 * The sisters of the shrine, dead for a long time: the same tower on two storeys, broken in its own
 * way. In one of them there is still light.
 */
export function sisters(p: Pic, k: number, t: Tones, groundY: number, lamp: Lamp): void {
  for (const [xc, high, half, lean, lives] of [
    [84, 22, 4.8, 0.5, 0],
    [106, 31, 5.6, -0.4, 1],
    [170, 19, 4.6, -0.7, 0],
  ] as const) {
    const cx = Math.round(xc * k);
    const foot = Math.round((groundY - meadowAt(xc) + 1) * k);
    const h = high * k;
    const toward = lamp.x > cx ? 1 : -1;
    const eaves = [0.5, 0.86];
    for (let up = 0; up < h; up++) {
      const y = foot - up;
      const f = up / h;
      const body = (f < eaves[0]! ? half : f < eaves[1]! ? half * 0.72 : half * 0.3) * k;
      let reach = body;
      let eave = false;
      for (const e of eaves) {
        // A roof with corners that turn up.
        const over = (e - f) * h;
        if (over >= -7 && over < 4) {
          reach = Math.max(reach, body + 9 - Math.max(0, -over) * 0.9);
          eave = true;
        }
      }
      for (let dx = -Math.round(reach) - 3; dx <= reach + 3; dx++) {
        const tip = eave && Math.abs(dx) > reach - 2;
        if (Math.abs(dx) > reach + (tip ? 1 : 0)) continue;
        const torn = h * 0.94 + dx * lean + (hash(dx >> 2, 5, xc) - 0.5) * 22;
        if (!lives && up > torn) continue;
        const u = (dx / Math.max(1, body)) * toward;
        const face = u > 0.45 ? 1 : u < -0.45 ? -0.9 : 0;
        const low = f < eaves[0]!;
        const sill = low ? h * 0.1 : h * (eaves[0]! + 0.12);
        const tall = low ? h * 0.2 : h * 0.14;
        const wide = low ? 6 : 4;
        const over = up - sill;
        const hole =
          !eave && over >= 0 && over < tall && Math.abs(dx) <= wide - Math.max(0, over - tall + 4);
        if (hole) {
          put(
            p,
            cx + dx,
            y,
            lives ? mix(t.window, 0xffffff, over < tall * 0.6 ? 0.3 : 0) : t.stone[0],
          );
        } else if (eave) {
          put(
            p,
            cx + dx,
            y,
            shade(t.leaf, 1.4 + face + ((dx + 90) % 5 === 0 ? -1 : 0), cx + dx, y),
          );
        } else {
          put(p, cx + dx, y, shade(t.stone, masonry(dx, y, 6, 11, xc) + face, cx + dx, y));
        }
      }
    }
    if (!lives) {
      ivy(p, cx - Math.round(half * k * 0.6), foot - Math.round(h * 0.5), h * 0.4, t.leaf, 83);
      ivy(p, cx + Math.round(half * k * 0.5), foot - Math.round(h * 0.86), h * 0.5, t.leaf, 84);
    }
  }
}

/** A tree with a trunk that forks and a crown of many clusters of leaves. */
export function oldTree(
  p: Pic,
  k: number,
  t: Tones,
  lamp: Lamp,
  xc: number,
  baseY: number,
  high: number,
  wide: number,
  seed: number,
): void {
  const h = high * k;
  const x0 = xc * k;
  const toward = lamp.x > x0 ? 1 : -1;
  for (let up = 0; up < h * 0.76; up++) {
    const root = up < 9 ? (9 - up) ** 1.4 * 0.32 : 0;
    const thick = h * 0.036 * (1 - (up / h) * 0.85) + root;
    for (const [fork, start] of [
      [0, 0],
      [0.5, 0.3],
      [-0.58, 0.38],
      [0.24, 0.5],
    ] as const) {
      const over = up - h * start;
      if (over < 0) continue;
      const cx = x0 + fork * over + (wave(up / 22, seed) - 0.5) * 9;
      const half = start ? thick * 0.62 : thick;
      for (let dx = -Math.round(half); dx <= half; dx++) {
        const bark = hash(Math.round(dx + x0) >> 1, up >> 3, seed + 1);
        const v = 1.2 + ((dx * toward) / Math.max(1, half)) * 1.1 + (bark - 0.5) * 1.4;
        put(p, Math.round(cx + dx), Math.round(baseY * k - up), shade(t.earth, v, dx + 99, up));
      }
    }
  }
  // Dark clusters deep in the crown first, then the ones in front that take the light.
  for (const [count, scale, ramp] of [
    [30, 1, [t.leaf[0], t.leaf[0], t.leaf[1], t.leaf[1], t.leaf[2]] as const],
    [44, 0.8, t.leaf],
  ] as const) {
    const blobs: [number, number, number][] = [];
    for (let n = 0; n < count; n++) {
      const turn = n * 2.39996 + seed;
      const out = Math.sqrt((n + 0.5) / count);
      blobs.push([
        x0 + Math.cos(turn) * out * wide * k,
        (baseY - high * 0.76) * k + Math.sin(turn) * out * high * 0.24 * k - (scale < 1 ? 6 : 0),
        (0.17 + 0.13 * hash(n, 2, seed)) * wide * k * scale,
      ]);
    }
    crown(p, heap(blobs, 1.45), ramp, seed + 3, toward, 0.3);
  }
}

/** Bushes along the foot of the slope, in groups. */
export function bushes(p: Pic, k: number, t: Tones, lamp: Lamp, groundY: number): void {
  for (const [xc, r] of [
    [2, 5],
    [36, 3.4],
    [58, 2.8],
    [80, 2.2],
    [134, 3],
    [146, 2.2],
    [163, 3.2],
    [190, 5],
  ] as const) {
    const blobs: [number, number, number][] = [];
    for (let n = 0; n < 7; n++) {
      const u = hash(n, xc, 85) * 2 - 1;
      blobs.push([
        (xc + u * r * 1.7) * k,
        (groundY - 0.6 - (1 - u * u) * r * 0.7) * k,
        r * (0.45 + 0.3 * hash(n, xc, 86)) * k,
      ]);
    }
    crown(p, heap(blobs, 1.1), t.leaf, 87 + xc, lamp.x > xc * k ? 1 : -1, 0.22);
  }
}

/** What is left of a wall behind the fight: low, broken, with ivy over it. */
export function oldWall(p: Pic, k: number, t: Tones, lamp: Lamp, groundY: number): void {
  const ground = groundY * k;
  for (const [from, to, high] of [
    [62, 78, 6.4],
    [108, 129, 5.2],
    [152, 184, 7],
  ] as const) {
    const [a, b] = [from * k, to * k];
    for (let x = a; x < b; x++) {
      const edge = Math.min(x - a, b - 1 - x);
      const steps = Math.floor(edge / 9);
      const h =
        high * k * Math.min(1, 0.3 + steps * 0.24) -
        (hash(Math.floor(x / 13), 6, 88) < 0.25 ? 6 : 0);
      for (let up = 0; up < h; up++) {
        const y = ground - 1 - up;
        const cap = h - up < 4;
        const lit = cap ? (h - up < 2 ? 3.6 : 2.4) : masonry(x, ground - y + 60, 8, 17, 89);
        const sun = Math.max(0, 1 - Math.abs(x - lamp.x) / (90 * k)) * 0.5;
        put(p, x, y, shade(t.stone, lit - 0.9 + sun, x, y));
      }
    }
    for (let x = a + 6; x < b - 6; x += 15 + Math.floor(hash(x, 1, 90) * 30)) {
      ivy(p, x, ground - Math.round(high * k), 8 + hash(x, 2, 90) * high * k * 0.8, t.leaf, 91);
    }
  }
}

/** Rows that are painted before a large part pauses, so a slow phone never waits long. */
const REST = 32;

/** The part of the picture that the fight fills, in cells over the ground and from the left. */
const LANE = { high: 46, full: 30, left: 20, right: 176, soft: 14 } as const;

/**
 * How quiet the land is at a place, from 0 to 1. Behind the fighters and their shots it is all but
 * flat, so they are the only thing there with light, dark and detail. Over their heads and at the
 * sides the land is drawn in full.
 */
export function quiet(xc: number, up: number): number {
  const ease = (v: number): number => {
    const u = Math.max(0, Math.min(1, v));
    return u * u * (3 - 2 * u);
  };
  const { high, full, left, right, soft } = LANE;
  const side = Math.min(xc - left + soft, right + soft - xc) / soft;
  return ease((high - up) / (high - full)) * ease(side);
}

/** How much of its own drawing the land keeps where it is quiet. */
const KEEP = 0.16;

/** How much light an edge takes, by how many pixels it lies behind the very rim. */
const RIM = [0, 1, 0.62, 0.3, 0.12] as const;

/**
 * Lays the air over the land and lights its edges: the farther a layer, the more it takes the color
 * of the distance, thicker toward its foot and bright around the lamp; and where the way to the
 * lamp is open, the edge of what is nearer shines. Behind the fighters all of this is quiet.
 */
export function* airAndLight(
  p: Pic,
  depths: Depths,
  t: Tones,
  lamp: Lamp,
  ground: number,
  k: number,
): Generator<void, void> {
  const { px, w } = p;
  const { far } = depths;
  const parts = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
  const [ar, ag, ab] = parts(t.air);
  const [lr, lg, lb] = parts(t.lamp);
  const reach = 92 * 4;
  const STEPS = 18;
  const [near0, near1, near2] = parts(t.lane[0]);
  const [deep0, deep1, deep2] = parts(t.lane[1]);
  for (let y = 0; y < ground; y++) {
    if (y % REST === REST - 1) yield;
    const low = Math.max(0, (y - ground * 0.6) / (ground * 0.4));
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const own = far[i]!;
      if (own >= FAR.sky) continue;
      const ox = lamp.x - x;
      const oy = lamp.y - y;
      const away = Math.max(1, Math.sqrt(ox * ox + oy * oy));
      const near = Math.max(0, 1 - away / reach);
      let rim = 0;
      for (let s = 1; s < RIM.length; s++) {
        const tx = Math.round(x + (ox / away) * s);
        const ty = Math.round(y + (oy / away) * s);
        if (tx < 0 || tx >= w || ty < 0 || ty >= ground) break;
        const gap = far[ty * w + tx]! - own;
        if (gap < 0.3) continue;
        rim = RIM[s]! * Math.min(1, 0.35 + gap * 0.2) * (0.25 + 0.75 * near);
        break;
      }
      const deep = Math.max(0, (own - 2.2) / 6);
      const thick = t.haze * deep * (0.8 + 0.55 * low);
      const haze = Math.min(0.9, Math.floor(thick * STEPS + bayer(x, y)) / STEPS);
      const warm = Math.floor(near * near * deep * 0.95 * STEPS + bayer(x + 1, y + 2)) / STEPS;
      const c = px[i]!;
      let r = c & 255;
      let g = (c >> 8) & 255;
      let b = (c >> 16) & 255;
      r += (ar + (lr - ar) * warm - r) * haze;
      g += (ag + (lg - ag) * warm - g) * haze;
      b += (ab + (lb - ab) * warm - b) * haze;
      const hush = quiet(x / k, (ground - y) / k);
      if (hush > 0) {
        const f = Math.max(0, Math.min(1, (own - 1.6) / 5.6));
        const calm = hush * (1 - KEEP);
        r += (near0 + (deep0 - near0) * f - r) * calm;
        g += (near1 + (deep1 - near1) * f - g) * calm;
        b += (near2 + (deep2 - near2) * f - b) * calm;
      }
      rim *= 0.8 * (1 - hush);
      r += (lr - r) * rim;
      g += (lg - g) * rim;
      b += (lb - b) * rim;
      px[i] = ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
    }
  }
}
