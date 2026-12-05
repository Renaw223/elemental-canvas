import { CONFIG } from "../../config";

/**
 * Elemental reactions. An element that hits the enemy stays on it as an aura for a few seconds;
 * the next different element reacts with it. The same four reactions happen on the enemy (weapons,
 * skills, painted cells touching it) and on the field (painted cells meeting each other).
 *
 * - Vaporize (Pyro and Hydro): more damage. Hydro on a Pyro aura doubles it, Pyro on Hydro is 1.5x.
 * - Overloaded (Pyro and Electro): an explosion that staggers the enemy and delays its next attack.
 * - Electro-Charged (Hydro and Electro): the enemy keeps taking shock damage for a few seconds.
 * - Crystallize (Geo on any aura): extra damage, a crystal shard rises as a wall, the shrine mends.
 */
export type Aura = "fire" | "water" | "electro";

export type ReactionName = "Vaporize" | "Overloaded" | "Electro-Charged" | "Crystallize";

export interface ReactionInfo {
  name: ReactionName;
  /** The two elements, as the player sees them. */
  elements: string;
  /** What it does, in a few words (shown in the pause screen guide). */
  effect: string;
}

export const REACTIONS: Record<ReactionName, ReactionInfo> = {
  Vaporize: { name: "Vaporize", elements: "Pyro + Hydro", effect: "up to double damage" },
  Overloaded: {
    name: "Overloaded",
    elements: "Pyro + Electro",
    effect: "explodes and staggers the enemy",
  },
  "Electro-Charged": {
    name: "Electro-Charged",
    elements: "Hydro + Electro",
    effect: "shocks the enemy over time",
  },
  Crystallize: {
    name: "Crystallize",
    elements: "Geo + any aura",
    effect: "raises a crystal wall, mends the shrine",
  },
};

export interface Resolved {
  /** The reaction, or null when the element simply sticks as the new aura. */
  reaction: ReactionName | null;
  /** Damage multiplier for this hit. */
  multiplier: number;
  /** The enemy's aura after the hit. */
  aura: Aura | null;
}

/** What happens when `incoming` hits an enemy carrying `current`. Pure, so it is easy to test. */
export function resolveReaction(current: Aura | null, incoming: Aura | "geo"): Resolved {
  const m = CONFIG.battle.reactionMultiplier;
  if (incoming === "geo") {
    // Geo leaves no aura of its own. On an aura it crystallizes and uses the aura up.
    return current
      ? { reaction: "Crystallize", multiplier: CONFIG.battle.crystallizeMultiplier, aura: null }
      : { reaction: null, multiplier: 1, aura: null };
  }
  if (!current || current === incoming) return { reaction: null, multiplier: 1, aura: incoming };
  const pair = [current, incoming].sort().join("+");
  switch (pair) {
    case "fire+water":
      return {
        reaction: "Vaporize",
        multiplier: incoming === "water" ? m.vaporize : m.vaporizeReverse,
        aura: null,
      };
    case "electro+fire":
      return { reaction: "Overloaded", multiplier: m.overloaded, aura: null };
    default:
      return { reaction: "Electro-Charged", multiplier: m.electroCharged, aura: null };
  }
}
