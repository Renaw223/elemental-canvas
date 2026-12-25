/**
 * The boss card has one light, the eclipse. The level's backdrop brings a sun or a moon of its own,
 * so the card's copy of it loses that one: the disc and its halo are filled with the sky of their
 * row, and whatever stands in front of the sky (leaves, stone, hills) stays.
 */

import { skyMask } from "./resultsstage";

/**
 * The circles a sun or a moon with its halo fits in, as shares of the picture's width: high in the
 * sky, or large and low at dusk.
 */
const HIGH = { x: 108 / 192, y: 36 / 192, r: 23.5 / 192 } as const;
const LOW = { x: 108 / 192, y: 47 / 192, r: 31 / 192 } as const;
/** Where only the low one shines, and how much brighter than the sky beside it that is. */
const DUSK = { y: 57 / 192, over: 90 } as const;
/** How far beside the halo the sky of a row is measured, as a share of the width. */
const BESIDE = 9 / 192;
/** A pixel this much darker than the sky (three colors summed) stands in front of it. */
const FRONT = 8;
/** How fast the fill follows the sky from one row to the next. */
const PACE = 0.12;

/** The mean color of the sky pixels of a row between two columns, or null when there are few. */
function skyBetween(d: Uint8ClampedArray, sky: Uint8Array, w: number, y: number, x0: number) {
  const sum = [0, 0, 0];
  let found = 0;
  const reach = Math.round(w * BESIDE);
  for (let x = Math.max(0, x0); x < Math.min(w, x0 + reach); x++) {
    if (!sky[y * w + x]) continue;
    found++;
    for (let k = 0; k < 3; k++) sum[k]! += d[(y * w + x) * 4 + k]!;
  }
  return found < reach * 0.2 ? null : sum.map((v) => v / found);
}

/** Takes the sun or the moon out of a picture (RGBA) whose ground starts at row `ground`. */
export function putOutLight(d: Uint8ClampedArray, w: number, ground: number): void {
  const sky = skyMask(d, w, ground);
  const at = (x: number, y: number): number => {
    const i = (Math.round(y * w) * w + Math.round(x * w)) * 4;
    return d[i]! + d[i + 1]! + d[i + 2]!;
  };
  const halo = at(LOW.x, DUSK.y) - at(LOW.x + LOW.r, DUSK.y) > DUSK.over ? LOW : HIGH;
  const cx = Math.round(halo.x * w);
  const cy = Math.round(halo.y * w);
  const r = Math.round(halo.r * w);
  let left = [0, 0, 0];
  let right = left;
  let known = false;
  for (let y = Math.max(0, cy - r); y < Math.min(ground, cy + r); y++) {
    const half = Math.floor(Math.sqrt(r * r - (y - cy) ** 2));
    const a = skyBetween(d, sky, w, y, cx - r - Math.round(w * BESIDE));
    const b = skyBetween(d, sky, w, y, cx + r);
    if (a || b) {
      // From row to row the sky changes little: a cloud beside the halo must not draw a stripe.
      const next = [a ?? b!, b ?? a!] as const;
      const pace = known ? PACE : 1;
      left = left.map((v, k) => v + (next[0][k]! - v) * pace);
      right = right.map((v, k) => v + (next[1][k]! - v) * pace);
      known = true;
    }
    if (!known) continue;
    for (let x = cx - half; x <= cx + half; x++) {
      const i = (y * w + x) * 4;
      const t = (x - cx + r) / (r * 2);
      const fill = left.map((v, k) => v + (right[k]! - v) * t);
      const lit = d[i]! + d[i + 1]! + d[i + 2]! - fill[0]! - fill[1]! - fill[2]!;
      if (lit < -FRONT) continue;
      for (let k = 0; k < 3; k++) d[i + k] = Math.round(fill[k]!);
    }
  }
}

/** A copy of a backdrop without its sun or moon. */
export function withoutLight(backdrop: HTMLCanvasElement, ground: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = backdrop.width;
  canvas.height = backdrop.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return backdrop;
  ctx.drawImage(backdrop, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  putOutLight(image.data, canvas.width, Math.min(ground, canvas.height));
  ctx.putImageData(image, 0, 0);
  return canvas;
}
