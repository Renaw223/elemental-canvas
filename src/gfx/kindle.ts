// How the flames that Flame Arc leaves on a foe catch. The skill sets a band of Pyro cells alight, five
// rows high and as wide as the foe. On a boss in the air nothing hides that band, and in its first
// steps it looks like a brick, or like letters on the screen. So only the picture catches step by step:
// a few cells in the middle first, then more of them outward. The cells themselves burn as before.

import type { Rect } from "../game/battle/types";
import { hash } from "./blast";

/** Steps until every cell shows. */
export const KINDLE_STEPS = 22;
/** Where the band lies under the top of the foe, in cells, and how far its flames climb and fall. */
const MIDDLE = 8;
const CLIMB = 20;
const FALL = 5;

export class Kindle {
  private x = 0;
  private y = 0;
  private half = 1;
  private age = KINDLE_STEPS;

  /** Flame Arc has just set fire to a foe that fills this box, in cells. */
  light(foe: Rect): void {
    this.x = foe.x + foe.w / 2;
    this.y = foe.y + MIDDLE;
    this.half = foe.w / 2 + 4;
    this.age = 0;
  }

  step(): void {
    if (this.age < KINDLE_STEPS) this.age++;
  }

  clear(): void {
    this.age = KINDLE_STEPS;
  }

  /** Whether a burning cell does not show yet. */
  hides(x: number, y: number): boolean {
    if (this.age >= KINDLE_STEPS) return false;
    const far = Math.abs(x + 0.5 - this.x) / this.half;
    if (far > 1 || y < this.y - CLIMB || y > this.y + FALL) return false;
    const t = this.age / KINDLE_STEPS;
    return hash(x, y) > t * t + 0.3 * (1 - far) * (1 - t);
  }
}
