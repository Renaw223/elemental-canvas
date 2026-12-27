// What each hero does with its whole body in its skill, as four keys, and where its body comes apart.
// Every key is put together in blowpose.ts from the parts of the resting picture.

import type { CharacterId } from "../game/party/characters";
import type { Box } from "./heroes";
import type { Point } from "./shapes";

/** The keys of a blow: drawn back, the blow, the body carried on by it, and back up. */
export type BlowStep = "wind" | "cut" | "through" | "rise";

/** One key of a blow. Angles in radians, clockwise on the screen; places in sprite pixels. */
export interface Key {
  hip: Point;
  /** How far the chest leans into the blow, and the head on top of that. */
  chest: number;
  head: number;
  /** Where the weapon arm and the other arm point: 0 at the foe, half a pi down. */
  arm: number;
  off: number;
  /** Where the weapon points, if not along the arm. */
  weapon?: number;
  /** Whether it is held behind the body. */
  behind?: boolean;
  /** How far the hem of the coat is left behind, and how high it flies. */
  coat: number;
  fly: number;
  /** How far the tail of hair is swept up behind the head. */
  hair?: number;
}

export const KEYS: Record<CharacterId, Record<BlowStep, Key>> = {
  // Ember draws the sword back over her head, cuts, and is carried on by it.
  pyro: {
    wind: {
      hip: [24, 61],
      chest: -0.32,
      head: 0.3,
      arm: -2.45,
      off: 0.25,
      coat: -4,
      fly: 0,
      hair: -0.2,
    },
    cut: {
      hip: [33, 60],
      chest: 0.36,
      head: -0.16,
      arm: -0.6,
      off: 2.7,
      coat: 15,
      fly: 7,
      hair: 0.95,
    },
    through: {
      hip: [36, 63],
      chest: 0.56,
      head: -0.24,
      arm: 0.62,
      off: 3.3,
      coat: 12,
      fly: 13,
      hair: 1.45,
    },
    rise: {
      hip: [31, 57],
      chest: 0.2,
      head: -0.08,
      arm: 0.3,
      off: 2.2,
      coat: 7,
      fly: 1,
      hair: 0.45,
    },
  },
  // Marin crouches over her pistol, fires up into the sky, and the shot throws her back.
  hydro: {
    wind: { hip: [30, 65], chest: 0.42, head: -0.12, arm: 0.7, off: 1.15, coat: 6, fly: 0 },
    cut: { hip: [27, 56], chest: -0.2, head: -0.12, arm: -1.12, off: 2.75, coat: 8, fly: 9 },
    through: { hip: [23, 59], chest: -0.36, head: 0.02, arm: -1.35, off: 2.9, coat: -7, fly: 12 },
    rise: { hip: [27, 57], chest: -0.12, head: 0.02, arm: -0.75, off: 2.2, coat: -2, fly: 2 },
  },
  // Terra lifts the maul far behind her head and brings it down on the ground.
  geo: {
    wind: {
      hip: [25, 57],
      chest: -0.36,
      head: 0.3,
      arm: -2,
      off: -1.75,
      weapon: -2.5,
      behind: true,
      coat: -3,
      fly: 0,
    },
    cut: {
      hip: [36, 63],
      chest: 0.6,
      head: -0.3,
      arm: 0.1,
      off: 0.5,
      weapon: 0.32,
      coat: 14,
      fly: 14,
    },
    through: {
      hip: [37, 66],
      chest: 0.74,
      head: -0.36,
      arm: 0.2,
      off: 0.6,
      weapon: 0.14,
      coat: 10,
      fly: 5,
    },
    rise: {
      hip: [32, 58],
      chest: 0.28,
      head: -0.12,
      arm: 0.6,
      off: 1.1,
      weapon: -0.25,
      coat: 5,
      fly: 0,
    },
  },
  // Volt lifts the staff to the sky and throws it down toward the foe.
  electro: {
    wind: {
      hip: [26, 55],
      chest: -0.2,
      head: -0.06,
      arm: -1.4,
      off: 2.3,
      weapon: -1.35,
      coat: -3,
      fly: 0,
    },
    cut: {
      hip: [34, 61],
      chest: 0.42,
      head: -0.2,
      arm: -0.22,
      off: 3,
      weapon: -0.3,
      coat: 15,
      fly: 9,
    },
    through: {
      hip: [35, 63],
      chest: 0.5,
      head: -0.22,
      arm: 0.16,
      off: 3.3,
      weapon: 0.12,
      coat: 11,
      fly: 14,
    },
    rise: {
      hip: [30, 57],
      chest: 0.16,
      head: -0.06,
      arm: 0.35,
      off: 2.1,
      weapon: -0.75,
      coat: 6,
      fly: 1,
    },
  },
  // Rime holds the lance back over her shoulder and drives it at the ground before the foe.
  cryo: {
    wind: {
      hip: [23, 59],
      chest: -0.3,
      head: 0.24,
      arm: -2.3,
      off: 0.4,
      weapon: 0.16,
      behind: true,
      coat: -5,
      fly: 0,
    },
    cut: {
      hip: [36, 62],
      chest: 0.46,
      head: -0.22,
      arm: 0.2,
      off: 2.9,
      weapon: 0.36,
      coat: 15,
      fly: 8,
    },
    through: {
      hip: [38, 65],
      chest: 0.62,
      head: -0.3,
      arm: 0.3,
      off: 3.2,
      weapon: 0.34,
      coat: 11,
      fly: 12,
    },
    rise: {
      hip: [31, 58],
      chest: 0.22,
      head: -0.1,
      arm: 0.65,
      off: 2.1,
      weapon: 0.05,
      coat: 6,
      fly: 1,
    },
  },
};

/** The tones of a leg: its own, the lit front and the shaded back. */
type Tones = readonly [plain: string, lit: string, shade: string];

/** Where the resting picture of a hero comes apart, in its own pixels. */
export interface Body {
  /** The joints the parts turn about. */
  readonly neck: Point;
  readonly shoulder: Point;
  readonly offShoulder: Point;
  /** The arms; the one with the weapon is on the right of the picture. */
  readonly arm: Box;
  readonly off: Box;
  readonly chest: Box;
  /** Rows of the chest from here on are only as wide as `waist`: beside it the arms hang. */
  readonly shoulders: number;
  readonly waist: number;
  readonly head: Box;
  /** Whether a pixel in the box of the head belongs to it: hair falls beside the neck, not over it. */
  hair(x: number, y: number): boolean;
  /** The last row of the coat, and the columns it lies between while the arms hang beside it. */
  readonly hem: number;
  readonly sides: readonly [number, number];
  /** Rows from here on are as wide as the coat. */
  readonly flare: number;
  readonly far: Tones;
  readonly near: Tones;
  /** Whether a light coat goes on into the chest, with no dark line between the two. */
  readonly sewn?: boolean;
  /** The buckle or band below the knee, and the sole. */
  readonly trim: string;
  readonly sole: string;
}

const rest = {
  neck: [28, 32],
  shoulder: [38, 37],
  offShoulder: [18, 37],
  arm: { x: 37, y: 36, w: 6, h: 21 },
  off: { x: 13, y: 36, w: 6, h: 21 },
  chest: { x: 19, y: 30, w: 21, h: 23 },
  shoulders: 37,
  waist: 36,
  head: { x: 0, y: 0, w: 56, h: 34 },
  hem: 75,
  sides: [19, 36],
  flare: 57,
} as const;

export const BODIES: Record<CharacterId, Body> = {
  pyro: {
    ...rest,
    // Without the tail of hair, which is a part of its own.
    hair: (x, y) => (x < 40 || y < 8) && (y < 29 || x > 17),
    far: ["#1a181a", "#252325", "#100e10"],
    near: ["#2c2a2b", "#3a3739", "#1a181a"],
    trim: "#dc9951",
    sole: "#010101",
  },
  hydro: {
    ...rest,
    arm: { x: 37, y: 37, w: 6, h: 21 },
    off: { x: 13, y: 37, w: 6, h: 21 },
    head: { x: 0, y: 0, w: 56, h: 37 },
    // With the ribbon of water that floats beside her.
    hair: (x, y) => y < 30 || x < 16,
    far: ["#0c193f", "#121d45", "#060e27"],
    near: ["#1b2550", "#2d3f73", "#121d45"],
    trim: "#c48a60",
    sole: "#030718",
  },
  geo: {
    ...rest,
    arm: { x: 37, y: 38, w: 7, h: 20 },
    off: { x: 12, y: 38, w: 7, h: 20 },
    chest: { x: 15, y: 28, w: 27, h: 25 },
    shoulders: 40,
    head: { x: 0, y: 0, w: 56, h: 31 },
    hair: (x, y) => y < 28 || x < 20 || x > 35,
    hem: 72,
    sewn: true,
    far: ["#5b361e", "#704321", "#42291a"],
    near: ["#81542f", "#8e5f34", "#5b361e"],
    trim: "#efb35d",
    sole: "#0d0807",
  },
  electro: {
    ...rest,
    shoulder: [39, 36],
    arm: { x: 38, y: 35, w: 6, h: 22 },
    off: { x: 13, y: 35, w: 6, h: 22 },
    chest: { x: 16, y: 25, w: 26, h: 27 },
    shoulders: 41,
    waist: 37,
    head: { x: 0, y: 0, w: 56, h: 28 },
    hair: (x, y) => y < 25 || (x > 20 && x < 35),
    hem: 79,
    sides: [19, 37],
    flare: 60,
    far: ["#181927", "#272839", "#080715"],
    near: ["#272839", "#2d2f44", "#181927"],
    trim: "#8356bd",
    sole: "#050410",
  },
  cryo: {
    ...rest,
    arm: { x: 38, y: 40, w: 7, h: 18 },
    off: { x: 12, y: 40, w: 7, h: 18 },
    head: { x: 0, y: 0, w: 56, h: 46 },
    // Her hair falls down to the elbows on both sides.
    hair: (x, y) => y < 31 || (y < 44 && (x < 18 || x > 38)),
    hem: 74,
    sewn: true,
    far: ["#728fb8", "#82aada", "#3f67a4"],
    near: ["#8ab8e9", "#abd0f6", "#728fb8"],
    trim: "#bddbf8",
    sole: "#061934",
  },
};
