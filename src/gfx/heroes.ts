import type { CharacterId } from "../game/party/characters";
import { css } from "./color";
import { HERO_PIXELS, PIXEL_ALPHABET } from "./heropixels";
import { THEME } from "./palette";
import type { Point } from "./shapes";
import { bake, type Draw } from "./sprites";

/**
 * The party members as pixel sprites at four pixels per cell (56 by 88, plus an outline), from
 * the pixel art in heropixels.ts. The art stands at rest; the pose is made here by moving parts
 * of it: the feet step or brace, an arm comes up to cast or cheer, the body breathes, braces or
 * kneels. The same sprite is cropped for the party portraits and the burst cut-in.
 */

export const HERO_ART_WIDTH = 56;
export const HERO_ART_HEIGHT = 88;

const cache = new Map<string, HTMLCanvasElement>();

/**
 * How the hero carries itself: standing, braced while an attack is coming (feet apart, a little
 * lower), parrying (weapon arm up, body set), striking (a lunge with the weapon arm stretched out),
 * cheering with both arms up after a wave is cleared, or kneeling when the shrine falls.
 */
export type HeroPose = "idle" | "guard" | "parry" | "strike" | "cheer" | "kneel";

/** Room on both sides of the picture of a lunge, which reaches out of the hero's box. */
const REACH_ROOM = 24;

/** How far left of the hero's box the picture of a pose starts, in sprite pixels. */
export function poseRoom(pose: HeroPose): number {
  return pose === "strike" ? REACH_ROOM : 0;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where the moving parts are in each picture. `left` and `right` are the arms as seen on screen,
 * from the shoulder to the fingertips. `feet` is the first row below the coat, where only the
 * legs are; `mid` is the column between the two feet.
 */
export interface Rig {
  left: Box;
  right: Box;
  feet: number;
  mid: number;
}

export const RIG: Record<CharacterId, Rig> = {
  pyro: {
    left: { x: 13, y: 36, w: 6, h: 21 },
    right: { x: 37, y: 36, w: 6, h: 21 },
    feet: 76,
    mid: 28,
  },
  hydro: {
    left: { x: 13, y: 37, w: 6, h: 22 },
    right: { x: 37, y: 37, w: 6, h: 22 },
    feet: 76,
    mid: 28,
  },
  geo: {
    left: { x: 12, y: 36, w: 7, h: 21 },
    right: { x: 37, y: 36, w: 7, h: 21 },
    feet: 74,
    mid: 28,
  },
  electro: {
    left: { x: 13, y: 35, w: 6, h: 22 },
    right: { x: 38, y: 35, w: 6, h: 22 },
    feet: 78,
    mid: 28,
  },
  cryo: {
    left: { x: 12, y: 37, w: 7, h: 21 },
    right: { x: 38, y: 37, w: 7, h: 21 },
    feet: 76,
    mid: 28,
  },
};

/** The spark in a casting hand, in the hero's element. */
const SPARK: Record<CharacterId, { main: string; hi: string }> = {
  pyro: { main: css(THEME.pyro.main), hi: css(THEME.pyro.hi) },
  hydro: { main: css(THEME.hydro.main), hi: css(THEME.hydro.hi) },
  geo: { main: css(THEME.geo.main), hi: css(THEME.geo.hi) },
  electro: { main: css(THEME.electro.main), hi: css(THEME.electro.hi) },
  cryo: { main: css(THEME.cryo.main), hi: css(THEME.cryo.hi) },
};

/** A picture as a grid of colors; null is empty. */
export type Grid = (string | null)[][];

const W = HERO_ART_WIDTH;
const H = HERO_ART_HEIGHT;

function empty(width = W): Grid {
  return Array.from({ length: H }, () => new Array<string | null>(width).fill(null));
}

const pictures = new Map<CharacterId, Grid>();

export function picture(id: CharacterId): Grid {
  let grid = pictures.get(id);
  if (grid) return grid;
  const { palette, rows } = HERO_PIXELS[id];
  grid = rows.map((row) =>
    [...row].map((ch) => (ch === "." ? null : (palette[PIXEL_ALPHABET.indexOf(ch)] ?? "#ff00ff"))),
  );
  pictures.set(id, grid);
  return grid;
}

/**
 * Copies the pixels of `src` inside `box` onto `out`, moved by dx, dy (empty pixels skipped),
 * upside down if `flip`. Returns where the pixels landed, as y * width + x.
 */
function paste(out: Grid, src: Grid, box: Box, dx: number, dy: number, flip = false): Set<number> {
  const placed = new Set<number>();
  const width = out[0]!.length;
  for (let r = 0; r < box.h; r++) {
    const sy = box.y + (flip ? box.h - 1 - r : r);
    const ty = box.y + r + dy;
    if (ty < 0 || ty >= H) continue;
    for (let c = 0; c < box.w; c++) {
      const color = src[sy]?.[box.x + c];
      const tx = box.x + c + dx;
      if (color && tx >= 0 && tx < width) {
        out[ty]![tx] = color;
        placed.add(ty * width + tx);
      }
    }
  }
  return placed;
}

export const OUTLINE = "#14121f";

/** Rings a part drawn over the body (a raised arm over the hair) with the outline color. */
function ring(out: Grid, part: Set<number>): void {
  const width = out[0]!.length;
  for (const at of part) {
    const x = at % width;
    const y = (at - x) / width;
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ] as const) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= H || part.has(ny * width + nx)) continue;
      if (out[ny]![nx]) out[ny]![nx] = OUTLINE;
    }
  }
}

function clear(grid: Grid, box: Box): void {
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) grid[y]![x] = null;
  }
}

/** From the shoulder to the grip along a stretched arm, in sprite pixels. */
export const ARM = 17;

/** How much lower the body sits in a lunge, how far its head comes forward, and its stride. */
const LUNGE = { down: 6, lean: 12, stride: 10, rise: -0.22 };

/** How a lunge stands: how low, how far its head leads, and how far apart its feet are. */
type Stance = Pick<typeof LUNGE, "down" | "lean" | "stride">;

/**
 * The stance of a swing at an angle of the arm: upright with the blade behind the head, and deep
 * over the front foot once it is through.
 */
function stanceOf(turn: number): Stance {
  const t = Math.max(0, Math.min(1, (turn + 2.2) / 2.6));
  return {
    down: Math.round(1 + 8 * t),
    lean: Math.round(2 + 15 * t),
    stride: Math.round(3 + 10 * t),
  };
}

/** How far a row of a lunging body slides toward the foe: a shear, so the head leads. */
function leanAt(rig: Rig, y: number, lean: number = LUNGE.lean): number {
  return Math.round(lean * Math.pow(Math.max(0, 1 - y / rig.feet), 0.8)) - 3;
}

/**
 * The lunge of a blow. The feet stand far apart, the body leans into it, the weapon arm is turned a
 * quarter around its shoulder and stretched out in front, and the other arm swings back. With an
 * angle the arm is turned to it instead (0 points at the foe), for a swing.
 */
function lunge(id: CharacterId, turn: number | null = null): Grid {
  const rig = RIG[id];
  const art = picture(id);
  const out = empty(W + 2 * REACH_ROOM);
  const legs = H - rig.feet;
  const { rise } = LUNGE;
  const { down, stride, lean } = turn === null ? LUNGE : stanceOf(turn);
  paste(out, art, { x: 0, y: rig.feet, w: rig.mid, h: legs }, REACH_ROOM - stride, 0);
  paste(out, art, { x: rig.mid, y: rig.feet, w: W - rig.mid, h: legs }, REACH_ROOM + stride, 0);

  const back = new Set<number>();
  const front = new Set<number>();
  const put = (part: Set<number>, color: string | null | undefined, x: number, y: number): void => {
    if (!color || y < 0 || y >= H || x < 0 || x >= out[0]!.length) return;
    out[y]![x] = color;
    part.add(y * out[0]!.length + x);
  };
  const left = rig.left;
  for (let r = 0; r < left.h; r++) {
    for (let c = 0; c < left.w; c++) {
      const x = REACH_ROOM + left.x + c + leanAt(rig, left.y, lean) - Math.round(r * 0.5);
      put(back, art[left.y + r]![left.x + c], x, left.y + r + down - Math.round(r * 0.15));
    }
  }
  ring(out, back);
  const body = art.map((row) => row.slice());
  clear(body, rig.right);
  clear(body, rig.left);
  for (let y = 0; y < rig.feet; y++) {
    paste(out, body, { x: 0, y, w: W, h: 1 }, REACH_ROOM + leanAt(rig, y, lean), down);
  }
  const right = rig.right;
  const shoulder = REACH_ROOM + right.x + leanAt(rig, right.y) - 1;
  if (turn !== null) {
    // Every pixel around the shoulder is turned back to the resting arm to find its color.
    const [sx, sy] = shoulderOf(id, turn);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    for (let dy = -right.h; dy <= right.h; dy++) {
      for (let dx = -right.h; dx <= right.h; dx++) {
        const r = Math.round(dx * cos + dy * sin) + 1;
        const c = Math.round(dx * sin - dy * cos + (right.w - 1) / 2);
        if (r < 0 || r >= right.h || c < 0 || c >= right.w) continue;
        put(front, art[right.y + r]![right.x + c], REACH_ROOM + sx + dx, sy + dy);
      }
    }
    ring(out, front);
    return out;
  }
  for (let r = 0; r < right.h; r++) {
    for (let c = 0; c < right.w; c++) {
      const y = right.y + down + 1 + (right.w - 1 - c) + Math.round(r * rise);
      put(front, art[right.y + r]![right.x + c], shoulder + r, y);
    }
  }
  ring(out, front);
  return out;
}

/** Where the shoulder of the weapon arm is in a swing, in sprite pixels of the hero's box. */
export function shoulderOf(id: CharacterId, turn: number): [number, number] {
  const { right } = RIG[id];
  const { down, lean } = stanceOf(turn);
  return [
    right.x + leanAt(RIG[id], right.y, lean) + 1,
    right.y + down + 1 + Math.floor(right.w / 2),
  ];
}

/** The weapon hand of a swing at an angle, in sprite pixels of the hero's box. */
export function swingHand(id: CharacterId, angle: number): Point {
  const [x, y] = shoulderOf(id, snap(angle));
  return [x + Math.cos(angle) * ARM, y + Math.sin(angle) * ARM];
}

/** The angle between two pictures of a swing. */
const SWING_ANGLE = Math.PI / 16;
const snap = (angle: number): number => Math.round(angle / SWING_ANGLE) * SWING_ANGLE;

/** A lunge with the weapon arm turned to an angle: one moment of a swing. */
export function swingSprite(id: CharacterId, angle: number): HTMLCanvasElement {
  const turn = Math.round(angle / SWING_ANGLE);
  const key = `${id}:swing:${turn}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const sprite = bakeGrid(lunge(id, turn * SWING_ANGLE));
  cache.set(key, sprite);
  return sprite;
}

/** Where the weapon hand is in a pose, in sprite pixels from the top left of the hero's box. */
export function handOf(id: CharacterId, pose: HeroPose, raised: boolean, bob: 0 | 1): Point {
  const { right } = RIG[id];
  const rig = RIG[id];
  const middle = right.w / 2;
  if (pose === "strike") {
    const x = right.x + leanAt(rig, right.y) + right.h - 4;
    return [x, right.y + LUNGE.down + 1 + middle + (right.h - 4) * LUNGE.rise];
  }
  const down = pose === "kneel" ? 14 : pose === "guard" || pose === "parry" ? 4 : bob * 2;
  if (raised) return [right.x + 1 + middle, right.y + down - right.h + 7];
  return [right.x + middle, right.y + right.h - 3 + down];
}

/** A party member. `cast` raises an arm with a spark; `bob` is the idle breathing frame. */
export function heroSprite(
  id: CharacterId,
  cast: boolean,
  bob: 0 | 1,
  walk: 0 | 1 | 2 = 0,
  pose: HeroPose = "idle",
): HTMLCanvasElement {
  const key = `${id}:${cast}:${bob}:${walk}:${pose}`;
  const cached = cache.get(key);
  if (cached) return cached;

  if (pose === "strike") {
    const sprite = bakeGrid(lunge(id));
    cache.set(key, sprite);
    return sprite;
  }

  const rig = RIG[id];
  const art = picture(id);
  const braced = pose === "guard" || pose === "parry";
  const cheer = pose === "cheer";
  const kneel = pose === "kneel";
  const rightUp = cast || cheer || pose === "parry";
  // The body sits lower when braced and much lower when kneeling (the long coats then reach the
  // ground and hide the legs). Breathing moves it by two pixels, half a cell.
  const down = kneel ? 14 : braced ? 4 : bob * 2;

  // The body without the arms that move.
  const body = art.map((row) => row.slice());
  if (rightUp) clear(body, rig.right);
  if (cheer) clear(body, rig.left);

  const out = empty();
  // Feet first, so the coat falls over them. Walking lifts one foot; braced, they stand wide.
  if (!kneel) {
    const legs = H - rig.feet;
    const leftFoot = { x: 0, y: rig.feet, w: rig.mid, h: legs };
    const rightFoot = { x: rig.mid, y: rig.feet, w: W - rig.mid, h: legs };
    paste(out, art, leftFoot, braced ? -2 : 0, walk === 1 ? -3 : 0);
    paste(out, art, rightFoot, braced ? 2 : 0, walk === 2 ? -3 : 0);
  }
  paste(out, body, { x: 0, y: 0, w: W, h: rig.feet }, 0, down);

  // A raised arm is the resting arm turned over, its shoulder kept in place, and outlined so it
  // reads against the hair behind it.
  const raise = (arm: Box, side: number): void => {
    ring(out, paste(out, art, arm, side, down - arm.h + 4, true));
  };
  if (cheer) raise(rig.left, -1);
  if (rightUp) raise(rig.right, 1);
  if (cast || cheer) {
    // A spark of the hero's element above the raised hand: a small diamond with a bright core.
    const s = SPARK[id];
    const cx = rig.right.x + 1 + Math.floor(rig.right.w / 2);
    const cy = rig.right.y + down - rig.right.h + 4 - 5;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        const x = cx + dx;
        const y = cy + dy;
        if (d > 4 || x < 0 || y < 0 || x >= W || y >= H) continue;
        out[y]![x] = d <= 1 ? "#ffffff" : d <= 2 ? s.hi : s.main;
      }
    }
  }

  const sprite = bakeGrid(out);
  cache.set(key, sprite);
  return sprite;
}

export function bakeGrid(grid: Grid): HTMLCanvasElement {
  const width = grid[0]!.length;
  const paint: Draw = (rect) => {
    grid.forEach((row, y) => {
      for (let x = 0; x < width; x++) {
        const color = row[x];
        if (!color) continue;
        // Runs of the same color become one rectangle.
        let run = 1;
        while (row[x + run] === color) run++;
        rect(color, x, y, run, 1);
        x += run - 1;
      }
    });
  };
  return bake(width, grid.length, OUTLINE, paint, true);
}

/** Pixels of the sprite (outline included) kept for a portrait: the head and shoulders. */
const CROP = { x: 5, y: 0, size: 48 };

/**
 * Draws the head and shoulders of a party member, scaled without smoothing.
 * `size` is the width and height of the square to draw into.
 */
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  id: CharacterId,
  x: number,
  y: number,
  size: number,
): void {
  const sprite = heroSprite(id, false, 0);
  const wasSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, CROP.x, CROP.y, CROP.size, CROP.size, x, y, size, size);
  ctx.imageSmoothingEnabled = wasSmooth;
}
