import { CONFIG } from "../config";
import { THEME } from "../gfx/palette";

/**
 * Cell types. The number is what is stored in the grid.
 * Code names are plain (Fire, Water, Stone); the player sees Pyro, Hydro, and Geo.
 */
export const Element = {
  Empty: 0,
  Stone: 1,
  Fire: 2,
  Water: 3,
  Electro: 4,
  Steam: 5,
  /** Hydro carrying a Chain Shock. Behaves like water and turns back after a few steps. */
  Charged: 6,
} as const;

export type ElementId = (typeof Element)[keyof typeof Element];

export interface ElementDef {
  /** The name shown to the player. */
  readonly name: string;
  /** 0xRRGGBB, matches docs/effects.md. */
  readonly color: number;
  /** Steps before the cell disappears or changes. 0 means permanent. */
  readonly lifetime: number;
}

export const ELEMENTS: Record<ElementId, ElementDef> = {
  [Element.Empty]: { name: "Empty", color: 0x000000, lifetime: 0 },
  [Element.Stone]: { name: "Geo", color: THEME.geo.main, lifetime: 0 },
  [Element.Fire]: { name: "Pyro", color: THEME.pyro.main, lifetime: CONFIG.sim.lifetime.fire },
  [Element.Water]: { name: "Hydro", color: THEME.hydro.main, lifetime: CONFIG.sim.lifetime.water },
  [Element.Electro]: {
    name: "Electro",
    color: THEME.electro.main,
    lifetime: CONFIG.sim.lifetime.electro,
  },
  [Element.Steam]: { name: "Steam", color: THEME.steam, lifetime: CONFIG.sim.lifetime.steam },
  [Element.Charged]: {
    name: "Charged Hydro",
    color: THEME.charged,
    lifetime: CONFIG.sim.lifetime.charged,
  },
};

/** What the player can paint, in the order of the palette (keys 1 to 4). */
export const PAINTABLE = [Element.Fire, Element.Water, Element.Stone, Element.Electro] as const;
