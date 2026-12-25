// The shrine of the story scenes. The tower of the field is made to be read at a glance; here it
// stands beside people drawn with many small details on the same pixels, so it is painted anew: laid
// stones, scaled tiles, carved bands, a lattice before the lamp, and a thousand years of weather.

import { el } from "./dom";
import { flatStep } from "./pixelstage";

/** The size of the tower in pixels, and its middle column. */
export const TOWER: { readonly w: number; readonly h: number } = { w: 100, h: 158 };
const CX = TOWER.w / 2;

type Tone = readonly [number, number, number];

const STONE: readonly Tone[] = [
  [92, 84, 90],
  [136, 124, 124],
  [172, 160, 154],
  [204, 194, 184],
  [236, 228, 214],
];
const ROOF: readonly Tone[] = [
  [24, 50, 62],
  [38, 78, 92],
  [56, 108, 120],
  [84, 146, 152],
  [138, 196, 194],
];
const GOLD: readonly Tone[] = [
  [96, 62, 36],
  [156, 108, 54],
  [214, 164, 88],
  [255, 226, 160],
];
const WOOD: readonly Tone[] = [
  [26, 20, 28],
  [52, 38, 44],
  [84, 60, 56],
  [120, 88, 72],
];
const LEAF: readonly Tone[] = [
  [40, 70, 56],
  [76, 124, 84],
  [122, 178, 106],
];
const INK: Tone = [16, 14, 26];
/** The lamp behind its lattice, from the flame outward. It is not dimmed by the dusk. */
const LAMP: readonly Tone[] = [
  [255, 246, 206],
  [255, 216, 134],
  [242, 160, 74],
  [172, 88, 44],
];
/** Strips of cloth tied to the eaves, one for each color the party keeps. */
const RIBBONS: readonly Tone[] = [
  [190, 66, 52],
  [70, 116, 178],
  [198, 156, 70],
  [132, 96, 190],
  [150, 196, 214],
];

/** A number from 0 to 1 that looks random, the same for the same place. */
export function grain(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const pick = (tones: readonly Tone[], k: number): Tone =>
  tones[Math.max(0, Math.min(tones.length - 1, Math.round(k)))]!;

/** How far the light of the lamp reaches around its window, in pixels. */
const GLOW = 9;

/** The tower in plain colors, and where the lamp shines (1). */
export function paintTower(): { data: Uint8ClampedArray; lit: Uint8Array } {
  const { w, h } = TOWER;
  const data = new Uint8ClampedArray(w * h * 4);
  const lit = new Uint8Array(w * h);
  const put = (x: number, y: number, c: Tone, lamp = 0): void => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const k = y * w + x;
    [data[k * 4], data[k * 4 + 1], data[k * 4 + 2], data[k * 4 + 3]] = [...c, 255];
    lit[k] = lamp;
  };
  const row = (x: number, y: number, long: number, c: Tone): void => {
    for (let i = 0; i < long; i++) put(x + i, y, c);
  };

  /** A wall of laid stones, each with a lit upper edge, chips and a tone of its own. */
  const wall = (top: number, rows: number, half: number, seed: number): void => {
    let y = top;
    for (let course = 0; y < top + rows; course++) {
      const tall = 5 + Math.floor(grain(course, seed, 1) * 3);
      let x = CX - half - Math.floor(grain(course, seed, 2) * 7);
      for (let n = 0; x < CX + half; n++) {
        const long = 7 + Math.floor(grain(course * 31 + n, seed, 3) * 8);
        const own = grain(course * 17 + n, seed, 4);
        for (let j = 0; j < tall; j++)
          for (let i = 0; i < long; i++) {
            const [px, py] = [x + i, y + j];
            if (px < CX - half || px >= CX + half || py >= top + rows) continue;
            const round = Math.abs(px + 0.5 - CX) / half;
            let k = 2.1 + (own - 0.5) * 1.3 - round * round * 1.1;
            if (j === 0) k += 1;
            if (i === 0) k += 0.4;
            if (j === tall - 2 || i === long - 2) k -= 0.7;
            const speck = grain(px, py, 5);
            if (speck > 0.93) k -= 1;
            else if (speck < 0.05) k += 0.8;
            const corner = (i === 0 || i === long - 2) && (j === 0 || j === tall - 2);
            if (j === tall - 1 || i === long - 1 || (corner && own > 0.4)) k = 0;
            // The shadow of the eaves.
            if (py - top < 5) k -= 1.2 - (py - top) * 0.2;
            put(px, py, pick(STONE, k));
          }
        x += long;
      }
      y += tall;
    }
  };

  /** A roof of scaled tiles that opens in a curve; its corners turn up and end in a gold claw. */
  const roof = (top: number, rows: number, from: number, to: number, seed: number): void => {
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const half = from + (to - from) * t ** 1.6;
      for (let x = Math.floor(CX - half); x < CX + half; x++) {
        const u = (x + 0.5 - CX) / half;
        const y = top + j - Math.round(Math.max(0, Math.abs(u) - 0.66) ** 1.2 * 26 * t * t);
        const line = Math.floor(j / 4);
        const along = (u + 1) * 0.5 * (7 + line * 1.6) + (line % 2) * 0.5;
        const [tile, tx, ty] = [Math.floor(along), along % 1, j % 4];
        let k = 2.1 - u * 1.1 + (grain(tile, line, seed) - 0.5) * 1.5;
        if (ty === 0) k -= 1.3;
        if (tx < 0.2) k += 0.9;
        if (tx > 0.84 || (ty === 3 && (tx < 0.16 || tx > 0.7))) k = 0;
        if (ty === 2 && tx > 0.25 && tx < 0.5) k += 0.8;
        const gone = grain(tile, line, seed + 9) > 0.965 && line > 1;
        put(x, y, gone ? pick(WOOD, ty === 1 ? 1 : 0) : pick(ROOF, k));
        if (j === rows - 1) {
          const bead = ((x % 4) + 4) % 4 === 0;
          put(x, y + 1, pick(GOLD, (u < 0.1 ? 2.6 : 1.8) + (bead ? 0.6 : 0)));
          put(x, y + 2, pick(GOLD, bead ? 1.8 : 0.9));
          put(x, y + 3, pick(WOOD, 0));
        }
      }
    }
    // The ridges that run down to the corners.
    for (const side of [-1, 1])
      for (let j = 2; j < rows; j++) {
        const t = j / (rows - 1);
        const x = CX + side * (from + (to - from) * t ** 1.6) * 0.52;
        put(Math.floor(x), top + j, pick(ROOF, side < 0 ? 4 : 2.6));
        put(Math.floor(x) + 1, top + j, pick(ROOF, 0));
      }
    const lift = Math.round(0.34 ** 1.2 * 26);
    for (const side of [-1, 1])
      for (let n = 0; n < 5; n++) {
        const x = Math.round(CX + side * (to + n * 0.8)) - (side > 0 ? 0 : 1);
        put(x, top + rows - lift - n, pick(GOLD, 3 - n * 0.4));
        if (n < 3) put(x, top + rows + 1 - lift - n, pick(GOLD, 1));
      }
  };

  /** The ends of the beams under a roof, and a carved band below them. */
  const beams = (y: number, half: number): void => {
    for (let x = Math.ceil(CX - half); x < CX + half; x++) {
      const at = ((x - CX) % 5) + (x < CX ? 5 : 0);
      for (let j = 0; j < 4; j++)
        put(x, y + j, pick(WOOD, at % 5 < 3 ? (j === 0 ? 3 : 2 - j * 0.4) : 0));
    }
  };
  const band = (y: number, half: number): void => {
    for (let x = Math.ceil(CX - half); x < CX + half; x++) {
      const at = (((x - CX) % 9) + 9) % 9;
      put(x, y, pick(GOLD, 2));
      put(x, y + 8, pick(GOLD, 1));
      for (let j = 1; j < 8; j++) {
        // A ring with a point in it, the sign of the light, again and again.
        const d = Math.hypot(at - 4, j - 4);
        const cut = d > 2.2 && d < 3.4 ? 2.3 : d < 1 ? 3 : -1;
        put(x, y + j, cut >= 0 ? pick(GOLD, cut - (x > CX ? 0.6 : 0)) : pick(STONE, 0.4));
      }
    }
  };

  /** A round pillar with grooves that wind around it. */
  const pillar = (x: number, y: number, rows: number): void => {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < 8; i++) {
        const cap = j < 5 || j >= rows - 4;
        const shade = [1.4, 3, 4, 3.2, 2.4, 1.8, 1, 0.3][i]!;
        const groove = !cap && (j + i * 2) % 9 === 0;
        put(
          x + i,
          y + j,
          cap
            ? pick(GOLD, shade * 0.75 - (j === 4 || j === rows - 4 ? 1.4 : 0))
            : pick(STONE, groove ? 0.4 : shade - (grain(x + i, y + j, 6) > 0.94 ? 1 : 0)),
        );
      }
  };

  /** How far an arched opening reaches to a side of its middle, `j` rows below its top. */
  const bow = (j: number, half: number): number =>
    j < half ? Math.sqrt(half * half - (half - j - 0.5) ** 2) : half;

  /** The stones around an arch, and what is inside it. */
  const arch = (
    mid: number,
    y: number,
    half: number,
    rows: number,
    inside: (dx: number, j: number) => { tone: Tone; lamp?: number },
  ): void => {
    for (let j = -3; j < rows; j++)
      for (let x = Math.floor(mid - half - 3); x < mid + half + 3; x++) {
        const dx = x + 0.5 - mid;
        const outer = j < half ? Math.hypot(dx, half - j - 0.5) : Math.abs(dx);
        if (outer >= half + 3) continue;
        if (j >= 0 && Math.abs(dx) < bow(j, half)) {
          const { tone, lamp } = inside(dx, j);
          put(x, y + j, tone, lamp);
          continue;
        }
        const turn = j < half ? Math.floor((Math.atan2(half - j, dx) / Math.PI) * 9) : j >> 2;
        const joint = j >= half && j % 4 === 3;
        const k = (turn % 2 ? 3.4 : 2.5) - (dx > 0 ? 0.9 : 0) - (outer < half + 1 ? 1.8 : 0);
        put(x, y + j, pick(STONE, joint ? 0 : k));
      }
  };

  // The steps, worn and broken, and everything that stands on them.
  [
    [139, 38],
    [145, 43],
    [151, 49],
  ].forEach(([y, half], n) => {
    for (let x = CX - half!; x < CX + half!; x++) {
      const slab = Math.floor((x + n * 7) / 13);
      const seam = (x + n * 7) % 13 === 12;
      const worn = grain(x >> 1, n, 7) > 0.88 ? 1 : 0;
      const side = ((x - CX) / half!) * 0.8;
      for (let j = 0; j < 7; j++) {
        if (j < worn) continue;
        let k = (j < 2 ? 3.6 : 1.7) - side + (grain(slab, n, 8) - 0.5);
        if (j === 2) k = 0.6;
        if (seam && j > 1) k = 0;
        if (grain(x, y! + j, 5) > 0.93) k -= 1;
        put(x, y! + j, pick(STONE, k));
      }
    }
  });
  wall(90, 49, 29, 11);
  band(94, 27);
  pillar(CX - 33, 91, 48);
  pillar(CX + 25, 91, 48);
  // The door: planks, two bands of iron with nails, and a ring.
  arch(CX, 110, 10, 29, (dx, j) => {
    const plank = Math.floor((dx + 12) / 4);
    const iron = j === 11 || j === 12 || j === 22 || j === 23;
    if (iron) return { tone: (dx + 12) % 4 < 1 ? pick(GOLD, 2) : pick(WOOD, 0.6) };
    if (Math.hypot(dx - 3, j - 17) < 2.4 && Math.hypot(dx - 3, j - 17) > 1)
      return { tone: pick(GOLD, 2.4) };
    const gap = (dx + 12) % 4 < 1;
    const line = grain(Math.floor(dx), j >> 2, 12) > 0.7 ? 1 : 0;
    return { tone: pick(WOOD, gap ? 0 : 1.4 + (plank % 2) * 0.7 - line - (j < 3 ? 1 : 0)) };
  });
  // Two blind windows with a lattice; nobody has lit a lamp in them for long.
  for (const mid of [CX - 18, CX + 18])
    arch(mid, 112, 3, 16, (dx, j) => ({
      tone: (Math.floor(dx + 8) + j) % 4 === 0 ? pick(WOOD, 2) : INK,
    }));
  beams(86, 34);
  roof(65, 20, 21, 45, 20);

  // The lantern room behind its railing.
  wall(37, 28, 19, 12);
  pillar(CX - 23, 36, 29);
  pillar(CX + 15, 36, 29);
  arch(CX, 40, 9, 25, (dx, j) => {
    const lattice =
      Math.abs(dx) < 1 || j === 9 || j === 17 || Math.abs(Math.hypot(dx, j - 9) - 5) < 0.6;
    const far = Math.hypot(dx * 1.1, j - 13) / 11;
    const lamp = pick(LAMP, far * 3.2 - 0.4);
    return lattice ? { tone: pick(WOOD, far < 0.6 ? 2 : 1) } : { tone: lamp, lamp: 1 };
  });
  for (let x = CX - 26; x < CX + 26; x++) {
    const post = (x - CX + 26) % 6;
    put(x, 58, pick(GOLD, x < CX ? 2.6 : 1.8));
    put(x, 59, pick(WOOD, 1));
    for (let y = 60; y < 65; y++) if (post < 2) put(x, y, pick(WOOD, post === 0 ? 3 : 1));
    put(x, 65, pick(WOOD, 2));
  }
  beams(33, 24);
  roof(11, 21, 2, 32, 21);

  // The point: a stem with rings, and a cut stone in a claw of gold.
  for (let y = 5; y < 13; y++) row(CX - 1, y, 2, pick(GOLD, y % 3 ? 2 : 0.6));
  row(CX - 3, 8, 6, pick(GOLD, 2.6));
  row(CX - 2, 11, 4, pick(GOLD, 1.4));
  for (let y = 0; y < 7; y++) {
    const half = 3.5 - Math.abs(y - 3);
    for (let x = Math.ceil(CX - half); x < CX + half; x++)
      put(x, y, x < CX ? [226, 240, 236] : y < 3 ? [132, 178, 186] : [70, 108, 128]);
  }

  // Bells and strips of cloth on the eaves, moved a little by the wind.
  for (const [x, y] of [
    [CX - 41, 84],
    [CX + 40, 84],
    [CX - 29, 31],
    [CX + 28, 31],
  ] as const) {
    for (let n = 0; n < 3; n++) put(x, y + n, pick(GOLD, n % 2 ? 0.6 : 2));
    for (let n = 0; n < 4; n++)
      row(x - 1 - (n === 3 ? 1 : 0), y + 3 + n, n === 3 ? 5 : 3, pick(GOLD, 2.4 - n * 0.5));
    put(x, y + 8, pick(GOLD, 1));
  }
  RIBBONS.forEach((tone, n) => {
    const x = CX + [-34, -25, 23, 30, 36][n]!;
    const long = 13 + Math.floor(grain(n, 1, 13) * 12);
    for (let j = 0; j < long; j++) {
      const sway = Math.round(Math.sin(j * 0.3 + n * 1.9) * (0.4 + j * 0.06));
      const fold = Math.sin(j * 0.55 + n) > 0.2 ? 0.92 : 0.62;
      for (let i = 0; i < 2; i++) {
        if (j > long - 3 && grain(n, j + i, 14) > 0.5) continue;
        put(x + sway + i, 88 + j, tone.map((v) => v * fold * (i ? 0.78 : 1)) as unknown as Tone);
      }
    }
  });

  // Ivy on the walls, moss on the steps, and a crack that wanders down from the band.
  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3]! > 0 && !lit[y * w + x];
  let split = CX + 20;
  for (let y = 103; y < 134; y++) {
    if (grain(y, 3, 15) > 0.55) split += grain(y, 4, 15) > 0.5 ? 1 : -1;
    put(split, y, pick(STONE, 0));
    if (grain(y, 5, 15) > 0.6) put(split + 1, y, pick(STONE, 1));
  }
  for (const [x, y, long] of [
    [16, 91, 40],
    [20, 91, 26],
    [25, 92, 12],
    [82, 91, 33],
    [78, 92, 15],
    [28, 37, 18],
    [70, 37, 10],
  ] as const)
    for (let n = 0; n < long; n++) {
      const sway = Math.round(Math.sin(n * 0.42 + x) * 1.8);
      const wide = n < long * 0.6 ? 2 : 1;
      for (let dx = -wide; dx <= wide; dx++) {
        const v = grain(x + dx, y + n, 16);
        const at = x + sway + dx;
        if (v < 0.3 || !solid(at, y + n)) continue;
        put(at, y + n, pick(LEAF, v > 0.86 ? 2 : v > 0.55 ? 1 : 0));
      }
    }
  for (let x = 0; x < w; x++)
    for (const step of [139, 145, 151]) {
      const bed = grain(Math.floor(x / 5), step, 17);
      const deep = bed > 0.62 ? 1 + Math.floor(grain(x, step, 18) * 4) : 0;
      for (let n = 0; n < deep; n++)
        if (solid(x, step + n)) put(x, step + n, pick(LEAF, n === 0 ? 1.4 : 0));
    }

  // A dark edge around it all, one pixel wide like that of the people.
  const full = Uint8Array.from({ length: w * h }, (_, k) => (data[k * 4 + 3] ? 1 : 0));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (full[k]) continue;
      const near =
        (x > 0 && full[k - 1]) ||
        (x < w - 1 && full[k + 1]) ||
        (y > 0 && full[k - w]) ||
        (y < h - 1 && full[k + w]);
      if (near) put(x, y, INK);
    }
  return { data, lit };
}

/** The shrine the party keeps, old and dark in the dusk, with the lamp in its upper room lit. */
export function shrine(grim: boolean): HTMLCanvasElement {
  const canvas = el("canvas", "");
  const { w, h } = TOWER;
  [canvas.width, canvas.height] = [w, h];
  const image = new ImageData(w, h);
  const { data, lit } = paintTower();
  const dusk = grim ? [0.36, 0.27, 0.4] : [0.36, 0.4, 0.56];
  // Where the lamp shines, to find how far a stone is from it.
  let [top, bottom, left, right] = [h, 0, w, 0];
  for (let k = 0; k < lit.length; k++) {
    if (!lit[k]) continue;
    const [x, y] = [k % w, Math.floor(k / w)];
    [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
    [left, right] = [Math.min(left, x), Math.max(right, x)];
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      const i = k * 4;
      if (!data[i + 3]) continue;
      const near = Math.hypot(Math.max(0, left - x, x - right), Math.max(0, top - y, y - bottom));
      const warm = near > GLOW ? 0 : flatStep(1 - near / (GLOW + 1), x, y, 5, 0.8);
      for (let c = 0; c < 3; c++) {
        const tint = lit[k] ? 1 : dusk[c]! * (1 + warm * [1.7, 0.95, 0.15][c]!);
        image.data[i + c] = data[i + c]! * tint;
      }
      image.data[i + 3] = 255;
    }
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return canvas;
}
