/**
 * Boss traits: the one rule each boss adds to the fight, which the player has to play around.
 * A boss has its trait at full strength, a mini boss (the last level's boss come back as a
 * regular foe) has a lighter version, and ordinary foes have none. Battle applies the rules;
 * this file only holds the numbers and the one-line tips shown on the boss intro card.
 */
export type TraitId = "retreat" | "storm" | "armor" | "feeds" | "phase" | "split" | "hex" | "frost";

/** How strong a foe's trait is. */
export type Tier = "mob" | "mini" | "boss";

export interface TraitInfo {
  /** Short name of the rule, shown on the boss intro card. */
  name: string;
  /** What to do about it: 46 letters at most, letters, digits, spaces, - and ! (the pixel font). */
  tip: string;
}

export const TRAITS: Record<TraitId, TraitInfo> = {
  retreat: { name: "Keeps its distance", tip: "It backs away from blades - shoot it" },
  storm: { name: "Storm shield", tip: "Half damage while charged - react to strip it" },
  armor: { name: "Rock armor", tip: "Armor soaks hits - Geo cracks it fast" },
  feeds: { name: "Feeds on fire", tip: "Pyro heals it - douse it with Hydro" },
  phase: { name: "Phase step", tip: "It slips away after a few hits - hit hard" },
  split: { name: "Splits apart", tip: "It splits as it weakens - chain your hits" },
  hex: { name: "Hex", tip: "Hexes lock skills - switch members" },
  frost: { name: "Absolute zero", tip: "Its cold freezes and slows - Pyro melts it" },
};

/** The numbers behind each trait, for a boss and for a mini boss. */
export const TRAIT_POWER = {
  /** Damage taken while it carries its own Electro. */
  storm: { boss: 0.5, mini: 0.7 },
  armor: {
    /** Armor as a share of max health. */
    boss: 0.4,
    mini: 0.2,
    /** Share of a hit that still reaches health while armor holds. */
    through: 0.25,
    /** Geo hits wear armor this many times faster, Overloaded twice as fast. */
    geo: 3,
    overloaded: 2,
    /** Seconds the boss reels when its armor breaks, and before a boss grows it back. */
    stunSec: 2.5,
    regrowSec: 14,
  },
  /** Share of a Pyro hit that heals it instead (a mini boss just shrugs Pyro off). */
  feeds: { boss: 0.5, mini: 0 },
  /** Hits it takes before it slips away. */
  phase: { boss: 4, mini: 6 },
  split: {
    /** Health fractions where it splits. */
    boss: [0.66, 0.33],
    mini: [0.5],
    /** Slimes per split, and each one's health as a share of the parent's max health. */
    children: { boss: 2, mini: 1 },
    share: 0.16,
  },
  /** Seconds between hexes, and how long a hex locks a member. */
  hex: { bossEverySec: 13, miniEverySec: 20, bossSec: 6, miniSec: 3.5, warnSec: 1.2 },
  frost: {
    /** Seconds the hero is frozen by an icy shot, by the breath, and by Absolute Zero. */
    shotSec: 1.2,
    breathSec: 2.2,
    zeroSec: 2.5,
    /** Seconds Absolute Zero lasts, and how much it slows the hero, weapons, cooldowns, and ink. */
    chillSec: 9,
    pace: 0.5,
    /** Pyro hits melt it for extra damage. Ember on the field shrugs off two thirds of a freeze. */
    melt: 1.5,
    pyroResist: 1 / 3,
    /** It is winter itself: Cryo hits do half damage, and it cannot be frozen. */
    cryoResist: 0.5,
  },
} as const;
