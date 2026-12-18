/**
 * Boss traits: the one rule each boss adds to the fight, which the player has to play around.
 * Only a boss has one; servants carry at most a plain shield (see WARD). Battle applies the rules;
 * this file only holds the numbers and the one-line tips shown on the boss intro card.
 */
export type TraitId = "retreat" | "storm" | "armor" | "feeds" | "phase" | "split" | "hex" | "frost";

export interface TraitInfo {
  /** Short name of the rule, shown on the boss intro card. */
  name: string;
  /** What to do about it: 46 letters at most, letters, digits, spaces, - and ! (the pixel font). */
  tip: string;
}

export const TRAITS: Record<TraitId, TraitInfo> = {
  retreat: { name: "Keeps its distance", tip: "It backs away from blades - shoot it" },
  storm: { name: "Storm shield", tip: "Half damage while charged - Hydro grounds it" },
  armor: { name: "Rock armor", tip: "Armor soaks hits - Geo cracks it fast" },
  feeds: { name: "Feeds on fire", tip: "Pyro heals it - douse it with Hydro" },
  phase: { name: "Phase step", tip: "It slips away when hit - Electro pins it" },
  split: { name: "Splits apart", tip: "It splits as it weakens - Cryo bites deep" },
  hex: { name: "Hex", tip: "Hexes lock skills - Pyro burns her thread" },
  frost: { name: "Absolute zero", tip: "Its cold freezes and slows - Pyro melts it" },
};

/**
 * A servant's shield, in the color of the element that cracks it: that element wears it down this
 * many times faster, and this share of any hit still gets through.
 */
export const WARD = { weak: 3, through: 0.5, stunSec: 1.2 } as const;

/** The numbers behind each trait. */
export const TRAIT_POWER = {
  /** Damage taken while it carries its own Electro. */
  storm: {
    charged: 0.5,
    /** Stripped by Hydro, it stays off this many seconds longer. */
    groundedSec: 2.5,
  },
  armor: {
    /** Armor as a share of max health. */
    share: 0.4,
    /** Share of a hit that still reaches health while armor holds. */
    through: 0.25,
    /** Geo hits wear armor this many times faster, Overloaded twice as fast. */
    geo: 3,
    overloaded: 2,
    /** Seconds the boss reels when its armor breaks, and before a boss grows it back. */
    stunSec: 2.5,
    regrowSec: 14,
  },
  /** Share of a Pyro hit that heals it instead. */
  feeds: { heal: 0.5 },
  /** Hits it takes before it slips away (Electro hits do not count). */
  phase: { hits: 4 },
  split: {
    /** Health fractions where it splits. */
    at: [0.66, 0.33],
    /** Slimes per split, and each one's health as a share of the parent's max health. */
    children: 2,
    share: 0.16,
    /** Cryo hits do this much more. */
    cryo: 1.3,
  },
  /** Seconds between hexes, and how long a hex locks a member. */
  hex: {
    everySec: 13,
    sec: 6,
    warnSec: 1.2,
    /** Pyro hits do this much more: cloth and thread. */
    pyro: 1.3,
  },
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
