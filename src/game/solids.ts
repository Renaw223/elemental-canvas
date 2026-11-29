import type { ShapeKind } from "./gesture";
import type { Vec } from "./transform";

/**
 * Solids: what a drawn shape becomes. The player draws a flat shape on the field and it rises as a
 * solid with the element of the active party member. The solid keeps what the player drew: it
 * appears where the drawing was, as big as the drawing was, and a triangle points the way its tip
 * pointed.
 *
 * - a square (or any rectangle) becomes a cube of the same width and height. It falls from where
 *   it was drawn, so a cube drawn over the enemy drops on it, and one drawn in front of the shrine
 *   becomes a wall. It stops the shapes thrown at the shrine.
 * - a triangle becomes a pyramid that hangs where it was drawn and fires spikes the way its tip
 *   points, so it is aimed by drawing it
 * - a circle becomes a sphere of the same size that bounces at the enemy, hits it, and is
 *   reflected back
 *
 * - a straight line across the enemy is a slash: only the part of the stroke inside the enemy's
 *   window cuts (Cohen-Sutherland clipping), and a cut through the middle is a critical hit
 * - a straight line anywhere else is a mirror: a reflection matrix turns every shot that touches
 *   it back at the enemy
 * - a V is a boomerang: it spins (a rotation matrix) and travels out along the way it points
 *   and back again (a translation), hitting on both trips
 *
 * Bigger drawings make stronger solids and cost more ink. This file holds the data and the small
 * pure helpers. How solids move and collide is in battle.ts, and how they are drawn is in
 * gfx/solidfx.ts.
 */
export type SolidKind = "cube" | "pyramid" | "sphere" | "slash" | "mirror" | "boomerang";

/** What a solid hits with: an aura element, or Geo. */
export type SolidElement = "fire" | "water" | "electro" | "geo";

export interface SolidInfo {
  kind: SolidKind;
  /** The flat shape the player draws. */
  drawn: ShapeKind;
  /** How to say what to draw, for the guide. */
  gesture: string;
  name: string;
  /** The graphics idea behind it, shown when it appears. */
  technique: string;
  /** Ink it costs for a drawing of normal size (see solidInk). */
  ink: number;
  /** What it does, for the guide. */
  text: string;
}

export const SOLIDS: Record<SolidKind, SolidInfo> = {
  cube: {
    kind: "cube",
    drawn: "square",
    gesture: "Square",
    name: "Cube",
    technique: "3D Projection",
    ink: 55,
    text: "Draw a square or a rectangle. It becomes a block of the same size that falls from where you drew it and sends a shock wave along the ground at the enemy. In front of the shrine it is a wall, over the enemy a hammer.",
  },
  pyramid: {
    kind: "pyramid",
    drawn: "triangle",
    gesture: "Triangle",
    name: "Pyramid",
    technique: "3D Rotation",
    ink: 70,
    text: "Draw a triangle. It looses three spikes the moment it forms, then keeps firing the way its tip points, so aim it by how you draw it.",
  },
  sphere: {
    kind: "sphere",
    drawn: "circle",
    gesture: "Circle",
    name: "Sphere",
    technique: "Reflection",
    ink: 45,
    text: "Draw a circle. A ball of that size sets off at the enemy at once, hits it, and bounces back. Bigger balls hit harder.",
  },
  slash: {
    kind: "slash",
    drawn: "line",
    gesture: "Line across the enemy",
    name: "Slash",
    technique: "Window Clipping",
    ink: 28,
    text: "Draw a straight line through the enemy. Only the part of your line inside the enemy's window cuts, and a line through the middle is a critical hit.",
  },
  mirror: {
    kind: "mirror",
    drawn: "line",
    gesture: "Line anywhere else",
    name: "Mirror",
    technique: "Reflect Matrix",
    ink: 40,
    text: "Draw a straight line away from the enemy. Every shot that touches it is reflected back at the enemy as your own, so tilt it to aim. Terra's line stays a stone wall instead.",
  },
  boomerang: {
    kind: "boomerang",
    drawn: "chevron",
    gesture: "V",
    name: "Boomerang",
    technique: "Spin and Move",
    ink: 50,
    text: "Draw a V. It spins out the way its point faces, hits the enemy, and comes back for a second hit.",
  },
};

/** A line is a mirror unless it cuts through the enemy, which makes it a slash (see Battle.conjure). */
export const SHAPE_TO_SOLID: Record<ShapeKind, SolidKind> = {
  square: "cube",
  triangle: "pyramid",
  circle: "sphere",
  line: "mirror",
  chevron: "boomerang",
};

/**
 * What a recognized drawing turns into. A line is a slash when it cuts the enemy's window. When it
 * does not, it is a mirror, except for a stone brush (Terra): her straight line stays painted
 * pixels, a stone wall, so painting walls still works. Null means "keep the paint".
 */
export function drawnSolid(
  shape: ShapeKind,
  cutsEnemy: boolean,
  stoneBrush: boolean,
): SolidKind | null {
  if (shape !== "line") return SHAPE_TO_SOLID[shape];
  if (cutsEnemy) return "slash";
  return stoneBrush ? null : "mirror";
}

/** How long each solid lasts, in steps (60 a second). */
export const SOLID_LIFE: Record<SolidKind, number> = {
  cube: 1500,
  pyramid: 300,
  sphere: 300,
  slash: 18,
  mirror: 420,
  boomerang: 100,
};

/** Steps between the spikes of a pyramid, and how fast a spike flies in cells per step. */
export const PYRAMID_EVERY = 50;
export const SPIKE_SPEED = 1.9;
/** A pyramid whose tip points this close to the enemy (radians) turns to aim right at it. */
export const AIM_ASSIST = 0.28;
/** The most solids on the field at once, and the wait between two drawings. */
export const MAX_SOLIDS = 4;
/** The boomerang may reach this far, and lands each hit this many steps apart. */
export const BOOMERANG_REACH = { min: 46, max: 110, unaimed: 62 };
export const BOOMERANG_HIT_GAP = 30;
/** A slash through the enemy this close to its middle (in cells) is a critical hit. */
export const SLASH_CRIT_REACH = 3;
/** How much of the field a mirror can span at most, in cells. */
export const MIRROR_MAX_LENGTH = 70;
export const CONJURE_COOLDOWN = 40;
/** Gravity on a falling cube, in cells per step squared. */
export const CUBE_GRAVITY = 0.09;

export interface Solid {
  kind: SolidKind;
  element: SolidElement;
  /** The middle of the solid, in cells. */
  x: number;
  y: number;
  /** Half the width and half the height. A sphere has the same for both: its radius. */
  hw: number;
  hh: number;
  /** The longer half side, for places that only need one number. */
  size: number;
  /** Pyramid: the way its tip points, in radians (0 is right, y grows downward). */
  aim: number;
  /** What a cube can still take. */
  hp: number;
  /** Steps left. */
  life: number;
  /** Counts up every step; drives the spin and the rhythm of a pyramid. */
  clock: number;
  vx: number;
  vy: number;
  /** Cube: it has landed. Sphere: steps before it can hit the enemy again. */
  settled: boolean;
  hitCool: number;
  /** Hits landed so far (a cube lands one when it falls on the enemy). */
  hits: number;
  /** Where it started: a boomerang flies out from here and comes back to it. */
  ox: number;
  oy: number;
  /** A slash or a mirror: the line the player drew. A slash also keeps the part that cut. */
  line?: { a: Vec; b: Vec; cut?: { a: Vec; b: Vec }; crit?: boolean };
  /** A boomerang: how far from where it started it flies before it turns back. */
  reach?: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Half width and half height of the solid made from a drawing w by h cells. */
export function solidDims(kind: SolidKind, w: number, h: number): { hw: number; hh: number } {
  switch (kind) {
    case "cube":
      return { hw: clamp(Math.round(w / 2), 3, 14), hh: clamp(Math.round(h / 2), 3, 16) };
    case "pyramid": {
      const half = clamp(Math.round(Math.max(w, h) / 2), 5, 12);
      return { hw: half, hh: half };
    }
    case "sphere": {
      const r = clamp(Math.round((w + h) / 4), 3, 9);
      return { hw: r, hh: r };
    }
    case "boomerang": {
      const half = clamp(Math.round(Math.max(w, h) / 2), 3, 7);
      return { hw: half, hh: half };
    }
    case "slash":
    case "mirror": {
      const half = clamp(Math.round(Math.hypot(w, h) / 2), 3, MIRROR_MAX_LENGTH / 2);
      return { hw: half, hh: half };
    }
  }
}

/** Ink for a drawing: the base cost, more for a big drawing and less for a small one. */
export function solidInk(kind: SolidKind, w: number, h: number): number {
  if (kind === "slash" || kind === "mirror") {
    // A line has no area, so a longer line costs more.
    return Math.round(SOLIDS[kind].ink * clamp(Math.hypot(w, h) / 30, 0.7, 1.5));
  }
  if (kind === "boomerang") {
    return Math.round(SOLIDS[kind].ink * clamp(Math.hypot(w, h) / 14, 0.7, 1.5));
  }
  return Math.round(SOLIDS[kind].ink * clamp(Math.sqrt(w * h) / 15, 0.7, 1.5));
}

/** A cube's strength: what it can take, more for a bigger block, and more for Geo. */
export function cubeHp(element: SolidElement, hw: number, hh: number): number {
  const base = element === "geo" ? 54 : 30;
  return Math.round(base * clamp((hw * hh) / 49, 0.6, 3));
}

/** Damage when a cube lands on the enemy: its weight, which is its area. */
export function dropDamage(hw: number, hh: number): number {
  return Math.round(6 + hw * hh * 0.16);
}

/** Damage of one spike: a bigger pyramid fires harder spikes. */
export function spikeDamage(size: number): number {
  return Math.round(4 + size * 0.6);
}

/** Damage when a sphere hits the enemy: a bigger ball hits harder. */
export function sphereDamage(radius: number): number {
  return Math.round(6 + radius * 1.4);
}

/** How far a boomerang is from where it started after `clock` steps: out and back in a parabola. */
export function boomerangDistance(reach: number, clock: number): number {
  const u = Math.max(0, Math.min(1, clock / SOLID_LIFE.boomerang));
  return 4 * reach * u * (1 - u);
}

/** Damage of a slash: the length of the cut inside the enemy's window, and half again when critical. */
export function slashDamage(cutLength: number, crit: boolean): number {
  return Math.round((5 + cutLength * 0.6) * (crit ? 1.5 : 1));
}

/** Damage of a shot the mirror sent back: the shot's own damage, hit harder. */
export function mirrorDamage(shotDamage: number): number {
  return Math.round(6 + shotDamage * 1.5);
}

/** Damage of one pass of a boomerang: a bigger one hits harder. */
export function boomerangDamage(size: number): number {
  return Math.round(6 + size * 2);
}
