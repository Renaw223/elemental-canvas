/**
 * Small motion that keeps the enemy alive on screen: it floats, leans into its attacks, and
 * shudders when hit. This is only how it is drawn, relative to its hitbox. Where the enemy really
 * is (flying, marching, blinking) is decided in battle.ts. Pure math, so it is easy to test.
 */

import type { EnemyKind } from "./enemies";

/** How an enemy looks while it arrives or falls: where, turned how much, and how solid. */
export interface Pose {
  dx: number;
  dy: number;
  /** Rotation in radians around the middle of the sprite. */
  rot: number;
  alpha: number;
}

/**
 * The entrance of a new enemy, `left` going from 1 (just started) to 0 (arrived). Each kind comes
 * in its own way: the herald glides in from the right, the wisp swoops down from above, the brute
 * walks in with heavy steps, and the phantom fades in out of the air.
 */
export function enterPose(kind: EnemyKind, left: number): Pose {
  const p = Math.max(0, Math.min(1, left));
  switch (kind) {
    case "herald":
      return { dx: Math.round(70 * p * p), dy: 0 - Math.round(18 * p), rot: 0, alpha: 1 };
    case "wisp":
    case "crow":
      return { dx: Math.round(80 * p), dy: 0 - Math.round(44 * p * p), rot: 0, alpha: 1 };
    case "brute":
    case "gatehand":
    case "hearth":
    case "drake":
      return { dx: Math.round(70 * p), dy: Math.floor(p * 14) % 2 ? -1 : 0, rot: 0, alpha: 1 };
    case "chime":
      // A bell let down on a rope that is not there.
      return { dx: 0, dy: -Math.round(70 * p * p), rot: 0, alpha: 1 };
    case "doll":
    case "witch":
      return { dx: Math.round(40 * p), dy: -Math.round(30 * p * p), rot: 0, alpha: 1 - p * 0.6 };
    case "dragon":
      // It dives in from high above the far side.
      return { dx: Math.round(110 * p), dy: -Math.round(60 * p * p), rot: 0, alpha: 1 };
    case "veil":
    case "phantom":
      return { dx: 0, dy: 0, rot: 0, alpha: 1 - p };
    case "blot":
    case "slime":
      // It rises out of a puddle: it starts sunk below the ground and wobbles up.
      return { dx: 0, dy: Math.round(14 * p * p), rot: 0, alpha: Math.min(1, 1.6 - p) };
  }
}

/**
 * The fall of a defeated enemy, `t` going from 0 (just hit) to 1 (gone). `gap` is how many cells
 * it floats above the ground. The herald shudders and drops, the wisp spirals down, the brute
 * sinks to its knees, and the phantom flickers and fades upward.
 */
export function defeatPose(kind: EnemyKind, t: number, gap: number): Pose {
  const p = Math.max(0, Math.min(1, t));
  const shake = Math.floor(p * 48) & 1 ? 1 : -1;
  const fade = p > 0.65 ? 1 - (p - 0.65) / 0.35 : 1;
  switch (kind) {
    case "chime":
    case "herald": {
      const drop = Math.min(1, Math.max(0, (p - 0.2) / 0.5));
      return {
        dx: p < 0.35 ? shake * 2 : 0,
        // It drops to the ground, or, when it already stands there, sinks a little.
        dy: Math.round(Math.max(gap, 5) * drop * drop),
        rot: 0,
        alpha: fade,
      };
    }
    case "crow":
    case "wisp":
    case "dragon":
      return {
        dx: Math.round(Math.sin(p * 14) * 3),
        dy: Math.round(gap * p * p),
        rot: p * (kind === "dragon" ? 3 : 9),
        alpha: fade,
      };
    case "gatehand":
    case "hearth":
    case "brute":
    case "drake":
      return {
        dx: p < 0.4 ? shake : 0,
        dy: Math.round(3 * Math.min(1, p * 3)),
        rot: 0,
        alpha: fade,
      };
    case "veil":
    case "doll":
    case "phantom":
    case "witch":
      return {
        dx: 0,
        dy: Math.round(-8 * p),
        rot: 0,
        alpha: (Math.floor(p * 40) & 1 ? 0.7 : 0.3) * (1 - p),
      };
    case "blot":
    case "slime":
      // It melts back into the ground as a puddle.
      return { dx: 0, dy: Math.round(Math.max(gap, 0) + 10 * p * p), rot: 0, alpha: fade };
  }
}

/** Where the enemy is drawn, relative to its hitbox, in cells. */
export interface Offset {
  dx: number;
  dy: number;
}

/**
 * A floating enemy bobs up and down and drifts a little from side to side; one that walks stomps
 * instead (`hover` false). Either pulls back while it charges an attack (and trembles), lunges
 * forward when it fires, and shudders when it is hit.
 */
export function enemyOffset(
  tick: number,
  warning: boolean,
  recoil: number,
  hurt: number,
  hover = true,
): Offset {
  let dx = hover ? Math.sin(tick * 0.025) * 2 : 0;
  const dy = hover ? -3 + Math.sin(tick * 0.06) * 1.6 : -(Math.sin(tick * 0.18) > 0.7 ? 1 : 0);
  if (warning) dx += 3 + (tick & 2 ? 0.6 : -0.6); // wind-up: pulls back and trembles
  // The lunge as it fires (positive), or thrown back by an Overloaded blast (negative).
  if (recoil !== 0) dx -= recoil * 0.55;
  if (hurt > 0) dx += hurt & 1 ? 1 : -1; // a shudder
  return { dx: Math.round(dx), dy: Math.round(dy) };
}
