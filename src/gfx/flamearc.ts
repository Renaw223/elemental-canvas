// Ember's Flame Arc: a slash of fire from her sword through the foe it strikes. Its outer edge is a
// circle turned from one end to the other (a 2D rotation, the technique behind the skill). Every
// pixel behind that edge is turned back to find how far along the sweep and how deep behind the cut
// it lies, which gives its heat: white-hot and sharp along the cut, then pale, orange and red as it
// trails off inward into tongues of flame that stream back toward the sword.

import { hash, noise, tile } from "./blast";
import type { Point } from "./shapes";

/** Steps an arc stays on screen: it reaches the foe in three, then burns away from Ember's end. */
export const ARC_STEPS = 26;
const REACH = 3;
/** Canvas pixels of the sweep to a tongue of flame, about. */
const TONGUE = 26;

/** A circular arc: its center and radius, the angle it starts at, and how far it turns. */
export interface Sweep {
  cx: number;
  cy: number;
  r: number;
  from: number;
  turn: number;
}

/** The arc from (x0, y0) to (x1, y1) that bows up the screen by `lift`. */
export function sweepOf(x0: number, y0: number, x1: number, y1: number, lift: number): Sweep {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const half = Math.max(1e-3, Math.hypot(dx, dy) / 2);
  const h = Math.min(half * 0.95, Math.max(1e-3, lift));
  const r = (half * half + h * h) / (2 * h);
  // The normal of the chord that points up the screen (y grows downward).
  let nx = dy / (2 * half);
  let ny = -dx / (2 * half);
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  // The center lies below the chord, r - h from its middle.
  const cx = (x0 + x1) / 2 - nx * (r - h);
  const cy = (y0 + y1) / 2 - ny * (r - h);
  const from = Math.atan2(y0 - cy, x0 - cx);
  return { cx, cy, r, from, turn: wrap(Math.atan2(y1 - cy, x1 - cx) - from) };
}

/** An angle brought into the half turn either way: the arc bows less than a half circle. */
function wrap(a: number): number {
  return ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
}

/** The point at `t` (0 to 1) of a sweep: its start turned around the center. */
export function pointAt(s: Sweep, t: number): Point {
  const a = s.from + s.turn * t;
  return [s.cx + Math.cos(a) * s.r, s.cy + Math.sin(a) * s.r];
}

export interface FlameArc {
  sweep: Sweep;
  /** Its thickest, in canvas pixels, and its length along the cut. */
  width: number;
  length: number;
  seed: number;
  age: number;
  /** Every pixel it may touch: its place in the picture, its place along the cut, and its depth. */
  at: Uint32Array;
  along: Float32Array;
  depth: Float32Array;
}

/**
 * How much of its full width the arc has at `t` (0 at Ember, 1 at the foe): it comes to a point at
 * both ends, like the edge of a blade, and is fullest past the middle.
 */
export function arcWidth(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  return Math.pow(Math.sin(Math.PI * Math.pow(t, 1.4)), 0.7);
}

/** Lays an arc out in a picture `w` by `h` pixels: finds the pixels behind its edge, once. */
export function layArc(sweep: Sweep, width: number, seed: number, w: number, h: number): FlameArc {
  const { cx, cy, r, from, turn } = sweep;
  const length = r * Math.abs(turn);
  const at: number[] = [];
  const along: number[] = [];
  const depth: number[] = [];
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 0; i <= 32; i++) {
    const [x, y] = pointAt(sweep, i / 32);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const x0 = Math.max(0, Math.floor(left - width));
  const x1 = Math.min(w - 1, Math.ceil(right + width));
  const y0 = Math.max(0, Math.floor(top - 3));
  const y1 = Math.min(h - 1, Math.ceil(bottom + width));
  const inner = Math.max(0, r - width * 1.2);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < inner * inner || d2 > (r + 2) * (r + 2)) continue;
      const t = wrap(Math.atan2(dy, dx) - from) / turn;
      if (t < 0 || t > 1) continue;
      at.push(y * w + x);
      along.push(t * length);
      depth.push(r - Math.sqrt(d2));
    }
  }
  return {
    sweep,
    width,
    length,
    seed,
    age: 0,
    at: Uint32Array.from(at),
    along: Float32Array.from(along),
    depth: Float32Array.from(depth),
  };
}

/** How deep the flame trails behind the cut, for every pixel along it. */
const TRAIL = new Float32Array(1024);
function shapeTrail(arc: FlameArc): void {
  const n = Math.min(TRAIL.length, Math.ceil(arc.length) + 1);
  for (let s = 0; s < n; s++) TRAIL[s] = arc.width * 0.42 * arcWidth(s / arc.length);
  const count = Math.max(3, Math.round(arc.length / TONGUE));
  for (let i = 0; i < count; i++) {
    // The tongues stream back along the sweep as it burns.
    const middle = ((i + 0.3 + 0.6 * hash(arc.seed, i)) / count) * arc.length - arc.age * 2;
    const half = TONGUE * (0.7 + 0.5 * hash(arc.seed, 40 + i));
    const flick = 0.85 + 0.15 * Math.sin(arc.age * 0.9 + i * 2.1);
    const long = arc.width * (0.62 + 0.38 * hash(arc.seed, 80 + i)) * flick;
    for (let s = Math.ceil(middle - half); s <= middle + half; s++) {
      if (s < 0 || s >= n) continue;
      const p = 1 - Math.abs(s - middle) / half;
      const body = arc.width * 0.42 * arcWidth(s / arc.length);
      const reach = body + (long * arcWidth(s / arc.length) - body) * p * Math.sqrt(p);
      if (reach > TRAIL[s]!) TRAIL[s] = reach;
    }
  }
}

/** How far a tongue leans back along the sweep for each pixel of its depth. */
const LEAN = 1.5;

/**
 * Paints an arc at its age into `out`, the picture it was laid out in. `ramp` holds the packed
 * colors of the flame from its dark edge to white.
 */
export function paintArc(arc: FlameArc, ramp: Uint32Array, out: Uint32Array): void {
  const tex = tile();
  shapeTrail(arc);
  const { at, along, depth, length } = arc;
  const last = Math.min(TRAIL.length - 1, Math.ceil(length));
  const to = Math.min(1, (arc.age + 1) / REACH) * length;
  const burn = Math.max(0, (arc.age - REACH - 3) / (ARC_STEPS - REACH - 3));
  for (let i = 0; i < at.length; i++) {
    const s = along[i]!;
    if (s > to) continue;
    // Ember's end burns out first.
    const lost = burn * (2 - 1.1 * (s / length));
    if (lost >= 1) continue;
    const d = depth[i]!;
    const lean = Math.min(last, Math.round(s + Math.max(0, d) * LEAN));
    // Past the foe's end there is no flame to lean on: the tip itself.
    const trail = Math.min(TRAIL[lean]!, TRAIL[Math.round(s)]! * 2.2) * (1 - lost * 0.75);
    if (d > trail || (d < 0 && trail < 4)) continue;
    if (d < 0) {
      if (d > -1.5) out[at[i]!] = ramp[0]!;
      continue;
    }
    const v = d / Math.max(5, trail);
    // Streaks stretched along the sweep.
    const n = noise(tex, s * 0.06 + d * 0.09 - arc.age * 0.6, d * 0.24 + arc.seed) - 0.5;
    const heat = 1.3 - v * 1.25 + n * 1.1 * Math.min(1, v * 3) - lost * 0.9;
    const k = heat > 1.05 ? 4 : heat > 0.66 ? 3 : heat > 0.36 ? 2 : heat > 0.14 ? 1 : 0;
    out[at[i]!] = ramp[k]!;
  }
}
