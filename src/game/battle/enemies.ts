import type { AttackKind } from "./attacks";
import type { Aura } from "./reactions";
import type { TraitId } from "./traits";
import type { WeaponElement } from "./weapons";

/** The bosses. Each one is met once, at the end of its level, and never comes back as a foe. */
export type BossKind =
  "herald" | "wisp" | "brute" | "phantom" | "slime" | "drake" | "witch" | "dragon";

/**
 * The ordinary enemies: the people, the belongings, and the broken-off pieces of the bosses. They
 * come before their master and stay on the road after it is gone. The Tide Slimes are the people
 * the Tide King gave his crown for, so they share his kind.
 */
export type ServantKind = "blot" | "chime" | "gatehand" | "hearth" | "veil" | "doll" | "crow";

/**
 * The kinds of enemy. Each moves its own way and has its own mix of attacks, so no two waves feel
 * the same. A level lists which kinds appear, wave by wave (see levels.ts).
 */
export type EnemyKind = BossKind | ServantKind;

export type MovePattern =
  /** Floats in place and lunges as it fires. */
  | "hover"
  /** Flies in a wide loop, so shots come from many heights. */
  | "fly"
  /** Walks toward the shrine on the ground and stomps. */
  | "march"
  /** Vanishes and reappears somewhere else. */
  | "blink"
  /** Hops toward the shrine in small arcs. */
  | "hop"
  /** Floats in place, rising and sinking slowly. */
  | "drift"
  /** Soars high in a wide figure eight. */
  | "soar";

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  /** Hitbox size in cells. */
  w: number;
  h: number;
  move: MovePattern;
  /** Multiplies the health a wave would have. */
  hpScale: number;
  /** Multiplies the time between attacks (below 1 is faster). */
  intervalScale: number;
  /** The shapes this enemy likes to throw. The level decides which of them are unlocked. */
  attacks: readonly AttackKind[];
  /** One short line shown when it first appears. */
  tagline: string;
  /** An element it is made of: it always carries this aura, and it comes back after a reaction. */
  innate?: Aura;
  /**
   * Its burst: a named barrage it charges up over time and announces before it lets go, the
   * shapes thrown one after another. Names use letters and spaces only (the pixel font).
   */
  burst: { name: string; attacks: readonly AttackKind[] };
  /** As a boss, its ultimate: a cut-in banner, then a long barrage. */
  ultimate?: { name: string; attacks: readonly AttackKind[] };
  /** The rule it adds as a boss. See traits.ts. */
  trait?: TraitId;
  /** The attack only this boss has, out of its own story (see signatures.ts). */
  signature?: AttackKind;
  /** The element it fears. Shields, rings, and hit numbers show it in that element's color. */
  weakness?: WeaponElement;
  /** A servant's shield, as a share of its health. Its weakness cracks it fast. */
  ward?: number;
  /** The boss a servant belongs to. */
  serves?: BossKind;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  herald: {
    kind: "herald",
    name: "Herald",
    w: 16,
    h: 24,
    move: "hover",
    hpScale: 1,
    intervalScale: 1,
    attacks: ["bolt", "triangle", "square", "cube", "pyramid"],
    tagline: "Throws shapes from afar",
    trait: "retreat",
    signature: "erase",
    burst: { name: "Shadow Rain", attacks: ["pyramid", "bolt", "pyramid"] },
    ultimate: {
      name: "Eclipse",
      attacks: ["cube", "pyramid", "bolt", "pyramid", "square", "nova"],
    },
  },
  wisp: {
    kind: "wisp",
    name: "Wisp",
    w: 12,
    h: 14,
    move: "fly",
    hpScale: 0.6,
    intervalScale: 0.75,
    attacks: ["swoop", "star", "triangle", "bolt"],
    tagline: "Dives at the shrine from the sky",
    trait: "storm",
    signature: "thunder",
    weakness: "water",
    burst: { name: "Star Storm", attacks: ["swoop", "nova", "star"] },
    ultimate: { name: "Tempest", attacks: ["nova", "swoop", "star", "nova", "swoop", "star"] },
  },
  brute: {
    kind: "brute",
    name: "Brute",
    w: 22,
    h: 28,
    move: "march",
    hpScale: 1.3,
    intervalScale: 1.3,
    attacks: ["charge", "slam", "square", "wheel"],
    tagline: "Rushes the shrine head on",
    trait: "armor",
    signature: "quake",
    weakness: "geo",
    burst: { name: "Earthquake", attacks: ["slam", "charge", "slam"] },
    ultimate: { name: "Cataclysm", attacks: ["slam", "charge", "square", "slam", "quake"] },
  },
  phantom: {
    kind: "phantom",
    name: "Phantom",
    w: 14,
    h: 24,
    move: "blink",
    hpScale: 0.9,
    intervalScale: 0.9,
    attacks: ["slash", "star", "triangle", "cube"],
    tagline: "Blinks in and strikes from the shadows",
    trait: "phase",
    signature: "flash",
    weakness: "electro",
    burst: { name: "Shadow Step", attacks: ["slash", "nova", "slash"] },
    ultimate: { name: "Void Rift", attacks: ["beam", "nova", "star", "beam", "flash"] },
  },
  slime: {
    kind: "slime",
    name: "Tide Slime",
    w: 14,
    h: 11,
    move: "hop",
    hpScale: 0.55,
    intervalScale: 0.95,
    attacks: ["slam", "bolt", "triangle"],
    tagline: "Rises from the water as Hydro",
    innate: "water",
    trait: "split",
    signature: "tide",
    weakness: "ice",
    burst: { name: "Tidal Burst", attacks: ["slam", "bolt", "slam"] },
    ultimate: { name: "Tsunami", attacks: ["slam", "triangle", "slam", "bolt", "tide"] },
  },
  drake: {
    kind: "drake",
    name: "Ember Drake",
    w: 24,
    h: 15,
    move: "march",
    hpScale: 1.1,
    intervalScale: 1.05,
    attacks: ["charge", "wheel", "bolt", "triangle"],
    tagline: "A lizard of living flame",
    innate: "fire",
    trait: "feeds",
    signature: "scorch",
    weakness: "water",
    burst: { name: "Fire Breath", attacks: ["beam", "charge", "wheel"] },
    ultimate: {
      name: "Wildfire",
      attacks: ["charge", "beam", "wheel", "charge", "beam", "triangle"],
    },
  },
  witch: {
    kind: "witch",
    name: "Hex Witch",
    w: 14,
    h: 22,
    move: "drift",
    hpScale: 0.85,
    intervalScale: 0.9,
    attacks: ["rune", "pyramid", "bolt", "triangle"],
    tagline: "Curses whoever stands on the field",
    trait: "hex",
    signature: "thread",
    weakness: "fire",
    burst: { name: "Witch Fire", attacks: ["rune", "nova", "rune"] },
    ultimate: {
      name: "Midnight Hex",
      attacks: ["rune", "pyramid", "rune", "nova", "rune", "pyramid"],
    },
  },
  dragon: {
    kind: "dragon",
    name: "Ice Dragon",
    w: 30,
    h: 20,
    move: "soar",
    hpScale: 1.35,
    intervalScale: 1,
    attacks: ["swoop", "pyramid", "rune", "cube"],
    tagline: "Winter given wings",
    trait: "frost",
    signature: "snap",
    innate: "ice",
    weakness: "fire",
    burst: { name: "Frost Breath", attacks: ["beam", "swoop", "beam"] },
    ultimate: {
      name: "Absolute Zero",
      attacks: ["pyramid", "swoop", "rune", "pyramid", "nova", "rune"],
    },
  },

  blot: {
    kind: "blot",
    name: "Ink Blot",
    w: 14,
    h: 18,
    move: "hover",
    hpScale: 1,
    intervalScale: 1,
    attacks: ["bolt", "triangle", "square", "cube", "pyramid"],
    tagline: "Paint the Herald spilled and left behind",
    serves: "herald",
    burst: { name: "Spilled Ink", attacks: ["pyramid", "bolt", "pyramid"] },
  },
  chime: {
    kind: "chime",
    name: "Storm Chime",
    w: 12,
    h: 18,
    move: "drift",
    hpScale: 0.6,
    intervalScale: 0.8,
    attacks: ["star", "triangle", "bolt"],
    tagline: "A bell still ringing her song",
    weakness: "water",
    ward: 0.2,
    serves: "wisp",
    burst: { name: "Last Toll", attacks: ["nova", "star", "nova"] },
  },
  gatehand: {
    kind: "gatehand",
    name: "Gate Hand",
    w: 18,
    h: 18,
    move: "march",
    hpScale: 1.15,
    intervalScale: 1.25,
    attacks: ["slam", "charge", "square"],
    tagline: "The hand that held the gate shut",
    weakness: "geo",
    ward: 0.25,
    serves: "brute",
    burst: { name: "Iron Grip", attacks: ["slam", "charge", "slam"] },
  },
  hearth: {
    kind: "hearth",
    name: "Lost Hearth",
    w: 13,
    h: 19,
    move: "march",
    hpScale: 1,
    intervalScale: 1.05,
    attacks: ["bolt", "wheel", "triangle"],
    tagline: "A stove from the burned village",
    innate: "fire",
    weakness: "water",
    ward: 0.2,
    serves: "drake",
    burst: { name: "Open Grate", attacks: ["beam", "wheel", "triangle"] },
  },
  veil: {
    kind: "veil",
    name: "Waiting Veil",
    w: 13,
    h: 22,
    move: "blink",
    hpScale: 0.85,
    intervalScale: 0.9,
    attacks: ["star", "triangle", "slash"],
    tagline: "It looks down the road with her",
    weakness: "electro",
    ward: 0.2,
    serves: "phantom",
    burst: { name: "Long Wait", attacks: ["star", "nova", "slash"] },
  },
  doll: {
    kind: "doll",
    name: "Charm Doll",
    w: 12,
    h: 19,
    move: "hop",
    hpScale: 0.8,
    intervalScale: 0.9,
    attacks: ["rune", "triangle", "bolt"],
    tagline: "One charm for every child",
    weakness: "fire",
    ward: 0.2,
    serves: "witch",
    burst: { name: "Needle Work", attacks: ["triangle", "rune", "triangle"] },
  },
  crow: {
    kind: "crow",
    name: "Frost Crow",
    w: 18,
    h: 15,
    move: "fly",
    hpScale: 0.75,
    intervalScale: 0.85,
    attacks: ["swoop", "pyramid", "triangle"],
    tagline: "A sketch of winter never finished",
    weakness: "fire",
    ward: 0.25,
    serves: "dragon",
    burst: { name: "First Snow", attacks: ["pyramid", "swoop", "pyramid"] },
  },
};

/** The shapes an enemy may throw in a level: its favorites that the level has unlocked. */
export function attackPool(def: EnemyDef, unlocked: readonly AttackKind[]): readonly AttackKind[] {
  const pool = def.attacks.filter((k) => unlocked.includes(k));
  return pool.length > 0 ? pool : unlocked;
}
