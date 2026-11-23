import { CONFIG } from "../config";

/** Cell types. The number is what is stored in the grid. */
export const Element = {
  Empty: 0,
  Stone: 1,
  Fire: 2,
  Water: 3,
  Electro: 4,
  Steam: 5,
  /** Water carrying a Chain Shock. Behaves like water and turns back after a few steps. */
  Charged: 6,
} as const;

export type ElementId = (typeof Element)[keyof typeof Element];

export interface ElementDef {
  readonly name: string;
  /** 0xRRGGBB, matches docs/effects.md. */
  readonly color: number;
  /** Steps before the cell disappears or changes. 0 means permanent. */
  readonly lifetime: number;
}

export const ELEMENTS: Record<ElementId, ElementDef> = {
  [Element.Empty]: { name: "Empty", color: 0x000000, lifetime: 0 },
  [Element.Stone]: { name: "Stone", color: 0xffb74d, lifetime: 0 },
  [Element.Fire]: { name: "Fire", color: 0xff7043, lifetime: CONFIG.sim.lifetime.fire },
  [Element.Water]: { name: "Water", color: 0x4fc3f7, lifetime: 0 },
  [Element.Electro]: { name: "Electro", color: 0xb388ff, lifetime: CONFIG.sim.lifetime.electro },
  [Element.Steam]: { name: "Steam", color: 0xeceff1, lifetime: CONFIG.sim.lifetime.steam },
  [Element.Charged]: {
    name: "Charged water",
    color: 0xfff59d,
    lifetime: CONFIG.sim.lifetime.charged,
  },
};

/** What the player can paint, in the order of the palette. */
export const PAINTABLE = [Element.Fire, Element.Water, Element.Electro, Element.Stone] as const;
