// The fire behind a shot, painted pixel by pixel at the sprites' pixel size. A shot flies with a
// short tail in its own colors: hot where it leaves the body, torn into strands, dark at its end.
// The tones are hard clusters without a dither, like the shading of the sprites. Every tail is
// painted once for a size, a direction and a picture of its flicker, and kept.

import { CONFIG } from "../config";
import { hash, noise, tile } from "./blast";
import { circlePixels } from "./shapes";

/** Canvas pixels to a cell. */
const S = CONFIG.grid.renderScale;
/** Directions a tail is painted in, and pictures of its flicker. */
const WAYS = 16;
const FRAMES = 4;
/** The most tails kept; a fight uses a few dozen. */
const KEPT = 240;

/** The tone of a tail at a place: 0 nothing, 1 deep, 2 main, 3 high. `u` runs along the flight. */
export function tailTone(u: number, v: number, r: number, frame: number): number {
  const long = r * 3.4;
  const s = -u / long;
  if (s > 1) return 0;
  // In front it is round, and closes around the body.
  if (u > 0 && Math.hypot(u, v) > r * 1.12) return 0;
  const tex = tile();
  const sway = noise(tex, u * 0.12 + frame * 9, 3.5) - 0.5;
  const strand = noise(tex, u * 0.06 + frame * 7, v * 0.3 + 20);
  const back = Math.max(0, s);
  const half = r * 1.12 * (1 - back) ** 0.75 * (1 - back * 0.5 + (strand - 0.5) * 1.5 * back);
  const off = Math.abs(v - sway * r * 1.6 * back);
  if (off > half) return 0;
  if (strand < back * 0.62) return 0;
  const heat = 1.05 - back * 1.1 - (off / (half + 0.01)) * 0.55 + (strand - 0.5) * 0.7;
  return heat > 0.62 ? 3 : heat > 0.24 ? 2 : 1;
}

/** The tone of a lit ball of radius `r` at a place: 0 outside, 1 rim, then 2 to 5, dark to light. */
export function ballTone(dx: number, dy: number, r: number): number {
  const d = Math.hypot(dx, dy) / r;
  if (d > 1) return 0;
  if (d > 0.86) return 1;
  // How much each place faces a light from the upper left.
  const light = (-0.5 * dx - 0.62 * dy) / r + 0.6 * Math.sqrt(1 - d * d);
  return light > 0.86 ? 5 : light > 0.52 ? 4 : light > 0.12 ? 3 : 2;
}

export interface CometLook {
  readonly deep: string;
  readonly main: string;
  readonly hi: string;
}

const tails = new Map<string, HTMLCanvasElement>();
const balls = new Map<string, HTMLCanvasElement>();
const shapes = new Map<string, HTMLCanvasElement>();

function picture(side: number, paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not supported");
  paint(ctx);
  return canvas;
}

function keep(
  store: Map<string, HTMLCanvasElement>,
  key: string,
  make: () => HTMLCanvasElement,
): HTMLCanvasElement {
  let canvas = store.get(key);
  if (!canvas) {
    if (store.size >= KEPT) store.clear();
    store.set(key, (canvas = make()));
  }
  return canvas;
}

/** Puts a picture with its middle on the middle of the cell (x, y), on whole canvas pixels. */
function put(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, x: number, y: number): void {
  const half = canvas.width / 2;
  const left = (Math.round((x + 0.5) * S) - half) / S;
  const top = (Math.round((y + 0.5) * S) - half) / S;
  ctx.drawImage(canvas, left, top, canvas.width / S, canvas.height / S);
}

/** The tail of a shot of radius `r` (in cells) at (x, y) that flies along (vx, vy). */
export function drawTail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  r: number,
  c: CometLook,
  tick: number,
): void {
  if (Math.hypot(vx, vy) < 0.05) return;
  const way = (Math.round((Math.atan2(vy, vx) / (Math.PI * 2)) * WAYS) + WAYS) % WAYS;
  const frame = (tick >> 2) % FRAMES;
  const px = Math.round(r * S);
  const canvas = keep(tails, `${c.main}${c.deep}${px}/${way}/${frame}`, () =>
    picture(Math.ceil(px * 3.7) * 2, (to) => {
      const half = to.canvas.width / 2;
      const a = (way / WAYS) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const tones = [c.deep, c.main, c.hi];
      for (let j = 0; j < half * 2; j++) {
        for (let i = 0; i < half * 2; i++) {
          const dx = i + 0.5 - half;
          const dy = j + 0.5 - half;
          const tone = tailTone(dx * cos + dy * sin, dy * cos - dx * sin, px, frame);
          if (tone === 0) continue;
          to.fillStyle = tones[tone - 1]!;
          to.fillRect(i, j, 1, 1);
        }
      }
      // A few sparks that have come loose.
      to.fillStyle = c.main;
      for (let k = 0; k < 4; k++) {
        const u = -px * (1.6 + 1.9 * hash(frame, 10 + k));
        const v = px * (hash(frame, 20 + k) - 0.5) * 1.7;
        to.fillRect(
          Math.round(half + u * cos - v * sin),
          Math.round(half + u * sin + v * cos),
          2,
          2,
        );
      }
    }),
  );
  put(ctx, canvas, x, y);
}

/** A ball of light in an ink rim, lit from the upper left: the plain magic shot. */
export function drawBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  c: CometLook,
): void {
  const px = Math.round(r * S);
  const canvas = keep(balls, `${c.main}${c.deep}${px}`, () =>
    picture(px * 2 + 2, (to) => {
      const half = to.canvas.width / 2;
      const tones = ["#0b0f1a", c.deep, c.main, c.hi, "#ffffff"];
      for (let j = 0; j < half * 2; j++) {
        for (let i = 0; i < half * 2; i++) {
          const tone = ballTone(i + 0.5 - half, j + 0.5 - half, px);
          if (tone === 0) continue;
          to.fillStyle = tones[tone - 1]!;
          to.fillRect(i, j, 1, 1);
        }
      }
      to.fillStyle = tones[0]!;
      for (const [i, j] of rimPixels(px)) to.fillRect(half + i, half + j, 1, 1);
    }),
  );
  put(ctx, canvas, x, y);
}

/**
 * The outermost pixels of a ball of radius `r`, by the midpoint circle algorithm. The middle of the
 * ball lies between four pixels, so the right and the lower half move in by one.
 */
export function rimPixels(r: number): [number, number][] {
  const inward = (v: number): number => (v > 0 ? v - 1 : v);
  return circlePixels(0, 0, r).map(([x, y]) => [inward(x), inward(y)]);
}

/**
 * A turning shape, painted once for each of `steps` angles within `period` (the angle after which it
 * looks the same again) and kept. `paint` draws around (0, 0) in canvas pixels, no farther than
 * `reach`. `key` names everything else the picture depends on.
 */
export function drawTurning(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  key: string,
  reach: number,
  angle: number,
  period: number,
  steps: number,
  paint: (to: CanvasRenderingContext2D, angle: number) => void,
): void {
  const step = turnStep(angle, period, steps);
  const canvas = keep(shapes, `${key}/${step}`, () =>
    picture(Math.ceil(reach) * 2, (to) => {
      to.translate(to.canvas.width / 2, to.canvas.width / 2);
      paint(to, (step / steps) * period);
    }),
  );
  put(ctx, canvas, x, y);
}

/** The nearest of `steps` angles within `period`. */
export function turnStep(angle: number, period: number, steps: number): number {
  const step = Math.round((angle / period) * steps) % steps;
  return step < 0 ? step + steps : Math.abs(step);
}
