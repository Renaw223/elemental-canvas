import type { CharacterId } from "../game/party/characters";
import { css } from "./color";
import { HERO_PIXELS, PIXEL_ALPHABET } from "./heropixels";
import { THEME } from "./palette";
import { bake } from "./sprites";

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
 * lower), parrying (weapon arm up, body set), cheering with both arms up after a wave is cleared,
 * or kneeling when the shrine falls.
 */
export type HeroPose = "idle" | "guard" | "parry" | "cheer" | "kneel";

interface Box {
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
interface Rig {
  left: Box;
  right: Box;
  feet: number;
  mid: number;
}

const RIG: Record<CharacterId, Rig> = {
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
type Grid = (string | null)[][];

const W = HERO_ART_WIDTH;
const H = HERO_ART_HEIGHT;

function empty(): Grid {
  return Array.from({ length: H }, () => new Array<string | null>(W).fill(null));
}

const pictures = new Map<CharacterId, Grid>();

function picture(id: CharacterId): Grid {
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
 * upside down if `flip`. Returns where the pixels landed, as y * W + x.
 */
function paste(out: Grid, src: Grid, box: Box, dx: number, dy: number, flip = false): Set<number> {
  const placed = new Set<number>();
  for (let r = 0; r < box.h; r++) {
    const sy = box.y + (flip ? box.h - 1 - r : r);
    const ty = box.y + r + dy;
    if (ty < 0 || ty >= H) continue;
    for (let c = 0; c < box.w; c++) {
      const color = src[sy]?.[box.x + c];
      const tx = box.x + c + dx;
      if (color && tx >= 0 && tx < W) {
        out[ty]![tx] = color;
        placed.add(ty * W + tx);
      }
    }
  }
  return placed;
}

const OUTLINE = "#14121f";

/** Rings a part drawn over the body (a raised arm over the hair) with the outline color. */
function ring(out: Grid, part: Set<number>): void {
  for (const at of part) {
    const x = at % W;
    const y = (at - x) / W;
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ] as const) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || part.has(ny * W + nx)) continue;
      if (out[ny]![nx]) out[ny]![nx] = OUTLINE;
    }
  }
}

function clear(grid: Grid, box: Box): void {
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) grid[y]![x] = null;
  }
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

  const sprite = bake(W, H, OUTLINE, (rect) => {
    out.forEach((row, y) => {
      for (let x = 0; x < W; x++) {
        const color = row[x];
        if (!color) continue;
        // Runs of the same color become one rectangle.
        let run = 1;
        while (row[x + run] === color) run++;
        rect(color, x, y, run, 1);
        x += run - 1;
      }
    });
  });
  cache.set(key, sprite);
  return sprite;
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
