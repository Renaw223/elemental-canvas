// The hero of the Heroes screen: the same person as in the story scenes, at the same pixel size, with
// the weapon in the hand that hangs at their side. After a lost fight they bow their head and the
// weapon drags on the ground. The weapon is drawn on that pixel grid too: its
// shapes are made larger and then filled, so no pixel is stretched. It lies behind the hero, so the
// fingers close over the grip.

import type { CharacterId } from "../game/party/characters";
import type { Pixels } from "../gfx/enlarge";
import { OUTLINE } from "../gfx/heroes";
import { linePixels, polygonSpans, rotate2d, type Point } from "../gfx/shapes";
import { ARMS } from "./heroarms";
import { drawn, personOf, legsOf } from "./storystage";

/** The picture: the feet stand on its last row, around its middle column. */
export const FIGURE = { w: 180, h: 178 } as const;
/** The same after a loss, with room for the weapon beside the feet. */
export const FALLEN = { w: 236, h: 178 } as const;

export interface Stance {
  /** The column between the feet, in the picture of the person. */
  feet: number;
  /** The arm that hangs is cut off at the elbow: its middle, and the columns at the row of the elbow
   * and at the last row of the hand up to which its lower half goes. */
  elbow: Point;
  inner: readonly [from: number, to: number, last: number];
  /** Hair that hangs before the arm stays: the columns it reaches to, from the elbow down. */
  hair?: readonly [from: number, rows: number];
  /** The fist with the weapon at the end of the arm that is lifted instead. */
  fist: Point;
  /** The angle of the weapon: 0 points right, less than 0 up. `turned` is upside down. */
  angle: number;
  turned?: true;
  /** How much larger than in heroarms.ts the weapon is. */
  size: number;
  /** Where the fist closes around the weapon, along it, in the pixels of heroarms.ts. */
  grip: number;
  sleeve: Sleeve;
}

/** The colors of a lower arm, from the picture of the hero. `wide` is the share of the cuff. */
interface Sleeve {
  main: string;
  hi: string;
  low: string;
  cuff: string;
  trim: string;
  wide: number;
  skin: readonly [hi: string, main: string, low: string];
}

const DEGREE = Math.PI / 180;
const FAIR = ["#ffeedd", "#fbd3b4", "#d9967a"] as const;

export const STANCE: Record<CharacterId, Stance> = {
  pyro: {
    feet: 41,
    elbow: [24, 73],
    inner: [27, 24, 90],
    fist: [9, 61],
    angle: -112 * DEGREE,
    size: 1.5,
    grip: -4,
    sleeve: {
      main: "#2a2a2b",
      hi: "#4d464f",
      low: "#171518",
      cuff: "#201e22",
      trim: "#dba34b",
      wide: 0.36,
      skin: FAIR,
    },
  },
  hydro: {
    feet: 45,
    elbow: [25, 79],
    inner: [29, 23, 98],
    fist: [9, 73],
    angle: -152 * DEGREE,
    turned: true,
    size: 1.3,
    grip: 0,
    sleeve: {
      main: "#1d3a7a",
      hi: "#33539c",
      low: "#12224f",
      cuff: "#182f68",
      trim: "#e8b468",
      wide: 0.4,
      skin: FAIR,
    },
  },
  geo: {
    feet: 27,
    elbow: [10, 76],
    inner: [15, 10, 95],
    fist: [-5, 66],
    angle: -96 * DEGREE,
    size: 1.3,
    grip: 5,
    sleeve: {
      main: "#f7ecd8",
      hi: "#fffaf0",
      low: "#dcbd94",
      cuff: "#f3dcb4",
      trim: "#e6a23e",
      wide: 0.4,
      skin: FAIR,
    },
  },
  electro: {
    feet: 24,
    elbow: [6, 76],
    inner: [10, 9, 100],
    fist: [-8, 65],
    angle: -95 * DEGREE,
    size: 1.45,
    grip: 3,
    sleeve: {
      main: "#23233a",
      hi: "#4a4468",
      low: "#141320",
      cuff: "#1c1b2c",
      trim: "#a58fc4",
      wide: 0.16,
      skin: ["#5a5674", "#36364c", "#1f1e2e"],
    },
  },
  cryo: {
    feet: 33,
    elbow: [17, 83],
    inner: [23, 15, 108],
    hair: [11, 7],
    fist: [0, 72],
    angle: -95 * DEGREE,
    size: 1.5,
    grip: 15,
    sleeve: {
      main: "#a9d0f5",
      hi: "#cbe8ff",
      low: "#7aa6dc",
      cuff: "#f4f7ff",
      trim: "#d4dcf0",
      wide: 0.42,
      skin: FAIR,
    },
  },
};

/** How a hero stands after a loss: the weapon hangs from the hand. */
interface Fall {
  hand: Point;
  angle: number;
  /** The first column of each eye and its row, and how wide it is. */
  eyes: readonly [left: number, right: number, top: number, wide: number];
  /** A point of the face, for the color of the lids. */
  skin: Point;
  /** The row the head ends at: it sinks a little. */
  neck: number;
}

const FALL: Record<CharacterId, Fall> = {
  pyro: { hand: [22, 86], angle: 133 * DEGREE, eyes: [31, 46, 33, 7], skin: [42, 37], neck: 45 },
  hydro: { hand: [23, 94], angle: 104 * DEGREE, eyes: [34, 49, 34, 7], skin: [45, 41], neck: 49 },
  geo: { hand: [9, 91], angle: 116 * DEGREE, eyes: [15, 32, 30, 8], skin: [27, 37], neck: 45 },
  electro: { hand: [5, 96], angle: 140 * DEGREE, eyes: [15, 28, 31, 6], skin: [24, 37], neck: 45 },
  cryo: { hand: [11, 104], angle: 148 * DEGREE, eyes: [23, 38, 31, 7], skin: [34, 38], neck: 49 },
};

/** The corner of the picture of the person in the picture with the weapon. */
const cornerOf = (id: CharacterId, { w, h }: typeof FIGURE | typeof FALLEN = FIGURE): Point => [
  w / 2 - STANCE[id].feet,
  h - personOf(id).height,
];

/** A point of a weapon in the picture of the hero. */
export function weaponPoint(
  id: CharacterId,
  [along, across]: Point,
  fallen = false,
  stance = STANCE[id],
): Point {
  const { size, grip, turned } = stance;
  const { fist, angle } = fallen ? { ...FALL[id], fist: FALL[id].hand } : stance;
  const [left, top] = cornerOf(id, fallen ? FALLEN : FIGURE);
  const [x, y] = rotate2d([(along - grip) * size, across * size * (turned ? -1 : 1)], angle);
  return [left + fist[0] + x, top + fist[1] + y];
}

/** A color of a page in the order of the bytes of a picture. */
function packed(css: string): number {
  const rgb = parseInt(css.slice(1), 16);
  return (0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0;
}

/** The weapon of a hero in their picture, with a dark outline of one pixel. */
export function weaponPixels(id: CharacterId, fallen = false, stance = STANCE[id]): Uint32Array {
  const { w, h } = fallen ? FALLEN : FIGURE;
  const px = new Uint32Array(w * h);
  const put = (x: number, y: number, color: number): void => {
    if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = color;
  };
  for (const [css, ...shape] of ARMS[id]) {
    const color = packed(css);
    const points = shape.map((p) => weaponPoint(id, p, fallen, stance));
    if (points.length === 2) {
      const [a, b] = points as [Point, Point];
      for (const [x, y] of linePixels(a[0], a[1], b[0], b[1])) put(x, y, color);
    } else
      for (const [y, x0, x1] of polygonSpans(points))
        for (let x = x0; x <= x1; x++) put(x, y, color);
  }
  const ink = packed(OUTLINE);
  const out = px.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (px[k]) continue;
      if ((x > 0 && px[k - 1]) || (x < w - 1 && px[k + 1]) || px[k - w] || px[k + w]) out[k] = ink;
    }
  return out;
}

/** Whether a pixel of a person belongs to the lower half of the arm that hangs down. */
function hangs({ elbow, inner, hair }: Stance, x: number, y: number): boolean {
  const down = y - elbow[1];
  const [from, to, last] = inner;
  if (down < 0 || y > last) return false;
  if (hair && down < hair[1] && x < hair[0] - down * 0.6) return false;
  return x <= from + ((to - from) * down) / (last - elbow[1]);
}

/** The fingers around the grip: `o` is the outline, then light, plain and dark skin. */
const FIST = [
  ".ooooo.",
  "ohhssdo",
  "osssddo",
  "ohhssdo",
  "osssddo",
  "ohhssdo",
  "osssddo",
  ".ooooo.",
];

/** An open hand that is held out, the fingers toward the one it speaks to. */
const PALM = [
  "...........",
  "ooo....oo..",
  "ohhooooho..",
  "oohhhhhsso.",
  ".oohhsssddo",
  "..oossssddo",
  "...oosddoo.",
  ".....ooo...",
];

/** Draws the lower arm from the elbow to the fist, with a cuff at its end. */
function lowerArm(
  px: Uint32Array,
  id: CharacterId,
  down: number,
  { elbow, fist, sleeve }: Stance,
): void {
  const { w, h } = FIGURE;
  const [left, top] = cornerOf(id);
  const [ax, ay] = [left + elbow[0], top + elbow[1] + down];
  const [dx, dy] = [fist[0] - elbow[0], fist[1] - elbow[1]];
  const long = Math.hypot(dx, dy);
  const [ux, uy] = [dx / long, dy / long];
  const ink = packed(OUTLINE);
  const color = Object.fromEntries(
    (["main", "hi", "low", "cuff", "trim"] as const).map((k) => [k, packed(sleeve[k])]),
  ) as Record<"main" | "hi" | "low" | "cuff" | "trim", number>;
  const cuffAt = long * (1 - sleeve.wide) - 2;
  for (let y = Math.floor(ay - 26); y < Math.min(h, ay + 10); y++)
    for (let x = Math.floor(ax - 26); x < Math.min(w, ax + 10); x++) {
      const [ox, oy] = [x - ax, y - ay];
      const along = ox * ux + oy * uy;
      // More than 0 is the lower side, away from the sky.
      const across = ox * uy - oy * ux;
      const cuff = along > cuffAt;
      const half = cuff ? 6 : 5.4 - (along / long) * 0.9;
      const off = along < 0 ? Math.hypot(along, across) : Math.abs(across);
      if (along > long - 2 || off > half) continue;
      const k = y * w + x;
      const edge = off > half - 1 || along > long - 3 || (cuff && along < cuffAt + 1);
      // The sleeve goes on into the upper arm without a line between them.
      if (edge && along < 3 && across < half - 1 && px[k]) continue;
      const seam = cuff && (along < cuffAt + 2.2 || along > long - 4.2);
      const shade = across > half * 0.35 ? "low" : across < -half * 0.2 ? "hi" : "main";
      px[k] = edge ? ink : seam ? color.trim : cuff && shade !== "low" ? color.cuff : color[shade];
    }
}

/** The hero with their weapon. In the second picture the body has sunk a pixel, for a breath. */
export function heroFigure(id: CharacterId, breath: 0 | 1): HTMLCanvasElement {
  return drawn(heroPixels(id, breath, personOf(id), STANCE[id], true), 0, 0);
}

/** A hero with one arm lifted: with the weapon in the fist, or with the hand open. */
export function heroPixels(
  id: CharacterId,
  breath: 0 | 1,
  body: Pixels,
  stance: Stance,
  armed: boolean,
): Pixels {
  const { w, h } = FIGURE;
  const weapon = armed ? weaponPixels(id, false, stance) : new Uint32Array(w * h);
  const px = weapon.slice();
  const [left, top] = cornerOf(id);
  const legs = legsOf(body);
  const ink = packed(OUTLINE);
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= body.width || y >= body.height || hangs(stance, x, y)
      ? 0
      : body.px[y * body.width + x]!;
  for (let y = 0; y < body.height; y++)
    for (let x = 0; x < body.width; x++) {
      const from = breath && y < legs ? y - 1 : y;
      const color = at(x, from);
      if (!color) continue;
      // Where the arm was, the coat gets an outline of its own.
      const bare = hangs(stance, x - 1, from) || hangs(stance, x, from - 1);
      px[(top + y) * w + left + x] = bare ? ink : color;
    }
  lowerArm(px, id, breath, stance);

  // The weapon lies in the open hand, and the fingers close over it.
  const [fx, fy] = [left + stance.fist[0], top + stance.fist[1]];
  for (let y = fy - 9; y <= fy + 9; y++)
    for (let x = fx - 9; x <= fx + 9; x++) {
      const k = y * w + x;
      if (weapon[k] && Math.hypot(x - fx, y - fy) < 9) px[k] = weapon[k]!;
    }
  const [hi, skin, low] = stance.sleeve.skin.map(packed);
  const colors: Record<string, number> = { o: ink, h: hi!, s: skin!, d: low! };
  const side = armed ? 3 : 7;
  (armed ? FIST : PALM).forEach((row, y) =>
    [...row].forEach((dot, x) => {
      if (dot !== ".") px[(fy - 4 + y) * w + fx - side + x] = colors[dot]!;
    }),
  );
  return { width: w, height: h, px };
}

/** The hero after a loss: the head bowed, the eyes shut, the weapon hanging from the hand. */
export function fallenFigure(id: CharacterId, breath: 0 | 1): HTMLCanvasElement {
  const { w, h } = FALLEN;
  const { eyes, skin, neck } = FALL[id];
  const [left, top] = cornerOf(id, FALLEN);
  const body: Pixels = personOf(id);
  const px = weaponPixels(id, true);
  const legs = legsOf(body);
  const bow = 2;
  for (let y = 0; y < body.height; y++) {
    const from = y - (breath && y < legs ? 1 : 0) - (y < neck + bow ? bow : 0);
    if (from < 0) continue;
    for (let x = 0; x < body.width; x++) {
      const color = body.px[from * body.width + x];
      if (color) px[(top + y) * w + left + x] = color;
    }
  }
  // Skin over the eyes, and a line of lashes that hangs down.
  const lid = body.px[skin[1] * body.width + skin[0]]!;
  const lash = packed("#3a1f26");
  const [first, second, brow, wide] = eyes;
  for (const eye of [first, second])
    for (let x = 0; x < wide; x++) {
      const side = x === 0 || x === wide - 1;
      const at = (row: number): number => (top + brow + bow + breath + row) * w + left + eye + x;
      for (let row = 0; row < 8; row++) px[at(row)] = lid;
      px[at(side ? 3 : 4)] = lash;
      if (!side) px[at(5)] = lash;
    }
  return drawn({ width: w, height: h, px }, 0, 0);
}
