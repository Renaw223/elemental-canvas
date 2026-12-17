/**
 * The layers of the boss intro, each drawn once into a small canvas before the boss arrives.
 *
 * The page only moves and fades these canvases (transform and opacity), which the browser hands to
 * the GPU as finished textures. Nothing is painted again while the scene plays, apart from the
 * boss itself, whose idle frames are copied from ready canvases about ten times a second.
 *
 * The pixel math sits in small pure functions (gradePixel, coronaAlpha, mistAt, blurAlpha, rimAt),
 * so it can be tested without a canvas.
 */

/** The far backdrop is graded dark and nearly drained of color. */
export const SKY_GRADE = { brightness: 0.27, saturate: 0.75, contrast: 1.05 } as const;

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/**
 * One pixel through the grade: brightness, then saturation (the CSS filter matrix), then
 * contrast around middle gray. The same math the CSS filter used to do on every frame.
 */
export function gradePixel(r: number, g: number, b: number): [number, number, number] {
  const { brightness: k, saturate: s, contrast: c } = SKY_GRADE;
  r *= k;
  g *= k;
  b *= k;
  const sr = (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b;
  const sg = (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b;
  const sb = (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b;
  const con = (v: number): number => clamp((v - 127.5) * c + 127.5);
  return [con(sr), con(sg), con(sb)];
}

/** The radius of the dark disc inside the corona, as a share of half the canvas. */
export const CORONA_RADIUS = 0.46;

/**
 * The light of an eclipse, 0 to 1, at a point of a square from -1 to 1. The disc itself is dark.
 * Its rim is a thin bright line, and outside it the light falls off exponentially, reaching
 * further in some directions than in others. The reach is a sum of a few sines around the circle,
 * so the streamers are soft and uneven, with no straight ray anywhere.
 */
export function coronaAlpha(x: number, y: number): number {
  const r = Math.hypot(x, y);
  if (r >= 1) return 0;
  if (r < CORONA_RADIUS) return 0.95 * Math.exp((r - CORONA_RADIUS) / 0.012);
  const a = Math.atan2(y, x);
  const reach =
    1 + 0.34 * Math.sin(3 * a + 0.6) + 0.24 * Math.sin(5 * a + 2.1) + 0.14 * Math.sin(9 * a + 4);
  const out = r - CORONA_RADIUS;
  const light = 0.5 * Math.exp(-out / 0.016) + 0.45 * Math.exp(-out / (0.13 * reach));
  // Everything is gone before the edge of the canvas, so no square shows.
  return light * Math.min(1, (1 - r) / 0.3);
}

/** A repeatable value from 0 to 1 for a lattice point. */
function lattice(x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * Mist, 0 to 1: four octaves of value noise, blended with smooth steps. It repeats every `period`
 * lattice cells across, so a strip of it can slide past forever without a seam.
 */
export function mistAt(x: number, y: number, period: number): number {
  let sum = 0;
  let weight = 0.5;
  for (let o = 0; o < 4; o++) {
    const f = 1 << o;
    const px = x * f;
    const py = y * f;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const sx = (px - ix) ** 2 * (3 - 2 * (px - ix));
    const sy = (py - iy) ** 2 * (3 - 2 * (py - iy));
    const wrap = period * f;
    const at = (dx: number, dy: number): number =>
      lattice((((ix + dx) % wrap) + wrap) % wrap, iy + dy + o * 57);
    const top = at(0, 0) + (at(1, 0) - at(0, 0)) * sx;
    const low = at(0, 1) + (at(1, 1) - at(0, 1)) * sx;
    sum += (top + (low - top) * sy) * weight;
    weight /= 2;
  }
  return sum / 0.9375;
}

/**
 * How much light from behind catches the edge at a pixel, 0 to 1. `solid` tells whether a pixel
 * belongs to the figure. The light comes from above, so edges that face up shine and edges that
 * face down stay black.
 */
export function rimAt(solid: (x: number, y: number) => boolean, x: number, y: number): number {
  if (!solid(x, y)) return 0;
  if (!solid(x, y - 1)) return 1;
  if (!solid(x - 1, y - 1) || !solid(x + 1, y - 1)) return 0.7;
  if (!solid(x - 1, y) || !solid(x + 1, y)) return 0.45;
  return solid(x, y - 2) ? 0 : 0.3;
}

/** A box blur of an alpha map, run three times (close to a Gaussian). Returns a new map. */
export function blurAlpha(alpha: Float32Array, w: number, h: number, radius: number): Float32Array {
  let src = Float32Array.from(alpha);
  let dst = new Float32Array(w * h);
  const span = radius * 2 + 1;
  for (let pass = 0; pass < 3; pass++) {
    // Rows, then columns.
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const xx = x + k;
          if (xx >= 0 && xx < w) sum += src[y * w + xx]!;
        }
        dst[y * w + x] = sum / span;
      }
    }
    [src, dst] = [dst, src];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const yy = y + k;
          if (yy >= 0 && yy < h) sum += src[yy * w + x]!;
        }
        dst[y * w + x] = sum / span;
      }
    }
    [src, dst] = [dst, src];
  }
  return src;
}

// Canvases -------------------------------------------------------------------------------------

function canvasOf(
  w: number,
  h: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas is not supported");
  return { canvas, ctx };
}

const rgbOf = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/**
 * The level's backdrop with the night grade baked in. Every pixel the backdrop can hold is one of
 * a few hundred palette colors, so each color is graded once and looked up after that.
 */
export function gradedSky(backdrop: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(backdrop.width, backdrop.height);
  ctx.drawImage(backdrop, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = new Uint32Array(image.data.buffer);
  const graded = new Map<number, number>();
  for (let i = 0; i < px.length; i++) {
    const p = px[i]!;
    let out = graded.get(p);
    if (out === undefined) {
      const [r, g, b] = gradePixel(p & 255, (p >>> 8) & 255, (p >>> 16) & 255);
      out = ((p & 0xff000000) | (b << 16) | (g << 8) | r) >>> 0;
      graded.set(p, out);
    }
    px[i] = out;
  }
  ctx.putImageData(image, 0, 0);
  // The top of the sky sinks into the night, so the eye goes down to the boss.
  const dusk = ctx.createLinearGradient(0, 0, 0, canvas.height);
  dusk.addColorStop(0, "rgba(4, 5, 14, 0.6)");
  dusk.addColorStop(0.55, "rgba(4, 5, 14, 0.15)");
  dusk.addColorStop(1, "rgba(4, 5, 14, 0)");
  ctx.fillStyle = dusk;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The eclipse behind the boss, in its color: white-hot at the rim, the boss's color further out. */
export function coronaCanvas(accent: number, size = 320): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(size, size);
  const image = ctx.createImageData(size, size);
  const [r, g, b] = rgbOf(accent);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      const a = coronaAlpha(u, v);
      // The disc itself hides the sky behind it: nearly black, laid under the light of the rim.
      const disc = Math.hypot(u, v) < CORONA_RADIUS ? 0.86 * (1 - a) : 0;
      if (a + disc <= 0) continue;
      const hot = Math.max(0, a - 0.45) * 1.3;
      const lit = a / (a + disc);
      const i = (y * size + x) * 4;
      image.data[i] = clamp((r + (255 - r) * hot) * lit + 6 * (1 - lit));
      image.data[i + 1] = clamp((g + (255 - g) * hot) * lit + 5 * (1 - lit));
      image.data[i + 2] = clamp((b + (255 - b) * hot) * lit + 12 * (1 - lit));
      image.data[i + 3] = clamp((a + disc) * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** A strip of mist that repeats across: thin at the top, gone again at the bottom edge. */
export function mistCanvas(tint: number, w = 256, h = 80): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(w, h);
  const image = ctx.createImageData(w, h);
  const [r, g, b] = rgbOf(tint);
  const period = 8;
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const band = Math.sin(Math.PI * v) ** 1.4;
    for (let x = 0; x < w; x++) {
      const n = mistAt((x / w) * period, v * 3, period);
      const t = Math.min(1, Math.max(0, (n - 0.34) / 0.42));
      const i = (y * w + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = clamp(t * t * (3 - 2 * t) * band * 235);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** The sprite as a black shape with the light of the eclipse along its upper edges. */
export function rimCanvas(sprite: HTMLCanvasElement, accent: number): HTMLCanvasElement {
  const { width: w, height: h } = sprite;
  const { canvas, ctx } = canvasOf(w, h);
  ctx.drawImage(sprite, 0, 0);
  const image = ctx.getImageData(0, 0, w, h);
  const src = image.data.slice();
  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3]! > 0;
  const dark = [5, 5, 11];
  const lit = rgbOf(accent).map((c) => c * 0.8 + 50);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      const t = rimAt(solid, x, y) * 0.9;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) image.data[i + k] = clamp(dark[k]! + (lit[k]! - dark[k]!) * t);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Only the eyes of the sprite: the strongly colored, bright pixels around (cx, cy). A mask with no
 * lit eyes of its own gets two small slits there.
 */
export function eyesCanvas(
  sprite: HTMLCanvasElement,
  cx: number,
  cy: number,
  accent: number,
): HTMLCanvasElement {
  const { width: w, height: h } = sprite;
  const { canvas, ctx } = canvasOf(w, h);
  const from = canvasOf(w, h).ctx;
  from.drawImage(sprite, 0, 0);
  const image = from.getImageData(0, 0, w, h);
  const d = image.data;
  let lit = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const high = Math.max(d[i]!, d[i + 1]!, d[i + 2]!);
      const low = Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
      const keep =
        d[i + 3]! > 0 && Math.hypot(x - cx, (y - cy) * 1.6) < 11 && high > 140 && high - low > 85;
      if (keep) lit++;
      else d[i + 3] = 0;
    }
  }
  if (lit >= 3) ctx.putImageData(image, 0, 0);
  else {
    ctx.fillStyle = `rgb(${rgbOf(accent).join(",")})`;
    ctx.fillRect(Math.round(cx) - 4, Math.round(cy), 3, 1);
    ctx.fillRect(Math.round(cx) + 2, Math.round(cy), 3, 1);
  }
  return canvas;
}

/** The boss mirrored in still, black water: upside down, flattened, fading with depth. */
export function reflectionCanvas(sprite: HTMLCanvasElement, baseY: number): HTMLCanvasElement {
  const h = Math.round(baseY * 0.5);
  const { canvas, ctx } = canvasOf(sprite.width, h);
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.scale(1, -1);
  ctx.drawImage(sprite, 0, 0, sprite.width, baseY, 0, -h, sprite.width, h);
  ctx.restore();
  ctx.globalCompositeOperation = "destination-in";
  const fade = ctx.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, "rgba(0, 0, 0, 0.4)");
  fade.addColorStop(0.75, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, sprite.width, h);
  return canvas;
}

/**
 * A soft glow around the sprite in the boss's color: its shape, blurred, with `pad` pixels of room
 * on every side. Shown scaled up with smoothing, so it stays soft at any size.
 */
export function glowCanvas(sprite: HTMLCanvasElement, accent: number, pad = 6): HTMLCanvasElement {
  const w = sprite.width + pad * 2;
  const h = sprite.height + pad * 2;
  const { canvas, ctx } = canvasOf(w, h);
  ctx.drawImage(sprite, pad, pad);
  const shape = ctx.getImageData(0, 0, w, h);
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = shape.data[i * 4 + 3]! / 255;
  const soft = blurAlpha(alpha, w, h, Math.max(1, Math.round(pad / 3)));
  const out = ctx.createImageData(w, h);
  const [r, g, b] = rgbOf(accent);
  for (let i = 0; i < w * h; i++) {
    out.data[i * 4] = r;
    out.data[i * 4 + 1] = g;
    out.data[i * 4 + 2] = b;
    out.data[i * 4 + 3] = clamp(Math.min(1, soft[i]! * 1.6) * 255);
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}
