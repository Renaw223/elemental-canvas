import { CONFIG } from "../config";
import { ELEMENTS, Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import type { Rng } from "../core/rng";
import type { Ink } from "./ink";
import { bresenham } from "./line";

/** Ink spent for one painted cell of the element. */
export function inkCost(id: ElementId): number {
  switch (id) {
    case Element.Fire:
      return CONFIG.ink.cost.fire;
    case Element.Water:
      return CONFIG.ink.cost.water;
    case Element.Electro:
      return CONFIG.ink.cost.electro;
    case Element.Stone:
      return CONFIG.ink.cost.stone;
    default:
      return 0;
  }
}

/** What a character changes about the brush. */
export interface BrushPerk {
  radius: number;
  inkScale: number;
  lifeScale: number;
}

const NO_PERK: BrushPerk = { radius: 0, inkScale: 1, lifeScale: 1 };

/**
 * Paints a round, slightly sprayed stroke along the line from (x0, y0) to (x1, y1).
 * Only empty cells are painted, so a stroke never erases or overwrites anything.
 * Stops when the ink runs out. Returns how many cells were painted.
 */
export function paintStroke(
  grid: Grid,
  rng: Rng,
  element: ElementId,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ink: Ink,
  perk: BrushPerk = NO_PERK,
): number {
  const r = CONFIG.brush.radius + perk.radius;
  const cost = inkCost(element) * perk.inkScale;
  // Aging cells (fire, electro) last longer with a perk. Permanent ones keep a life of 0.
  const baseLife = ELEMENTS[element].lifetime;
  const life = Math.min(255, Math.round(baseLife * perk.lifeScale));
  let placed = 0;
  let outOfInk = false;

  bresenham(x0, y0, x1, y1, (cx, cy) => {
    if (outOfInk) return;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!grid.inBounds(x, y) || grid.get(x, y) !== Element.Empty) continue;
        if (!rng.chance(CONFIG.brush.density)) continue;
        if (!ink.spend(cost)) {
          outOfInk = true;
          return;
        }
        grid.set(x, y, element, life);
        placed++;
      }
    }
  });
  return placed;
}
