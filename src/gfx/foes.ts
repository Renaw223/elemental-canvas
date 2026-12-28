import { flinchBend, flinchRoom, type Flinch } from "./blowpose";
import { rememberPixels } from "./standout";
import type { BossKind, EnemyKind } from "../game/battle/enemies";
import type { WeaponElement } from "../game/battle/weapons";
import { mix, pack } from "./color";
import { rimAt } from "./bossstage";
import { enlarge, type Pixels } from "./enlarge";
import { ENEMY_PIXELS, type EnemyPixels } from "./enemypixels";
import { PIXEL_ALPHABET } from "./heropixels";
import { TONE_OF, type Tone } from "./palette";

/**
 * The enemies as pixel sprites at four pixels per cell, the same as the heroes, from the pixel art
 * in enemypixels.ts. A boss has a picture at the size it has on the field, and each servant its own;
 * only the Tide King shares his kind with lesser slimes.
 *
 * The art is one still picture. The motion is made here by an image warp: every pixel of a frame
 * looks up where it came from in the still picture (an inverse mapping), shifted by a small sine
 * wave. Cloth sways more toward the hem, flames lean, wings beat, stone only breathes. One loop is
 * FOE_FRAMES frames, each baked once into a canvas and reused.
 */

/** Pixels per cell of the art. */
export const FOE_PX = 4;
/** Frames in one loop of the idle motion. */
export const FOE_FRAMES = 12;
/** Empty pixels around the art, so the warp and the outline have room. */
export const FOE_MARGIN = 8;

/** A boss has a picture for the scenes, and a `giant` one, larger still, for the field. */
export type FoeRank = "lesser" | "boss" | "giant";

/** How much larger a boss stands on the field than in its picture. */
const LOOM: Record<BossKind, number> = {
  herald: 1.5,
  wisp: 1.9,
  brute: 1.5,
  phantom: 1.5,
  slime: 1.9,
  drake: 1.9,
  witch: 1.5,
  dragon: 1.5,
};
/** The light of the eclipse on the edges of a boss, by the sky it fights under. */
export const BOSS_RIM: Record<BossKind, number> = {
  herald: 0xffe9b0,
  wisp: 0xffe9b0,
  brute: 0xffa45c,
  drake: 0xffa45c,
  phantom: 0xc9a8ff,
  slime: 0xc9a8ff,
  witch: 0xc9a8ff,
  dragon: 0xc8f4ff,
};

/** Where the middle of the creature's body is across its picture, 0 to 1. */
const CENTER: Record<EnemyKind, number> = {
  herald: 0.42,
  wisp: 0.45,
  brute: 0.5,
  phantom: 0.52,
  slime: 0.5,
  drake: 0.4,
  witch: 0.42,
  dragon: 0.42,
  blot: 0.55,
  chime: 0.4,
  gatehand: 0.5,
  hearth: 0.5,
  veil: 0.58,
  doll: 0.62,
  crow: 0.45,
};

/** Where the eyes are in the boss picture (a share of its width and height), for the intro. */
export const BOSS_EYES: Record<BossKind, { x: number; y: number }> = {
  herald: { x: 0.25, y: 0.18 },
  wisp: { x: 0.31, y: 0.44 },
  brute: { x: 0.39, y: 0.21 },
  phantom: { x: 0.49, y: 0.15 },
  slime: { x: 0.35, y: 0.69 },
  drake: { x: 0.03, y: 0.45 },
  witch: { x: 0.31, y: 0.22 },
  dragon: { x: 0.04, y: 0.53 },
};

/** How far a point of a picture is shifted, in pixels. */
interface Shift {
  dx: number;
  dy: number;
}

/**
 * The idle motion of a kind at a moment: gives how far the picture is shifted, in pixels, at a point
 * of it. `u` and `v` run from 0 to 1 across and down the picture; `phase` runs from 0 to 2 pi over
 * one loop. A picture asks for every one of its pixels, so what is the same for all of them is worked
 * out once, and the answer is always the same object, filled in again.
 */
function foeMotion(kind: EnemyKind, phase: number): (u: number, v: number) => Shift {
  const wave = (k: number): number => Math.sin(phase - k);
  const at: Shift = { dx: 0, dy: 0 };
  switch (kind) {
    case "herald":
    case "witch": {
      const lift = wave(0) * 0.8;
      return (u, v) => {
        // The gown: still at the shoulders, swaying at the hem, the train a little behind the rest.
        const cloth = Math.max(0, v - 0.35) / 0.65;
        at.dx = cloth && 3.2 * cloth * cloth * wave(v * 3 + u * 2);
        at.dy = v < 0.5 ? lift : 0;
        return at;
      };
    }
    case "veil":
    case "phantom": {
      at.dy = wave(0.6);
      return (u, v) => {
        // Veil and mist: the whole ghost drifts, the frayed end most of all.
        const free = v * v + u * 0.35;
        at.dx = 3.4 * free * wave(v * 5);
        return at;
      };
    }
    case "wisp":
      return (u, v) => {
        // Smoke: the mask holds still while the tails curl.
        const away = Math.min(1, Math.hypot(u - 0.3, v - 0.4) * 1.5);
        at.dx = 2.6 * away * wave(v * 5);
        at.dy = 1.8 * away * wave(u * 5 + 1);
        return at;
      };
    case "blot": {
      const drip = wave(1);
      return (_, v) => {
        // Ink: the hood sways, the puddle stays where it was spilled.
        const up = 1 - v;
        at.dx = 2.4 * up * wave(v * 3);
        at.dy = 1.2 * up * drip;
        return at;
      };
    }
    case "chime": {
      const swing = wave(0);
      at.dy = 0.8 * wave(1.5);
      return (_, v) => {
        // A bell swings about its crown, and the spark under it swings further.
        at.dx = 3.4 * v * v * swing;
        return at;
      };
    }
    case "hearth":
      return (_, v) => {
        // Iron stands still; only the flame over the chimney moves.
        const flame = Math.max(0, 0.35 - v) / 0.35;
        at.dx = flame && 2.6 * flame * wave(v * 9);
        return at;
      };
    case "doll":
      at.dy = 1.2 * wave(0);
      return (_, v) => {
        // Cloth on a string: the head nods, the feet dangle a little late.
        at.dx = 3.6 * wave(v * 4) * Math.abs(v - 0.45);
        return at;
      };
    case "crow": {
      const [fold, beat, drift] = [wave(1), wave(0), 1.2 * wave(2)];
      return (_, v) => {
        const wing = Math.max(0, 0.55 - v) / 0.55;
        at.dx = 1.5 * wing * fold;
        at.dy = 6.5 * wing * wing * beat + drift;
        return at;
      };
    }
    case "gatehand":
    case "brute": {
      const breath = 1.5 * wave(0);
      return (_, v) => {
        // Stone: the chest rises and falls, the feet never move.
        at.dy = v < 0.62 ? breath * (1 - v * 0.8) : 0;
        return at;
      };
    }
    case "slime": {
      const [slow, swell] = [wave(0), wave(Math.PI)];
      return (u, v) => {
        // Water: the dome sinks and swells, and a slow wave runs through it.
        at.dx = (u - 0.5) * 5 * slow * v;
        at.dy = (1 - v) * 3.2 * swell;
        return at;
      };
    }
    case "drake":
      return (u, v) => {
        // Flames lean back along the spine, the tail swings, the legs stay planted.
        const tail = Math.max(0, u - 0.55) / 0.45;
        const flame = Math.max(0, 0.45 - v);
        at.dx = flame && 5 * flame * wave(u * 9);
        at.dy = tail && 3.5 * tail * tail * wave(u * 3);
        return at;
      };
    case "dragon": {
      const [fold, beat, follow, nod] = [wave(1), wave(0), wave(2.2), wave(1.6)];
      return (u, v) => {
        // The wings beat: the higher above the back, the further they travel. The neck and the tail
        // answer half a beat later.
        const wing = u > 0.24 && u < 0.92 ? Math.max(0, 0.62 - v) / 0.62 : 0;
        const tail = Math.max(0, u - 0.72) / 0.28;
        const neck = Math.max(0, 0.22 - u) / 0.22;
        at.dx = 2 * wing * fold;
        at.dy = 11 * wing * wing * beat + 3 * tail * follow + 2 * neck * nod;
        return at;
      };
    }
  }
}

/** The idle motion of a kind at one point of its picture. */
export function foeShift(kind: EnemyKind, u: number, v: number, phase: number): Shift {
  return foeMotion(kind, phase)(u, v);
}

interface Still extends Pixels {
  /** The column that stands over the middle of the enemy's box. */
  foot: number;
}

const stills = new Map<string, Still>();

/** The most pixels any point of a creature moves away from its place, the sway of a giant included. */
export const strayOf = (kind: EnemyKind): number => (kind === "dragon" ? 18 : 10);

const spansKept = new WeakMap<Pixels, Int16Array>();
/**
 * For each row of a finished picture, margin included, the first and the last column that a pixel of
 * the figure can reach when it moves by up to `far`: the empty air beside it is passed over.
 */
function spansOf(art: Pixels, far: number): Int16Array {
  let spans = spansKept.get(art);
  if (spans) return spans;
  const { width, height, px } = art;
  const h = height + FOE_MARGIN * 2;
  spans = new Int16Array(h * 2);
  const first = new Int16Array(height).fill(width);
  const last = new Int16Array(height).fill(-1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!px[y * width + x]) continue;
      if (last[y] === -1) first[y] = x;
      last[y] = x;
    }
  }
  for (let y = 0; y < h; y++) {
    let [from, to] = [width, -1];
    const at = y - FOE_MARGIN;
    for (let k = Math.max(0, at - far); k <= Math.min(height - 1, at + far); k++) {
      from = Math.min(from, first[k]!);
      to = Math.max(to, last[k]!);
    }
    // An empty row stays empty: its first column lies far behind its last one.
    spans[y * 2] = to < 0 ? 1 : from - far + FOE_MARGIN;
    spans[y * 2 + 1] = to < 0 ? 0 : to + far + FOE_MARGIN;
  }
  spansKept.set(art, spans);
  return spans;
}

/** Unpacks the run-length rows of a picture. */
export function decodePixels(art: EnemyPixels): Pixels {
  const rows = art.rows.split("/");
  const colors: number[] = [];
  for (let i = 0; i < art.palette.length; i += 6) {
    const rgb = parseInt(art.palette.slice(i, i + 6), 16);
    const bgr = ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >> 16);
    colors.push((0xff000000 | bgr) >>> 0);
  }
  const px = new Uint32Array(art.width * rows.length);
  rows.forEach((row, y) => {
    let x = 0;
    for (const [, count, ch] of row.matchAll(/(\d*)([a-zA-Z.])/g)) {
      const run = count ? Number(count) : 1;
      if (ch !== ".") {
        const at = y * art.width + x;
        px.fill(colors[PIXEL_ALPHABET.indexOf(ch!)]!, at, at + run);
      }
      x += run;
    }
  });
  return { width: art.width, height: rows.length, px };
}

function still(kind: EnemyKind, rank: FoeRank): Still {
  const key = `${kind}:${rank}`;
  let s = stills.get(key);
  if (!s) {
    if (rank === "giant") {
      const art = still(kind, "boss");
      const by = LOOM[kind as BossKind] ?? 1;
      const big = enlarge(art, by);
      catchLight(big, BOSS_RIM[kind as BossKind] ?? 0xffffff);
      // Its front stays where it was, so the reach of its blows and of yours does not change: it
      // grows up and back.
      const front = frontOf(art);
      s = { ...big, foot: Math.round(art.foot + front * (by - 1)) };
    } else {
      const pictures = ENEMY_PIXELS[kind];
      const art = decodePixels((pictures[rank] ?? pictures.boss ?? pictures.lesser)!);
      s = { ...art, foot: art.width * CENTER[kind] };
    }
    stills.set(key, s);
  }
  return s;
}

/** A packed pixel back to a color. */
const rgbOf = (v: number): number => ((v & 255) << 16) | (v & 0xff00) | ((v >>> 16) & 255);

/** The first column of a picture with something in it. */
function frontOf({ px, width, height }: Pixels): number {
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) if (px[y * width + x]) return x;
  }
  return 0;
}

/** Lights the edges that face up and outward, two pixels deep, as a light behind the figure does. */
function catchLight(art: Pixels, color: number): void {
  const { px, width, height } = art;
  const from = Uint32Array.from(px);
  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && from[y * width + x] !== 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = from[y * width + x]!;
      if (!v) continue;
      const t = Math.max(rimAt(solid, x, y), solid(x, y) ? rimAt(solid, x, y - 1) * 0.6 : 0) * 0.85;
      if (t > 0) px[y * width + x] = pack(mix(rgbOf(v), color, t));
    }
  }
}

/** Where a creature's picture lies around the point it stands on, in art pixels. */
export interface FoeShape {
  left: number;
  right: number;
  top: number;
  /** The middle of its body: the average place of its pixels. */
  midX: number;
  midY: number;
}

const shapes = new Map<string, FoeShape>();

export function foeShape(kind: EnemyKind, rank: FoeRank): FoeShape {
  const key = `${kind}:${rank}`;
  let shape = shapes.get(key);
  if (shape) return shape;
  const { px, width, height, foot } = still(kind, rank);
  shape = { left: width, right: 0, top: height, midX: 0, midY: 0 };
  let n = 0;
  for (let i = 0; i < px.length; i++) {
    if (!px[i]) continue;
    const x = i % width;
    const y = (i - x) / width;
    shape.left = Math.min(shape.left, x);
    shape.right = Math.max(shape.right, x + 1);
    shape.top = Math.min(shape.top, y);
    shape.midX += x;
    shape.midY += y;
    n++;
  }
  shape.left -= foot;
  shape.right -= foot;
  shape.top -= height;
  shape.midX = shape.midX / Math.max(1, n) - foot;
  shape.midY = shape.midY / Math.max(1, n) - height;
  shapes.set(key, shape);
  return shape;
}

export interface FoeSprite {
  canvas: HTMLCanvasElement;
  /** The column of the canvas that stands over the middle of the enemy's box. */
  centerX: number;
  /** The row of the canvas that rests on the bottom of the enemy's box. */
  baseY: number;
}

const cache = new Map<string, HTMLCanvasElement>();

/** What lights an enemy up as it is hit: the element of the blow, or a plain one. */
export type FoeLight = WeaponElement | "plain";

/** The ink of the marks over the enemies: the edge of a figure lit up by a hit. */
const INK = 0x0b0f1a;
/** A blow without an element: steel and white. */
const PLAIN: Tone = { main: 0xaab4c8, hi: 0xf4f0e6, deep: 0x4c5570 };

/** The share of a figure's pixels that is no lighter than each of the first four tones. */
const LIT_SHARES = [0.08, 0.2, 0.36, 0.54] as const;
/** The same for the steps by which a figure sinks into the shadow of a burst. */
const SHADE_SHARES = [0.4, 0.65, 0.82, 0.93] as const;

/**
 * The tones a figure takes as it is lit up, one for each brightness from 0 to 255: its shadows in a
 * deep edge of the element, then the element's deep, main and high tones, and white on almost half
 * of it. The tones go by rank (a histogram, equalized), not by brightness, so a dark creature lights
 * up as much as a pale one, and its own drawing stays readable in the white.
 */
export function litTones(px: Uint32Array, light: FoeLight): Uint32Array {
  const { deep, main, hi }: Tone = light === "plain" ? PLAIN : TONE_OF[light];
  return ranked(px, LIT_SHARES, [mix(deep, INK, 0.6), deep, main, hi, 0xffffff].map(pack));
}

const counts = new WeakMap<Uint32Array, Uint32Array>();
/** How many pixels of a picture there are of each brightness, counted once. */
function countOf(px: Uint32Array): Uint32Array {
  let count = counts.get(px);
  if (count) return count;
  count = new Uint32Array(256);
  let [last, b] = [0, 0];
  for (let i = 0; i < px.length; i++) {
    const p = px[i]!;
    if (!p) continue;
    if (p !== last) b = brightness((last = p));
    count[b]!++;
  }
  counts.set(px, count);
  return count;
}

/** One of `colors` for each brightness, by the share of the pixels that is no lighter. */
function ranked(px: Uint32Array, shares: readonly number[], colors: readonly number[]) {
  const count = countOf(px);
  const total = count.reduce((a, b) => a + b, 0);
  const out = new Uint32Array(256);
  let below = 0;
  for (let b = 0; b < 256; b++) {
    // The middle of the pixels of this brightness, in the order from dark to light.
    const rank = (below + count[b]! / 2) / Math.max(1, total);
    below += count[b]!;
    let k = 0;
    while (k < shares.length && rank > shares[k]!) k++;
    out[b] = colors[k]!;
  }
  return out;
}

/**
 * A figure in the shadow of a heavy blow, whose burst shines behind it: its own drawing sunk toward
 * the ink, the dark parts deepest and its pale mask hardly at all, with a band of the element's
 * light down the edges that face the blow. The light also washes over its near side and dies away
 * toward its back, so the blow is felt; the rest keeps its own colors, and it is still that creature.
 */
export function shadowed(art: Pixels, light: FoeLight): Uint32Array {
  const { deep, main, hi }: Tone = light === "plain" ? PLAIN : TONE_OF[light];
  const { width: w, height: h, px } = art;
  const warm = [mix(deep, INK, 0.7), deep, main, main, hi];
  const steps = [0.7, 0.55, 0.38, 0.2, 0];
  const { tones, of } = tonesOf(px);
  const sink = ranked(
    px,
    SHADE_SHARES,
    steps.map((_, i) => i),
  );
  const near = pack(hi);
  const next = pack(main);
  const out = new Uint32Array(px.length);
  // The same few tones come again and again, so each is mixed once for every step of the wash.
  const WASHES = 6;
  const mixed = new Uint32Array(tones.length * WASHES);
  // In five steps, and gone past the middle of the body.
  const washes = Uint8Array.from({ length: w }, (_, x) =>
    Math.max(0, Math.ceil((1 - x / (w * 0.5)) * 5)),
  );
  for (let y = 0, i = 0; y < h; y++) {
    // Whether the seven pixels before this one are part of the body, one bit for each, the last one
    // in the lowest bit: only an edge with open air beyond it is lit, not every hole in a ragged cloak.
    let body = 0;
    for (let x = 0; x < w; x++, i++) {
      const p = px[i]!;
      if (!p) {
        body <<= 1;
        continue;
      }
      if (!(body & 0b0100101)) out[i] = near;
      else if (!(body & 0b1001010)) out[i] = next;
      else {
        const at = of[i]! * WASHES + washes[x]!;
        let tone = mixed[at]!;
        if (tone === 0) {
          const k = sink[brightness(p)]!;
          tone = pack(mix(mix(rgbOf(p), INK, steps[k]!), warm[k]!, (washes[x]! / 5) * 0.55));
          mixed[at] = tone;
        }
        out[i] = tone;
      }
      body = (body << 1) | 1;
    }
  }
  return out;
}

/** The different tones of a picture, and which of them each of its pixels has. */
interface Tones {
  readonly tones: Uint32Array;
  readonly of: Uint16Array;
}
const tonesKept = new WeakMap<Uint32Array, Tones>();
/** Worked out once for a picture: a hard blow asks again for every element. */
function tonesOf(px: Uint32Array): Tones {
  let kept = tonesKept.get(px);
  if (kept) return kept;
  const index = new Map<number, number>();
  const of = new Uint16Array(px.length);
  let [last, at] = [-1, 0];
  for (let i = 0; i < px.length; i++) {
    const p = px[i]!;
    if (!p) continue;
    if (p !== last) {
      last = p;
      const have = index.get(p);
      if (have === undefined) index.set(p, (at = index.size));
      else at = have;
    }
    of[i] = at;
  }
  kept = { tones: Uint32Array.from(index.keys()), of };
  tonesKept.set(px, kept);
  return kept;
}

/** The brightness of a packed pixel, 0 to 255 (the weights of the eye for red, green and blue). */
function brightness(p: number): number {
  return Math.round((p & 255) * 0.299 + ((p >> 8) & 255) * 0.587 + ((p >> 16) & 255) * 0.114);
}

/**
 * Every empty pixel next to the figure, as a one pixel ring in `color` (packed). With `far`, only
 * the side that faces the hero has that color, and the rest of the ring is `far`.
 */
function outline(px: Uint32Array, w: number, h: number, color: number, far = color): void {
  const src = px.slice();
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (src[i]) continue;
      if (src[i + 1]) px[i] = color;
      else if (src[i - 1] || src[i - w] || src[i + w]) px[i] = far;
    }
  }
}

/** The places of the pixels that outline() would paint around a big foe, for each of its frames. */
const rings = new WeakMap<HTMLCanvasElement, Uint32Array>();
function ringOf(px: Uint32Array, w: number, h: number): Uint32Array {
  const ring: number[] = [];
  for (let y = 1; y < h - 1; y++)
    for (let i = y * w + 1; i < y * w + w - 1; i++)
      if (!px[i] && (px[i + 1] || px[i - 1] || px[i - w] || px[i + w])) ring.push(i);
  return Uint32Array.from(ring);
}

/** The art in shadow against a light, kept: a hard blow shows it in one pose after another. */
const darks = new WeakMap<Pixels, Partial<Record<FoeLight, Uint32Array>>>();
function darkened(art: Pixels, light: FoeLight): Uint32Array {
  let made = darks.get(art);
  if (!made) darks.set(art, (made = {}));
  return (made[light] ??= shadowed(art, light));
}

/** A picture bent by a blow: which pixel of the art goes where, and the ring around its shape. */
interface Bent {
  readonly to: Uint32Array;
  readonly from: Uint32Array;
  /** First the `near` places that have the body on their right, where a blow comes from. */
  readonly ring: Uint32Array;
  readonly near: number;
}

const bents = new WeakMap<Pixels, Partial<Record<Flinch, Bent>>>();

/** Room to write a bend down, used again for each. */
let places = new Uint32Array(0);

/** Worked out once for each pose, and used for every light the foe is seen in. */
function bentOf(art: Pixels, pose: Flinch, room: number, w: number, h: number): Bent {
  let made = bents.get(art);
  if (!made) bents.set(art, (made = {}));
  const have = made[pose];
  if (have) return have;
  const across = Float64Array.from({ length: w }, (_, x) =>
    Math.min(1, Math.max(0, (x - room) / art.width)),
  );
  const { dx, dy, row } = flinchBend(pose, across, art.width, art.height);
  const { px, width, height } = art;
  if (places.length < 2 * w * h) places = new Uint32Array(2 * w * h);
  // The places in the first half, and the pixels they get in the second.
  const to = places.subarray(0, w * h);
  const from = places.subarray(w * h);
  const body = new Uint8Array(w * h);
  let [n, left, right] = [0, w, 0];
  for (let y = 0; y < h; y++) {
    row(Math.min(1, Math.max(0, (y - room) / height)));
    const sy = y - room;
    for (let x = 0; x < w; x++) {
      const ay = Math.round(sy - dy[x]!);
      if (ay < 0 || ay >= height) continue;
      const ax = Math.round(x - room - dx[x]!);
      if (ax < 0 || ax >= width) continue;
      const at = ay * width + ax;
      if (px[at] === 0) continue;
      const i = y * w + x;
      to[n] = i;
      from[n++] = at;
      body[i] = 1;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  const [first, last] = n > 0 ? [to[0]!, to[n - 1]!] : [0, 0];
  const bent = { to: to.slice(0, n), from: from.slice(0, n) };
  // The ring: the near places from the front of the same buffer, the far ones from its back.
  let [near, far] = [0, places.length];
  const top = Math.max(1, Math.floor(first / w) - 1);
  const bottom = Math.min(h - 2, Math.floor(last / w) + 1);
  const [start, end] = [Math.max(1, left - 1), Math.min(w - 2, right + 1)];
  for (let y = top; y <= bottom; y++) {
    for (let i = y * w + start, stop = y * w + end; i <= stop; i++) {
      if (body[i]) continue;
      if (body[i + 1]) places[near++] = i;
      else if (body[i - 1] || body[i - w] || body[i + w]) places[--far] = i;
    }
  }
  const ring = new Uint32Array(near + places.length - far);
  ring.set(places.subarray(0, near));
  ring.set(places.subarray(far).reverse(), near);
  return (made[pose] = { ...bent, ring, near });
}

/**
 * One frame of an enemy. `glow` (0xRRGGBB) rings it with the color of the element it carries;
 * `light` lights it up in the tones of the blow for the moment it is hit, inside a dark edge;
 * `dark` puts it in shadow against the burst of a heavy blow, inside a bright one.
 */
export function foeSprite(
  kind: EnemyKind,
  rank: FoeRank,
  frame: number,
  glow: number | null = null,
  light: FoeLight | null = null,
  dark = false,
  flinch: Flinch | null = null,
): FoeSprite {
  const art = still(kind, rank);
  const room = FOE_MARGIN + (flinch ? flinchRoom(art.width, art.height) : 0);
  const at = {
    centerX: room + art.foot,
    baseY: room + art.height,
  };
  // A flash lasts a few frames: one lit picture is enough for it. Bent by a blow, it holds its breath.
  const f = light || flinch ? 0 : ((frame % FOE_FRAMES) + FOE_FRAMES) % FOE_FRAMES;
  const key = `${kind}:${rank}:${f}:${light ?? glow ?? ""}${light && dark ? ":dark" : ""}:${flinch ?? ""}`;
  let canvas = cache.get(key);
  if (canvas) return { canvas, ...at };

  const w = art.width + room * 2;
  const h = art.height + room * 2;
  // A big foe in the color of an element is its common picture with a ring around it.
  const plain =
    !light && glow !== null && rank !== "lesser"
      ? foeSprite(kind, rank, f, null, null, false, flinch).canvas
      : null;
  canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not supported");
  const image = ctx.createImageData(w, h);
  const px = new Uint32Array(image.data.buffer);
  if (plain && glow !== null) {
    const color = pack(glow);
    for (const i of rings.get(plain) ?? []) px[i] = color;
    ctx.putImageData(image, 0, 0);
    ctx.drawImage(plain, 0, 0);
    cache.set(key, canvas);
    return { canvas, ...at };
  }
  const phase = (f / FOE_FRAMES) * Math.PI * 2;
  const lit = light && !dark ? litTones(art.px, light) : null;
  const from = light && dark ? darkened(art, light) : art.px;
  if (flinch) {
    const bent = bentOf(art, flinch, room, w, h);
    for (let i = 0; i < bent.to.length; i++) {
      const p = from[bent.from[i]!]!;
      px[bent.to[i]!] = lit ? lit[brightness(p)]! : p;
    }
    if (light || glow !== null) {
      const { hi, deep }: Tone = !light || light === "plain" ? PLAIN : TONE_OF[light];
      const burning = dark && rank === "giant";
      const near = pack(burning ? hi : light ? INK : glow!);
      const far = pack(burning ? deep : light ? INK : glow!);
      bent.ring.forEach((at, i) => (px[at] = i < bent.near ? near : far));
    } else if (rank !== "lesser") rings.set(canvas, bent.ring);
    ctx.putImageData(image, 0, 0);
    if (rank === "lesser") rememberPixels(canvas, image);
    cache.set(key, canvas);
    return { canvas, ...at };
  }
  // The motion grows with the picture, but not all the way, so a giant moves heavily.
  const sway = rank === "giant" ? 1.25 : 1;
  const motion = foeMotion(kind, phase);
  const spans = spansOf(art, strayOf(kind));
  for (let y = 0; y < h; y++) {
    const sy = y - room;
    const v = Math.min(1, Math.max(0, sy / art.height));
    const end = Math.min(w - 1, spans[y * 2 + 1]!);
    for (let x = Math.max(0, spans[y * 2]!); x <= end; x++) {
      const sx = x - room;
      const u = Math.min(1, Math.max(0, sx / art.width));
      const { dx, dy } = motion(u, v);
      const ax = Math.round(sx - dx * sway);
      const ay = Math.round(sy - dy * sway);
      if (ax < 0 || ay < 0 || ax >= art.width || ay >= art.height) continue;
      const p = from[ay * art.width + ax]!;
      if (p) px[y * w + x] = lit ? lit[brightness(p)]! : p;
    }
  }
  if (light) {
    // An edge around it, so its shape still reads: dark around the light, against a bright sky or
    // snow. In shadow it is bright on the side of the blow and deep around the rest, so the light has
    // a direction and the shape still stands off the night.
    const rim = light === "plain" ? PLAIN : TONE_OF[light];
    if (dark && rank === "giant") outline(px, w, h, pack(rim.hi), pack(rim.deep));
    else outline(px, w, h, pack(INK));
  } else if (glow !== null) outline(px, w, h, pack(glow));
  else if (rank !== "lesser") rings.set(canvas, ringOf(px, w, h));
  ctx.putImageData(image, 0, 0);
  // Only a small foe gets the light of the sky on its edges.
  if (rank === "lesser") rememberPixels(canvas, image);
  cache.set(key, canvas);
  return { canvas, ...at };
}

/** The frame of the idle loop at a tick: wings beat faster than cloth, stone breathes slowest. */
export function foeFrame(kind: EnemyKind, tick: number): number {
  const slow = kind === "brute" || kind === "gatehand";
  const ticks = slow ? 14 : kind === "crow" ? 5 : kind === "dragon" || kind === "wisp" ? 7 : 10;
  return Math.floor(tick / ticks) % FOE_FRAMES;
}
