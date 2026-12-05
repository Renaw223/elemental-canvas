import { Rng } from "../core/rng";
import type { CharacterId } from "../game/party/characters";
import {
  fillPolygon,
  lightningPath,
  plotCircle,
  plotLine,
  plotPolyline,
  regularPolygon,
  starPolygon,
  type Point,
} from "./shapes";

/**
 * Each party member has a signature picture, built from one graphics technique and drawn with
 * the primitives in shapes.ts:
 *
 * - Ember (Pyro):  2D rotation: a star polygon spinning and growing (burst: two stars turning
 *   in opposite directions inside growing circles).
 * - Marin (Hydro): the midpoint circle algorithm: rings spreading out, with a sine wave.
 * - Terra (Geo):   polygon fill and scaling: hexagons that grow from nothing and rise; the burst
 *   rotates a ring of them around the shrine.
 * - Volt (Electro): a fractal line (midpoint displacement) drawn with Bresenham lines.
 */
export type SigilKind = "star" | "ripples" | "hexes" | "orbit" | "bolt" | "crystal";

export interface Sigil {
  kind: SigilKind;
  x: number;
  y: number;
  age: number;
  life: number;
  /** Size multiplier. Bursts use a bigger one. */
  scale: number;
  /** A stronger version for bursts. */
  big: boolean;
  seed: number;
}

export interface SigilColors {
  main: string;
  hi: string;
  white: string;
}

export const SIGIL_OF: Record<CharacterId, SigilKind> = {
  pyro: "star",
  hydro: "ripples",
  geo: "hexes",
  electro: "bolt",
};

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** Draws one frame of a sigil. Call once per frame; `age` counts up to `life`. */
export function drawSigil(ctx: CanvasRenderingContext2D, s: Sigil, c: SigilColors): void {
  const t = Math.min(1, s.age / s.life);
  const fade = 1 - t * t;

  switch (s.kind) {
    case "star": {
      const r = s.scale * (4 + 15 * easeOut(t));
      const spin = s.age * 0.22;
      ctx.globalAlpha = 0.45 * fade;
      const star = starPolygon(s.x, s.y, r, r * 0.45, 5, spin);
      fillPolygon(ctx, star, c.main);
      ctx.globalAlpha = fade;
      plotPolyline(ctx, star, c.hi, true);
      if (s.big) {
        // A second star turns the other way, and circles grow around both.
        const star2 = starPolygon(s.x, s.y, r * 1.7, r * 0.8, 6, -spin * 0.8);
        ctx.globalAlpha = 0.8 * fade;
        plotPolyline(ctx, star2, c.main, true);
        plotCircle(ctx, s.x, s.y, r * 1.2, c.hi);
        plotCircle(ctx, s.x, s.y, r * 2, c.main);
      }
      break;
    }
    case "ripples": {
      // Three rings, each starting a little after the last, and a sine wave under them.
      for (let k = 0; k < (s.big ? 4 : 3); k++) {
        const radius = (s.age - k * 5) * 0.9 * s.scale;
        if (radius < 1) continue;
        ctx.globalAlpha = fade * (1 - k * 0.2);
        plotCircle(ctx, s.x, s.y, radius, k === 0 ? c.hi : c.main);
      }
      const wave: Point[] = [];
      const half = s.big ? 70 : 22;
      for (let dx = -half; dx <= half; dx += 2) {
        wave.push([s.x + dx, s.y + 12 + Math.sin(dx * 0.35 + s.age * 0.6) * 3 * (1 - t)]);
      }
      ctx.globalAlpha = 0.9 * fade;
      plotPolyline(ctx, wave, c.hi);
      break;
    }
    case "hexes": {
      // A hexagon scaled up from nothing, spinning slowly and rising: fill, then outline.
      const grow = easeOut(Math.min(1, t * 1.6));
      const r = s.scale * 7 * grow;
      const hex = regularPolygon(s.x, s.y - t * 10, r, 6, s.age * 0.08);
      ctx.globalAlpha = 0.65 * fade;
      fillPolygon(ctx, hex, c.main);
      ctx.globalAlpha = fade;
      plotPolyline(ctx, hex, c.hi, true);
      break;
    }
    case "orbit": {
      // Six hexagons on a circle, the whole ring rotating around its center.
      const ring = s.scale * 22;
      for (let k = 0; k < 6; k++) {
        const a = s.age * 0.08 + (k * Math.PI * 2) / 6;
        const hx = s.x + Math.cos(a) * ring;
        const hy = s.y + Math.sin(a) * ring * 0.6;
        const hex = regularPolygon(hx, hy, 4, 6, -a);
        ctx.globalAlpha = 0.7 * Math.min(1, fade * 1.5);
        fillPolygon(ctx, hex, c.main);
        ctx.globalAlpha = Math.min(1, fade * 1.5);
        plotPolyline(ctx, hex, c.hi, true);
      }
      break;
    }
    case "bolt": {
      // A fractal bolt from the sky to the target. It is rebuilt every few frames so it crackles.
      const rng = new Rng(s.seed + Math.floor(s.age / 3));
      const path = lightningPath([s.x, 0], [s.x, s.y], () => rng.next(), 0.28, 5);
      ctx.globalAlpha = fade;
      plotPolyline(ctx, path, c.main);
      plotPolyline(
        ctx,
        path.map(([px, py]) => [px + 1, py] as const),
        c.hi,
      );
      // Two branches that split off partway down.
      for (let b = 0; b < 2; b++) {
        const from = path[Math.floor(path.length * (0.35 + b * 0.25))]!;
        const to: Point = [from[0] + (rng.next() - 0.5) * 34, from[1] + 14 + rng.next() * 12];
        const branch = lightningPath(from, to, () => rng.next(), 0.3, 3);
        ctx.globalAlpha = 0.7 * fade;
        plotPolyline(ctx, branch, c.hi);
      }
      ctx.globalAlpha = 1;
      plotLine(ctx, s.x - 3, s.y, s.x + 3, s.y, c.white);
      break;
    }
    case "crystal": {
      // A crystal (a diamond: four points) falling and turning, with a bright flash where it lands.
      const fall = easeOut(t);
      const cy = s.y * fall;
      const turn = s.age * 0.3;
      const r = 3.5;
      const stretch = 1.9;
      const pts: Point[] = [
        [s.x + Math.cos(turn) * 0, cy - r * stretch],
        [s.x + r * Math.cos(turn * 0.5 + 0.2), cy],
        [s.x, cy + r * stretch],
        [s.x - r * Math.cos(turn * 0.5 + 0.2), cy],
      ];
      ctx.globalAlpha = 1 - t * 0.4;
      fillPolygon(ctx, pts, c.main);
      plotPolyline(ctx, pts, c.hi, true);
      if (t > 0.85) plotCircle(ctx, s.x, s.y, (t - 0.85) * 60, c.hi);
      break;
    }
  }
  ctx.globalAlpha = 1;
}
