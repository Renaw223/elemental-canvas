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
  | BodyAttack
  | SignatureAttack;

/**
 * Attacks without a thrown shape: the enemy rushes, dives, or strikes with its own body, sends a
 * shockwave along the ground, or calls a rune out of it (see actions.ts).
 */
export type BodyAttack = "charge" | "swoop" | "slam" | "rune" | "slash";

export const BODY_ATTACKS: readonly BodyAttack[] = ["charge", "swoop", "slam", "rune", "slash"];

/**
 * The attacks only one boss has, each out of its own story: the Herald paints things out, the
 * Wisp sings lightning down, the Brute breaks the ground of his gate, the Drake sets the fields
 * alight, the Phantom crosses the road in a blink, the Tide King brings the sea, the Witch ties a
 * thread, and the Dragon's winter falls all at once. See signatures.ts.
 */
export type SignatureAttack =
  "erase" | "thunder" | "quake" | "scorch" | "flash" | "tide" | "thread" | "snap";

export const SIGNATURES: readonly SignatureAttack[] = [
  "erase",
  "thunder",
  "quake",
  "scorch",
  "flash",
  "tide",
  "thread",
  "snap",
];

export function isSignature(kind: AttackKind): kind is SignatureAttack {
  return (SIGNATURES as readonly string[]).includes(kind);
}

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
  erase: { name: "Painted Out", technique: "Alpha Mask", damage: 14 },
  thunder: { name: "Thunder Song", technique: "Midpoint Displacement", damage: 14 },
  quake: { name: "Breaking Ground", technique: "Random Walk", damage: 18 },
  scorch: { name: "Burning Field", technique: "Flame Noise", damage: 3 },
  flash: { name: "Flash Step", technique: "Motion Trail", damage: 16 },
  tide: { name: "Rising Tide", technique: "Wave Sum", damage: 24 },
  thread: { name: "Binding Thread", technique: "Catenary Curve", damage: 14 },
  snap: { name: "Cold Snap", technique: "Koch Snowflake", damage: 14 },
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
