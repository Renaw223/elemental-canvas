import { circlePixels } from "./shapes";

/**
 * The layers of the boss intro, each drawn once into a small canvas before the boss arrives.
 *
 * The cutscene is a paper theater: flat layers at different depths in one CSS 3D scene. The page
 * only moves, turns, and fades these canvases (transform and opacity), which the browser hands to
 * the GPU as finished textures. Nothing is painted again while the camera moves. CSS filters,
 * masks, and large gradients on moving layers are painted again on every frame, and that is what
 * made the old intro stutter on slower phones.
 *
 * The pixel math sits in small pure functions (gradePixel, rayAlpha, floorShade, blurAlpha), so it
 * can be tested without a canvas.
 */

/** The far backdrop is graded darker, a little richer, and a little harder, like a stage at night. */
export const SKY_GRADE = { brightness: 0.45, saturate: 1.2, contrast: 1.1 } as const;

/** Number of light rays turning behind the boss. */
export const RAYS = 24;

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

/**
 * How strongly a point of the ray disc is lit, 0 to 1. `x` and `y` run from -1 to 1 across the
 * disc. Each ray covers a third of its slice with soft edges, and the light fades with distance
 * from the center, gone before the rim.
 */
export function rayAlpha(x: number, y: number): number {
  const r = Math.hypot(x, y);
  if (r >= 0.78) return 0;
  const fade = r < 0.31 ? 1 - (r / 0.31) * 0.4 : 0.6 * (1 - (r - 0.31) / 0.47);
  const slice = ((((Math.atan2(y, x) / (Math.PI * 2)) * RAYS) % 1) + 1) % 1;
  // A ray is lit across [0, 1/3) of its slice; the edges blend over a few hundredths of it.
  const edge = 0.04;
  const lit =
    slice < 1 / 3
      ? Math.min(1, slice / edge + 0.5, (1 / 3 - slice) / edge + 0.5)
      : Math.max(0, 0.5 - Math.min(slice - 1 / 3, 1 - slice) / edge);
  return Math.max(0, Math.min(1, lit)) * fade;
}

/**
 * The floor, a checkerboard of tiles running into the dark (a Mode 7 style floor once the page
 * tilts it back in perspective). `v` is 0 at the far edge and 1 at the near edge. Returns how much
 * of the near color to use (the rest is the far color), the tile shade, the light of the spotlight
 * the boss stands in, and the opacity.
 */
export function floorShade(
  x: number,
  y: number,
  width: number,
  height: number,
): { near: number; shade: number; light: number; alpha: number } {
  const v = (y + 0.5) / height;
  const tile = (Math.floor(x / 8) + Math.floor(y / 6)) % 2 === 0;
  // The spotlight: an oval pool of light where the boss lands, dim toward the sides.
  const dx = ((x + 0.5) / width - 0.5) / 0.16;
  const dy = (v - 0.78) / 0.3;
  const pool = Math.max(0, 1 - (dx * dx + dy * dy));
  return {
    near: Math.min(1, Math.max(0, (v - 0.05) / 0.75)),
    shade: tile ? 1.08 : 0.9,
    light: 0.6 + 0.55 * pool * pool * (3 - 2 * pool),
    // Solid near the camera, fading out toward the back.
    alpha: v >= 0.7 ? 1 : v <= 0.05 ? 0 : (v - 0.05) / 0.65,
  };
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

/**
 * The disc of light rays in the boss's color, at 28% strength like stage lights through haze.
 * With 24 rays the disc looks the same turned a quarter turn, so only one quarter is computed and
 * the other three are that quarter rotated by 90, 180, and 270 degrees.
 */
export function raysCanvas(accent: number, size = 128): HTMLCanvasElement {
  const n = size - (size % 2);
  const { canvas, ctx } = canvasOf(n, n);
  const image = ctx.createImageData(n, n);
  const px = new Uint32Array(image.data.buffer);
  const [r, g, b] = rgbOf(accent);
  const rgb = (b << 16) | (g << 8) | r;
  const half = n / 2;
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      const a = rayAlpha(((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1);
      const p = ((clamp(a * 0.28 * 255) << 24) | rgb) >>> 0;
      // A quarter turn about the center maps pixel (x, y) to (n - 1 - y, x).
      px[y * n + x] = p;
      px[x * n + (n - 1 - y)] = p;
      px[(n - 1 - y) * n + (n - 1 - x)] = p;
      px[(n - 1 - x) * n + y] = p;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** The checkered floor in the stage's own colors: near (grass) and far (dirt). */
export function floorCanvas(near: number, far: number, w = 160, h = 60): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(w, h);
  const image = ctx.createImageData(w, h);
  const d = image.data;
  const n = rgbOf(near);
  const f = rgbOf(far);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = floorShade(x, y, w, h);
      const i = (y * w + x) * 4;
      const lit = s.shade * s.light;
      for (let k = 0; k < 3; k++) d[i + k] = clamp((f[k]! + (n[k]! - f[k]!) * s.near) * lit);
      d[i + 3] = clamp(s.alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** The sprite's own shape filled with one color (a silhouette, or the white of a flash). */
export function silhouette(sprite: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(sprite.width, sprite.height);
  ctx.drawImage(sprite, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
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

/**
 * The shockwave of the landing: two pixel rings by the midpoint circle algorithm. Laid flat on the
 * floor, the perspective turns them into ellipses.
 */
export function ringCanvas(accent: number, size = 64): HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(size, size);
  const c = size / 2 - 0.5;
  const [r, g, b] = rgbOf(accent);
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  for (const [x, y] of circlePixels(c, c, size / 2 - 2)) ctx.fillRect(x, y, 1, 1);
  ctx.fillStyle = "rgba(255, 244, 228, 0.85)";
  for (const [x, y] of circlePixels(c, c, size / 2 - 5)) ctx.fillRect(x, y, 1, 1);
  return canvas;
}
