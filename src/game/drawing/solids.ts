import { CONFIG } from "../../config";
import type { ElementKey } from "../../core/elements";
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
 *   reflected back, then bursts in a blast that hurts every enemy close by
 * - a star spins up, flies at the enemy, and bursts into five shards set out in polar
 *   coordinates, one every 72 degrees
 * - a long thin blade becomes a sword that grows to full size (scaling) and then flies along its
 *   length, piercing every enemy in its path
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
export type SolidKind =
  "cube" | "pyramid" | "sphere" | "slash" | "mirror" | "boomerang" | "star" | "sword";

/** What a solid hits with: an aura element, or Geo. */
export type SolidElement = ElementKey;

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
  /** The same in a few words, for the shape guide. */
  short: string;
}

export const SOLIDS: Record<SolidKind, SolidInfo> = {
  cube: {
    kind: "cube",
    drawn: "square",
    gesture: "Square",
    name: "Cube",
    technique: "3D Projection",
    ink: 36,
    short: "Falls and blocks shots: a wall, or a hammer. One at a time.",
    text: "Draw a square or a rectangle. It becomes a block of the same size that falls from where you drew it and sends a shock wave along the ground at the enemy. In front of the shrine it is a wall, over the enemy a hammer.",
  },
  pyramid: {
    kind: "pyramid",
    drawn: "triangle",
    gesture: "Triangle",
    name: "Pyramid",
    technique: "3D Rotation",
    ink: 46,
    short: "Fires spikes where its tip points.",
    text: "Draw a triangle. It looses three spikes the moment it forms, then keeps firing the way its tip points, so aim it by how you draw it.",
  },
  sphere: {
    kind: "sphere",
    drawn: "circle",
    gesture: "Circle",
    name: "Sphere",
    technique: "Reflection",
    ink: 30,
    short: "Bounces at the enemy, then explodes.",
    text: "Draw a circle. A ball of that size sets off at the enemy at once, hits it, and bounces back. After three hits, or when its time runs out, it explodes and hurts every enemy close by. Bigger balls hit and blast harder.",
  },
  slash: {
    kind: "slash",
    drawn: "line",
    gesture: "Line across the enemy",
    name: "Slash",
    technique: "Window Clipping",
    ink: 18,
    short: "Cuts the enemy. Through the middle is a critical hit.",
    text: "Draw a straight line through the enemy. Only the part of your line inside the enemy's window cuts, and a line through the middle is a critical hit.",
  },
  mirror: {
    kind: "mirror",
    drawn: "line",
    gesture: "Line anywhere else",
    name: "Mirror",
    technique: "Reflect Matrix",
    ink: 26,
    short: "Sends shots back. Breaks after 3. One at a time.",
    text: "Draw a straight line away from the enemy. A shot that touches it is reflected back at the enemy as your own, so tilt it to aim. It shatters after three shots. Terra's line stays a stone wall instead.",
  },
  boomerang: {
    kind: "boomerang",
    drawn: "chevron",
    gesture: "V",
    name: "Boomerang",
    technique: "Spin and Move",
    ink: 32,
    short: "Flies out and back, hits twice.",
    text: "Draw a V. It spins out the way its point faces, hits the enemy, and comes back for a second hit.",
  },
  star: {
    kind: "star",
    drawn: "star",
    gesture: "Star",
    name: "Star",
    technique: "Polar Coordinates",
    ink: 36,
    short: "Outline or crossing lines. Bursts into five shards.",
    text: "Draw a five-pointed star, as an outline or as five crossing lines. It spins up, flies at the enemy, and bursts into five shards that fly out in a ring and hit whatever they meet.",
  },
  sword: {
    kind: "sword",
    drawn: "sword",
    gesture: "Long blade",
    name: "Sword",
    technique: "Scaling",
    ink: 40,
    short: "A long thin blade. Flies through every enemy.",
    text: "Draw a long thin blade, pointed at one or both ends. It grows to full size where you drew it, then flies along its length at the enemy and pierces every enemy in its path. A longer blade hits harder.",
  },
};

/**
 * Ink and drawing: a stroke that becomes a solid gives its paint back, costs the solid's price
 * (solidInk), and then refills this much ink as a reward for a clean drawing. So a neat shape
 * costs little, a small one about nothing. A stroke that is not a shape keeps its paint and its
 * normal cost: it is still a wall, or water, or flames on the field, so painting to defend works
 * exactly as before.
 */
export const SHAPE_INK_REWARD = 15;

/**
 * A closed stroke that was meant as a shape but could not be read gives its paint back, minus a
 * small fee (a quarter of it, between these two bounds), so the player can try again at once.
 * Open strokes and walls painted over themselves never count as a miss (see gesture.ts missedShape).
 */
export const MISSED_SHAPE_MIN = 3;
export const MISSED_SHAPE_MAX = 10;

/** The ink a missed shape costs in the end, once its paint is taken back. */
export function missedShapeInk(spent: number): number {
  return Math.min(MISSED_SHAPE_MAX, Math.max(MISSED_SHAPE_MIN, Math.round(spent * 0.25)));
}

/** A line is a mirror unless it cuts through the enemy, which makes it a slash (see Battle.conjure). */
export const SHAPE_TO_SOLID: Record<ShapeKind, SolidKind> = {
  square: "cube",
  triangle: "pyramid",
  circle: "sphere",
  line: "mirror",
  chevron: "boomerang",
  star: "star",
  sword: "sword",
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
  cube: 720,
  pyramid: 300,
  sphere: 300,
  slash: 18,
  mirror: 300,
  boomerang: 100,
  star: 200,
  sword: 120,
};

/** Steps between the spikes of a pyramid, and how fast a spike flies in cells per step. */
export const PYRAMID_EVERY = 50;
export const SPIKE_SPEED = 1.9;
/** A pyramid whose tip points this close to the enemy (radians) turns to aim right at it. */
export const AIM_ASSIST = 0.28;
/** The most solids on the field at once, and the wait between two drawings. */
export const MAX_SOLIDS = 4;
/**
 * How many of one kind may stand at once: two, except the cube and the mirror, which guard the
 * tower and so get only one. A new one replaces the old.
 */
export function maxOfKind(kind: SolidKind): number {
  return kind === "cube" || kind === "mirror" ? 1 : 2;
}
/** A mirror cracks with every shot it turns back, and shatters after this many. */
export const MIRROR_HITS = 3;
/** The boomerang may reach this far, and lands each hit this many steps apart. */
export const BOOMERANG_REACH = { min: 46, max: 110, unaimed: 62 };
export const BOOMERANG_HIT_GAP = 30;
/** A slash through the enemy this close to its middle (in cells) is a critical hit. */
export const SLASH_CRIT_REACH = 3;
/** The longest a mirror can be, in cells: about as long as the tower is tall. */
export const MIRROR_MAX_LENGTH = 32;
export const CONJURE_COOLDOWN = 40;
/** Gravity on a falling cube, in cells per step squared. */
export const CUBE_GRAVITY = 0.09;
/** A sword grows to full size over this many steps, then flies this many cells per step. */
export const SWORD_GROW = 22;
export const SWORD_SPEED = 2.4;
/** A star spins up for this many steps, then flies at the enemy this fast; it bursts in 5 shards. */
export const STAR_SPIN_UP = 26;
export const STAR_SPEED = 1.7;
export const STAR_SHARDS = 5;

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
  /** A sword: the slots of the enemies it has pierced, so each is hit once. */
  struck?: number[];
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Half width and half height of the solid made from a drawing w by h cells. */
export function solidDims(kind: SolidKind, w: number, h: number): { hw: number; hh: number } {
  switch (kind) {
    case "cube":
      // At most 16 by 20 cells: smaller than the tower, so a cube is a shield, not a fortress.
      return { hw: clamp(Math.round(w / 2), 3, 8), hh: clamp(Math.round(h / 2), 3, 10) };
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
    case "star": {
      const r = clamp(Math.round((w + h) / 4), 4, 10);
      return { hw: r, hh: r };
    }
    case "sword":
      // A sword keeps the length of the blade (w) and is a few cells thick.
      return { hw: clamp(Math.round(w / 2), 8, 24), hh: clamp(Math.round(h / 2), 1, 3) };
    case "slash":
    case "mirror": {
      // A slash may be long; a mirror is held to its limit.
      const most = kind === "mirror" ? MIRROR_MAX_LENGTH / 2 : 35;
      const half = clamp(Math.round(Math.hypot(w, h) / 2), 3, most);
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
  if (kind === "sword") {
    // A blade is long and thin, so its length sets the price.
    return Math.round(SOLIDS[kind].ink * clamp(w / 30, 0.7, 1.5));
  }
  return Math.round(SOLIDS[kind].ink * clamp(Math.sqrt(w * h) / 15, 0.7, 1.5));
}

/** A cube's strength: what it can take, more for a bigger block, and more for Geo. */
export function cubeHp(element: SolidElement, hw: number, hh: number): number {
  const base = element === "geo" ? 54 : element === "ice" ? 44 : 30;
  return Math.round(base * clamp((hw * hh) / 49, 0.6, 3));
}

/** Drawn shapes hit this many times harder than the base numbers below (see CONFIG.battle.power). */
const SHAPE_POWER = CONFIG.battle.power.shapes;

/** Damage when a cube lands on the enemy: its weight, which is its area. */
export function dropDamage(hw: number, hh: number): number {
  return Math.round((6 + hw * hh * 0.2) * SHAPE_POWER);
}

/** Damage of one spike: a bigger pyramid fires harder spikes. */
export function spikeDamage(size: number): number {
  return Math.round((3.4 + size * 0.52) * SHAPE_POWER);
}

/** Damage when a sphere hits the enemy: a bigger ball hits harder. */
export function sphereDamage(radius: number): number {
  return Math.round((6 + radius * 1.4) * SHAPE_POWER);
}

/** How far a boomerang is from where it started after `clock` steps: out and back in a parabola. */
export function boomerangDistance(reach: number, clock: number): number {
  const u = Math.max(0, Math.min(1, clock / SOLID_LIFE.boomerang));
  return 4 * reach * u * (1 - u);
}

/** Damage of a slash: the length of the cut inside the enemy's window, and half again when critical. */
export function slashDamage(cutLength: number, crit: boolean): number {
  return Math.round((3.7 + cutLength * 0.42) * (crit ? 1.5 : 1) * SHAPE_POWER);
}

/** Damage of a shot the mirror sent back: the shot's own damage and a little more. */
export function mirrorDamage(shotDamage: number): number {
  return Math.round((5 + shotDamage) * SHAPE_POWER);
}

/** Damage of one pass of a boomerang: a bigger one hits harder. */
export function boomerangDamage(size: number): number {
  return Math.round((6 + size * 2) * SHAPE_POWER);
}

/** Damage of a sphere's blast, to every enemy within blastRadius. */
export function sphereBlastDamage(radius: number): number {
  return Math.round((8 + radius * 2) * SHAPE_POWER);
}

/** How far a sphere's blast reaches, in cells. */
export function blastRadius(radius: number): number {
  return Math.round(radius * 2 + 6);
}

/** Damage when a sword pierces an enemy: a longer blade (half length) hits harder. */
export function swordDamage(halfLength: number): number {
  return Math.round((12 + halfLength * 1.9) * SHAPE_POWER);
}

/** Damage when a star strikes, and of each of its five shards. */
export function starDamage(radius: number): number {
  return Math.round((14 + radius * 2.2) * SHAPE_POWER);
}
export function shardDamage(radius: number): number {
  return Math.round((3 + radius * 0.5) * SHAPE_POWER);
}

/**
 * Where the five points of a star lie: polar coordinates (r, angle) turned into x and y, one point
 * every 72 degrees (a fifth of a turn), starting at `turn`.
 */
export function starPointsAt(
  cx: number,
  cy: number,
  r: number,
  turn: number,
): { x: number; y: number; a: number }[] {
  return Array.from({ length: STAR_SHARDS }, (_, k) => {
    const a = turn + (k * Math.PI * 2) / STAR_SHARDS;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, a };
  });
}
