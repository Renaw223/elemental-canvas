// The light of a blow on the world around it. As a skill lands or a reaction goes off, the sky, the
// trees and the ground near the place that was struck take on the color of the element for a third
// of a second. So the fire belongs to the scene it burns in, and is not only laid over it.
//
// The light is painted once for each element, in hard steps with an ordered dither like the rest of
// the scenery, and only drawn after that.

import { CONFIG } from "../config";
import type { CharacterId } from "../game/party/characters";
import { THEME } from "./palette";
import { roundLight } from "./roundlight";

/** Pixels of the picture to a cell: as fine as the sprites. */
const FINE = CONFIG.grid.renderScale;
/** How strong the light is, and how many cells it reaches. */
const LIGHT = 0.34;
const REACH = 46;
const STEPS = 12;
/** Steps the light holds, and steps until it is gone. */
const HOLD = 5;
export const CAST_STEPS = 22;
/** Steps between two reactions that may light the world; a skill always does. */
const REST = 150;

const lights = new Map<CharacterId, HTMLCanvasElement | null>();

/** How strong the light is at an age: at once, held, then away. */
export function castAt(age: number): number {
  if (age < 0 || age >= CAST_STEPS) return 0;
  return age < HOLD ? 1 : 1 - (age - HOLD) / (CAST_STEPS - HOLD);
}

export class CastLight {
  private x = 0;
  private y = 0;
  private tone: CharacterId = "pyro";
  private age = CAST_STEPS;
  private rest = 0;

  /** 0 on a common day, 1 at the moment of a blow. */
  get now(): number {
    return castAt(this.age);
  }

  /** A reaction goes off: it takes over the moment of a skill, or has one of its own now and then. */
  react(x: number, y: number, tone: CharacterId): void {
    if (this.now > 0 || this.rest === 0) this.strike(x, y, tone);
  }

  /** A blow lands at a place, in cells. */
  strike(x: number, y: number, tone: CharacterId): void {
    this.x = x;
    this.y = y;
    this.tone = tone;
    this.age = 0;
    this.rest = REST;
  }

  clear(): void {
    this.age = CAST_STEPS;
    this.rest = 0;
  }

  step(): void {
    if (this.age < CAST_STEPS) this.age++;
    if (this.rest > 0) this.rest--;
  }

  /** Over the scenery and the shrine, under the fire and the fighters. */
  draw(ctx: CanvasRenderingContext2D, groundY: number): void {
    const k = this.now;
    if (k <= 0) return;
    const snap = (v: number): number => Math.round(v * FINE) / FINE;
    let light = lights.get(this.tone);
    if (light === undefined) {
      light = roundLight(REACH * FINE, THEME[this.tone].hi, STEPS, (far) => (1 - far) ** 1.4);
      lights.set(this.tone, light);
    }
    if (!light) return;
    ctx.globalAlpha = LIGHT * k;
    ctx.drawImage(light, snap(this.x - REACH), snap(this.y - REACH), REACH * 2, REACH * 2);
    // On the ground it lies flat, and strongest under the blow.
    ctx.globalAlpha = 0.8 * k;
    ctx.drawImage(light, snap(this.x - REACH * 0.8), groundY - 5, REACH * 1.6, 13);
    ctx.globalAlpha = 1;
  }
}
