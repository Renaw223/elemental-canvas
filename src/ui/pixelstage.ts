/**
 * Brings the painted layers of the boss intro to the pixel size of the sprites: each layer is
 * shrunk to that grid, its light is cut into a few steps, and the steps meet in an ordered
 * (Bayer) pattern in place of a blur. The page then shows them scaled up without smoothing.
 */

/** The 4x4 Bayer matrix as thresholds between 0 and 1. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** A value from 0 to 1 cut into `steps` equal steps; the pattern decides between two neighbors. */
export function stepped(value: number, x: number, y: number, steps: number): number {
  const at = Math.min(1, Math.max(0, value)) * steps;
  const low = Math.floor(at);
  return Math.min(steps, low + (at - low > BAYER[(y & 3) * 4 + (x & 3)]! ? 1 : 0)) / steps;
}

function shrink(from: HTMLCanvasElement, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas is not supported");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx, image: ctx.getImageData(0, 0, canvas.width, canvas.height) };
}

/**
 * Like stepped(), but the steps are flat shapes: the pattern only stands in the narrow seam where two
 * of them meet. `seam` is the share of a step it takes.
 */
export function flatStep(value: number, x: number, y: number, steps: number, seam: number): number {
  const at = Math.min(1, Math.max(0, value)) * steps;
  const low = Math.floor(at);
  const part = (at - low - 0.5) / seam + 0.5;
  return Math.min(steps, low + (part > BAYER[(y & 3) * 4 + (x & 3)]! ? 1 : 0)) / steps;
}

/**
 * A layer of light or mist: its alpha falls in steps, its color stays. With a `seam` below 1 the
 * steps are flat shapes with a patterned edge.
 */
export function pixelLight(
  from: HTMLCanvasElement,
  w: number,
  h: number,
  steps: number,
  seam = 1,
): HTMLCanvasElement {
  const { canvas, ctx, image } = shrink(from, w, h);
  const d = image.data;
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4 + 3;
      d[i] = Math.round(flatStep(d[i]! / 255, x, y, steps, seam) * 255);
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * The light of the eclipse on still black water: rows of short strokes under the disc, wide and
 * dense at the far shore, fewer and thinner toward the viewer. `accent` is 0xrrggbb.
 */
export function waterLight(accent: number, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const rgb = `${(accent >> 16) & 255}, ${(accent >> 8) & 255}, ${accent & 255}`;
  for (let y = 0; y < h; y++) {
    const depth = y / h;
    // The rows get further apart toward the viewer.
    if (y > 3 && (y + (y >> 3)) % (2 + Math.floor(depth * 5)) !== 0) continue;
    const reach = (w / 2) * (0.92 - 0.5 * depth);
    for (let k = 0; k < 9; k++) {
      const at = Math.sin(y * 12.9 + k * 78.2) * 0.5 + Math.sin(y * 3.7 + k * 17.1) * 0.5;
      const long = Math.round((5 + 16 * Math.abs(Math.sin(y * 5.3 + k * 9.7))) * (1.1 - depth));
      const near = 1 - Math.abs(at);
      const a = Math.round(near * (1 - depth) ** 1.4 * 5) / 5;
      if (a <= 0) continue;
      ctx.fillStyle = `rgba(${rgb}, ${(a * 0.62).toFixed(2)})`;
      ctx.fillRect(Math.round(w / 2 + at * reach - long / 2), y, long, 1);
    }
  }
  return canvas;
}

/**
 * Light lying low over the water behind the boss's feet, 0 to 1, at `u` from -1 to 1 across and
 * `v` from 0 at the water to 1 at its upper edge.
 */
export function footShine(u: number, v: number): number {
  const across = Math.max(0, 1 - u * u) ** 2;
  return across * Math.max(0, 1 - v) ** 1.8;
}

/** That light as a layer: the legs of the boss stand dark against it. `accent` is 0xrrggbb. */
export function footLight(accent: number, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const light = footShine(((x + 0.5) / w) * 2 - 1, (h - 1 - y) / h);
      for (let k = 0; k < 3; k++) {
        const c = (accent >> (16 - k * 8)) & 255;
        // Hotter where it is brightest.
        image.data[i + k] = Math.round(c + (255 - c) * 0.35 * light);
      }
      image.data[i + 3] = Math.round(flatStep(light, x, y, 7, 0.5) * 255);
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** How far the rock's top edge dips and its foot hangs down at a column, in pixels. */
export function ledgeEdge(x: number, w: number, h: number): { top: number; foot: number } {
  const u = Math.abs((x + 0.5) / w - 0.5) * 2;
  const chip = Math.sin(Math.floor(x / 4) * 7.3) * 0.5 + Math.sin(Math.floor(x / 9) * 3.1) * 0.5;
  const top = Math.round(u ** 5 * h * 0.5 + Math.max(0, chip) * 1.6);
  const foot = Math.round(h * (1 - u ** 2.6) * (0.78 + 0.22 * chip));
  return { top, foot: Math.max(top, Math.min(h, foot)) };
}

/** The flat black rock the boss stands on, with the light of the eclipse along its upper edge. */
export function ledge(accent: number, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const lit = (t: number): string => {
    const part = (shift: number, dark: number): number =>
      Math.round(dark + (((accent >> shift) & 255) - dark) * t);
    return `rgb(${part(16, 9)}, ${part(8, 9)}, ${part(0, 17)})`;
  };
  for (let x = 0; x < w; x++) {
    const { top, foot } = ledgeEdge(x, w, h);
    const near = 1 - Math.abs((x + 0.5) / w - 0.5) * 2;
    for (let y = top; y < foot; y++) {
      const depth = y - top;
      const light = depth === 0 ? 0.75 : depth === 1 ? 0.34 : depth < 5 ? 0.14 : 0.04;
      ctx.fillStyle = lit(stepped(light * Math.min(1, near * 1.7), x, y, 10));
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}
