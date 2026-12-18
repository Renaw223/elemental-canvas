import type { BodyAttack, SignatureAttack } from "./attacks";

/**
 * Attacks an enemy makes with its own body, so not every attack is a thrown shape:
 *
 * - charge: a ground enemy rushes the shrine in a straight line (a velocity vector). A painted
 *   wall stops it cold and stuns it; the hero is run over unless they parry.
 * - swoop: a flyer dives at the shrine along a quadratic Bezier curve that dips low over the hero,
 *   then climbs back along the same curve. Melee heroes can hit it as it comes down.
 * - slash: a blink strike. The enemy vanishes and appears beside the hero (or beside the shrine
 *   when the hero is far from it), winds up, and cuts. Standing guard and parrying stops it.
 * - slam and rune are not moves of the body itself: a slam sends a shockwave along the ground (jump
 *   it, wall it, or parry it), and a rune glows under the hero and erupts in a pillar.
 *
 * Battle runs the moves; this file holds the state and the pure path math.
 */
export interface BodyAction {
  /** "flash" and "thunder" are moved by their hazard (see signatures.ts). */
  kind: BodyAttack | SignatureAttack;
  /** Steps since the move started (or since its current phase started). */
  t: number;
  /** "go" on the way in, "strike" for the blow of a slash, "back" on the way home. */
  phase: "go" | "strike" | "back";
  /** Where the enemy stood before the move, to return there. */
  homeX: number;
  homeY: number;
  /** The aim: the bottom of a dive, or where a blink strike appears. */
  tx: number;
  ty: number;
  /** The slash: true when it cuts at the shrine instead of the hero. */
  atShrine: boolean;
  /** Whether it already hurt the hero (a move hurts once). */
  hitHero: boolean;
}

export interface Point {
  x: number;
  y: number;
}

/** A point on the quadratic Bezier curve from p0 to p2 pulled toward p1, at t in [0, 1]. */
export function bezier(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/** The control point of a dive: low over the hero, so the curve sweeps the space they guard. */
export function swoopControl(from: Point, to: Point, heroX: number, groundY: number): Point {
  // The curve passes halfway between its ends and the control point, so a control point below
  // the ground makes the dive bottom out just above it.
  const x = Math.max(Math.min(heroX, from.x), to.x);
  return { x, y: groundY + (groundY - Math.max(from.y, to.y)) * 0.35 };
}

/** Ease in and out (smoothstep): a dive starts slow, rushes through its middle, and settles. */
export function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}
