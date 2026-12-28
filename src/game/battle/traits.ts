/**
 * Boss traits: the one rule each boss adds to the fight, which the player has to play around.
 * Only a boss has one; servants carry at most a plain shield (see WARD). Battle applies the rules;
 * this file only holds the numbers and two lines of text: an omen for the boss intro, which warns
 * without telling the answer, and a tip, which only a lost fight against that boss gives away.
 */
export type TraitId = "retreat" | "storm" | "armor" | "feeds" | "phase" | "split" | "hex" | "frost";

export interface TraitInfo {
  /** Short name of the rule, shown on the boss intro card. */
  name: string;
  /** The threat, coldly, with no hint of the answer. Same length and letters as the tip. */
  omen: string;
  /** What to do about it: 46 letters at most, letters, digits, spaces, - and ! (the pixel font). */
  tip: string;
}

export const TRAITS: Record<TraitId, TraitInfo> = {
  retreat: {
    name: "Keeps its distance",
    omen: "No blade has ever come near him",
    tip: "It backs away from blades - shoot it",
  },
  storm: {
    name: "Storm shield",
    omen: "The storm takes every blow meant for her",
    tip: "Half damage while charged - Hydro grounds it",
  },
  armor: {
    name: "Rock armor",
    omen: "A hundred years of stone on his back",
    tip: "Armor soaks hits - Geo cracks it fast",
  },
  feeds: {
    name: "Feeds on fire",
    omen: "It has eaten every fire it was ever given",
    tip: "Pyro heals it - douse it with Hydro",
  },
  phase: {
    name: "Phase step",
    omen: "Strike her and she is already gone",
    tip: "It slips away when hit - Electro pins it",
  },
  split: {
    name: "Splits apart",
    omen: "Cut the sea and it only grows",
    tip: "It splits as it weakens - Cryo bites deep",
  },
  hex: {
    name: "Hex",
    omen: "Her thread binds whoever dares to fight",
    tip: "Hexes lock skills - Pyro burns her thread",
  },
  frost: {
    name: "Absolute zero",
    omen: "Its cold stops the heart of the world",
    tip: "Its cold freezes and slows - Pyro melts it",
  },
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
    melt: 1.25,
    pyroResist: 1 / 3,
    /** It is winter itself: Cryo hits do half damage, and it cannot be frozen. */
    cryoResist: 0.5,
  },
} as const;
