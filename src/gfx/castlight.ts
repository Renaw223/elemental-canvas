// The light of a blow on the world around it. As a skill lands or a reaction goes off, the sky, the
// trees and the ground near the place that was struck take on the color of the element for a third
// of a second. So the fire belongs to the scene it burns in, and is not only laid over it.
//
// The light is painted once for each element, in hard steps with an ordered dither like the rest of
// the scenery, and only drawn after that.

import type { CharacterId } from "../game/party/characters";
import { BAYER } from "./blast";
import { THEME } from "./palette";

/** Pixels of the two pictures to a cell: half as fine as the sprites, which keeps them small. */
const FINE = 2;
/** How strong the light is, and how many cells it reaches. */
const LIGHT = 0.5;
const REACH = 52;
const STEPS = 12;
/** Steps the light holds, and steps until it is gone. */
const HOLD = 5;
export const CAST_STEPS = 22;
/** Steps between two reactions that may light the world; a skill always does. */
const REST = 150;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Paints alpha by the distance from the middle, in steps with a dithered edge. */
function disc(
  w: number,
  h: number,
  rgb: readonly [number, number, number],
  alpha: (cells: number) => number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w * FINE;
  canvas.height = h * FINE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const image = ctx.createImageData(canvas.width, canvas.height);
  const { data } = image;
  for (let y = 0, i = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, i += 4) {
      const cells = Math.hypot(x + 0.5 - canvas.width / 2, y + 0.5 - canvas.height / 2) / FINE;
      const grain = (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = (Math.floor(alpha(cells) * STEPS + grain) / STEPS) * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const lights = new Map<CharacterId, HTMLCanvasElement>();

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
    if (!light) {
      const rgb = THEME[this.tone].hi;
      const parts = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255] as const;
      light = disc(REACH * 2, REACH * 2, parts, (d) => clamp01(1 - d / REACH) ** 1.4);
      lights.set(this.tone, light);
    }
    ctx.globalAlpha = LIGHT * k;
    ctx.drawImage(light, snap(this.x - REACH), snap(this.y - REACH), REACH * 2, REACH * 2);
    // On the ground it lies flat, and strongest under the blow.
    ctx.globalAlpha = 0.8 * k;
    ctx.drawImage(light, snap(this.x - REACH * 0.8), groundY - 5, REACH * 1.6, 13);
    ctx.globalAlpha = 1;
  }
}
