// Ember's Flame Arc: a crescent of fire from her sword to the foe it strikes. Its points are one
// point turned around a center in even steps (a 2D rotation, the technique behind the skill), and
// it is drawn at the sprites' pixel size: a white core in a pale band, a flame rim and a deep edge,
// thickest past the middle, with licks of flame on its outer side and a glint where it lands.

import { THEME, cssColor } from "./palette";
import type { Point } from "./shapes";

/** Steps an arc stays on screen: it reaches the foe in three, then burns away from Ember's end. */
export const ARC_STEPS = 26;
const REACH = 3;
/** The widest the arc gets, in canvas pixels. */
const MAX_WIDTH = 16;

const DEEP = cssColor(THEME.pyro.deep);
const MAIN = cssColor(THEME.pyro.main);
const HI = cssColor(THEME.pyro.hi);
const WHITE = "#ffffff";

export interface FlameArc {
  /** Points along the arc from Ember to the foe, in canvas pixels, about two pixels apart. */
  points: Point[];
  age: number;
}

/**
 * Points along a circular arc from (x0, y0) to (x1, y1) that bows up by `lift`, about `step`
 * apart: the first point turned around the circle's center by the same small angle each time.
 */
export function arcPoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  lift: number,
  step: number,
): Point[] {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const half = Math.hypot(dx, dy) / 2;
  if (half < 1e-6) return [[x0, y0]];
  const h = Math.min(half * 0.95, Math.max(1e-3, lift));
  const r = (half * half + h * h) / (2 * h);
  // The normal of the chord that points up the screen (y grows downward).
  let nx = dy / (2 * half);
  let ny = -dx / (2 * half);
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  // The center lies below the chord, r - h from its middle.
  const cx = (x0 + x1) / 2 - nx * (r - h);
  const cy = (y0 + y1) / 2 - ny * (r - h);
  const a0 = Math.atan2(y0 - cy, x0 - cx);
  const a1 = Math.atan2(y1 - cy, x1 - cx);
  // The short way round, which passes over the top because the arc bows less than a half circle.
  const sweep = ((((a1 - a0 + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const n = Math.max(2, Math.ceil((r * Math.abs(sweep)) / step));
  const cos = Math.cos(sweep / n);
  const sin = Math.sin(sweep / n);
  let px = x0 - cx;
  let py = y0 - cy;
  const points: Point[] = [[x0, y0]];
  for (let i = 0; i < n; i++) {
    const turned = px * cos - py * sin;
    py = px * sin + py * cos;
    px = turned;
    points.push([cx + px, cy + py]);
  }
  return points;
}

/** How wide the arc is at `t` (0 at Ember, 1 at the foe): thin from the sword, fat near the end. */
export function arcWidth(t: number): number {
  const k = Math.min(t, 0.96);
  return MAX_WIDTH * Math.sqrt(Math.sin(Math.PI * k)) * (0.4 + 0.6 * k);
}

/** Draws an arc at its age, while the context draws in cells of `S` canvas pixels. */
export function drawFlameArc(ctx: CanvasRenderingContext2D, arc: FlameArc, S: number): void {
  const pts = arc.points;
  const last = pts.length - 1;
  if (last < 1) return;
  const u = 1 / S;
  const head = Math.min(1, (arc.age + 1) / REACH);
  const burn = Math.max(0, (arc.age - REACH) / (ARC_STEPS - REACH));
  const from = Math.floor(burn * burn * last);
  const to = Math.ceil(head * last);
  const thin = 1 - 0.55 * burn;
  ctx.globalAlpha = Math.min(1, (1 - burn) * 4);

  // Licks of flame on the outer side, flickering along it.
  ctx.fillStyle = MAIN;
  for (let i = Math.max(from, 1); i <= to; i++) {
    if ((i * 7 + arc.age * 3) % 11 > 1) continue;
    const [x, y] = pts[i]!;
    const [px, py] = pts[i - 1]!;
    const len = Math.hypot(x - px, y - py) || 1;
    // The outer side is up and away from the circle's center.
    let ox = (y - py) / len;
    let oy = -(x - px) / len;
    if (oy > 0) {
      ox = -ox;
      oy = -oy;
    }
    const w = arcWidth(i / last) * thin;
    const reach = w / 2 + 1 + ((i + arc.age) % 3);
    ctx.fillRect(Math.round(x + ox * reach) * u, Math.round(y + oy * reach) * u, 2 * u, 2 * u);
  }

  // The bands, widest first, so the narrower ones lie on top of them.
  const bands: [string, number][] = [
    [DEEP, 1],
    [MAIN, 0.78],
    [HI, 0.5],
    [WHITE, 0.24],
  ];
  for (const [color, k] of bands) {
    ctx.fillStyle = color;
    for (let i = from; i <= to; i++) {
      const w = Math.round(arcWidth(i / last) * thin * k);
      if (w < 1) continue;
      const [x, y] = pts[i]!;
      const h0 = w >> 1;
      ctx.fillRect((Math.round(x) - h0) * u, (Math.round(y) - h0) * u, w * u, w * u);
    }
  }

  // Where it lands: a white glint, a cross whose arms shrink over a few steps.
  if (arc.age < 6) {
    const [x, y] = pts[last]!;
    const arm = Math.round(10 - arc.age * 1.5);
    const gx = Math.round(x);
    const gy = Math.round(y);
    ctx.fillStyle = HI;
    ctx.fillRect((gx - arm - 2) * u, (gy - 1) * u, (arm * 2 + 4) * u, 2 * u);
    ctx.fillRect((gx - 1) * u, (gy - arm - 2) * u, 2 * u, (arm * 2 + 4) * u);
    ctx.fillStyle = WHITE;
    ctx.fillRect((gx - arm) * u, (gy - 1) * u, arm * 2 * u, 2 * u);
    ctx.fillRect((gx - 1) * u, (gy - arm) * u, 2 * u, arm * 2 * u);
  }
  ctx.globalAlpha = 1;
}
