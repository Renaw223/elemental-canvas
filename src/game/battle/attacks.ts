import type { Rng } from "../../core/rng";

/**
 * The shapes the enemy attacks with. Each one is also a small lesson in computer graphics, and the
 * name of the technique is shown on screen when the attack is announced.
 */
export type AttackKind =
  "bolt" | "triangle" | "square" | "wheel" | "cube" | "pyramid" | "nova" | "star" | "beam";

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
