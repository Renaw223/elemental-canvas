// What shows where a hero's weapon does its work: Marin's shot going up into the sky, the dust under
// Terra's maul, the charge in Volt's staff and the frost at the point of Rime's lance. Plain polygons
// (scanline fill) turned with the weapon, gone after a few steps. Ember's blade has its fire.

import type { CharacterId } from "../game/party/characters";
import { THEME, cssColor } from "./palette";
import { fillPolygon, rotate2d, translate2d, type Point } from "./shapes";

/** From the hand to the point where each weapon does its work, in canvas pixels (see weaponfx.ts). */
const TIP: Record<CharacterId, number> = { pyro: 57, hydro: 33, geo: 46, electro: 54, cryo: 62 };

const WHITE = "#ffffff";

/** A star of `n` rays: every other corner lies close to its middle. */
function star(x: number, y: number, r: number, n: number, turn: number): Point[] {
  return Array.from({ length: n * 2 }, (_, k): Point => {
    const a = turn + (k * Math.PI) / n;
    const at = k % 2 === 0 ? r : r * 0.34;
    return [x + Math.cos(a) * at, y + Math.sin(a) * at];
  });
}

/**
 * Draws the mark of a blow in canvas pixels. `age` counts the steps since the blow, and is negative
 * while the hero is drawn back; the hand and the angle are those of the weapon.
 */
export function drawBlowMark(
  ctx: CanvasRenderingContext2D,
  who: CharacterId,
  age: number,
  [hx, hy]: Point,
  angle: number,
  ground: number,
): void {
  const at = (x: number, y: number): Point => translate2d(rotate2d([x, y], angle), hx, hy);
  const main = cssColor(THEME[who].main);
  const hi = cssColor(THEME[who].hi);
  const [x, y] = at(TIP[who], 0);
  if (who === "electro") {
    if (age >= 4) return;
    const r = age < 0 ? 30 + age * 4 : 26 - age * 5;
    fillPolygon(ctx, star(x, y, r, 4, 0), main);
    fillPolygon(ctx, star(x, y, r * 0.66, 4, 0), hi);
    fillPolygon(ctx, star(x, y, r * 0.4, 4, 0), WHITE);
  } else if (age < 0) {
    return;
  } else if (who === "hydro") {
    // The shot, long and thin, is out of sight after a few steps.
    const [from, to] = [TIP.hydro + Math.max(0, age - 1) * 95, TIP.hydro + 150 + age * 95];
    if (age < 5) {
      for (const [half, color] of [
        [6, main],
        [4, hi],
        [2, WHITE],
      ] as const) {
        fillPolygon(ctx, [at(from, 0), at(to - 26, -half), at(to, 0), at(to - 26, half)], color);
      }
    }
    if (age < 4) {
      fillPolygon(ctx, star(x, y, 17 - age * 3, 5, angle), hi);
      fillPolygon(ctx, star(x, y, 10 - age * 2, 5, angle), WHITE);
    }
  } else if (who === "geo" && age < 8) {
    // Dust thrown up to both sides of the maul.
    const wide = 22 + age * 5;
    const high = 20 - age * 2;
    for (const [share, color] of [
      [1, main],
      [0.6, hi],
    ] as const) {
      for (const side of [-1, 1]) {
        const out = x + side * wide * (0.6 + share * 0.6);
        const foot: Point[] = [
          [x + side * 6, ground],
          [x + side * wide * 0.5, ground - high * share * 0.5],
          [out, ground - high * share],
          [x + side * wide * 0.9, ground],
        ];
        fillPolygon(ctx, foot, color);
      }
    }
  } else if (who === "cryo" && age < 5) {
    fillPolygon(ctx, star(x, y, 22 - age * 3, 6, 0.3), hi);
    fillPolygon(ctx, star(x, y, 13 - age * 2, 6, 0.3), WHITE);
  }
}
