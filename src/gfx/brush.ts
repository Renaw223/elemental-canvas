import { mix, pack } from "./color";

/*
 * Small tools for painting pictures pixel by pixel: ordered dither, stable noise, and heaps of blobs.
 * The scenery and its landmarks are painted with them.
 */

export interface Pic {
  px: Uint32Array;
  w: number;
  h: number;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** The ordered-dither threshold of a pixel, from 0 to 1. */
export const bayer = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;

/** A stable random number from 0 to 1 for two whole numbers and a seed. */
export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise along one line, from 0 to 1, changing about once per unit. */
export function wave(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return hash(i, 0, seed) * (1 - s) + hash(i + 1, 0, seed) * s;
}

export function put(p: Pic, x: number, y: number, rgb: number): void {
  if (x >= 0 && y >= 0 && x < p.w && y < p.h) p.px[y * p.w + x] = pack(rgb);
}

/** Moves a pixel toward a color by t (0 to 1). */
export function tint(p: Pic, x: number, y: number, rgb: number, t: number): void {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
  const v = p.px[y * p.w + x]!;
  put(p, x, y, mix(((v & 255) << 16) | (v & 0xff00) | ((v >>> 16) & 255), rgb, t));
}

/** A heap of round blobs: for each pixel of its box, how deep it lies in the deepest blob over it
 * (0 outside, 1 at a center) and which way that blob's surface faces there. */
export interface Heap {
  x0: number;
  y0: number;
  w: number;
  h: number;
  depth: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
}

export function heap(blobs: readonly (readonly [number, number, number])[], squash = 1): Heap {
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
