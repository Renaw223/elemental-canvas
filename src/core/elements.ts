import { CONFIG } from "../config";
import { THEME } from "../gfx/palette";

/**
 * Cell types. The number is what is stored in the grid.
 * Code names are plain (Fire, Water, Stone); the player sees Pyro, Hydro, Geo, and so on.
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
  /** Cryo: a block that stops shots like stone, then melts into water. */
  Ice: 7,
} as const;

export type ElementId = (typeof Element)[keyof typeof Element];

/**
 * The five elements as the rest of the game names them: weapons, skills, solids, and auras.
 * Pyro, Hydro, Electro, and Cryo stay on an enemy as an aura; Geo never does, it crystallizes the
 * aura that is there (see game/battle/reactions.ts).
 */
export type ElementKey = "fire" | "water" | "electro" | "ice" | "geo";

export const ELEMENT_KEYS: readonly ElementKey[] = ["fire", "water", "electro", "ice", "geo"];

/** The grid cell each element paints. */
export const CELL_OF: Record<ElementKey, ElementId> = {
  fire: Element.Fire,
  water: Element.Water,
  electro: Element.Electro,
  ice: Element.Ice,
  geo: Element.Stone,
};

/** The name the player sees for each element. */
export const ELEMENT_NAME: Record<ElementKey, string> = {
  fire: "Pyro",
  water: "Hydro",
  electro: "Electro",
  ice: "Cryo",
  geo: "Geo",
};

export interface ElementDef {
  /** The name shown to the player. */
  readonly name: string;
  /** 0xRRGGBB, matches docs/effects.md. */
  readonly color: number;
  /** Steps before the cell disappears or changes. 0 means permanent. */
  readonly lifetime: number;
}

const life = CONFIG.sim.lifetime;

export const ELEMENTS: Record<ElementId, ElementDef> = {
  [Element.Empty]: { name: "Empty", color: 0x000000, lifetime: 0 },
  [Element.Stone]: { name: "Geo", color: THEME.geo.main, lifetime: 0 },
  [Element.Fire]: { name: "Pyro", color: THEME.pyro.main, lifetime: life.fire },
  [Element.Water]: { name: "Hydro", color: THEME.hydro.main, lifetime: life.water },
  [Element.Electro]: { name: "Electro", color: THEME.electro.main, lifetime: life.electro },
  [Element.Steam]: { name: "Steam", color: THEME.steam, lifetime: life.steam },
  [Element.Charged]: { name: "Charged Hydro", color: THEME.charged, lifetime: life.charged },
  [Element.Ice]: { name: "Cryo", color: THEME.cryo.main, lifetime: life.ice },
};

/** Cells that stop a shot the way a wall does. */
export function isSolidCell(id: number): boolean {
  return id === Element.Stone || id === Element.Ice;
}
