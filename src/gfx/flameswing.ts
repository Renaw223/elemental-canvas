// Ember's Flame Arc: one swing that opens out as far as the foe. The blade turns around her shoulder
// (a 2D rotation, the technique behind the skill), see blowpose.ts for her body. The fire starts at the
// hilt, broad along the blade, and flies on along a spiral around the same shoulder, wider with every
// degree, until it comes down on the foe. It streams from the blade while that is held out, and is let
// go when the blade comes down. It is thickest and white where it cuts now; behind that it cools and
// breaks up, and it burns away from her end.

import { BAYER, hash, noise, tile } from "./blast";

/** Steps the fire of a swing stays on screen, and how many of them it takes to reach the foe. */
export const SWING_STEPS = 24;
const REACH_IN = 3;
/** The angle of the blade at which the fire flies off its tip. */
const LET_GO = -0.72;
/** Canvas pixels along the cut to a tongue of flame, about. */
const TONGUE = 38;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** The way of the fire: points one canvas pixel apart, from the blade over her head to the foe. */
export interface Path {
  readonly n: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** The direction across the cut, toward the inside of the swing. */
  readonly nx: Float32Array;
  readonly ny: Float32Array;
}

/** The angle the blade is held out at when the foe lies at `end`: higher for a foe high above her. */
export const aimAt = (end: number): number => Math.min(LET_GO, end - 0.55);

/** A spiral around the shoulder (cx, cy) from `near` pixels over her head out to the point (x, y). */
export function pathTo(cx: number, cy: number, near: number, x: number, y: number): Path {
  const far = Math.hypot(x - cx, y - cy);
  const end = Math.atan2(y - cy, x - cx);
  const from = aimAt(end);
  const turn = end - from;
  const at = (t: number): [number, number] => {
    const a = from + turn * t;
    const r = near + (far - near) * t ** 1.3;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const xs: number[] = [];
  const ys: number[] = [];
  // Walk it in small steps and keep a point for every pixel of its length.
  let [px, py] = at(0);
  let gone = 1;
  const steps = 1600;
  for (let i = 1; i <= steps; i++) {
    const [qx, qy] = at(i / steps);
    gone += Math.hypot(qx - px, qy - py);
    [px, py] = [qx, qy];
    if (gone < 1) continue;
    gone -= 1;
    xs.push(qx);
    ys.push(qy);
  }
  const n = xs.length;
  const path: Path = {
    n,
    x: Float32Array.from(xs),
    y: Float32Array.from(ys),
    nx: new Float32Array(n),
    ny: new Float32Array(n),
  };
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 3);
    const b = Math.min(n - 1, i + 3);
    const dx = path.x[b]! - path.x[a]!;
    const dy = path.y[b]! - path.y[a]!;
    const long = Math.hypot(dx, dy) || 1;
    // It turns clockwise on the screen, so the inside is on its right hand.
    path.nx[i] = -dy / long;
    path.ny[i] = dx / long;
  }
  return path;
}

/** Fire along a way, laid out in a picture: every pixel it may touch, once. */
export interface Fire {
  readonly path: Path;
  /** The thickest the fire gets, in canvas pixels. */
  readonly width: number;
  readonly seed: number;
  /** The place of each pixel in the picture, along the way, and inside its edge. */
  readonly at: Uint32Array;
  readonly along: Float32Array;
  readonly depth: Float32Array;
  /** The box of the picture that holds all of them. */
  readonly box: Region;
}

/** A part of a picture: its first column and row, and the ones after its last. */
export interface Region {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Fire that is laid out in pieces, so no single frame has to do all of it. */
export interface Laying {
  /** Lays out another part of it, from 0 to 1 of the whole. */
  more(part: number): void;
  /** The fire, with whatever was left to do done now. */
  done(): Fire;
}

/** Lays fire of a width along a path out in a picture `w` by `h` pixels, piece by piece. */
export function layFire(path: Path, width: number, seed: number, w: number, h: number): Laying {
  const taken = new Uint8Array(w * h);
  // No pixel is laid out twice, so the band of the fire is all the room it needs.
  const most = Math.min(w * h, Math.ceil((width * 1.1 + 3) * (path.n + 2) * 2));
  const at = new Uint32Array(most);
  const along = new Float32Array(most);
  const depth = new Float32Array(most);
  let n = 0;
  let [left, top, right, bottom] = [w, h, 0, 0];
  // Half pixels both ways leave no holes; the first to come takes a pixel.
  let d = -1;
  const layTo = (end: number): void => {
    for (; d < end; d += 0.5) {
      for (let j = 0; j < path.n * 2 - 1; j++) {
        const i = j >> 1;
        const x = Math.floor(path.x[i]! + path.nx[i]! * d + (j & 1) * path.ny[i]! * 0.5);
        const y = Math.floor(path.y[i]! + path.ny[i]! * d - (j & 1) * path.nx[i]! * 0.5);
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const k = y * w + x;
        if (taken[k]) continue;
        taken[k] = 1;
        if (x < left) left = x;
        if (x >= right) right = x + 1;
        if (y < top) top = y;
        if (y >= bottom) bottom = y + 1;
        at[n] = k;
        along[n] = i;
        depth[n++] = d;
      }
    }
  };
  return {
    more: (part) => layTo(Math.min(width * 1.1, d + part * (width * 1.1 + 1))),
    done: () => {
      layTo(width * 1.1);
      return {
        path,
        width,
        seed,
        at: at.subarray(0, n),
        along: along.subarray(0, n),
        depth: depth.subarray(0, n),
        box: { left, top, right, bottom },
      };
    },
  };
}

export interface Swing {
  readonly fire: Fire;
  age: number;
}

/**
 * Where the fire cuts now, and where it ends behind that, as parts of its way. While the blade is up
 * the fire ends at the blade; when it comes down the fire is let go and burns away toward the foe.
 */
export function spanAt(age: number): [tail: number, head: number] {
  const head = Math.min(1, 0.55 + (0.45 * (age + 0.4)) / REACH_IN);
  const gone = 0.97 * clamp01((age - 4) / (SWING_STEPS - 10)) ** 0.7;
  return [Math.min(gone, head), head];
}

/**
 * How thick fire is, `s` behind the cut (0 at the cut, 1 at its end): full soon, then thinner. `root` is
 * how thick it still is at its end: broad while it streams off the blade, a point once it has left.
 */
export function thickAt(s: number, root = 0): number {
  if (s < 0 || s > 1) return 0;
  // Round at the blade as well, not cut off.
  const round = root * Math.sqrt(Math.min(1, (1 - s) * 9));
  return Math.sqrt(Math.min(1, s * 8 + 0.08)) * (round + (1 - root) * (1 - s) ** 0.55);
}

/** How deep the fire is at every pixel along its way. */
const DEEP = new Float32Array(2048);
/** How thick the fire is at the blade, in parts of its thickest. */
const ROOT = 0.72;
/** How far a tongue of fire leans back along the way for each pixel of its depth. */
const LEAN = 1.7;

/**
 * Paints fire between two parts of its way into `out`, the picture it was laid out in. `cool` goes
 * from 0 to 1 as it dies, and `ramp` holds the packed colors of the flame from dark edge to white.
 */
export function paintFire(
  fire: Fire,
  [tail, head]: readonly [number, number],
  cool: number,
  age: number,
  ramp: Uint32Array,
  out: Uint32Array,
  w: number,
): void {
  const { path, width, seed, at, along, depth } = fire;
  const tex = tile();
  const shift = hash(seed, 3) * 64;
  const last = Math.min(DEEP.length, path.n) - 1;
  const to = head * last;
  const long = Math.max(24, to - tail * last);
  const root = ROOT * (1 - clamp01(tail / 0.12));
  DEEP.fill(0);
  for (let i = 0; i <= last; i++) DEEP[i] = width * 0.5 * thickAt((to - i) / long, root);
  // Tongues of uneven length and place that stream back along the way as it burns.
  const count = Math.max(2, Math.round(path.n / TONGUE));
  for (let k = 0; k < count; k++) {
    const mid = ((k + 0.9 * hash(seed, 10 + k)) / count) * path.n - age * 2.5;
    const half = TONGUE * (0.5 + 0.8 * hash(seed, 60 + k));
    const far = width * (0.55 + 0.5 * hash(seed, 110 + k));
    for (let i = Math.max(0, Math.ceil(mid - half)); i <= Math.min(last, mid + half); i++) {
      const p = 1 - Math.abs(i - mid) / half;
      const s = (to - i) / long;
      const deep = (0.5 * width + (far - 0.5 * width) * p ** 1.4) * thickAt(s, root);
      if (deep > DEEP[i]!) DEEP[i] = deep;
    }
  }
  let deepest = 2;
  for (let i = 0; i <= last; i++) if (DEEP[i]! > deepest) deepest = DEEP[i]!;
  for (let q = 0; q < at.length; q++) {
    // They are laid out from the edge inward: past the deepest tongue there is nothing more.
    if (depth[q]! > deepest) break;
    const i = along[q]!;
    if (i > to) continue;
    const s = (to - i) / long;
    if (s > 1) continue;
    const d = depth[q]!;
    const deep = Math.min(DEEP[Math.min(last, Math.round(i + d * LEAN))]!, DEEP[i]! * 2.4);
    if (d > Math.max(2, deep)) continue;
    const k = at[q]!;
    const x = k % w;
    const y = (k - x) / w;
    if (d < 0) continue;
    const v = d / Math.max(6, deep);
    // Streaks stretched along the cut.
    const n = noise(tex, i * 0.045 + d * 0.08 - age * 0.5, d * 0.22 + shift) - 0.5;
    const grain = (BAYER[((y & 3) << 2) | (x & 3)]! - 7.5) * 0.006;
    const heat = 1.6 - s * 0.95 - v * 1.1 + n * 1.1 * Math.min(1, v * 3) - cool * 0.8 + grain;
    const c = heat > 1.08 ? 4 : heat > 0.7 ? 3 : heat > 0.36 ? 2 : heat > 0.1 ? 1 : 0;
    // Away from the cut it breaks up into flecks, never the body of the fire.
    const worn = (0.66 - heat) * 0.95 + cool * 0.35;
    if (c < 3 && noise(tex, x * 0.31 + shift, y * 0.31 + age * 0.3) < worn) continue;
    out[k] = ramp[c]!;
  }
}

/** Paints the fire of a swing at its age. */
export function paintSwing(
  swing: Swing,
  age: number,
  ramp: Uint32Array,
  out: Uint32Array,
  w: number,
): void {
  const cool = clamp01((age - 4) / (SWING_STEPS - 5));
  paintFire(swing.fire, spanAt(age), cool, age, ramp, out, w);
}
