import type { CharacterId } from "../party/characters";

/**
 * Each party member fights with a weapon that attacks by itself while an enemy is in range, so the
 * player never taps for a basic attack. Attacks come as a combo: two normal hits, then a finisher
 * with its own move (a flying crescent, three arrows, a quake that raises rock, three orbs).
 * The combo starts over when the hero stops attacking for a moment, is hit, or swaps.
 * Melee weapons need the hero to walk up to the enemy (and jump for high ones); ranged weapons
 * shoot from a distance.
 */
export type WeaponStyle = "sword" | "bow" | "hammer" | "orb";

/** What a weapon hits with: an aura element, or Geo (which leaves no aura). */
export type WeaponElement = "fire" | "water" | "electro" | "geo";

export interface ComboStep {
  /** Damage of this hit as a multiple of the weapon's damage. */
  power: number;
  /** Seconds before the next hit can start. */
  recoverSec: number;
}

export interface Weapon {
  id: CharacterId;
  name: string;
  style: WeaponStyle;
  melee: boolean;
  element: WeaponElement;
  /** Melee: how far past the hero's hand the weapon reaches, in cells. */
  reach: number;
  /** Damage of a plain hit, before the combo power and reactions. */
  damage: number;
  /** Ranged: flight speed in cells per step. */
  speed: number;
  /** The hits of one combo, in order. The last one is the finisher. */
  combo: readonly ComboStep[];
  /** Name of the finisher, shown when it lands. Letters and spaces only (pixel font). */
  finisher: string;
  /** Damage of each piece the finisher throws (crescent, extra arrows, quake, orbs). */
  finisherDamage: number;
}

export const WEAPONS: Record<CharacterId, Weapon> = {
  pyro: {
    id: "pyro",
    name: "Cinder Blade",
    style: "sword",
    melee: true,
    element: "fire",
    reach: 14,
    damage: 6,
    speed: 0,
    combo: [
      { power: 1, recoverSec: 0.36 },
      { power: 1, recoverSec: 0.36 },
      { power: 1.6, recoverSec: 0.75 },
    ],
    finisher: "Flame Crescent",
    finisherDamage: 5,
  },
  hydro: {
    id: "hydro",
    name: "Tide Bow",
    style: "bow",
    melee: false,
    element: "water",
    reach: 0,
    damage: 4.5,
    speed: 2.4,
    combo: [
      { power: 1, recoverSec: 0.6 },
      { power: 1, recoverSec: 0.6 },
      { power: 1, recoverSec: 1 },
    ],
    finisher: "Triple Shot",
    finisherDamage: 4,
  },
  geo: {
    id: "geo",
    name: "Stone Maul",
    style: "hammer",
    melee: true,
    element: "geo",
    reach: 12,
    damage: 13,
    speed: 0,
    combo: [
      { power: 1, recoverSec: 0.8 },
      { power: 1, recoverSec: 0.8 },
      { power: 1.5, recoverSec: 1.2 },
    ],
    finisher: "Quake Slam",
    finisherDamage: 8,
  },
  electro: {
    id: "electro",
    name: "Spark Orb",
    style: "orb",
    melee: false,
    element: "electro",
    reach: 0,
    damage: 6,
    speed: 1.5,
    combo: [
      { power: 1, recoverSec: 0.7 },
      { power: 1, recoverSec: 0.7 },
      { power: 1, recoverSec: 1.1 },
    ],
    finisher: "Orb Burst",
    finisherDamage: 5,
  },
};

/** Steps without attacking after which a combo starts over. */
export const COMBO_RESET_STEPS = 90;
