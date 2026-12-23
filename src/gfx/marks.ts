// Marks drawn over enemies: the element now on them, the shield that only one element cracks, and
// the glow of a shot they are about to fire. Each element has its own shape as well as its own
// color. The marks are painted at the sprites' pixel size (CONFIG.grid.renderScale pixels to a
// cell), each once per size and kept, so they sit in the scene at the scale of the foes they mark.

import { CONFIG } from "../config";
import type { WeaponElement } from "../game/battle/weapons";
import { TONE_OF, THEME, cssColor } from "./palette";
import { fillPolygon, plotLine, regularPolygon } from "./shapes";

/** Pixels of the screen canvas to a cell. */
const S = CONFIG.grid.renderScale;
const INK = "#0b0f1a";

/** A filled disc, one row at a time: each row spans the circle equation x² + y² <= r². */
export function fillDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}

/** A canvas of w by h pixels to paint a mark on once, or null where there is none (tests). */
function sheet(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d");
}

/**
 * Draws a painted mark centered on (cx, cy), given in cells, with each of its pixels on one pixel
 * of the screen canvas.
 */
function stamp(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  cx: number,
  cy: number,
): void {
  const x = Math.round(cx * S - img.width / 2) / S;
  const y = Math.round(cy * S - img.height / 2) / S;
  ctx.drawImage(img, x, y, img.width / S, img.height / S);
}

/** One pixel (or a w by h block of pixels) of the screen canvas, at (x, y) in its pixels. */
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, w = 1, h = 1): void {
  ctx.fillRect(x / S, y / S, w / S, h / S);
}

function rgba(rgb: number, alpha: number): string {
  return `rgba(${(rgb >> 16) & 255}, ${(rgb >> 8) & 255}, ${rgb & 255}, ${alpha})`;
}

const markCache = new Map<string, HTMLCanvasElement | null>();

/**
 * A flame (a triangle) for Pyro, a drop (a circle under a small triangle) for Hydro, a turning
 * diamond for Electro, a hexagon for Geo, and a six-armed flake for Cryo, on a dark badge with a
 * rim in the element's deep tone. (cx, cy) is the cell it is centered on; `s` scales it.
 */
export function drawElementMark(
  ctx: CanvasRenderingContext2D,
  element: WeaponElement,
  cx: number,
  cy: number,
  s: number,
  tick: number,
): void {
  // The diamond turns: its width follows a cosine, like a square spinning in 3D.
  const spin =
    element === "electro" ? Math.round((3 * Math.abs(Math.cos(tick * 0.12)) + 0.6) * 4) / 4 : 0;
  const size = Math.round(s * 6) / 6;
  const key = `${element}:${size}:${spin}`;
  let img = markCache.get(key);
  if (img === undefined) {
    img = paintMark(element, size, spin);
    markCache.set(key, img);
  }
  if (img) stamp(ctx, img, cx + 0.5, cy + 0.5);
}

function paintMark(element: WeaponElement, s: number, spin: number): HTMLCanvasElement | null {
  // Pixels to a unit of the shapes below.
  const k = S * 0.8 * s;
  const r = Math.round(4.4 * k);
  const c = r + 1;
  const ctx = sheet(c * 2 + 1, c * 2 + 1);
  if (!ctx) return null;
  const tone = TONE_OF[element];
  const main = cssColor(tone.main);
  const hi = cssColor(tone.hi);
  const at = (pts: readonly (readonly [number, number])[]) =>
    pts.map(([x, y]) => [Math.round(c + x * k), Math.round(c + y * k)] as [number, number]);
  // A dark badge with a rim of the element's deep tone keeps the mark readable on any backdrop.
  fillDisc(ctx, c, c, r + 1, INK);
  fillDisc(ctx, c, c, r, cssColor(tone.deep));
  fillDisc(ctx, c, c, r - 1, INK);
  switch (element) {
    case "fire":
      fillPolygon(
        ctx,
        at([
          [0, -3.4],
          [2.6, 2.6],
          [-2.6, 2.6],
        ]),
        main,
      );
      fillPolygon(
        ctx,
        at([
          [0, -0.6],
          [1.3, 2.6],
          [-1.3, 2.6],
        ]),
        hi,
      );
      break;
    case "water":
      fillPolygon(
        ctx,
        at([
          [0, -3.6],
          [1.8, -0.6],
          [-1.8, -0.6],
        ]),
        main,
      );
      fillDisc(ctx, c, Math.round(c + 0.9 * k), Math.round(2.2 * k), main);
      fillDisc(
        ctx,
        Math.round(c - 0.8 * k),
        Math.round(c + 0.3 * k),
        Math.max(1, Math.round(0.45 * k)),
        hi,
      );
      break;
    case "electro":
      fillPolygon(
        ctx,
        at([
          [0, -3.6],
          [spin * 0.9, 0],
          [0, 3.6],
          [-spin * 0.9, 0],
        ]),
        main,
      );
      fillPolygon(
        ctx,
        at([
          [0, -1.8],
          [spin * 0.45, 0],
          [0, 1.8],
          [-spin * 0.45, 0],
        ]),
        hi,
      );
      break;
    case "geo":
      fillPolygon(ctx, regularPolygon(c + 0.5, c + 0.5, 3.2 * k, 6, Math.PI / 6), main);
      fillPolygon(ctx, regularPolygon(c + 0.5, c + 0.5, 1.5 * k, 6, Math.PI / 6), hi);
      break;
    case "ice":
      for (let n = 0; n < 3; n++) {
        const a = (n * Math.PI) / 3 + Math.PI / 2;
        const dx = Math.cos(a) * 3.1 * k;
        const dy = Math.sin(a) * 3.1 * k;
        // Two pixels wide, so the flake holds at this size.
        for (const o of [0, 1]) {
          plotLine(ctx, c - dx + o, c - dy, c + dx + o, c + dy, n === 0 ? hi : main);
        }
      }
      fillDisc(ctx, c, c, 1, "#ffffff");
      break;
  }
  return ctx.canvas;
}

/** Plates around a shield; each goes out as the shield wears down. */
export const PLATES = 14;

/** What each pixel of a shield's ring shows. */
export const RING = { none: 0, ink: 1, main: 2, hi: 3, faint: 4 } as const;

/**
 * The ring of plates around a shielded body, `lit` of them still standing, counted clockwise from
 * the top: each plate is a short arc a few pixels thick, its outer edge lit and both sides inked; a
 * fallen plate leaves a faint line. rx and ry are the ring's radii in cells; the result is a tone
 * for each pixel of a w by h box with the ring centered in it.
 */
export function ringTones(
  rx: number,
  ry: number,
  lit: number,
): { w: number; h: number; tones: Uint8Array } {
  const RX = rx * S;
  const RY = ry * S;
  const pad = 3;
  const w = Math.ceil(RX * 2) + pad * 2;
  const h = Math.ceil(RY * 2) + pad * 2;
  const tones = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5 - w / 2) / RX;
      const ny = (y + 0.5 - h / 2) / RY;
      const e = Math.sqrt(nx * nx + ny * ny);
      if (e < 0.5) continue;
      // How far the pixel lies from the ellipse, in pixels, outward positive.
      const g = Math.sqrt((nx / RX) ** 2 + (ny / RY) ** 2) / e;
      const d = (e - 1) / g;
      if (Math.abs(d) > 2.2) continue;
      // Where it lies around the ring, from 0 at the top, clockwise.
      const t = ((Math.atan2(ny, nx) + Math.PI / 2) / (Math.PI * 2) + 1) % 1;
      const plate = Math.floor(t * PLATES);
      const along = t * PLATES - plate;
      if (along < 0.08 || along > 0.92) continue;
      let tone: number = RING.none;
      if (plate < lit) {
        const end = along < 0.13 || along > 0.87;
        if (Math.abs(d) <= 1 && !end) tone = d > 0.2 ? RING.hi : RING.main;
        else tone = RING.ink;
      } else if (Math.abs(d) <= 0.6) {
        tone = RING.faint;
      }
      tones[y * w + x] = tone;
    }
  }
  return { w, h, tones };
}

const ringCache = new Map<string, HTMLCanvasElement | null>();

/** The ring of ringTones in the colors of an element, painted once and kept. */
function ringOf(
  rx: number,
  ry: number,
  element: WeaponElement,
  lit: number,
): HTMLCanvasElement | null {
  const key = `${rx}:${ry}:${element}:${lit}`;
  const kept = ringCache.get(key);
  if (kept !== undefined) return kept;
  const { w, h, tones } = ringTones(rx, ry, lit);
  const ctx = sheet(w, h);
  ringCache.set(key, ctx ? ctx.canvas : null);
  if (!ctx) return null;
  const tone = TONE_OF[element];
  const colors = ["", INK, cssColor(tone.main), cssColor(tone.hi), rgba(tone.main, 0.3)];
  for (let i = 0; i < tones.length; i++) {
    if (tones[i] === RING.none) continue;
    ctx.fillStyle = colors[tones[i]!]!;
    ctx.fillRect(i % w, Math.floor(i / w), 1, 1);
  }
  return ctx.canvas;
}

const filmCache = new Map<string, HTMLCanvasElement | null>();

/**
 * The shield itself, a bubble over the whole body in the element's color: clear in the middle and
 * thicker toward the rim, as a bubble looks seen edge on, with a crescent of light at the upper left.
 */
function filmOf(rx: number, ry: number, element: WeaponElement): HTMLCanvasElement | null {
  const key = `${rx}:${ry}:${element}`;
  const kept = filmCache.get(key);
  if (kept !== undefined) return kept;
  const RX = rx * S;
  const RY = ry * S;
  const w = Math.ceil(RX * 2);
  const h = Math.ceil(RY * 2);
  const ctx = sheet(w, h);
  filmCache.set(key, ctx ? ctx.canvas : null);
  if (!ctx) return null;
  const tone = TONE_OF[element];
  const image = ctx.createImageData(w, h);
  const data = image.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5 - w / 2) / RX;
      const ny = (y + 0.5 - h / 2) / RY;
      const e = Math.sqrt(nx * nx + ny * ny);
      if (e > 1) continue;
      let rgb = tone.main;
      let alpha = 0.05 + 0.42 * e ** 4;
      // How far round from the upper left, in radians.
      const off = Math.abs(Math.atan2(ny, nx) + 2.3);
      if (e > 0.64 && e < 0.8 && off < 0.5) {
        rgb = tone.hi;
        alpha = 0.55 - off * 0.5;
      }
      const i = (y * w + x) * 4;
      data[i] = (rgb >> 16) & 255;
      data[i + 1] = (rgb >> 8) & 255;
      data[i + 2] = rgb & 255;
      data[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  return ctx.canvas;
}

const glowCache = new Map<string, HTMLCanvasElement | null>();

/**
 * A soft round glow of one color, r cells in radius, centered on (cx, cy) in cells: full in the
 * middle and fading out toward its edge. Its strength is the context's globalAlpha.
 */
export function drawGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: number,
): void {
  const R = Math.round(r * S);
  const key = `${R}:${color}`;
  let img = glowCache.get(key);
  if (img === undefined) {
    const size = R * 2;
    const g = sheet(size, size);
    img = g ? g.canvas : null;
    glowCache.set(key, img);
    if (g) {
      const image = g.createImageData(size, size);
      const data = image.data;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const d = Math.hypot(x + 0.5 - R, y + 0.5 - R) / R;
          if (d >= 1) continue;
          const i = (y * size + x) * 4;
          data[i] = (color >> 16) & 255;
          data[i + 1] = (color >> 8) & 255;
          data[i + 2] = color & 255;
          data[i + 3] = Math.round(Math.min(1, 1.5 * (1 - d * d)) * 255);
        }
      }
      g.putImageData(image, 0, 0);
    }
  }
  if (img) stamp(ctx, img, cx, cy);
}

/**
 * An enemy's shield, in the color of the element that cracks it: a ring of plates around the body
 * that go out one by one as it wears down, a bar of what is left, and the mark of that element.
 */
export function drawShield(
  ctx: CanvasRenderingContext2D,
  shield: { element: WeaponElement; left: number },
  body: { x: number; y: number; w: number; h: number },
  tick: number,
): void {
  const tone = TONE_OF[shield.element];
  const cx = body.x + body.w / 2;
  const cy = body.y + body.h / 2;
  const rx = Math.round(body.w / 2 + 6);
  const ry = Math.round(body.h / 2 + 5);
  const film = filmOf(rx, ry, shield.element);
  if (film) {
    ctx.globalAlpha = 0.85 + Math.sin(tick * 0.07) * 0.15;
    stamp(ctx, film, cx, cy);
    ctx.globalAlpha = 1;
  }
  const lit = Math.ceil(PLATES * shield.left);
  const ring = ringOf(rx, ry, shield.element, lit);
  if (ring) stamp(ctx, ring, cx, cy);
  // A glint runs round the standing plates.
  const glint = (tick >> 3) % PLATES;
  if (glint < lit) {
    ctx.fillStyle = "#ffffff";
    const RX = rx * S;
    const RY = ry * S;
    const ox = Math.round(cx * S);
    const oy = Math.round(cy * S);
    const n = Math.max(4, Math.round(((RX + RY) * Math.PI) / PLATES / 2));
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + ((glint + 0.3 + (0.4 * i) / n) / PLATES) * Math.PI * 2;
      dot(ctx, Math.round(ox + Math.cos(a) * RX - 0.5), Math.round(oy + Math.sin(a) * RY - 0.5));
    }
  }
  // The bar over it, three pixels thick in a frame of ink, with the element's mark in front.
  const bw = Math.max(14, Math.round(body.w)) * S;
  const bx = Math.round(cx * S - bw / 2);
  const by = Math.round((body.y - 13) * S);
  ctx.fillStyle = INK;
  dot(ctx, bx - 1, by - 1, bw + 2, 5);
  const full = Math.max(1, Math.round(bw * shield.left));
  ctx.fillStyle = cssColor(tone.deep);
  dot(ctx, bx, by, bw, 3);
  ctx.fillStyle = cssColor(tone.main);
  dot(ctx, bx, by, full, 3);
  ctx.fillStyle = cssColor(tone.hi);
  dot(ctx, bx, by, full, 1);
  drawElementMark(ctx, shield.element, bx / S - 3, by / S, 1, tick);
}

const orbCache = new Map<number, HTMLCanvasElement | null>();

/** A ball of rose light r pixels in radius, lit from the upper left, in a faint halo. */
function orbOf(r: number): HTMLCanvasElement | null {
  const kept = orbCache.get(r);
  if (kept !== undefined) return kept;
  const size = r * 2 + 6;
  const ctx = sheet(size, size);
  orbCache.set(r, ctx ? ctx.canvas : null);
  if (!ctx) return null;
  const c = size / 2;
  const tones = [
    "#ffffff",
    cssColor(0xffc2d1),
    cssColor(THEME.rose),
    cssColor(THEME.roseDeep),
    rgba(THEME.rose, 0.35),
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy);
      // The hot core sits up and to the left of the middle.
      const core = Math.hypot(dx + r * 0.2, dy + r * 0.2);
      let tone = -1;
      if (d <= r) tone = core <= r * 0.3 ? 0 : core <= r * 0.58 ? 1 : d <= r - 1.2 ? 2 : 3;
      else if (d <= r + 2.2) tone = 4;
      if (tone < 0) continue;
      ctx.fillStyle = tones[tone]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return ctx.canvas;
}

/**
 * An enemy about to fire: a ball of rose light at the muzzle (the cell at x, y) that pulses, and
 * sparks drawn in toward it from all sides.
 */
export function drawCharge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
): void {
  const on = (tick >> 2) & 1;
  const r = on ? 8 : 6;
  const orb = orbOf(r);
  const cx = x + 0.5;
  const cy = y + 0.5;
  if (orb) {
    ctx.globalAlpha = on ? 1 : 0.8;
    stamp(ctx, orb, cx, cy);
  }
  const hi = cssColor(0xffc2d1);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + 0.35 + (tick >> 4) * 0.5;
    const p = ((tick + k * 5) % 15) / 15;
    const reach = r + 3 + (1 - p) * 18;
    ctx.globalAlpha = 0.35 + 0.65 * p;
    ctx.fillStyle = k & 1 ? hi : "#ffffff";
    const px = Math.round(cx * S + Math.cos(a) * reach);
    const py = Math.round(cy * S + Math.sin(a) * reach);
    dot(ctx, px, py, p > 0.6 ? 2 : 1, p > 0.6 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
}
