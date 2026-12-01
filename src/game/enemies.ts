import type { AttackKind } from "./attacks";
import type { Aura } from "./reactions";

/**
 * The kinds of enemy. Each moves its own way and throws its own mix of shapes, so no two waves
 * feel the same. A level lists which kinds appear, wave by wave (see levels.ts).
 */
export type EnemyKind = "herald" | "wisp" | "brute" | "phantom" | "slime";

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
  | "hop";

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
  ultimate: { name: string; attacks: readonly AttackKind[] };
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
    attacks: ["bolt", "triangle", "star"],
    tagline: "Fast and hard to pin down",
    burst: { name: "Star Storm", attacks: ["star", "nova", "star"] },
    ultimate: { name: "Tempest", attacks: ["nova", "star", "triangle", "star", "nova", "star"] },
  },
  brute: {
    kind: "brute",
    name: "Brute",
    w: 22,
    h: 28,
    move: "march",
    hpScale: 1.3,
    intervalScale: 1.3,
    attacks: ["square", "wheel", "cube", "pyramid", "bolt"],
    tagline: "Marches on the shrine",
    burst: { name: "Earthquake", attacks: ["wheel", "square", "wheel"] },
    ultimate: {
      name: "Cataclysm",
      attacks: ["square", "wheel", "cube", "square", "wheel", "cube"],
    },
  },
  phantom: {
    kind: "phantom",
    name: "Phantom",
    w: 14,
    h: 24,
    move: "blink",
    hpScale: 0.9,
    intervalScale: 0.9,
    attacks: ["star", "triangle", "cube", "pyramid", "bolt"],
    tagline: "Slips through space",
    burst: { name: "Twin Beam", attacks: ["beam", "nova", "beam"] },
    ultimate: { name: "Void Rift", attacks: ["beam", "star", "nova", "beam", "triangle", "nova"] },
  },
  slime: {
    kind: "slime",
    name: "Tide Slime",
    w: 14,
    h: 11,
    move: "hop",
    hpScale: 0.55,
    intervalScale: 0.95,
    attacks: ["bolt", "star", "triangle"],
    tagline: "Rises from the water as Hydro",
    innate: "water",
    burst: { name: "Tidal Burst", attacks: ["triangle", "star", "triangle"] },
    ultimate: {
      name: "Tsunami",
      attacks: ["star", "triangle", "star", "wheel", "triangle", "star"],
    },
  },
};

/** The shapes an enemy may throw in a level: its favorites that the level has unlocked. */
export function attackPool(def: EnemyDef, unlocked: readonly AttackKind[]): readonly AttackKind[] {
  const pool = def.attacks.filter((k) => unlocked.includes(k));
  return pool.length > 0 ? pool : unlocked;
}
