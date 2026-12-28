// The great shapes of three skills. Ember has her swing of fire (flameswing.ts) and Volt his bolt
// (sigils.ts); here are the other heroes' own: a torrent that falls on every foe (Marin's Downpour),
// a row of stone fangs that ends under the foe (Terra's Geo Spikes), and a cluster of ice that bursts
// up beneath it (Rime's Frost Spire). They stand behind the foes, at the sprites' pixel size.
//
// Stone and ice are painted once and then slide out of the ground and back, so a frame only copies
// them. The water is painted again as it falls: every pixel looks up a long texture of streaks that
// is baked once and scrolls down, so it costs one lookup.

import { CONFIG } from "../config";
import { BAYER, hash, noise, tile } from "./blast";
import { mix, pack } from "./color";
import { THEME, type Tone } from "./palette";
import { Pane } from "./strike";

/** Canvas pixels to a cell. */
const S = CONFIG.grid.renderScale;
const INK = 0x0b0f1a;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** From the dark edge to white: edge, shade, deep, main, high, white. */
type Ramp = Uint32Array;
const ramp = ({ deep, main, hi }: Tone, dark: number): Ramp =>
  Uint32Array.from(
    [mix(deep, INK, 0.72), mix(deep, INK, dark), deep, main, hi, 0xffffff].map(pack),
  );
export const STONE: Ramp = ramp(THEME.geo, 0.4);
/**
 * The same stone once the gold has left it: from a cold brown in the shade to dull sand in the light, and every
 * tone darker than the gold it takes the place of.
 */
const PLAIN: readonly number[] = ((): number[] => {
  const { deep, main } = THEME.geo;
  const clay = mix(deep, 0x6b5a4a, 0.45);
  return [
    mix(deep, INK, 0.72),
    mix(mix(clay, 0x3a2a3c, 0.4), INK, 0.42),
    mix(mix(clay, 0x4a3440, 0.3), INK, 0.2),
    mix(clay, main, 0.06),
    mix(clay, 0xd8c098, 0.36),
    mix(clay, 0xe8d8b4, 0.6),
  ];
})();
export const SPENT: Ramp = Uint32Array.from(PLAIN.map(pack));
/** What still glows in the seams of a stone, and the same just before it is dark. */
export const SEAM = pack(0xdc8a28);
export const FAINT = pack(0x8c421c);
export const ICE: Ramp = ramp(THEME.cryo, 0.35);
export const WATER: Ramp = ramp(THEME.hydro, 0.4);

/** One fang of stone or crystal of ice, in canvas pixels. */
interface Spike {
  /** Its foot. */
  readonly x: number;
  readonly y: number;
  /** How far it leans to the right of straight up, in radians. */
  readonly lean: number;
  readonly length: number;
  /** Half its width at the foot. */
  readonly half: number;
  readonly seed: number;
}

/** Some rows of a picture: the first, and the one after the last. */
type Rows = readonly [top: number, bottom: number];

/** How wide a stone is at a part `u` of its length: (1 - u) to the power 0.82, looked up between steps. */
const NARROW = 1024;
const narrow = Float64Array.from({ length: NARROW + 1 }, (_, i) => (1 - i / NARROW) ** 0.82);
function narrowing(u: number): number {
  // Right at the point the curve is too steep for the table.
  if (u > 0.97) return (1 - u) ** 0.82;
  const at = u * NARROW;
  const i = at | 0;
  return narrow[i]! + (narrow[i + 1]! - narrow[i]!) * (at - i);
}

/**
 * Paints one spike, behind whatever is there already, so the ones in front are painted first and no
 * pixel is worked out twice. Ice is a prism with three faces that narrows only near its point. Stone narrows
 * all the way, bends a little toward the foe, and is cracked and layered. Only the rows from `top` to
 * `bottom` are painted.
 */
function paintSpike(
  o: Uint32Array,
  w: number,
  [top, bottom]: Rows,
  s: Spike,
  stone: boolean,
): void {
  const tex = tile();
  const tones = stone ? STONE : ICE;
  const ax = Math.sin(s.lean);
  const ay = -Math.cos(s.lean);
  const reach = Math.abs(ax) * s.length + s.half * 1.6 + 2;
  const x0 = Math.max(0, Math.floor(s.x - (ax < 0 ? reach : s.half * 1.6 + 2)));
  const x1 = Math.min(w - 1, Math.ceil(s.x + (ax > 0 ? reach : s.half * 1.6 + 2)));
  const y0 = Math.max(top, Math.floor(s.y + ay * s.length - s.half * Math.abs(ax) - 2));
  const y1 = Math.min(bottom - 1, Math.ceil(s.y));
  const ridge = -0.28 + 0.2 * hash(s.seed, 1);
  const second = ridge + 0.55 + 0.15 * hash(s.seed, 2);
  // The most it can be wide and bent, so the empty corners around a leaning spike are passed over.
  const most = s.half * (stone ? 1.25 : 1);
  const bulge = stone ? s.half * 0.9 : 0;
  const slim = stone ? 0.82 : 0.24;
  for (let y = y0; y <= y1; y++) {
    const dy = y - s.y;
    const down = dy * ay;
    const side0 = dy * ax;
    const from = Math.max(x0, Math.floor(s.x - (most + dy * ax) / -ay));
    const to = Math.min(x1, Math.ceil(s.x + (most + bulge - dy * ax) / -ay));
    for (let x = from; x <= to; x++) {
      if (o[y * w + x]) continue;
      const dx = x - s.x;
      const t = (dx * ax + down) / s.length;
      if (t > 1 || t < -0.4) continue;
      const u = t < 0 ? 0 : t;
      const bend = stone ? s.half * 0.9 * u * u : 0;
      const across = dx * -ay + side0 - bend;
      const off = across < 0 ? -across : across;
      // Surely beside it, however rough the stone is here.
      if (off > most * (1 - u * slim)) continue;
      const grain = noise(tex, x * 0.22 + s.seed, y * 0.22) - 0.5;
      const wide = stone
        ? s.half * narrowing(u) * (1 + grain * 0.5)
        : s.half * (u < 0.66 ? 1 - u * 0.24 : ((1 - u) / 0.34) * 0.84);
      const inside = wide - off;
      if (inside < 0) continue;
      const v = across / (wide || 1);
      let tone: number;
      if (inside < 1.7 || t > 0.985) tone = 0;
      else if (stone) {
        const side = v + grain * 0.7;
        // Lit from the hero's side, with layers across it and thin cracks.
        const layer = Math.sin(t * s.length * 0.16 + grain * 9);
        let light = side < ridge + 0.1 ? 3.7 : side < second ? 2.6 : 1.4;
        light += layer > 0.72 ? -0.9 : layer < -0.8 ? 0.5 : 0;
        light += u * 0.7 + grain * 1.1;
        tone = light;
      } else {
        const nearRidge = Math.min(Math.abs(v - ridge), Math.abs(v - second)) * wide;
        let light = v < ridge ? 3.9 : v < second ? 2.9 : 1.5;
        // The edges between its faces gleam, and it is clear near the point and deep at the foot.
        if (nearRidge < 0.8) light = v < second - 0.1 ? 5 : 4;
        else light += (u - 0.45) * 1.7 + grain * 1.5;
        if (v < ridge && Math.abs(v + 0.62) * wide < 1 && u > 0.2 && u < 0.72) light = 5;
        tone = light;
      }
      const weave = (BAYER[((y & 3) << 2) | (x & 3)]! - 7.5) / 16;
      const k = tone === 0 ? 0 : Math.max(1, Math.min(5, Math.round(tone + weave * 0.8)));
      o[y * w + x] = tones[k]!;
    }
  }
}

/** Side of the picture of a cluster, and its foot, in canvas pixels. */
export const CLUSTER_W = 272;
export const CLUSTER_H = 264;
/** Side of the picture of one small fang. */
export const FANG_W = 88;
export const FANG_H = 104;
const FANG_FOOT = 42;

/** A cluster of spikes around the middle of the picture, the tallest at the back. */
export function paintCluster(
  o: Uint32Array,
  stone: boolean,
  length: number,
  seed: number,
  rows: Rows = [0, CLUSTER_H],
): void {
  o.fill(0, rows[0] * CLUSTER_W, rows[1] * CLUSTER_W);
  // Chance makes a spike up to 7% longer: it still ends inside the picture.
  const tall = Math.min(CLUSTER_H * 0.9, length);
  const foot = CLUSTER_H - 1;
  const mid = CLUSTER_W / 2;
  // Lean, length and half width (parts of the tallest), and how far its foot is from the middle.
  const plan: readonly (readonly [number, number, number, number])[] = stone
    ? [
        [0.16, 1, 0.17, 0],
        [-0.3, 0.6, 0.13, -34],
        [0.5, 0.72, 0.14, 30],
        [-0.12, 0.42, 0.12, -52],
        [0.32, 0.48, 0.12, 52],
        [0.05, 0.28, 0.1, -14],
        [0.62, 0.34, 0.1, 40],
      ]
    : [
        [0.05, 1, 0.1, 0],
        [-0.34, 0.8, 0.085, -14],
        [0.42, 0.84, 0.09, 14],
        [-0.72, 0.56, 0.075, -26],
        [0.82, 0.58, 0.075, 28],
        [-0.16, 0.5, 0.08, -26],
        [0.2, 0.46, 0.08, 24],
        [-0.5, 0.3, 0.07, -46],
        [0.56, 0.3, 0.07, 48],
      ];
  for (let i = plan.length - 1; i >= 0; i--) {
    const [lean, part, half, off] = plan[i]!;
    const wobble = hash(seed, 20 + i) - 0.5;
    paintSpike(
      o,
      CLUSTER_W,
      rows,
      {
        x: mid + off + wobble * 8,
        y: foot,
        lean: lean + wobble * 0.12,
        length: tall * part * (1 + wobble * 0.14),
        half: Math.max(8, Math.min(26, tall * half)),
        seed: seed + i * 7,
      },
      stone,
    );
  }
}

/** One of the stone fangs between the shrine and the foe, with a stump at its foot. */
export function paintFang(o: Uint32Array, seed: number, rows: Rows = [0, FANG_H]): void {
  o.fill(0, rows[0] * FANG_W, rows[1] * FANG_W);
  const y = FANG_H - 1;
  const x = FANG_FOOT;
  const turn = hash(seed, 3) - 0.5;
  const spike = (dx: number, lean: number, length: number, half: number, k: number): void =>
    paintSpike(o, FANG_W, rows, { x: x + dx, y, lean, length, half, seed: seed + k }, true);
  spike(20, 0.46, 46, 12, 9);
  spike(-20, -0.3, 40, 11, 5);
  // Wide enough to stand in front of the spike of field cells that stops the shots.
  spike(-2, 0.1 + turn * 0.1, 90 + turn * 12, 26, 0);
}

// The streaks of falling water: long down, narrow across, and seamless both ways.
const STREAK_W = 128;
const STREAK_H = 1024;
let streakKept: Float32Array | null = null;
function streaks(): Float32Array {
  if (streakKept) return streakKept;
  const tex = tile();
  const out = new Float32Array(STREAK_W * STREAK_H);
  for (let y = 0; y < STREAK_H; y++) {
    for (let x = 0; x < STREAK_W; x++) {
      out[y * STREAK_W + x] =
        0.58 * noise(tex, x * 0.5, y * 0.0625) + 0.42 * noise(tex, x * 2 + 11, y * 0.125 + 30);
    }
  }
  return (streakKept = out);
}

/** The picture of the torrent, in canvas pixels: as tall as the field down to the ground. */
export const FALL_W = 256;
export const FALL_H = CONFIG.grid.height * S;
export const FALL_STEPS = 30;
/** The step in which the water runs out above, and falls away. */
const RUN_OUT = 15;

/** Paints the torrent. `half` is half its width and `ground` its foot, in canvas pixels. */
export function paintFall(
  o: Uint32Array,
  half: number,
  ground: number,
  age: number,
  seed: number,
): void {
  o.fill(0);
  const field = streaks();
  const mid = FALL_W / 2;
  // Its front end shoots down in two steps; later its back end follows.
  const front = age >= 2 ? ground + 100 : ground * (0.7 + 0.4 * age);
  const back =
    age <= RUN_OUT ? -130 : ((age - RUN_OUT) / (FALL_STEPS - RUN_OUT)) ** 1.3 * ground * 1.35 - 130;
  const thin = clamp01((age - 9) / (FALL_STEPS - 10));
  const scroll = age * 23 + seed * 31;
  for (let y = 0; y < ground; y++) {
    // Out of the sky it comes as a few torn strands, and it gathers and widens on its way down.
    const down = y / ground;
    const torn = Math.max(0, 1 - down / 0.62);
    // Read in blocks of two pixels, as chunky as the scenery.
    const row = (((y & ~1) - scroll) & (STREAK_H - 1)) * STREAK_W;
    // Ragged at the sides, and wider where it lands.
    const side = field[(((y >> 1) * 3 - scroll) & (STREAK_H - 1)) * STREAK_W + 7]!;
    const land = clamp01((y - ground + 70) / 70) ** 2;
    const wide = half * (0.3 + 0.52 * down + 0.4 * (side - 0.4) + 0.36 * land) * (1 - 0.35 * thin);
    const from = Math.ceil(mid - wide);
    const to = Math.floor(mid + wide);
    for (let x = from; x <= to; x++) {
      const streak = field[row + (((x & ~1) + seed) & (STREAK_W - 1))]!;
      // Every streak starts and ends at a height of its own.
      if (y > front - (1 - streak) * 90 || y < back + streak * 120) continue;
      const across = Math.abs(x - mid) / wide;
      if (streak < thin * 0.62 + across * thin * 0.3 + torn * (0.4 + 0.2 * across)) continue;
      const weave = (BAYER[((y & 3) << 2) | (x & 3)]! - 7.5) * 0.006;
      // At its foot it is white only in the middle, behind the foe.
      const heat = streak * 1.25 + (1 - across) * 0.34 + land * (0.3 - 0.75 * across) + weave;
      const rim = x - from < 2 || to - x < 2;
      o[y * FALL_W + x] =
        WATER[rim ? 1 : heat > 1.16 ? 5 : heat > 0.94 ? 4 : heat > 0.7 ? 3 : heat > 0.5 ? 2 : 1]!;
    }
  }
  splash(o, half, ground, age, seed);
}

/**
 * The crown of water thrown up where the torrent lands: tongues of blue water that curl away from the
 * foe, each with a bright lip, and drops torn off them. It leaps up at once and sinks soon, and it is
 * darker than the numbers beside the foe.
 */
function splash(o: Uint32Array, half: number, ground: number, age: number, seed: number): void {
  const t = (age - 1) / (FALL_STEPS - 5);
  if (t < 0 || t >= 1) return;
  const mid = FALL_W / 2;
  const blob = (cx: number, cy: number, r: number, color: number): void => {
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(ground - 1, cy + r); y++) {
      const run = Math.sqrt(r * r - (y - cy) * (y - cy));
      const from = Math.max(1, Math.ceil(cx - run));
      const to = Math.min(FALL_W - 2, Math.floor(cx + run));
      if (to >= from) o.fill(color, y * FALL_W + from, y * FALL_W + to + 1);
    }
  };
  const up = Math.min(1, 0.45 + t * 7) * (1 - t) ** 1.3;
  const out = 0.6 + 0.4 * Math.min(1, t * 5);
  const TONGUES = 8;
  const BITS = 28;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < TONGUES; i++) {
      const way = i & 1 ? 1 : -1;
      // The inner ones are the highest, and no two are alike.
      const rank = ((i >> 1) + 0.7 * hash(seed, 40 + i)) / (TONGUES / 2);
      const size = 0.62 + 0.55 * hash(seed, 60 + i);
      const base = half * (0.52 + 0.24 * rank);
      const reach = Math.min(mid - 8 - base, (18 + rank * 58) * out);
      const high = (96 - rank * 72) * up * size;
      for (let k = 0; k <= BITS; k++) {
        const s = k / BITS;
        const x = mid + way * (base + reach * s ** 1.5);
        const y = ground - 1 - high * Math.sin(Math.PI * (0.02 + 0.68 * s));
        // Broad at the root, thin in the neck, and a drop at its tip.
        const r = ((11 * (1 - s) ** 0.9 + 1.6) * size + (s > 0.92 ? 1 : 0)) * (1 - t * 0.6);
        if (pass === 0) blob(x, y, r + 1.8, WATER[1]!);
        else if (pass === 1) blob(x, y, r, WATER[s < 0.22 ? 2 : 3]!);
        else if (s > 0.18) blob(x + way * r * 0.35, y - r * 0.62, r * 0.3 + 0.5, WATER[5]!);
      }
    }
  }
  // Drops torn off the tongues, on their way down.
  for (let i = 0; i < 10; i++) {
    const way = i & 1 ? 1 : -1;
    const far = half * 0.6 + (34 + 62 * hash(seed, 80 + i)) * Math.min(1, t * 2.4 + 0.25);
    const rise = (62 + 44 * hash(seed, 90 + i)) * Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.08));
    if (far > mid - 8 || rise < 6) continue;
    const size = 1.4 + 1.6 * hash(seed, 70 + i);
    blob(mid + way * far, ground - rise, size + 1.3, WATER[1]!);
    blob(mid + way * far, ground - rise, size, WATER[4]!);
  }
}

/** Steps a spike takes to shoot up, when it starts to sink, and when it is gone. */
const RISE = 4;
const SINK = 34;
export const SPIKE_STEPS = 48;

/** The gold starts to leave a stone as soon as it stands, and is gone long before it sinks. */
const COOL = 3;
const COOLED = 13;
/** The seams are dark before it sinks. */
const DEAD = 28;
/** Rows over which gold and plain stone are woven into each other. */
export const WEAVE = 24;

// The plates a stone breaks into as it cools: a seamless picture, worked out once.
const PLATE_W = 128;
const PLATE_H = 128;
/** What a pixel of it stands for: a seam that glows, a dark seam, or a plate and how much lighter it is. */
const GLOWS = 0;
const DARK = 1;
const EVEN = 4;
let platesKept: Uint8Array | null = null;
function plates(): Uint8Array {
  if (platesKept) return platesKept;
  const out = new Uint8Array(PLATE_W * PLATE_H);
  const [cols, rows] = [8, 5];
  const [cw, ch] = [PLATE_W / cols, PLATE_H / rows];
  const tex = tile();
  for (let y = 0; y < PLATE_H; y++)
    for (let x = 0; x < PLATE_W; x++) {
      // A little roughness, so a seam is jagged and not ruled.
      const px = x + (noise(tex, x * 0.5, y * 0.5) - 0.5) * 5;
      const py = y + (noise(tex, x * 0.5 + 64, y * 0.5 + 64) - 0.5) * 5;
      const [gx, gy] = [Math.floor(px / cw), Math.floor(py / ch)];
      let near = { d: 1e9, x: 0, y: 0, id: 0 };
      let next = near;
      for (let b = gy - 1; b <= gy + 1; b++)
        for (let a = gx - 1; a <= gx + 1; a++) {
          const id = ((b + rows) % rows) * cols + ((a + cols) % cols);
          const at = {
            x: (a + 0.15 + 0.7 * hash(id, 1)) * cw,
            y: (b + 0.15 + 0.7 * hash(id, 2)) * ch,
          };
          const d = Math.hypot(at.x - px, (at.y - py) * 0.62);
          if (d < near.d) {
            next = near;
            near = { d, id, ...at };
          } else if (d < next.d) next = { d, id, ...at };
        }
      const gap = (next.d - near.d) / 2;
      let v: number;
      if (gap < 0.75)
        v =
          hash(near.id * cols * rows + next.id, 3) + hash(next.id * cols * rows + near.id, 3) > 0.8
            ? GLOWS
            : DARK;
      else if (gap < 1.5) v = DARK;
      else {
        // Every plate has a light of its own, and an edge that is lit from the hero's side.
        v = EVEN + Math.round((hash(near.id, 4) - 0.5) * 2.6);
        const facing = next.x - near.x + (next.y - near.y) * 0.6;
        if (gap < 3.2) v += facing < 0 ? 1 : -1;
        v = Math.max(EVEN - 2, Math.min(EVEN + 2, v));
      }
      out[y * PLATE_W + x] = v;
    }
  return (platesKept = out);
}

/**
 * The gold drains out of stone from its point down to its foot. Turns the rows above `edge` into plain
 * stone, and those just over it pixel by pixel. Rows above `from` are plain already. The plain stone is broken
 * into plates, and in some of the seams between them the gold stays behind.
 */
export function drain(
  o: Uint32Array,
  w: number,
  h: number,
  from: number,
  edge: number,
  seed = 0,
): void {
  const map = plates();
  for (let y = Math.max(0, from); y < Math.min(h, edge); y++) {
    const part = ((edge - y) / WEAVE) * 16;
    const row = ((y + seed * 37) % PLATE_H) * PLATE_W;
    for (let x = 0; x < w; x++) {
      const v = o[y * w + x]!;
      if (v === 0 || BAYER[((y & 3) << 2) | (x & 3)]! >= part) continue;
      const k = STONE.indexOf(v);
      if (k <= 0) continue;
      const m = map[row + ((x + seed * 53) & (PLATE_W - 1))]!;
      o[y * w + x] =
        m === GLOWS
          ? SEAM
          : m === DARK
            ? SPENT[0]!
            : SPENT[Math.max(1, Math.min(5, k + m - EVEN))]!;
    }
  }
}

/** Edge, body and light of a crumb. */
const CRUMB = [0, 3, 4].map((k) => `#${PLAIN[k]!.toString(16).padStart(6, "0")}`);

/** Rows over which a seam goes from its glow to dark. */
export const FADE = 40;
/** The glow in the seams dies from the point down: it is faint in the rows above `edge`, and dark higher up. */
export function quench(o: Uint32Array, w: number, h: number, from: number, edge: number): void {
  for (let i = Math.max(0, from) * w; i < Math.min(h, edge) * w; i++) {
    const v = o[i]!;
    if (v !== SEAM && v !== FAINT) continue;
    o[i] = i < (edge - FADE) * w ? SPENT[0]! : FAINT;
  }
}

/** How much of a spike stands out of the ground at an age, from 0 to 1. */
export function standing(age: number): number {
  if (age < 0) return 0;
  if (age < RISE) return 1 - (1 - (age + 1) / (RISE + 1)) ** 3;
  return 1 - clamp01((age - SINK) / (SPIKE_STEPS - SINK)) ** 2;
}

interface Standing {
  /** The middle of its foot, and the ground, in cells. */
  readonly x: number;
  readonly ground: number;
  readonly pane: Pane;
  readonly w: number;
  readonly h: number;
  /** Where its foot is in the picture, from the left, in canvas pixels. */
  readonly foot: number;
  /**
   * Paints some of its rows. It comes out of the ground point first over a few steps, and is painted
   * as it comes, so the step of the blow has less to do.
   */
  readonly paint: (rows: Rows) => void;
  /** Rows painted so far, from the top. */
  painted: number;
  /** For stone: the row of its point, and the rows its gold has left so far. */
  readonly tip?: number;
  plain: number;
  /** The row down to which the glow in its seams has died. */
  dying: number;
  readonly seed: number;
  age: number;
}

interface Fall {
  /** The middle of every foe it falls on, in cells. */
  readonly at: readonly number[];
  readonly half: number;
  readonly ground: number;
  readonly seed: number;
  age: number;
}

/** The great shapes on screen. */
export class SkillShapes {
  private standing: Standing[] = [];
  private fall: Fall | null = null;
  private fallPane: Pane | null = null;
  private clusterPane: Pane | null = null;
  private readonly fangPanes: Pane[] = [];

  constructor() {
    // Baked at load, so the first skill never waits.
    streaks();
    plates();
  }

  clear(): void {
    this.standing = [];
    this.fall = null;
  }

  /** Whether a skill has just drawn its shape, which then takes the place of the burst of its blow. */
  get fresh(): boolean {
    return (this.fall?.age ?? 99) < 6 || this.standing.some((s) => s.age < 6);
  }

  /** Water on every foe: their middles and half the width of the widest, in cells. */
  downpour(at: readonly number[], half: number, ground: number, seed: number): void {
    const wide = Math.min(FALL_W / 2 - 34, Math.max(42, half * S + 16));
    this.fall = { at, half: wide, ground: ground * S, seed: seed % 97, age: 0 };
  }

  /** A cluster that bursts up at x, `height` tall, in cells. */
  cluster(stone: boolean, x: number, ground: number, height: number, seed: number): void {
    const pane = (this.clusterPane ??= new Pane(CLUSTER_W, CLUSTER_H));
    this.standing = this.standing.filter((s) => s.pane !== pane);
    this.standing.push({
      x,
      ground,
      pane,
      w: CLUSTER_W,
      h: CLUSTER_H,
      foot: CLUSTER_W / 2,
      paint: (rows) => paintCluster(pane.px, stone, height * S, seed % 97, rows),
      painted: 0,
      tip: stone ? Math.max(0, Math.floor(CLUSTER_H - height * S * 1.07)) : undefined,
      plain: 0,
      dying: 0,
      seed: seed % 97,
      age: 0,
    });
  }

  /** The row of fangs between the shrine and the foe. */
  fangs(xs: readonly number[], ground: number, seed: number): void {
    this.standing = this.standing.filter((s) => !this.fangPanes.includes(s.pane));
    xs.forEach((x, i) => {
      const pane = (this.fangPanes[i] ??= new Pane(FANG_W, FANG_H));
      this.standing.push({
        x,
        ground,
        pane,
        w: FANG_W,
        h: FANG_H,
        foot: FANG_FOOT,
        paint: (rows) => paintFang(pane.px, (seed % 97) + i * 13, rows),
        painted: 0,
        tip: 0,
        plain: 0,
        dying: 0,
        seed: (seed % 97) + i * 13,
        age: 0,
      });
    });
  }

  step(): void {
    for (const s of this.standing) s.age++;
    if (this.standing.length > 0) this.standing = this.standing.filter((s) => s.age < SPIKE_STEPS);
    if (this.fall && ++this.fall.age >= FALL_STEPS) this.fall = null;
  }

  /** Under the fighters. */
  drawBehind(ctx: CanvasRenderingContext2D): void {
    if (this.fall) this.drawFall(ctx, this.fall);
    for (const s of this.standing) {
      const seen = Math.round(s.h * standing(s.age));
      if (seen < 1) continue;
      if (seen > s.painted) {
        s.paint([s.painted, seen]);
        s.pane.show(s.painted, seen);
        s.painted = seen;
      }
      if (s.tip !== undefined && s.age > COOL && s.dying < s.h + FADE) this.cool(s, s.tip);
      const left = Math.round(s.x * S - s.foot) / S;
      ctx.drawImage(s.pane.canvas, 0, 0, s.w, seen, left, s.ground - seen / S, s.w / S, seen / S);
      if (s.tip !== undefined && s.age > COOLED - 6) this.crumble(ctx, s, s.tip, left);
    }
  }

  /**
   * Takes the gold out of the next rows of a stone, and later the glow out of its seams: a few rows in every
   * step, and never both in one, so no step has much to do.
   */
  private cool(s: Standing, tip: number): void {
    if (s.plain < s.h) {
      const gone = Math.min(1, (s.age - COOL) / (COOLED - COOL));
      const edge = Math.round(tip + (s.h + WEAVE - tip) * gone);
      const from = Math.max(tip, s.plain);
      drain(s.pane.px, s.w, s.h, from, edge, s.seed);
      s.pane.show(from, Math.min(s.h, edge));
      s.plain = gone === 1 ? s.h : edge - WEAVE;
      return;
    }
    const rows = s.h + FADE - tip;
    const gone = Math.min(1, (s.age - COOLED) / (DEAD - COOLED));
    const edge = Math.round(tip + rows * gone);
    // Every other step is enough for a glow that dies slowly.
    if (gone < 1 && edge - s.dying < (rows * 1.5) / (DEAD - COOLED)) return;
    const from = Math.max(tip, s.dying - FADE);
    quench(s.pane.px, s.w, s.h, from, edge);
    s.pane.show(from, Math.min(s.h, edge));
    s.dying = edge;
  }

  /** Crumbs that break off the sides of a stone as it cools, and fall to its foot. */
  private crumble(ctx: CanvasRenderingContext2D, s: Standing, tip: number, left: number): void {
    const { px } = s.pane;
    const top = s.ground - s.h / S;
    const count = s.w === FANG_W ? 2 : 9;
    for (let i = 0; i < count; i++) {
      const age = s.age - (COOLED - 5) - Math.floor(hash(s.seed, 500 + i) * 15);
      if (age < 0) continue;
      const row = Math.floor(tip + (s.h - tip) * (0.12 + 0.6 * hash(s.seed, 520 + i)));
      const way = i & 1 ? 1 : -1;
      // From the edge of the stone on that side.
      let x = way < 0 ? 0 : s.w - 1;
      while (x >= 0 && x < s.w && px[row * s.w + x] === 0) x -= way;
      if (x < 0 || x >= s.w) continue;
      const y = Math.min(s.h - 2, row + 1.1 * age * age);
      if (y >= s.h - 2 && age > 16) continue;
      const size = 3 + Math.floor(hash(s.seed, 540 + i) * 4);
      const at = Math.round(x + way * (2 + age * (0.6 + hash(s.seed, 560 + i))));
      const down = Math.round(y - size);
      const wide = size + (i % 3);
      const block = (k: number, bx: number, by: number, w: number, h: number): void => {
        ctx.fillStyle = CRUMB[k]!;
        ctx.fillRect(left + (at + bx) / S, top + (down + by) / S, w / S, h / S);
      };
      // Its corners are off, and it is lit from above.
      block(0, -1, 0, wide + 2, size);
      block(0, 0, -1, wide, size + 2);
      block(1, 0, 0, wide, size);
      block(2, i & 1 ? 0 : 1, 0, wide - 1, Math.ceil(size / 2) - 1);
    }
  }

  private drawFall(ctx: CanvasRenderingContext2D, fall: Fall): void {
    const pane = (this.fallPane ??= new Pane(FALL_W, FALL_H));
    const age = fall.age < 5 ? fall.age : fall.age | 1;
    if (pane.of !== fall || pane.age !== age) {
      paintFall(pane.px, fall.half, fall.ground, age, fall.seed);
      pane.show();
      pane.of = fall;
      pane.age = age;
    }
    for (const x of fall.at) {
      ctx.drawImage(pane.canvas, Math.round(x * S - FALL_W / 2) / S, 0, FALL_W / S, FALL_H / S);
    }
  }
}
