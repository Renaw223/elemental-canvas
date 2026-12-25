// The party after a win. The arms go up and out in a V, and the side of the coat that an arm covered
// is drawn in behind it, so that nobody is cut off in a straight line where the arm used to hang.

import { OUTLINE, RIG, bakeGrid, picture, type Box, type Grid, type Rig } from "../gfx/heroes";
import type { CharacterId } from "../game/party/characters";

/** Which arms are up. */
export type Raised = "none" | "left" | "right" | "both";

/** Empty columns on both sides of the picture, for the hands. */
export const CHEER_ROOM = 7;
/** Rows of the shoulder that stay with the body. */
const SHOULDER = 4;
/** Rime's hair and Volt's shoulder guard hang over the arm: this many more rows stay when it goes up. */
const DRAPE: Partial<Record<CharacterId, number>> = { cryo: 6, electro: 3 };

/** What a raised arm wears: the sleeve lit, plain and in shade, the cuff and the hand, each in two. */
interface Sleeve {
  hi: string;
  main: string;
  lo: string;
  cuff: readonly [string, string];
  hand: readonly [string, string];
}

const SLEEVES: Record<CharacterId, Sleeve> = {
  pyro: {
    hi: "#4d4652",
    main: "#2e2b33",
    lo: "#1a181f",
    cuff: ["#e2a65a", "#a8672f"],
    hand: ["#fde0bf", "#dba57f"],
  },
  hydro: {
    hi: "#3c5aa8",
    main: "#24397f",
    lo: "#15235a",
    cuff: ["#e3b374", "#a97a48"],
    hand: ["#fde4cb", "#d9ab8b"],
  },
  geo: {
    hi: "#fff8ea",
    main: "#f0dfc4",
    lo: "#cda57c",
    cuff: ["#f0b94c", "#b97a2a"],
    hand: ["#fde0bd", "#dba67a"],
  },
  electro: {
    hi: "#4a4a70",
    main: "#292944",
    lo: "#17172a",
    cuff: ["#b9a8ec", "#7a5fc0"],
    hand: ["#50507a", "#2e2e4c"],
  },
  cryo: {
    hi: "#d9ecfd",
    main: "#a8ccf2",
    lo: "#6c9bd6",
    cuff: ["#ffffff", "#cfdcf4"],
    hand: ["#fbf0f2", "#d3c3da"],
  },
};

/** A raised arm from the shoulder over the elbow to the hand, outward and up. */
const ELBOW = [7, -6] as const;
const HAND = [11, -21] as const;
/** Where along the arm the cuff and the hand begin, in pixels from the shoulder. */
const CUFF_FROM = 16.5;
const HAND_FROM = 20;

/** How bright a color is, 0 to 255. */
function light(color: string): number {
  const at = (i: number): number => parseInt(color.slice(i, i + 2), 16);
  return at(1) * 0.3 + at(3) * 0.59 + at(5) * 0.11;
}

/** The color one shade down, for the side of the coat that turns away. */
function darker(color: string): string {
  const at = (i: number): string =>
    Math.round(parseInt(color.slice(i, i + 2), 16) * 0.78)
      .toString(16)
      .padStart(2, "0");
  return `#${at(1)}${at(3)}${at(5)}`;
}

/** How many filled pixels stick out of the body beside the arm's box in this row. */
function widthAt(art: Grid, box: Box, side: -1 | 1, y: number): number {
  let wide = 0;
  for (let i = 0; i < box.w; i++) {
    const x = side < 0 ? box.x + box.w - 1 - i : box.x + i;
    if (art[y]?.[x]) wide = i + 1;
  }
  return wide;
}

/**
 * Takes the hanging arm away and draws the side of the body it covered: from the shoulder in to the
 * waist, then out again to the hem.
 */
function bareSide(out: Grid, art: Grid, box: Box, side: -1 | 1, drape: number): void {
  const bottom = box.y + box.h;
  const hem = Math.max(1, widthAt(art, box, side, bottom));
  const inner = side < 0 ? box.x + box.w : box.x - 1;
  for (let y = box.y; y < bottom; y++) {
    const r = y - box.y;
    const t = r / (box.h - 1);
    const keep = Math.min(box.w, Math.max(0, box.w - 1 - r + drape * 2));
    const wide = Math.max(r < SHOULDER + drape ? keep : 0, 1 + Math.round((hem - 1) * t ** 1.6));
    // The cloth next to the arm: the first color inward that is no outline.
    let cloth = art[y]![inner] ?? OUTLINE;
    for (let i = 0; i < 4 && light(cloth) < 26; i++) cloth = art[y]![inner - side * i] ?? cloth;
    for (let i = 0; i < box.w; i++) {
      const x = inner + side * (i + 1);
      if (i >= wide) out[y]![x + CHEER_ROOM] = null;
      else if (r >= SHOULDER + drape)
        out[y]![x + CHEER_ROOM] = i === wide - 1 && wide > 1 ? darker(cloth) : cloth;
    }
  }
}

/** Draws an arm raised from its shoulder. */
function raise(out: Grid, id: CharacterId, box: Box, side: -1 | 1): void {
  const wear = SLEEVES[id];
  const sx = CHEER_ROOM + (side < 0 ? box.x + box.w - 3 : box.x + 2);
  const sy = box.y + 3;
  const joints = [
    [0, 0],
    [ELBOW[0] * side, ELBOW[1]],
    [HAND[0] * side, HAND[1]],
  ] as const;
  const wide = out[0]!.length;
  const placed = new Map<number, number>();
  for (let y = sy + HAND[1] - 5; y <= sy + 5; y++) {
    for (let x = sx - 17; x <= sx + 17; x++) {
      // The nearest point of the arm, and how far along it that is.
      let best = Infinity;
      let along = 0;
      let dx = 0;
      let dy = 0;
      let start = 0;
      for (let j = 0; j < 2; j++) {
        const [ax, ay] = joints[j]!;
        const [bx, by] = joints[j + 1]!;
        const long = Math.hypot(bx - ax, by - ay);
        const px = x - sx - ax;
        const py = y - sy - ay;
        const t = Math.min(1, Math.max(0, (px * (bx - ax) + py * (by - ay)) / long ** 2));
        const ox = px - (bx - ax) * t;
        const oy = py - (by - ay) * t;
        const off = Math.hypot(ox, oy);
        if (off < best) [best, along, dx, dy] = [off, start + long * t, ox, oy];
        start += long;
      }
      const cuff = along >= CUFF_FROM;
      const hand = along >= HAND_FROM;
      const thick = hand ? 3.1 : cuff ? 4.1 : 3 + (along / CUFF_FROM) * 0.6;
      if (best > thick || y < 0 || x < 0 || x >= wide) continue;
      const lit = (-dx * 0.5 - dy * 0.85) / thick;
      const [bright, dim] = hand ? wear.hand : wear.cuff;
      const sleeve = lit > 0.4 ? wear.hi : lit < -0.35 ? wear.lo : wear.main;
      out[y]![x] = cuff ? (lit < -0.3 ? dim : bright) : sleeve;
      placed.set(y * wide + x, along);
    }
  }
  // An outline where the arm passes over the hair, but none where it grows out of the shoulder.
  for (const [at, along] of placed) {
    if (along < SHOULDER) continue;
    const x = at % wide;
    const y = (at - x) / wide;
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ] as const) {
      if (nx < 0 || ny < 0 || nx >= wide || placed.has(ny * wide + nx)) continue;
      if (out[ny]?.[nx]) out[ny]![nx] = OUTLINE;
    }
  }
}

/** The pixels of a cheering hero. */
export function cheerGrid(id: CharacterId, up: Raised): Grid {
  const rig: Rig = RIG[id];
  const art = picture(id);
  const room = new Array<null>(CHEER_ROOM).fill(null);
  const out: Grid = art.map((row) => [...room, ...row, ...room]);
  const drape = DRAPE[id] ?? 0;
  const left = up === "left" || up === "both";
  const right = up === "right" || up === "both";
  if (left) bareSide(out, art, rig.left, -1, drape);
  if (right) bareSide(out, art, rig.right, 1, drape);
  if (left) raise(out, id, rig.left, -1);
  if (right) raise(out, id, rig.right, 1);
  return out;
}

const cache = new Map<string, HTMLCanvasElement>();

/** A hero after a win, with the arms that are up. */
export function cheerSprite(id: CharacterId, up: Raised): HTMLCanvasElement {
  const key = `${id}:${up}`;
  let sprite = cache.get(key);
  if (!sprite) {
    sprite = bakeGrid(cheerGrid(id, up));
    cache.set(key, sprite);
  }
  return sprite;
}
