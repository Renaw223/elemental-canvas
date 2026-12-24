import { mix, pack } from "./color";
import { THEME } from "./palette";

/**
 * The shrine tower on the field, painted at the sprites' pixel size (four pixels to a cell): two
 * curved roofs of teal tiles with gold trim and lifted eaves, a lantern room, marble walls laid in
 * courses, pillars, a lit door, and a stepped base. The light comes from the upper left. The small
 * tower in the interface is its older, coarser sibling (`shrineSprite` in `sprites.ts`).
 */

/** The size of the tower in pixels, with `SHRINE_PAD` empty pixels on every side of it. */
export const SHRINE_W = 72;
export const SHRINE_H = 140;
export const SHRINE_PAD = 8;

const GOLD = [0xfff0b8, THEME.ui.gold, 0xa8793a] as const;
const TILE = [0x86c6c4, 0x4d939a, 0x34707c, 0x234e5c] as const;
const WOOD = [0x4a3a40, 0x2e2530, 0x1b1822] as const;
const LAMP = [0xffffff, 0xffe9a8, 0xffbe5c, 0xc9772e] as const;
const MARBLE = [
  [0xfffaf0, 0xebe4d6, 0xcfc6b6, 0xa79e92],
  [0xeae3d6, 0xd3cabb, 0xb5ab9b, 0x8f8678],
  [0xd2c9ba, 0xb8ae9e, 0x988f82, 0x766e64],
] as const;
const CRACK = 0x5a5048;
const INK = 0x16222a;

function hash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Paints the tower. `damage` is 0, 1, or 2. Row by row, packed RGBA, 0 where it is empty. */
export function paintShrine(damage: 0 | 1 | 2): Uint32Array {
  const w = SHRINE_W + SHRINE_PAD * 2;
  const h = SHRINE_H + SHRINE_PAD * 2;
  const px = new Uint32Array(w * h);
  const cx = SHRINE_W / 2;
  const marble = MARBLE[damage];
  const put = (x: number, y: number, c: number): void => {
    const at = (y + SHRINE_PAD) * w + x + SHRINE_PAD;
    if (x >= -SHRINE_PAD && x < w - SHRINE_PAD && at >= 0 && at < px.length) px[at] = pack(c);
  };
  const rect = (x: number, y: number, rw: number, rh: number, c: number): void => {
    for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) put(x + i, y + j, c);
  };

  /** Marble blocks in courses of five rows, each block a shade of its own, dark toward the right. */
  const wall = (x0: number, y0: number, ww: number, hh: number): void => {
    for (let j = 0; j < hh; j++) {
      const course = Math.floor(j / 6);
      for (let i = 0; i < ww; i++) {
        const along = i + (course % 2) * 5;
        const block = Math.floor(along / 10);
        const joint = j % 6 === 5 || along % 10 === 9;
        const side = i / ww;
        let k = side > 0.86 ? 2 : side < 0.12 ? 0 : 1;
        if (hash(block, course, 5) < 0.22) k = Math.min(3, k + 1);
        // The roof throws a shadow on the first rows under it.
        if (j < 4) k = Math.min(3, k + 1);
        put(x0 + i, y0 + j, joint ? marble[Math.min(3, k + 1)]! : marble[k]!);
        if (!joint && j % 6 === 0 && k < 2) put(x0 + i, y0 + j, marble[0]);
      }
    }
  };

  /** A curved roof: it widens slowly, then fast, and its eaves turn up at the ends. */
  const roof = (top: number, rows: number, from: number, to: number): void => {
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const half = from + (to - from) * t ** 1.7;
      for (let x = Math.floor(cx - half); x < cx + half; x++) {
        const u = (x + 0.5 - cx) / half;
        const lift = Math.round(Math.max(0, Math.abs(u) - 0.7) * 3.4 * t * 5);
        // Ribs run down the roof and spread with it; rows of tiles lie across them.
        const rib = (((u + 1) * 5.5) % 1) + 0;
        const row = j % 5;
        let k = u < -0.35 ? 1 : u > 0.45 ? 3 : 2;
        if (rib < 0.22) k--;
        else if (rib > 0.8) k++;
        if (row === 4) k++;
        put(x, top + j - lift, TILE[Math.max(0, Math.min(3, k))]!);
        if (j === rows - 1) {
          put(x, top + rows - lift, u < 0 ? GOLD[0] : GOLD[1]);
          put(x, top + rows + 1 - lift, GOLD[1]);
          put(x, top + rows + 2 - lift, GOLD[2]);
        }
      }
    }
  };

  /** A pillar with a gold cap and foot, round in its shading. */
  const pillar = (x: number, y: number, hh: number): void => {
    for (let j = 0; j < hh; j++) {
      for (let i = 0; i < 7; i++) {
        const k = i < 1 ? 1 : i < 3 ? 0 : i < 5 ? 1 : i < 6 ? 2 : 3;
        const cap = j < 4 || j >= hh - 3;
        put(x + i, y + j, cap ? GOLD[i < 3 ? 0 : i < 5 ? 1 : 2]! : marble[k]!);
      }
    }
  };

  /** An arched opening in a dark frame with the light of a lamp in it. */
  const arch = (mid: number, y: number, half: number, hh: number, glow: number): void => {
    for (let j = 0; j < hh; j++) {
      const bow = j < half ? half - Math.sqrt(half * half - (half - j - 0.5) ** 2) : 0;
      for (let x = Math.ceil(mid - half + bow); x < mid + half - bow; x++) {
        const edge = x < mid - half + bow + 2 || x >= mid + half - bow - 2 || j < 2;
        const d = Math.hypot((x + 0.5 - mid) / half, (j - hh * 0.62) / (hh * 0.6)) / glow;
        const lamp = d < 0.3 ? 0 : d < 0.62 ? 1 : d < 0.95 ? 2 : 3;
        put(x, y + j, edge ? WOOD[1] : d > 1.3 ? WOOD[2] : LAMP[lamp]!);
      }
    }
  };

  // The base first, so everything stands on it.
  for (const [x, y, ww] of [
    [6, 124, 60],
    [2, 129, 68],
    [-2, 134, 76],
  ] as const) {
    for (let i = 0; i < ww; i++) {
      const k = i > ww * 0.88 ? 3 : i > ww * 0.6 ? 2 : 1;
      put(x + i, y, marble[Math.max(0, k - 1)]!);
      put(x + i, y + 1, marble[Math.max(0, k - 1)]!);
      for (let j = 2; j < 6; j++) {
        put(x + i, y + j, marble[Math.min(3, k + 1 + (hash(i >> 3, y, 9) < 0.3 ? 1 : 0))]!);
      }
    }
  }
  // The lower story.
  wall(10, 75, 52, 49);
  pillar(8, 76, 48);
  pillar(57, 76, 48);
  arch(cx, 93, 10, 31, 1);
  rect(cx - 1, 96, 2, 28, WOOD[1]);
  arch(cx - 17, 86, 4, 17, 0.8);
  arch(cx + 17, 86, 4, 17, 0.8);
  roof(54, 18, 20, 41);
  // The lantern room.
  wall(20, 31, 32, 24);
  pillar(18, 32, 23);
  pillar(47, 32, 23);
  arch(cx, 33, 8, 21, 1.25);
  roof(8, 21, 2, 29);
  // The finial: a ball of gold on a stem.
  rect(cx - 1, 2, 2, 8, GOLD[1]);
  for (let j = -4; j < 4; j++) {
    for (let i = -4; i < 4; i++) {
      const d = Math.hypot(i + 0.5, j + 0.5);
      if (d < 4) put(cx + i, 1 + j, GOLD[i + j < -3 ? 0 : i + j < 2 ? 1 : 2]!);
    }
  }

  // Cracks that wander down the walls, and a hole in the roof when it is nearly lost.
  const crack = (x: number, y: number, rows: number, seed: number): void => {
    for (let j = 0; j < rows; j++) {
      put(x, y + j, CRACK);
      if (hash(j, seed, 21) < 0.5) x += hash(j, seed, 22) < 0.5 ? -1 : 1;
      if (hash(j, seed, 23) < 0.3) put(x + 1, y + j, mix(CRACK, marble[1], 0.4));
    }
  };
  if (damage >= 1) {
    crack(50, 82, 26, 1);
    crack(24, 34, 16, 2);
  }
  if (damage >= 2) {
    crack(17, 92, 28, 3);
    crack(44, 78, 18, 4);
    crack(45, 33, 18, 5);
    for (let j = 0; j < 9; j++) {
      for (let i = 0; i < 12; i++) {
        if (hash(i >> 1, j >> 1, 31) < 0.72) put(6 + i, 63 + j, i + j < 5 ? WOOD[1] : WOOD[2]);
      }
    }
  }

  // A dark edge around it all.
  const from = Uint32Array.from(px);
  const ink = pack(INK);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const at = y * w + x;
      if (from[at]) continue;
      if (from[at - 1] || from[at + 1] || from[at - w] || from[at + w]) px[at] = ink;
    }
  }
  return px;
}

const kept = new Map<string, HTMLCanvasElement>();

/** The tower as a picture, baked once per state. `flash` is the white of the moment it is hit. */
export function shrinePicture(damage: 0 | 1 | 2, flash: boolean): HTMLCanvasElement {
  const key = `${damage}:${flash}`;
  let canvas = kept.get(key);
  if (canvas) return canvas;
  canvas = document.createElement("canvas");
  canvas.width = SHRINE_W + SHRINE_PAD * 2;
  canvas.height = SHRINE_H + SHRINE_PAD * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not supported");
  const image = ctx.createImageData(canvas.width, canvas.height);
  const px = paintShrine(damage);
  if (flash) for (let i = 0; i < px.length; i++) if (px[i]) px[i] = 0xffffffff;
  new Uint32Array(image.data.buffer).set(px);
  ctx.putImageData(image, 0, 0);
  kept.set(key, canvas);
  return canvas;
}
