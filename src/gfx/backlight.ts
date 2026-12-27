// The one light of a boss fight. The eclipse stands low on the right, behind the boss, so whatever
// stands to the left of it is seen against the light: its colors sink, and the edges that face the
// eclipse catch it. The boss's own picture gets the same light in foes.ts.

/**
 * Lights a picture (red, green, blue and alpha, a byte each) from the right and above: colors sink
 * to `depth` of their strength, less so where they are bright already (a lamp stays a lamp), and an
 * edge with nothing on its lit side takes the color of the light, two pixels deep.
 */
export function backlight(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  rgb: number,
  depth: number,
): void {
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < solid.length; i++) solid[i] = data[i * 4 + 3]! > 127 ? 1 : 0;
  const open = (x: number, y: number): boolean =>
    x < 0 || y < 0 || x >= w || y >= h || solid[y * w + x] === 0;
  const light = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255];
  const tint = light.map((v) => (v / 255 - 0.6) * 0.12);
  // How much of its color a pixel keeps, by its brightest part.
  const keep = Float64Array.from(
    { length: 256 },
    (_, v) => depth + (1 - depth) * (v / 255) ** 4 * 0.6,
  );
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid[y * w + x]) continue;
      const i = (y * w + x) * 4;
      // The outline itself stays dark; the light lies on the first pixels inside it.
      let t = 0;
      if (!open(x + 1, y)) {
        if (open(x + 2, y)) t = 0.8;
        else if (open(x + 3, y) || (!open(x, y - 1) && open(x, y - 2))) t = 0.45;
      }
      const k = keep[Math.max(data[i]!, data[i + 1]!, data[i + 2]!)]!;
      for (let c = 0; c < 3; c++) {
        const base = data[i + c]! * (k + tint[c]!);
        data[i + c] = base + (light[c]! - base) * t;
      }
    }
  }
}

const kept = new WeakMap<HTMLCanvasElement, Map<number, HTMLCanvasElement>>();

/** The same picture against the light, made once for each picture and color and kept. */
export function againstLight(
  from: HTMLCanvasElement,
  rgb: number,
  depth = 0.72,
): HTMLCanvasElement {
  let made = kept.get(from);
  if (!made) kept.set(from, (made = new Map()));
  const have = made.get(rgb);
  if (have) return have;
  const canvas = document.createElement("canvas");
  canvas.width = from.width;
  canvas.height = from.height;
  made.set(rgb, canvas);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return from;
  ctx.drawImage(from, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  backlight(image.data, canvas.width, canvas.height, rgb, depth);
  ctx.putImageData(image, 0, 0);
  return canvas;
}
