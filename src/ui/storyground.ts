// The ground of the story scenes and the stone the words are cut into. The light behind the speaker
// is low, so everyone on the ground throws a long shadow toward the viewer, and the stone lies in the
// grass in front of them with its upper edge in the same light.

import { flatStep } from "./pixelstage";
import { grain } from "./storyshrine";

/** Rows of ground in sight below the horizon line. */
export const FLOOR_ROWS = 96;

/** The color of the level's grass in the dusk. */
export function grassTone(backdrop: HTMLCanvasElement, ground: number, grim: boolean): number[] {
  const d = backdrop.getContext("2d")?.getImageData(0, ground + 1, backdrop.width, 2).data;
  if (!d) return [40, 50, 50];
  const sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k]! += d[i + k]!;
  const dusk = grim ? [0.52, 0.42, 0.56] : [0.52, 0.56, 0.72];
  return sum.map((v, k) => (v / (d.length / 4)) * dusk[k]!);
}

/** Someone or something that stands on the ground, `cx` its middle column and `feet` its row. */
export interface Standing {
  picture: ImageData;
  cx: number;
  feet: number;
  mirrored: boolean;
}

/** Rows of height that fall on one row of ground: the light is low and the camera is lower. */
const LOW = 3.4;

/**
 * Which column and row of a figure's picture throws its shadow on the ground at `dx`, `depth` from the
 * middle of its feet. `away` is how far the shadow leans per row, from the light's own column.
 */
export function shadowSource(dx: number, depth: number, away: number): { x: number; up: number } {
  const spread = 1 + depth * 0.012;
  return { x: (dx - away * depth) / spread, up: depth * LOW };
}

/** How far a shadow leans for each row of ground, `off` columns from the light. */
export const leanOf = (off: number): number => Math.max(-2.2, Math.min(2.2, off / 58));

/** A number from 0 to 1 that looks random, the same for the same place. */
const chance = (x: number, y: number): number =>
  Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

function shaded(at: Standing, lightX: number, x: number, y: number): number {
  const { picture, cx, feet } = at;
  const dx = x + 0.5 - cx;
  // Right under the feet it is darkest, whatever stands there.
  const depth = y - feet;
  if (depth < -1 || depth * LOW > picture.height) return 0;
  const { x: sx, up } = shadowSource(dx, Math.max(0, depth), leanOf(cx - lightX));
  const row = Math.floor(picture.height - 2 - up);
  const col = Math.floor(picture.width / 2 + (at.mirrored ? -sx : sx));
  if (row < 0 || col < 0 || col >= picture.width) return 0;
  // A thin leg still closes the shadow with the leg beside it.
  let hit = 0;
  for (const near of [-1, 0, 1]) {
    const c = col + near;
    if (c >= 0 && c < picture.width && picture.data[(row * picture.width + c) * 4 + 3]! > 127)
      hit++;
  }
  return hit < 2 ? 0 : 0.86 - Math.min(0.4, depth * 0.012);
}

/**
 * Paints the ground from the horizon to the viewer, rows `from` up to `to`. `tone` is the color of the grass in the dusk and
 * `light` that of the one light, which comes from column `lightX` behind the people.
 */
export function paintFloor(
  w: number,
  tone: readonly number[],
  light: number,
  lightX: number,
  people: readonly Standing[],
  from: number,
  to: number,
): ImageData {
  const image = new ImageData(w, to - from);
  const lamp = [16, 8, 0].map((s) => (light >> s) & 255);
  for (let y = from; y < to; y++)
    for (let x = 0; x < w; x++) {
      const i = ((y - from) * w + x) * 4;
      // The light lies on the grass in a wide pool that opens toward the viewer.
      const u = (x + 0.5 - lightX) / (74 + y * 2.4);
      const pool = Math.max(0, 1 - u * u) * Math.max(0, 1 - y / 82);
      let lit = flatStep(pool, x, y, 6, 0.6);
      let own = 0.8 - Math.min(0.5, y * 0.009);
      // Blades of grass, one pixel wide and longer toward the viewer, in patches of light and dark.
      const tall = 2 + Math.floor(y / 14);
      const slip = Math.floor(grain(x, 31) * tall);
      const blade = grain(x, Math.floor((y + slip) / tall));
      const patch = Math.sin(x * 0.09 + y * 0.5) + Math.sin(x * 0.037 - y * 0.21 + 2);
      if (blade > 0.8 - patch * 0.08) own *= (y + slip) % tall === 0 ? 1.5 : 1.22;
      else if (blade < 0.2 - patch * 0.05) own *= 0.7;
      if (blade > 0.88) lit *= 1.3;
      let dark = 0;
      for (const one of people) dark = Math.max(dark, shaded(one, lightX, x, y));
      if (y === 0) lit = Math.min(1, lit * 1.5);
      lit *= 1 - dark;
      own *= 1 - dark * 0.62;
      for (let k = 0; k < 3; k++)
        image.data[i + k] = Math.min(255, tone[k]! * own + lamp[k]! * lit * 0.5);
      image.data[i + 3] = 255;
    }
  return image;
}

const css = (c: readonly number[]): string => `rgb(${c.map((v) => Math.round(v)).join()})`;
const blend = (a: readonly number[], b: readonly number[], t: number): number[] =>
  a.map((v, k) => v + (b[k]! - v) * t);

/** Rows over the stone kept for the grass and the point toward the speaker. */
export const SLAB_TOP = 7;

/**
 * The stone with the words, `w` by `h` pixels with SLAB_TOP rows over it: a chipped edge, a line cut
 * around the words, and grass at its foot and on its shoulders. The light touches its upper edge,
 * most of all at column `point`, where a small peak shows who speaks. Without a point there is no
 * peak, and the light comes from the left.
 */
export function paintSlab(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  color: number,
  tone: readonly number[],
  point: number | null,
): void {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const lamp = [16, 8, 0].map((s) => (color >> s) & 255);
  const stone = [27, 24, 44];
  const ink = [9, 8, 20];
  const put = (c: readonly number[], x: number, y: number, long = 1, tall = 1): void => {
    ctx.fillStyle = css(c);
    ctx.fillRect(x, y, long, tall);
  };
  const top = SLAB_TOP;
  // The outline: corners cut off, and a chip here and there.
  const edge = (x: number): number => {
    const side = Math.min(x, w - 1 - x);
    const corner = side < 4 ? 4 - side : 0;
    return top + corner + (corner === 0 && chance(Math.floor(x / 5), 3) > 0.84 ? 1 : 0);
  };
  for (let x = 0; x < w; x++) {
    const from = edge(x);
    const near = Math.max(0.25, 1 - Math.abs(x - (point ?? 0)) / (w * 0.55));
    const foot = h - Math.max(0, 3 - Math.min(x, w - 1 - x));
    put(ink, x, from - 1, 1, foot - from + 1);
    if (x < 1 || x > w - 2) continue;
    put(blend(stone, lamp, 0.12 + 0.72 * near), x, from);
    put(blend(stone, lamp, 0.05 + 0.4 * near), x, from + 1);
    put(blend(stone, lamp, 0.12 * near), x, from + 2, 1, 2);
    put(stone, x, from + 4, 1, foot - from - 7);
    put(blend(stone, ink, 0.45), x, foot - 3, 1, 2);
  }
  // Wear on the stone: short scratches, kept dark so the words stay clear.
  for (let k = 0; k < (w * h) / 260; k++) {
    const x = 6 + Math.floor(chance(k, 1) * (w - 16));
    const y = top + 7 + Math.floor(chance(k, 2) * (h - top - 14));
    put(blend(stone, chance(k, 5) > 0.5 ? ink : [70, 64, 100], 0.22), x, y, 2 + (k % 4));
  }
  // The line cut around the words, with a small square in every corner.
  const cut = blend(stone, lamp, 0.55);
  const [l, t, r, b] = [5, top + 6, w - 6, h - 7];
  put(cut, l + 5, t, r - l - 9);
  put(blend(cut, ink, 0.45), l + 5, b, r - l - 9);
  put(blend(cut, ink, 0.25), l, t + 5, 1, b - t - 9);
  put(blend(cut, ink, 0.25), r, t + 5, 1, b - t - 9);
  for (const x of [l, r - 3])
    for (const y of [t, b - 3]) {
      put(cut, x, y, 4, 4);
      put(ink, x + 1, y + 1, 2, 2);
    }
  // The peak toward the speaker.
  if (point !== null) {
    for (let k = 0; k < 6; k++) put(ink, point - k - 1, top - 6 + k, k * 2 + 3);
    for (let k = 0; k < 6; k++)
      put(blend(stone, lamp, 0.95 - k * 0.09), point - k, top - 5 + k, k * 2 + 1);
  }
  // Grass around the stone.
  for (let x = 0; x < w; x++) {
    const tuft = Math.sin(x * 0.19) + Math.sin(x * 0.071 + 2);
    const blade = chance(x, 9);
    if (tuft > 0.5) {
      const tall = 2 + Math.floor(blade * 5);
      put(blend(tone, ink, 0.35 + blade * 0.3), x, h - tall, 1, tall);
    }
    const shoulder = Math.min(x, w - 1 - x);
    if (shoulder > 2 && shoulder < 34 && Math.sin(x * 0.5 + 1) > 0.1 && blade > 0.35) {
      const tall = 1 + Math.floor(blade * 4);
      put(blend(tone, lamp, 0.16), x, edge(x) - tall, 1, tall);
      if (blade > 0.8) put(blend(tone, ink, 0.4), x, edge(x), 1, 3);
    }
  }
}

/**
 * Sparks that hang in the light behind the speaker, on a picture whose upper half is the same as its
 * lower half, so it can rise by half its height for ever.
 */
export function paintSparks(canvas: HTMLCanvasElement, cx: number, color: number): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height } = canvas;
  const h = height / 2;
  ctx.clearRect(0, 0, w, height);
  const lamp = [16, 8, 0].map((s) => (color >> s) & 255);
  for (let k = 0; k < 34; k++) {
    // Most of them keep near the light.
    const off = (chance(k, 21) - 0.5) * 2;
    const x = Math.round(cx + off * Math.abs(off) * 190);
    const y = Math.floor(((k * 0.618034) % 1) * h);
    ctx.fillStyle = css(blend(lamp, [255, 246, 226], 0.25 + chance(k, 22) * 0.5));
    for (const at of [y, y + h]) {
      ctx.fillRect(x, at, 1, 1);
      if (k % 4 === 0) ctx.fillRect(x, at + 1, 1, 1);
    }
  }
}
