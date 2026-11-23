import type { CharacterId } from "./characters";

/**
 * Each party member fights with a weapon that attacks by itself while an enemy is in range, so the
 * player never has to tap for a basic attack. Melee weapons need the hero to walk up to the enemy
 * (and jump for flying ones); ranged weapons shoot from a distance.
 */
export type WeaponStyle = "sword" | "bow" | "hammer" | "orb";

/** What a weapon hits with: an aura element, or Geo (which leaves no aura). */
export type WeaponElement = "fire" | "water" | "electro" | "geo";

export interface Weapon {
  id: CharacterId;
  name: string;
  style: WeaponStyle;
  melee: boolean;
  element: WeaponElement;
  /** Melee: how far past the hero's hand the weapon reaches, in cells. */
  reach: number;
  /** Seconds between attacks. */
  intervalSec: number;
  /** Damage of one hit, before reactions. */
  damage: number;
  /** Ranged: flight speed in cells per step. */
  speed: number;
}

export const WEAPONS: Record<CharacterId, Weapon> = {
  pyro: {
    id: "pyro",
    name: "Cinder Blade",
    style: "sword",
    melee: true,
    element: "fire",
    reach: 14,
    intervalSec: 0.5,
    damage: 7,
    speed: 0,
  },
  hydro: {
    id: "hydro",
    name: "Tide Bow",
    style: "bow",
    melee: false,
    element: "water",
    reach: 0,
    intervalSec: 0.7,
    damage: 5,
    speed: 2.4,
  },
  geo: {
    id: "geo",
    name: "Stone Maul",
    style: "hammer",
    melee: true,
    element: "geo",
    reach: 12,
    intervalSec: 1.1,
    damage: 16,
    speed: 0,
  },
  electro: {
    id: "electro",
    name: "Spark Orb",
    style: "orb",
    melee: false,
    element: "electro",
    reach: 0,
    intervalSec: 0.9,
    damage: 7,
    speed: 1.5,
  },
};
