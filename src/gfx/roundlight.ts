// Round lights at the sprites' pixel size: hard steps with an ordered dither between them, like the
// light in the scenery, and never a smooth gradient. Each one is painted once by whoever needs it
// and kept, so in a fight a light costs one copy.

import { BAYER } from "./blast";

/** Steps of the table that turns a distance into a strength. */
const TABLE = 512;

/**
 * A light of `radius` canvas pixels in one color. `strength` gives 0 to 1 for a distance from the
 * middle of 0 to 1. Null where there is no document to draw in.
 */
export function roundLight(
  radius: number,
  rgb: number,
  steps: number,
  strength: (far: number) => number,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const size = radius * 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(size, size);
  const { data } = image;
  // By the square of the distance, so no pixel needs a root.
  const table = Float32Array.from({ length: TABLE + 1 }, (_, i) =>
    i === TABLE ? 0 : strength(Math.sqrt(i / TABLE)) * steps,
  );
  const [r, g, b] = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255];
  const unit = TABLE / (radius * radius);
  for (let y = 0, i = 0; y < size; y++) {
    const dy = (y + 0.5 - radius) ** 2;
    const row = (y & 3) << 2;
    for (let x = 0; x < size; x++, i += 4) {
      const dx = x + 0.5 - radius;
      const far = (dx * dx + dy) * unit;
      if (far >= TABLE) continue;
      const level = Math.floor(table[far | 0]! + (BAYER[row | (x & 3)]! + 0.5) / 16);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = (Math.min(level, steps) / steps) * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
