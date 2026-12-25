import { CONFIG } from "../config";
import type { Battle } from "../game/battle/battle";
import type { WeaponStyle } from "../game/battle/weapons";
import type { ElementKey } from "../core/elements";
import { THEME, TONE_OF, cssColor } from "./palette";
import {
  fillPolygon,
  linePixels,
  plot,
  plotCircle,
  plotLine,
  polygonSpans,
  regularPolygon,
  rotate2d,
  translate2d,
  type Point,
} from "./shapes";
import { bake } from "./sprites";

/**
 * Draws the active hero's weapon in hand, its swing, and the arrows and orbs it shoots. Everything
 * uses the primitives from shapes.ts: scanline fill for blades, shafts and heads, Bresenham lines,
 * the midpoint circle for orbs, and 2D rotation for the swing.
 */

type Palette = { main: string; hi: string; deep: string };

function palette(element: ElementKey): Palette {
  const tone = TONE_OF[element];
  return { main: cssColor(tone.main), hi: cssColor(tone.hi), deep: cssColor(tone.deep) };
}

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** Canvas pixels to a cell: weapons are drawn at the same pixel size as the heroes. */
const S = CONFIG.grid.renderScale;

/** One piece of a weapon: a polygon, or a line two points long. x runs along it from the hand. */
export type Part = readonly [color: string, ...shape: Point[]];

export const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
export const disc = (x: number, r: number): Point[] => regularPolygon(x, 0, r, 16);

const STEEL = "#f4f7fb";
const STEEL_LOW = "#9db0cc";
const BRASS = "#d8a24a";
const BRASS_HI = "#ffe3a6";
const OUTLINE = "#14121f";
const tone = (id: keyof typeof WEAPON_TONES, k: "main" | "hi" | "deep"): string =>
  cssColor(WEAPON_TONES[id][k]);
const WEAPON_TONES = {
  pyro: THEME.pyro,
  hydro: THEME.hydro,
  geo: THEME.geo,
  electro: THEME.electro,
  cryo: THEME.cryo,
};

/** The weapons, in canvas pixels, lying along the x axis with the hand at the origin. */
const PARTS: Record<WeaponStyle, readonly Part[]> = {
  // Ember's sword: a broad blade with a hot core.
  sword: [
    ["#4a2a30", ...box(-9, -1, 3, 1)],
    [BRASS, ...box(-12, -2, -9, 2)],
    [STEEL_LOW, [6, 0], [55, 0], [47, 3], [6, 4]],
    [STEEL, [6, -4], [47, -3], [57, 0], [6, 0]],
    [tone("pyro", "main"), [6, 0], [40, 0]],
    [tone("pyro", "hi"), [6, 0], [22, 0]],
    [BRASS, ...box(3, -7, 6, 7)],
    [BRASS_HI, ...box(3, -7, 4, -1)],
  ],
  // Terra's Stone Maul: a bound block of stone on a long shaft.
  hammer: [
    ["#5f4526", ...box(-12, 0, 38, 1)],
    ["#a07a44", ...box(-12, -1, 38, -1)],
    [tone("geo", "deep"), ...box(34, -15, 56, 15)],
    [tone("geo", "main"), ...box(36, -14, 56, 7)],
    [tone("geo", "hi"), ...box(36, -14, 56, -11)],
    ["#5a4a30", ...box(42, -15, 45, 15)],
    [BRASS_HI, ...box(42, -15, 42, 10)],
  ],
  // Marin's Tide Pistol: a flintlock with a glass of water in its barrel.
  bow: [
    ["#7a4a2a", [-2, -1], [6, -1], [1, 12], [-6, 12]],
    ["#a5693a", [-1, 0], [2, 0], [-3, 11], [-5, 11]],
    ["#7f8794", ...box(0, -6, 31, 0)],
    ["#e6eaf0", ...box(0, -6, 31, -4)],
    [tone("hydro", "main"), ...box(9, -3, 22, -1)],
    [tone("hydro", "hi"), ...box(9, -3, 16, -3)],
    [BRASS, ...box(28, -7, 31, 1)],
    [BRASS, [0, -11], [4, -9], [4, -6], [1, -6]],
  ],
  // Volt's Storm Staff: a dark shaft with a charged orb held in a gold ring.
  orb: [
    ["#241c30", ...box(-30, 0, 46, 1)],
    ["#5a4a72", ...box(-30, -1, 46, -1)],
    [BRASS, ...box(38, -2, 41, 2)],
    [BRASS, ...disc(54, 11)],
    ["#1a1430", ...disc(54, 8)],
    [tone("electro", "main"), ...disc(54, 6)],
    [tone("electro", "hi"), ...disc(55, 3)],
  ],
  // Rime's Rime Lance: a pale shaft with a crystal of ice for its head.
  spear: [
    ["#8ea2c0", ...box(-28, 0, 42, 1)],
    ["#e8edf4", ...box(-28, -1, 42, -1)],
    [tone("cryo", "deep"), [36, -6], [44, 0], [36, 6], [40, 0]],
    [tone("cryo", "main"), [42, 0], [66, 0], [50, 7], [43, 5]],
    [tone("cryo", "hi"), [43, -5], [50, -7], [66, 0], [42, 0]],
    ["#ffffff", [46, -3], [60, -1]],
  ],
};

/** From the hand to the tip of Ember's sword, in canvas pixels. */
export const SWORD_LENGTH = 57;
/** From the hand to the edge of a weapon's picture, and the angle between two of its pictures. */
export const REACH = 70;
const ANGLE = Math.PI / 32;
const sprites = new Map<string, HTMLCanvasElement>();

/** Parts turned around the hand: the shapes are rotated and then filled, so their pixels stay whole. */
export function turnParts(parts: readonly Part[], angle: number): HTMLCanvasElement {
  const side = REACH * 2 + 1;
  return bake(side, side, OUTLINE, (rect) => {
    for (const [color, ...shape] of parts) {
      const turned = shape.map((p) => translate2d(rotate2d(p, angle), REACH, REACH));
      if (turned.length === 2) {
        const [a, b] = turned as [Point, Point];
        for (const [x, y] of linePixels(a[0], a[1], b[0], b[1])) rect(color, x, y, 1, 1);
      } else {
        for (const [y, x0, x1] of polygonSpans(turned)) rect(color, x0, y, x1 - x0 + 1, 1);
      }
    }
  });
}

/** A weapon at an angle, made once and kept. */
function weaponSprite(style: WeaponStyle, angle: number): HTMLCanvasElement {
  const turn = Math.round(angle / ANGLE);
  const key = `${style}:${turn}`;
  let sprite = sprites.get(key);
  if (!sprite) sprites.set(key, (sprite = turnParts(PARTS[style], turn * ANGLE)));
  return sprite;
}

/**
 * The path of a blade through its swing: a crescent, full right behind the blade and thin where the
 * swing began. Radii in canvas pixels, around the hand.
 */
function drawSweep(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  outer: number,
  thick: number,
  from: number,
  to: number,
  colors: readonly string[],
): void {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 0.14));
  colors.forEach((color, k) => {
    const share = 1 - k / colors.length;
    const points: Point[] = [];
    for (let i = 0; i <= n; i++) {
      points.push(translate2d(rotate2d([outer, 0], from + ((to - from) * i) / n), hx, hy));
    }
    for (let i = n; i >= 0; i--) {
      const r = outer - thick * share * Math.pow(i / n, 0.8);
      points.push(translate2d(rotate2d([r, 0], from + ((to - from) * i) / n), hx, hy));
    }
    fillPolygon(ctx, points, color);
  });
}

/** How a weapon is held: the hand, in cells, and the angle of a blow or a parry if one is on. */
export interface Hold {
  x: number;
  y: number;
  angle: number | null;
}

/** The weapon in the hero's hand. While a melee swing is on, it sweeps through an arc. */
export function drawHeroWeapon(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  hold: Hold,
): void {
  // Between waves the hero cheers with empty hands, so the weapon is only drawn in a fight.
  if (battle.phase !== "fighting") return;
  const w = battle.weapon;
  const c = palette(w.element);
  let hx = Math.round(hold.x * S);
  let hy = Math.round(hold.y * S);
  const swinging = battle.swingLeft > 0 && hold.angle === null;
  // 0 at the start of a swing, 1 at the end
  const t = swinging ? 1 - battle.swingLeft / battle.swingLen : 0;
  const fin = battle.swingFinisher;
  let angle = 0;

  ctx.save();
  ctx.scale(1 / S, 1 / S);
  switch (w.style) {
    case "sword": {
      // Hit 1 slashes down, hit 2 slashes back up, the finisher is a wide overhead arc.
      const [from, to] = fin ? [-2.6, 1.2] : battle.swingIndex === 1 ? [0.9, -2.0] : [-2.1, 0.8];
      angle = swinging ? from + easeOut(t) * (to - from) : -1.05;
      if (swinging) {
        const start = Math.abs(angle - from) > 2.2 ? angle - Math.sign(to - from) * 2.2 : from;
        const colors = [c.main, c.hi, "#ffffff"];
        drawSweep(ctx, hx, hy, fin ? 68 : 60, fin ? 30 : 22, start, angle, colors);
      }
      break;
    }
    case "hammer": {
      angle = swinging ? -2.2 + easeOut(t) * 3.3 : -1.15;
      if (swinging && t < 0.6) {
        drawSweep(ctx, hx, hy, 60, 24, -2.2, angle, [c.main, c.hi]);
      } else if (swinging) {
        // The slam: a shock line on the ground in front of the hero, wider for the finisher.
        const k = (t - 0.6) / 0.4;
        const size = (fin ? 10 : 5) * S * k;
        const gx = hx + Math.round((8 + k * 6) * S);
        const y = battle.groundY * S - 3;
        fillPolygon(
          ctx,
          [
            [gx - size, y + 2],
            [gx, y - 6 * k],
            [gx + size, y + 2],
          ],
          c.main,
        );
        fillPolygon(
          ctx,
          [
            [gx - size * 0.6, y + 2],
            [gx, y - 3 * k],
            [gx + size * 0.6, y + 2],
          ],
          c.hi,
        );
      }
      break;
    }
    case "bow":
      // Held out level. It kicks up a little right after a shot.
      angle = battle.swingLeft > 0 ? -0.35 * (1 - t) : 0;
      break;
    case "orb":
      angle = -1.45;
      hy += Math.round(Math.sin(tick * 0.15) * 2);
      break;
    case "spear": {
      // A thrust straight ahead: the lance slides forward along its own direction and back
      // (a translation along a rotated axis).
      angle = swinging ? -0.08 : -0.55;
      const reach = swinging ? Math.sin(Math.min(1, t * 1.6) * Math.PI) * (fin ? 36 : 28) : 0;
      hx += Math.round(Math.cos(angle) * reach);
      hy += Math.round(Math.sin(angle) * reach);
      if (swinging && t < 0.6) {
        // Frost trails off the thrust.
        for (const side of [-1, 1]) {
          const shape: Point[] = [
            [58, side * 3],
            [34, side * 8],
            [-30 - reach, side * 5],
            [30, side * 4],
          ];
          const turned = shape.map((p) => translate2d(rotate2d(p, angle), hx, hy));
          fillPolygon(ctx, turned, side < 0 ? c.hi : c.main);
        }
      }
      break;
    }
  }
  if (hold.angle !== null) angle = hold.angle;
  ctx.drawImage(weaponSprite(w.style, angle), hx - REACH - 1, hy - REACH - 1);
  if (w.style === "bow" && battle.swingLeft > 0 && t < 0.35) {
    // The muzzle flash: a small star of the element's color.
    const [fx, fy] = translate2d(rotate2d([38, -3], angle), hx, hy);
    fillPolygon(ctx, regularPolygon(fx, fy, 9, 4), c.main);
    fillPolygon(ctx, regularPolygon(fx, fy, 5, 4), "#ffffff");
  } else if (w.style === "orb") {
    // A spark that circles the orb.
    const [ox, oy] = translate2d(rotate2d([54, 0], angle), hx, hy);
    const [sx, sy] = translate2d(rotate2d([15, 0], tick * 0.12), ox, oy);
    ctx.fillStyle = (tick >> 2) & 1 ? "#ffffff" : c.hi;
    ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2);
    ctx.fillRect(Math.round(ox) - 1, Math.round(oy) - 1, 2, 2);
  }
  ctx.restore();
}

/**
 * Pips over the hero's head: how many hits of the combo have landed. The last pip lights up for
 * the finisher.
 */
export function drawComboPips(ctx: CanvasRenderingContext2D, battle: Battle): void {
  const done = battle.comboShown;
  if (done === 0 || battle.phase !== "fighting") return;
  const n = battle.weapon.combo.length;
  const c = palette(battle.weapon.element);
  const x0 = Math.round(battle.hero.x + 7 - (n * 3 - 1) / 2);
  const y = Math.round(battle.groundY - 22 - battle.hero.lift - 4);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i < done ? c.hi : "rgba(255, 255, 255, 0.25)";
    ctx.fillRect(x0 + i * 3, y, 2, 1);
  }
}

/** Arrows, orbs, flame crescents, and quakes in flight. */
export function drawHeroShots(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const s of battle.shots) {
    const c = palette(s.element);
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    if (s.style === "crescent") {
      // A crescent: points on two circles around the flight direction (polar coordinates).
      const dir = Math.atan2(s.vy, s.vx);
      for (let a = -1.2; a <= 1.2; a += 0.15) {
        for (const [r, col] of [
          [5, c.hi],
          [4, c.main],
        ] as const) {
          const p = translate2d(rotate2d([r - 3, 0], dir + a), s.x, s.y);
          plot(ctx, [[Math.round(p[0]), Math.round(p[1])]], col);
        }
      }
      plot(ctx, [[x, y]], "#ffffff");
    } else if (s.style === "quake") {
      // A rock wave: a small triangle that pulses as it runs along the ground.
      const h = 3 + ((s.age >> 2) & 1);
      const g = battle.groundY;
      fillPolygon(
        ctx,
        [
          [x - 3, g - 1],
          [x, g - 1 - h],
          [x + 3, g - 1],
        ],
        c.main,
      );
      plot(ctx, [[x, g - 1 - h]], c.hi);
    } else if (s.style === "spike") {
      // A pyramid's spike: a small triangle turned to face where it flies (a 2D rotation).
      const dir = Math.atan2(s.vy, s.vx);
      const tri = (
        [
          [3.5, 0],
          [-2.5, -2],
          [-2.5, 2],
        ] as [number, number][]
      ).map((p) => translate2d(rotate2d(p, dir), s.x, s.y));
      fillPolygon(ctx, tri, c.main);
      plot(ctx, [[Math.round(tri[0]![0]), Math.round(tri[0]![1])]], "#ffffff");
    } else if (s.style === "deflect") {
      // A parried shot flying home: a gold ring around a white core, and a straight trail.
      plotCircle(ctx, x, y, 3, "#ffd86a");
      plotCircle(ctx, x, y, 2, c.hi);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 1, y - 1, 2, 2);
      for (let k = 1; k <= 4; k++) {
        ctx.globalAlpha = 1 - k / 5;
        ctx.fillStyle = k & 1 ? "#ffd86a" : c.hi;
        ctx.fillRect(Math.round(s.x - s.vx * k * 2), Math.round(s.y - s.vy * k * 2), 1, 1);
      }
      ctx.globalAlpha = 1;
    } else if (s.style === "arrow") {
      // Tide Pistol: a water shot. A round ball (midpoint circle) and a wave trail behind it:
      // points along a sine curve in the shot's own frame, rotated and moved to where it flies.
      const dir = Math.atan2(s.vy, s.vx);
      const at = (lx: number, ly: number): [number, number] =>
        translate2d(rotate2d([lx, ly], dir), s.x, s.y) as [number, number];
      plotCircle(ctx, x, y, 1.5, c.main);
      const back = at(-3, 0);
      plotLine(ctx, back[0], back[1], s.x, s.y, c.hi);
      plot(ctx, [[x, y]], "#ffffff");
      for (let k = 0; k < 10; k++) {
        const lx = -7 - k;
        const ly = Math.sin(k * 0.9 - s.age * 0.6) * 1.6;
        const p = at(lx, ly);
        ctx.globalAlpha = 1 - k / 11;
        plot(
          ctx,
          [[Math.round(p[0]), Math.round(p[1])]],
          k % 3 === 0 ? "#ffffff" : k % 2 ? c.main : c.hi,
        );
      }
      ctx.globalAlpha = 1;
    } else {
      plotCircle(ctx, x, y, 2, c.main);
      ctx.fillStyle = (tick >> 1) & 1 ? "#ffffff" : c.hi;
      ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = c.hi;
      ctx.fillRect(Math.round(s.x - s.vx * 3), Math.round(s.y - s.vy * 3), 1, 1);
      ctx.fillRect(Math.round(s.x - s.vx * 6), Math.round(s.y - s.vy * 6), 1, 1);
      ctx.globalAlpha = 1;
    }
  }
}
