// Marks drawn over enemies: the element now on them, the shield that only one element cracks, and
// the glow of a shot they are about to fire. Each element has its own shape as well as its own
// color. The marks are painted at the sprites' pixel size (CONFIG.grid.renderScale pixels to a
// cell), each once per size and kept, so they sit in the scene at the scale of the foes they mark.

import { CONFIG } from "../config";
import type { WeaponElement } from "../game/battle/weapons";
import { BAYER } from "./blast";
import { hash } from "./brush";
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

/** Pieces of the shell in front of a shielded body; they break away from its ends as it wears down. */
export const PIECES = 12;
/** Pieces that would go all the way round, and so the size of one. */
const AROUND = 18;
/** Pictures of a shell that moves: flames lick, water runs, lightning jumps. */
const SHELL_FRAMES = 4;
/** Steps one of them stays. */
const SHELL_STEPS = 7;
/** Room around the ring for what stands out from it, in pixels. */
const SHELL_PAD = 24;

/** What each pixel of a shell shows. */
export const SHELL = { none: 0, ink: 1, deep: 2, main: 3, hi: 4, white: 5 } as const;

/**
 * One pixel of the shell: `d` pixels outward from its curve, `t` pieces along it, where it is `size`
 * thick: 1 in front of the body, less toward the ends.
 */
type Piece = (d: number, t: number, size: number, frame: number) => number;

/** A peak from 0 at both ends of a stretch to 1 at `at`. */
const peak = (u: number, at: number): number => (u < at ? u / at : (1 - u) / (1 - at));

const PIECE: Record<WeaponElement, Piece> = {
  // Tongues of fire that lean upward, each with a hot heart.
  fire(d, t, size, frame) {
    const v = t * 1.2 + Math.max(0, d) * 0.035;
    const n = Math.floor(v);
    const u = v - n;
    const tall = (9 + 13 * hash(n, frame, 71)) * size;
    const tongue = peak(u, 0.35 + 0.3 * hash(n, frame, 72)) ** 1.3 * tall;
    const back = -7 * size * (0.7 + 0.3 * Math.sin(t * 5 + frame * 1.6));
    if (d < back || d > 2 + tongue) return SHELL.none;
    if (d > 0.6 + tongue) return SHELL.ink;
    const heat = (d - back) / (tongue - back);
    return heat < 0.2
      ? SHELL.main
      : heat < 0.44
        ? SHELL.white
        : heat < 0.62
          ? SHELL.hi
          : heat < 0.86
            ? SHELL.main
            : SHELL.deep;
  },
  // A standing wave of water: foam on its crest, streaks running through it, drops flying off.
  water(d, t, size, frame) {
    const turn = (t * 0.62 + frame / SHELL_FRAMES) * Math.PI * 2;
    const top = (5 + 4 * Math.sin(turn) + 1.6 * Math.sin(turn * 2 + 1)) * size;
    const back = (-7 + 2 * Math.sin(turn * 0.5 + 2)) * size;
    const n = Math.floor(t * 3);
    const off = d - top - 3 - 5 * hash(n, frame, 77) * size;
    if (d > top && Math.abs(off) < 1.2 && hash(n, 5 + frame, 77) < 0.4) return SHELL.hi;
    if (d < back || d > top) return SHELL.none;
    if (d > top - 2 * size - 0.4) return SHELL.white;
    if (d < back + 1.3) return SHELL.deep;
    const run = Math.sin(d * 0.9 + Math.sin(turn) * 1.6 + t * 1.1);
    return run > 0.6 ? SHELL.hi : run < -0.62 ? SHELL.deep : SHELL.main;
  },
  // Thick plates of cut stone, no two alike, with a lit upper edge.
  geo(d, t, size) {
    const v = t * 0.8;
    const n = Math.floor(v);
    const u = v - n;
    const chip = Math.min(u, 1 - u);
    const top = (7 + 7 * hash(n, 1, 73)) * size - (chip < 0.2 ? (0.2 - chip) * 26 * size : 0);
    const back = -7 * size;
    if (chip < 0.02 || d < back || d > top) return SHELL.none;
    if (chip < 0.06 || d < back + 1.3 || d > top - 1.3) return SHELL.ink;
    if (d > top - 3) return SHELL.white;
    const facet = u + (d / 22) * (hash(n, 2, 73) - 0.5);
    return facet < 0.4 ? SHELL.hi : facet < 0.72 ? SHELL.main : SHELL.deep;
  },
  // Shards of ice, long and short, split into a lit and a dark face.
  ice(d, t, size) {
    const v = t * 1.5;
    const n = Math.floor(v);
    const u = v - n;
    const long = (7 + 17 * hash(n, 1, 74)) * size;
    const back = -6 * size * (0.6 + 0.4 * hash(n, 3, 74));
    const at = 0.35 + 0.3 * hash(n, 2, 74);
    const top = peak(u, at) * long;
    if (d < back || d > 1.5 + top) return SHELL.none;
    if (d > 0.2 + top) return SHELL.ink;
    if (Math.abs(u - at) < 0.05) return SHELL.white;
    return u < at ? SHELL.hi : d < back * 0.5 ? SHELL.deep : SHELL.main;
  },
  // Two strands of lightning that cross.
  electro(d, t, size, frame) {
    const strand = (seed: number, wide: number): number => {
      const v = t * 1.7;
      const n = Math.floor(v);
      const a = (hash(n, frame, seed) - 0.45) * wide * size;
      const b = (hash(n + 1, frame, seed) - 0.45) * wide * size;
      return Math.abs(d - (a + (b - a) * (v - n)));
    };
    const main = strand(75, 20);
    if (main < 0.6 + 0.9 * size) return SHELL.white;
    if (main < 1.4 + 1.6 * size) return SHELL.hi;
    const side = strand(76, 32);
    if (side < 0.9) return SHELL.main;
    return main < 2.4 + 2 * size ? SHELL.deep : SHELL.none;
  },
};

/**
 * The shell in front of a shielded body, made of the element that cracks it: a curve that faces the
 * hero, thick in the middle. `left` of its pieces still stand; the ends break first. rx and ry are its radii in cells; the result is a tone for
 * each pixel of a w by h box with the shell centered in it.
 */
export function shellTones(
  element: WeaponElement,
  rx: number,
  ry: number,
  left: number,
  frame = 0,
): { w: number; h: number; tones: Uint8Array } {
  const RX = rx * S;
  const RY = ry * S;
  const w = Math.ceil(RX + SHELL_PAD) * 2;
  const h = Math.ceil(RY + SHELL_PAD) * 2;
  const tones = new Uint8Array(w * h);
  const piece = PIECE[element];
  const reach = (left / AROUND) * Math.PI;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5 - w / 2) / RX;
      const ny = (y + 0.5 - h / 2) / RY;
      const e = Math.sqrt(nx * nx + ny * ny);
      if (e < 0.4) continue;
      // How far the pixel lies from the curve, in pixels, outward positive.
      const d = (e - 1) / (Math.sqrt((nx / RX) ** 2 + (ny / RY) ** 2) / e);
      if (d < -9 || d > SHELL_PAD) continue;
      // Where it lies along the curve, from the point that faces the hero.
      const turn = Math.atan2(ny, -nx);
      const end = Math.abs(turn) / reach;
      if (end >= 1) continue;
      const t = (turn / (Math.PI * 2) + 1) * AROUND;
      tones[y * w + x] = piece(d, t, 0.25 + 0.75 * Math.cos((end * Math.PI) / 2), frame);
    }
  }
  return { w, h, tones };
}

const shellCache = new Map<string, HTMLCanvasElement | null>();

/** The shell of shellTones in the colors of its element, painted once and kept. */
function shellOf(
  rx: number,
  ry: number,
  element: WeaponElement,
  left: number,
  frame: number,
): HTMLCanvasElement | null {
  const key = `${rx}:${ry}:${element}:${left}:${frame}`;
  const kept = shellCache.get(key);
  if (kept !== undefined) return kept;
  const { w, h, tones } = shellTones(element, rx, ry, left, frame);
  const ctx = sheet(w, h);
  shellCache.set(key, ctx ? ctx.canvas : null);
  if (!ctx) return null;
  const tone = TONE_OF[element];
  const colors = [0, 0x0b0f1a, tone.deep, tone.main, tone.hi, 0xffffff];
  const image = ctx.createImageData(w, h);
  tones.forEach((t, i) => {
    if (t === SHELL.none) return;
    const rgb = colors[t]!;
    image.data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], i * 4);
  });
  ctx.putImageData(image, 0, 0);
  return ctx.canvas;
}

const filmCache = new Map<string, HTMLCanvasElement | null>();

/**
 * The light of a shield on the air around the body, in the color of its element: clear in the middle
 * and thicker toward the shell.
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
      const rgb = tone.main;
      const alpha = 0.04 + 0.34 * e ** 5;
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

/** Steps from the edge of a glow to its middle. */
const GLOW_STEPS = 5;

/**
 * A round glow of one color, r cells in radius, centered on (cx, cy) in cells: full in the middle and
 * fading out toward its edge, in hard steps with a dither like the light in the scenery. Its strength
 * is the context's globalAlpha.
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
        // Two canvas pixels to a dot, half as fine as the sprites.
        const dy = (y & ~1) + 1 - R;
        for (let x = 0; x < size; x++) {
          const dx = (x & ~1) + 1 - R;
          const d = Math.sqrt(dx * dx + dy * dy) / R;
          if (d >= 1) continue;
          const i = (y * size + x) * 4;
          data[i] = (color >> 16) & 255;
          data[i + 1] = (color >> 8) & 255;
          data[i + 2] = color & 255;
          const grain = (BAYER[((y & 6) << 1) | ((x >> 1) & 3)]! + 0.5) / 16;
          const full = Math.min(1, 1.5 * (1 - d * d)) * GLOW_STEPS;
          data[i + 3] = Math.round((Math.floor(full + grain) / GLOW_STEPS) * 255);
        }
      }
      g.putImageData(image, 0, 0);
    }
  }
  if (img) stamp(ctx, img, cx, cy);
}

/**
 * An enemy's shield, made of the element that cracks it: flames, water, stone, lightning or ice
 * in front of the body, which breaks away piece by piece as it wears down, a bar of what is left, and the mark of that element.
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
  const left = Math.ceil(PIECES * shield.left);
  const still = shield.element === "geo" || shield.element === "ice";
  const frame = still ? 0 : Math.floor(tick / SHELL_STEPS) % SHELL_FRAMES;
  const shell = shellOf(rx, ry, shield.element, left, frame);
  if (shell) stamp(ctx, shell, cx, cy);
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

/** The arrow marks of a path: one picture for each of 32 directions and three states. */
const ARROWS = 32;
const arrowCache = new Map<number, HTMLCanvasElement | null>();

/** An arrow mark in direction `dir` of 32: 0 waiting, 1 lit, 2 just lit. */
function arrowOf(dir: number, state: number): HTMLCanvasElement | null {
  const key = dir * 3 + state;
  const kept = arrowCache.get(key);
  if (kept !== undefined) return kept;
  const size = 21;
  const ctx = sheet(size, size);
  arrowCache.set(key, ctx ? ctx.canvas : null);
  if (!ctx) return null;
  const a = (dir / ARROWS) * Math.PI * 2;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const wide = state === 2 ? 7.2 : 5.8;
  const body = (x: number, y: number): boolean => {
    const u = (x - 10) * cos + (y - 10) * sin;
    const v = Math.abs((y - 10) * cos - (x - 10) * sin);
    const back = 4.5 - v * 0.85 - u;
    return v <= wide && back >= 0 && back <= (state === 2 ? 5 : 4.2);
  };
  const fill = [cssColor(THEME.roseDeep), cssColor(THEME.rose), "#ffffff"][state]!;
  const edge = state === 2 ? cssColor(THEME.rose) : cssColor(0x2a0f1e);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inside = body(x, y);
      if (!inside && !body(x - 1, y) && !body(x + 1, y) && !body(x, y - 1) && !body(x, y + 1))
        continue;
      ctx.fillStyle = inside ? fill : edge;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return ctx.canvas;
}

/** One arrow mark: its cell, its direction of 32, and its state (0 waiting, 1 lit, 2 just lit). */
export interface Arrow {
  x: number;
  y: number;
  dir: number;
  state: number;
}

/**
 * The marks along `path` (in cells), at even distances. They light up one after another while `t`
 * runs from 0 to 1, so the row also tells how soon the attack leaves.
 */
export function arrowsOn(path: readonly (readonly [number, number])[], t: number): Arrow[] {
  let whole = 0;
  for (let i = 1; i < path.length; i++)
    whole += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]);
  // The first stands clear of the charge at the muzzle.
  const clear = 5;
  const n = Math.max(0, Math.floor((whole - clear) / 8));
  const step = (whole - clear) / n;
  const lit = Math.floor(t * (n + 1));
  const marks: Arrow[] = [];
  let at = 1;
  let gone = 0;
  for (let i = 0; i < n; i++) {
    const want = clear + (i + 0.5) * step;
    let [ax, ay] = path[at - 1]!;
    let [bx, by] = path[at]!;
    let long = Math.hypot(bx - ax, by - ay);
    while (gone + long < want && at < path.length - 1) {
      gone += long;
      at++;
      [ax, ay] = path[at - 1]!;
      [bx, by] = path[at]!;
      long = Math.hypot(bx - ax, by - ay);
    }
    const u = long > 0 ? (want - gone) / long : 0;
    const turn = Math.round((Math.atan2(by - ay, bx - ax) / (Math.PI * 2)) * ARROWS);
    marks.push({
      x: ax + (bx - ax) * u,
      y: ay + (by - ay) * u,
      dir: (turn + ARROWS) % ARROWS,
      state: i >= lit ? 0 : i === lit - 1 ? 2 : 1,
    });
  }
  return marks;
}

/** The way an attack will take, as a row of arrow marks (see arrowsOn). */
export function drawArrows(
  ctx: CanvasRenderingContext2D,
  path: readonly (readonly [number, number])[],
  t: number,
): void {
  for (const { x, y, dir, state } of arrowsOn(path, t)) {
    const mark = arrowOf(dir, state);
    ctx.globalAlpha = state === 0 ? 0.65 : 1;
    if (mark) stamp(ctx, mark, x, y);
  }
  ctx.globalAlpha = 1;
}

/**
 * An enemy about to fire: a ball of rose light at the muzzle (the cell at x, y) that pulses and
 * grows while `t` runs from 0 to 1, and sparks drawn in toward it from all sides.
 */
export function drawCharge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
  t = 0,
): void {
  const on = (tick >> 2) & 1;
  const r = (on ? 8 : 6) + Math.round(6 * t * t);
  const orb = orbOf(r);
  const cx = x + 0.5;
  const cy = y + 0.5;
  if (orb) {
    ctx.globalAlpha = on ? 1 : 0.8;
    stamp(ctx, orb, cx, cy);
  }
  const hi = cssColor(0xffc2d1);
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5 + 0.35 + (tick >> 4) * 0.5;
    const p = ((tick + k * 5) % 15) / 15;
    const reach = r + 3 + (1 - p) * 26;
    ctx.globalAlpha = 0.35 + 0.65 * p;
    ctx.fillStyle = k & 1 ? hi : "#ffffff";
    const px = Math.round(cx * S + Math.cos(a) * reach);
    const py = Math.round(cy * S + Math.sin(a) * reach);
    dot(ctx, px, py, 2, 2);
    // A short tail behind each spark.
    ctx.globalAlpha *= 0.5;
    dot(ctx, Math.round(px + Math.cos(a) * 3), Math.round(py + Math.sin(a) * 3), 2, 2);
  }
  ctx.globalAlpha = 1;
}
