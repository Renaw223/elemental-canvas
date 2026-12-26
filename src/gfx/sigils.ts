import { Rng } from "../core/rng";
import type { CharacterId } from "../game/party/characters";
import {
  circlePixels,
  fillPolygon,
  lightningPath,
  linePixels,
  regularPolygon,
  type Point,
} from "./shapes";

/**
 * Each party member has a signature picture, built from one graphics technique and drawn with
 * the primitives in shapes.ts:
 *
 * - Ember (Pyro):  2D rotation: an arc of fire and a turning burst of flame, both painted pixel by
 *   pixel (flameswing.ts and strike.ts).
 * - Marin (Hydro): the midpoint circle algorithm: rings spreading out, with a sine wave.
 * - Terra (Geo):   polygon fill and scaling: hexagons that grow from nothing and rise; the burst
 *   rotates a ring of them around the shrine.
 * - Volt (Electro): a fractal line (midpoint displacement) drawn with Bresenham lines.
 * - Rime (Cryo):   rotational symmetry: one branch drawn once, then rotated six times into a
 *   snowflake (burst: two flakes turning against each other).
 *
 * Two more belong to moments rather than members: the sun of Ember's Inferno (a filled disc
 * with rays turned around its center) and the guard of a parry (an arc of a circle in front of
 * the hero).
 */
export type SigilKind =
  "ripples" | "hexes" | "orbit" | "bolt" | "crystal" | "flake" | "sun" | "guard";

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

export const SIGIL_OF: Record<Exclude<CharacterId, "pyro">, SigilKind> = {
  hydro: "ripples",
  geo: "hexes",
  electro: "bolt",
  cryo: "flake",
};

/** The dark violet around a bolt, so it stands out in a bright sky too. */
const BOLT_EDGE = "#4b2c9e";

/** The rays at the foot of a bolt: direction in lengths of the longest one, and thickness. */
const FOOT = [
  [-1.5, -0.1, 1],
  [1.5, -0.1, 1],
  [-0.95, -0.75, 0.8],
  [0.95, -0.75, 0.8],
  [-1.05, 0.5, 0.6],
  [1.05, 0.5, 0.6],
] as const;

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** Draws one frame of a sigil. Call once per frame; `age` counts up to `life`. */
export function drawSigil(ctx: CanvasRenderingContext2D, s: Sigil, c: SigilColors, k = 1): void {
  // Lengths are in cells. With `k` canvas pixels to a cell, the lines, circles and fills are
  // rasterized k times finer, at the sprites' pixel size, with lines two pixels wide.
  const pen = k === 1 ? 1 : 2;
  const dots = (pixels: readonly Point[], color: string): void => {
    ctx.fillStyle = color;
    for (const [x, y] of pixels) ctx.fillRect(x, y, pen, pen);
  };
  const line = (x0: number, y0: number, x1: number, y1: number, color: string): void =>
    dots(linePixels(x0 * k, y0 * k, x1 * k, y1 * k), color);
  const poly = (points: readonly Point[], color: string, close = false): void => {
    const n = close ? points.length : points.length - 1;
    for (let i = 0; i < n; i++) {
      const from = points[i]!;
      const to = points[(i + 1) % points.length]!;
      line(from[0], from[1], to[0], to[1], color);
    }
  };
  const circle = (cx: number, cy: number, r: number, color: string): void =>
    dots(circlePixels(cx * k, cy * k, r * k), color);
  const fill = (points: readonly Point[], color: string): void =>
    fillPolygon(
      ctx,
      points.map(([x, y]) => [x * k, y * k] as const),
      color,
    );
  /** A path as a band of square dots, from one width to another (canvas pixels) along its way. */
  const thick = (
    path: readonly Point[],
    from: number,
    to: number,
    grow: number,
    unit: number,
    color: string,
  ): void => {
    ctx.fillStyle = color;
    const n = path.length - 1;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = path[i]!;
      const [x1, y1] = path[i + 1]!;
      const len = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * k || 1;
      for (let d = 0; d <= len; d++) {
        const f = d / len;
        const w = Math.round((from + (to - from) * ((i + f) / n) + grow) * unit);
        if (w < 1) continue;
        const x = Math.round((x0 + (x1 - x0) * f) * k - w / 2);
        const y = Math.round((y0 + (y1 - y0) * f) * k - w / 2);
        ctx.fillRect(x, y, w, w);
      }
    }
  };
  ctx.save();
  ctx.scale(1 / k, 1 / k);
  const t = Math.min(1, s.age / s.life);
  const fade = 1 - t * t;

  switch (s.kind) {
    case "ripples": {
      // Three rings, each starting a little after the last, and a sine wave under them.
      for (let k = 0; k < (s.big ? 4 : 3); k++) {
        const radius = (s.age - k * 5) * 0.9 * s.scale;
        if (radius < 1) continue;
        ctx.globalAlpha = fade * (1 - k * 0.2);
        circle(s.x, s.y, radius, k === 0 ? c.hi : c.main);
      }
      const wave: Point[] = [];
      const half = s.big ? 70 : 22;
      for (let dx = -half; dx <= half; dx += 2) {
        wave.push([s.x + dx, s.y + 12 + Math.sin(dx * 0.35 + s.age * 0.6) * 3 * (1 - t)]);
      }
      ctx.globalAlpha = 0.9 * fade;
      poly(wave, c.hi);
      break;
    }
    case "hexes": {
      // A hexagon scaled up from nothing, spinning slowly and rising: fill, then outline.
      const grow = easeOut(Math.min(1, t * 1.6));
      const r = s.scale * 7 * grow;
      const hex = regularPolygon(s.x, s.y - t * 10, r, 6, s.age * 0.08);
      ctx.globalAlpha = 0.65 * fade;
      fill(hex, c.main);
      ctx.globalAlpha = fade;
      poly(hex, c.hi, true);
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
        fill(hex, c.main);
        ctx.globalAlpha = Math.min(1, fade * 1.5);
        poly(hex, c.hi, true);
      }
      break;
    }
    case "bolt": {
      // A fractal bolt from the sky to the target. It is rebuilt every few frames so it crackles.
      // It has a body: a white core in two violet tones, thick when it strikes, thin as it dies.
      const rng = new Rng(s.seed + Math.floor(s.age / 4));
      const random = (): number => rng.next();
      const trunk = lightningPath([s.x, -4], [s.x, s.y], random, 0.3, 5);
      const force = (t < 0.12 ? 1.35 : 1 - t * 0.75) * (s.big ? 1.25 : 1);
      const limbs: { path: Point[]; from: number; to: number }[] = [];
      // The trunk in short pieces, each thick at its head and thin at its end, so its sides are torn.
      const piece = 4;
      for (let i = 0; i + 1 < trunk.length; i += piece) {
        const down = i / trunk.length;
        // Widest halfway down; it lands as a point, so it never hides what it strikes.
        const body = down > 0.8 ? 3.5 : 6.5 + 4.5 * Math.sin(down * Math.PI);
        const wide = body * force * (0.8 + 0.5 * rng.next());
        limbs.push({ path: trunk.slice(i, i + piece + 1), from: wide * 1.25, to: wide * 0.6 });
      }
      // Branches split off on both sides and run out to a point, and each throws a twig of its own.
      const branch = (from: Point, side: number, length: number, wide: number): Point[] => {
        const to: Point = [
          from[0] + side * length * (0.45 + 0.5 * rng.next()),
          Math.min(s.y, from[1] + length * (0.6 + 0.6 * rng.next())),
        ];
        const path = lightningPath(from, to, random, 0.42, 4);
        limbs.push({ path, from: wide, to: 0.5 });
        return path;
      };
      for (let b = 0; b < 5; b++) {
        const from = trunk[Math.floor(trunk.length * (0.14 + b * 0.16))]!;
        const side = b & 1 ? 1 : -1;
        const path = branch(from, side, 14 + rng.next() * 10, 5.6 * force);
        branch(path[Math.floor(path.length * 0.4)]!, side, 7 + rng.next() * 5, 2.4 * force);
      }
      const u = k === 1 ? 0.25 : 1;
      for (const [grow, color] of [
        [3, BOLT_EDGE],
        [0, c.main],
        [-3, c.white],
      ] as const) {
        for (const limb of limbs) thick(limb.path, limb.from, limb.to, grow, u, color);
      }
      // Where it lands: short flat rays, so the strike has a foot.
      const foot = (1 - t) * 9;
      if (foot > 1) {
        for (const [dx, dy, r] of FOOT) {
          const end: Point = [s.x + dx * foot, s.y + dy * foot];
          thick([[s.x, s.y], end], 7 * r * force, 1, 2, u, c.main);
          thick([[s.x, s.y], end], 7 * r * force, 1, -2, u, c.white);
        }
      }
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
      fill(pts, c.main);
      poly(pts, c.hi, true);
      if (t > 0.85) circle(s.x, s.y, (t - 0.85) * 60, c.hi);
      break;
    }
    case "flake": {
      // One branch (a spine with two pairs of twigs), rotated by 60 degrees six times.
      const grow = easeOut(Math.min(1, t * 1.8));
      const r = s.scale * 10 * grow * (s.big ? 1.6 : 1);
      const turn = s.age * (s.big ? 0.03 : 0.06);
      const flake = (radius: number, spin: number, color: string): void => {
        for (let k = 0; k < 6; k++) {
          const a = spin + (k * Math.PI) / 3;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const at = (along: number, side: number): Point => [
            s.x + ca * along - sa * side,
            s.y + sa * along + ca * side,
          ];
          const tip = at(radius, 0);
          line(s.x, s.y, tip[0], tip[1], color);
          for (const f of [0.45, 0.72]) {
            const base = at(radius * f, 0);
            const twig = radius * (0.95 - f) * 0.9;
            for (const side of [-1, 1]) {
              const end = at(radius * f + twig * 0.7, side * twig);
              line(base[0], base[1], end[0], end[1], color);
            }
          }
        }
      };
      ctx.globalAlpha = fade;
      flake(r, turn, c.hi);
      if (s.big) {
        ctx.globalAlpha = 0.6 * fade;
        flake(r * 0.6, -turn * 1.5 + Math.PI / 6, c.main);
        circle(s.x, s.y, r * 1.25, c.main);
      }
      ctx.globalAlpha = fade;
      fill(regularPolygon(s.x, s.y, Math.max(1, r * 0.16), 6, turn), c.white);
      break;
    }
    case "sun": {
      // Ember's Inferno: a sun swells above the enemy, its rays turning, then it falls.
      const swell = easeOut(Math.min(1, t / 0.45));
      const fall = Math.max(0, (t - 0.7) / 0.3);
      const r = s.scale * (3 + 13 * swell) * (1 - fall * 0.7);
      const cy = s.y + fall * fall * 46;
      const spin = s.age * 0.05;
      ctx.globalAlpha = 0.35 * (1 - fall);
      fill(regularPolygon(s.x, cy, r * 1.9, 24, spin), c.main);
      ctx.globalAlpha = 1;
      fill(regularPolygon(s.x, cy, r, 20, spin), c.main);
      fill(regularPolygon(s.x, cy, r * 0.62, 16, -spin), c.hi);
      fill(regularPolygon(s.x, cy, r * 0.3, 10, spin), c.white);
      // Twelve rays: each a line from the rim outward, the whole set turned by `spin`.
      for (let k = 0; k < 12; k++) {
        const a = spin + (k * Math.PI) / 6;
        const long = k % 2 === 0 ? 1.9 : 1.45;
        ctx.globalAlpha = 1 - fall;
        line(
          s.x + Math.cos(a) * r * 1.1,
          cy + Math.sin(a) * r * 1.1,
          s.x + Math.cos(a) * r * long,
          cy + Math.sin(a) * r * long,
          k % 2 === 0 ? c.hi : c.main,
        );
      }
      ctx.globalAlpha = 0.8 * (1 - fall);
      circle(s.x, cy, r * 2.1 + Math.sin(s.age * 0.3), c.hi);
      break;
    }
    case "guard": {
      // A parry: an arc of a circle in front of the hero (x(a) = cx + r cos a, y(a) = cy + r sin a).
      const r = s.scale * (7 + 6 * easeOut(t));
      const arc: Point[] = [];
      for (let a = -1.1; a <= 1.1; a += 0.12) {
        arc.push([s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * 1.3]);
      }
      ctx.globalAlpha = fade;
      poly(arc, c.hi);
      poly(
        arc.map(([px, py]) => [px - pen / k, py] as const),
        s.big ? c.white : c.main,
      );
      break;
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
