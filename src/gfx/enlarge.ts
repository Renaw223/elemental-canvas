/**
 * Enlarges pixel art and keeps it pixel art: it is doubled twice with the Scale2x rule, which
 * rounds the stairs of a slanted edge, and then sampled down to the size wanted. The new picture has
 * the same pixel size as everything else on the field, with more pixels in it.
 */

export interface Pixels {
  width: number;
  height: number;
  /** One packed RGBA pixel each (little-endian), 0 where it is empty. */
  px: Uint32Array;
}

/** Two colors this close (the sum over the channels) count as the same for the rule. */
const NEAR = 40;

function same(a: number, b: number): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs((a & 255) - (b & 255)) +
      Math.abs(((a >>> 8) & 255) - ((b >>> 8) & 255)) +
      Math.abs(((a >>> 16) & 255) - ((b >>> 16) & 255)) <
    NEAR
  );
}

/** Scale2x: each pixel becomes four, and a corner takes its neighbors' color where an edge cuts it. */
export function scale2x({ px, width: w, height: h }: Pixels): Pixels {
  const out = new Uint32Array(w * h * 4);
  const W = w * 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const p = px[i]!;
      const up = y > 0 ? px[i - w]! : 0;
      const down = y < h - 1 ? px[i + w]! : 0;
      const left = x > 0 ? px[i - 1]! : 0;
      const right = x < w - 1 ? px[i + 1]! : 0;
      const o = y * 2 * W + x * 2;
      const flat = same(up, down) || same(left, right);
      out[o] = !flat && same(left, up) ? up : p;
      out[o + 1] = !flat && same(up, right) ? up : p;
      out[o + W] = !flat && same(left, down) ? down : p;
      out[o + W + 1] = !flat && same(down, right) ? down : p;
    }
  }
  return { px: out, width: W, height: h * 2 };
}

/** The picture `by` times as large (1 to 4), at the same pixel size. */
export function enlarge(art: Pixels, by: number): Pixels {
  const big = scale2x(scale2x(art));
  const width = Math.round(art.width * by);
  const height = Math.round(art.height * by);
  const px = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(big.height - 1, Math.floor(((y + 0.5) * big.height) / height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(big.width - 1, Math.floor(((x + 0.5) * big.width) / width));
      px[y * width + x] = big.px[sy * big.width + sx]!;
    }
  }
  return { px, width, height };
}
