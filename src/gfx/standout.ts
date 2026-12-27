import { bayer } from "./brush";
import type { Stage } from "./scenery";

/*
 * What lifts the fighters off the land behind them, outside of a boss fight: an edge in the light of
 * the sky on the side that faces it and a deep one on the other, and a pool of mist or shade on the
 * land right behind them, always the opposite of the figure. The land itself is not touched.
 */

const INK = 0x0b0f1a;

interface Look {
  /** The light of the sky on an edge, and how much of it an edge takes. */
  lamp: number;
  lit: number;
  /** How far the other side sinks toward ink. */
  deep: number;
  /** The mist behind a dark figure and the shade behind a pale one, with their strength. */
  mist: number;
  misty: number;
  shade: number;
  shady: number;
}

export const LOOKS: Record<Stage, Look> = {
  day: {
    lamp: 0xfff0b8,
    lit: 0.6,
    deep: 0.35,
    mist: 0xe6f8ec,
    misty: 0.62,
    shade: 0x1f4a5c,
    shady: 0.55,
  },
  dusk: {
    lamp: 0xffd0a0,
    lit: 0.7,
    deep: 0.35,
    mist: 0xf4b48c,
    misty: 0.5,
    shade: 0x2c1c40,
    shady: 0.6,
  },
  night: {
    lamp: 0xcfe4ff,
    lit: 0.85,
    deep: 0.2,
    mist: 0x7f9ad8,
    misty: 0.62,
    shade: 0x04061a,
    shady: 0.6,
  },
  frost: {
    lamp: 0xffffff,
    lit: 0.6,
    deep: 0.5,
    mist: 0xf0f7fc,
    misty: 0.5,
    shade: 0x32507c,
    shady: 0.7,
  },
};

/**
 * Lights the edges of a picture (four bytes a pixel) from above and from one side: `toward` is 1 for
 * the right and -1 for the left. With `ring`, a dark line is laid around it first.
 */
export function relief(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  look: Pick<Look, "lamp" | "lit" | "deep">,
  toward: 1 | -1,
  ring: boolean,
): void {
  // Which pixels are filled, with two empty ones around the picture, so no edge needs a check.
  const W = w + 4;
  const solid = new Uint8Array(W * (h + 4));
  const at = (x: number, y: number): number => (y + 2) * W + x + 2;
  for (let y = 0, i = 3; y < h; y++)
    for (let x = 0, s = at(0, y); x < w; x++, s++, i += 4) if (data[i]! > 127) solid[s] = 1;
  const ink = [(INK >> 16) & 255, (INK >> 8) & 255, INK & 255];
  const light = [(look.lamp >> 16) & 255, (look.lamp >> 8) & 255, look.lamp & 255];
  if (ring) {
    const was = solid.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, s = at(1, y); x < w - 1; x++, s++) {
        if (was[s] || !(was[s - 1] || was[s + 1] || was[s - W] || was[s + W])) continue;
        solid[s] = 1;
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) data[i + c] = ink[c]!;
        data[i + 3] = 255;
      }
    }
  }
  if (look.lit === 0 && look.deep === 0) return;
  for (let y = 0; y < h; y++) {
    for (let x = 0, s = at(0, y); x < w; x++, s++) {
      if (!solid[s] || !solid[s - W] || !solid[s - 1] || !solid[s + 1]) continue;
      // The dark line stays dark: the light lies on the first pixels inside it.
      const t = !solid[s + 2 * toward]
        ? look.lit
        : !solid[s - 2 * W]
          ? look.lit * 0.75
          : !solid[s - 2 * toward]
            ? -look.deep
            : 0;
      if (t === 0) continue;
      const to = t > 0 ? light : ink;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++)
        data[i + c] = data[i + c]! + (to[c]! - data[i + c]!) * Math.abs(t);
    }
  }
}

/** Pixels of pictures that were just painted, so they need not be read back once more. */
const painted = new WeakMap<HTMLCanvasElement, ImageData>();

/** Keeps the pixels of a picture until its edges are lit. */
export function rememberPixels(of: HTMLCanvasElement, image: ImageData): void {
  painted.set(of, image);
}

/**
 * The pixels of a picture, read through one spare canvas. Reading a picture itself would move it out
 * of the memory of the graphics card, and it would have to be sent there again for every frame.
 */
let spare: CanvasRenderingContext2D | null = null;
function pixelsOf(from: HTMLCanvasElement): ImageData | null {
  const known = painted.get(from);
  if (known) return known;
  spare ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!spare) return null;
  // Setting the size also clears it.
  spare.canvas.width = from.width;
  spare.canvas.height = from.height;
  spare.drawImage(from, 0, 0);
  return spare.getImageData(0, 0, from.width, from.height);
}

/** For each picture, what was made of it: by stage, and the side that faces the light. */
const cut = new WeakMap<HTMLCanvasElement, Partial<Record<Stage | "line", HTMLCanvasElement>>[]>();

/** For each picture, whether it is pale as a whole. */
const tones = new WeakMap<HTMLCanvasElement, boolean>();

/** No light of its own: only the dark line, for a figure in front of the burst of a blow. */
const LINE = { lamp: 0, lit: 0, deep: 0 } as const;

/**
 * The same picture with the light of a stage on its edges, made once and kept. Without a stage it
 * only gets the dark line around it.
 */
export function standingOut(
  from: HTMLCanvasElement,
  stage: Stage | null,
  toward: 1 | -1,
  ring: boolean,
): HTMLCanvasElement {
  let made = cut.get(from);
  if (!made) cut.set(from, (made = [{}, {}]));
  const side = made[toward === 1 ? 1 : 0]!;
  const have = side[stage ?? "line"];
  if (have) return have;
  const image = pixelsOf(from);
  const canvas = document.createElement("canvas");
  canvas.width = from.width;
  canvas.height = from.height;
  const ctx = canvas.getContext("2d");
  if (!image || !ctx) return from;
  // From here on the pixels are those of the new picture. Whether the old one is pale is worked out
  // first, or its pixels would have to be read back for it later.
  if (!tones.has(from)) tones.set(from, paleOf(image.data));
  painted.delete(from);
  relief(image.data, canvas.width, canvas.height, stage ? LOOKS[stage] : LINE, toward, ring);
  ctx.putImageData(image, 0, 0);
  side[stage ?? "line"] = canvas;
  return canvas;
}

/** Whether a figure is pale as a whole. Measured once. */
export function isPale(from: HTMLCanvasElement): boolean {
  const known = tones.get(from);
  if (known !== undefined) return known;
  const data = pixelsOf(from)?.data;
  if (!data) return false;
  const pale = paleOf(data);
  tones.set(from, pale);
  return pale;
}

function paleOf(data: Uint8ClampedArray): boolean {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 128) continue;
    sum += data[i]! * 0.299 + data[i + 1]! * 0.587 + data[i + 2]! * 0.114;
    count++;
  }
  return sum > 105 * count;
}

/** Half the width and height of a pool in cells, and pixels to a cell, as fine as the land. */
const WIDE = 24;
const HIGH = 19;
const FINE = 4;
const STEPS = 9;
const pools: Record<"pale" | "dark", Partial<Record<Stage, HTMLCanvasElement>>> = {
  pale: {},
  dark: {},
};

export function pool(stage: Stage, pale: boolean): HTMLCanvasElement {
  const kept = pools[pale ? "pale" : "dark"];
  const have = kept[stage];
  if (have) return have;
  const canvas = document.createElement("canvas");
  canvas.width = WIDE * 2 * FINE;
  canvas.height = HIGH * 2 * FINE;
  kept[stage] = canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const look = LOOKS[stage];
  const [rgb, strength] = pale ? [look.shade, look.shady] : [look.mist, look.misty];
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0, i = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, i += 4) {
      const d = Math.hypot((x + 0.5) / canvas.width - 0.5, (y + 0.5) / canvas.height - 0.5);
      const near = Math.max(0, 1 - d * 2);
      const v = strength * near * near * (3 - 2 * near) * 1.25;
      image.data[i] = (rgb >> 16) & 255;
      image.data[i + 1] = (rgb >> 8) & 255;
      image.data[i + 2] = rgb & 255;
      image.data[i + 3] =
        (Math.min(strength * STEPS, Math.floor(v * STEPS + bayer(x, y))) / STEPS) * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Lays the pool behind a figure whose middle is at a place, in cells, over the land only. */
export function drawPool(
  ctx: CanvasRenderingContext2D,
  stage: Stage,
  pale: boolean,
  x: number,
  y: number,
  groundY: number,
): void {
  const snap = (v: number): number => Math.round(v * FINE) / FINE;
  const from = pool(stage, pale);
  const top = snap(y - HIGH);
  const rows = Math.min(HIGH * 2, groundY - top);
  if (rows <= 0) return;
  ctx.drawImage(from, 0, 0, from.width, rows * FINE, snap(x - WIDE), top, WIDE * 2, rows);
}
