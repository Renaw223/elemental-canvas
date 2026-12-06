import type { Rng } from "../../core/rng";

/**
 * The attacks enemies use: shapes they throw, and moves made with their own body. Each one is also
 * a small lesson in computer graphics, and the name of the technique is shown on screen when the
 * attack is announced.
 */
export type AttackKind =
  | "bolt"
  | "triangle"
  | "square"
  | "wheel"
  | "cube"
  | "pyramid"
  | "nova"
  | "star"
  | "beam"
  | BodyAttack;

/**
 * Attacks without a thrown shape: the enemy rushes, dives, or strikes with its own body, sends a
 * shockwave along the ground, or calls a rune out of it (see actions.ts).
 */
export type BodyAttack = "charge" | "swoop" | "slam" | "rune" | "slash";

export const BODY_ATTACKS: readonly BodyAttack[] = ["charge", "swoop", "slam", "rune", "slash"];

export function isBodyAttack(kind: AttackKind): kind is BodyAttack {
  return (BODY_ATTACKS as readonly string[]).includes(kind);
}

export interface AttackInfo {
  /** Shown above the enemy while it charges the attack. */
  name: string;
  /** The graphics idea behind the picture. */
  technique: string;
  /** Damage to the shrine for each hit. */
  damage: number;
}

export const ATTACKS: Record<AttackKind, AttackInfo> = {
  bolt: { name: "Shadow Orb", technique: "Light Shading", damage: 9 },
  triangle: { name: "Triangle Volley", technique: "Polygon Fill", damage: 6 },
  square: { name: "Square Crush", technique: "Translation", damage: 14 },
  wheel: { name: "Rolling Wheel", technique: "Midpoint Circle", damage: 16 },
  cube: { name: "Cube Cannon", technique: "3D Projection", damage: 14 },
  pyramid: { name: "Pyramid Rain", technique: "3D Rotation", damage: 8 },
  nova: { name: "Nova Fan", technique: "Polar Coordinates", damage: 5 },
  star: { name: "Bouncing Star", technique: "Reflection", damage: 12 },
  beam: { name: "Sweeping Beam", technique: "Line Rotation", damage: 4 },
  charge: { name: "Rushing Charge", technique: "Velocity Vector", damage: 24 },
  swoop: { name: "Diving Swoop", technique: "Bezier Curve", damage: 20 },
  slam: { name: "Ground Slam", technique: "Sine Wave", damage: 16 },
  rune: { name: "Rune Eruption", technique: "Polar Rose", damage: 15 },
  slash: { name: "Shadow Slash", technique: "Parametric Arc", damage: 18 },
};

/** Picks the next attack from the list, never the same one twice in a row if it can help it. */
export function chooseAttack(
  options: readonly AttackKind[],
  previous: AttackKind | null,
  rng: Rng,
): AttackKind {
  const pool = options.length > 1 ? options.filter((k) => k !== previous) : options;
  return pool[rng.int(pool.length)]!;
}
