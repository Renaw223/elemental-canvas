import { CONFIG } from "../../config";

/**
 * Elemental reactions. An element that hits the enemy stays on it as an aura for a few seconds;
 * the next different element reacts with it. The same reactions happen on the enemy (weapons,
 * skills, painted cells touching it) and on the field (painted cells meeting each other).
 *
 * - Vaporize (Pyro and Hydro): more damage. Hydro on a Pyro aura doubles it, Pyro on Hydro is 1.5x.
 * - Overloaded (Pyro and Electro): an explosion that staggers the enemy and delays its next attack.
 * - Electro-Charged (Hydro and Electro): the enemy keeps taking shock damage for a few seconds.
 * - Melt (Cryo and Pyro): more damage. Pyro on a Cryo aura doubles it, Cryo on Pyro is 1.5x.
 * - Freeze (Cryo and Hydro): the enemy is locked in ice: it cannot move or attack for a moment.
 * - Shatter (Cryo and Electro): the ice bursts: heavy damage, and it breaks rock armor at once.
 * - Crystallize (Geo on any aura): extra damage, a crystal shard rises as a wall, the shrine mends.
 */
export type Aura = "fire" | "water" | "electro" | "ice";

export type ReactionName =
  "Vaporize" | "Overloaded" | "Electro-Charged" | "Melt" | "Freeze" | "Shatter" | "Crystallize";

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
  Melt: { name: "Melt", elements: "Cryo + Pyro", effect: "up to double damage" },
  Freeze: { name: "Freeze", elements: "Cryo + Hydro", effect: "locks the enemy in ice" },
  Shatter: {
    name: "Shatter",
    elements: "Cryo + Electro",
    effect: "heavy damage, breaks armor",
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
    case "electro+water":
      return { reaction: "Electro-Charged", multiplier: m.electroCharged, aura: null };
    case "fire+ice":
      return {
        reaction: "Melt",
        multiplier: incoming === "fire" ? m.melt : m.meltReverse,
        aura: null,
      };
    case "ice+water":
      return { reaction: "Freeze", multiplier: m.freeze, aura: null };
    default: // electro+ice
      return { reaction: "Shatter", multiplier: m.shatter, aura: null };
  }
}
