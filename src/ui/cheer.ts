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

type Joint = readonly [out: number, down: number];
/** How an arm is held: its elbow and its hand, in pixels from the shoulder. */
export interface Reach {
  elbow: Joint;
  hand: Joint;
}

/** An arm thrown up: outward and up. */
const UP: Reach = { elbow: [7, -6], hand: [11, -21] };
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

/** Draws an arm from its shoulder. `at` is where the hero's box starts in the grid. */
export function raise(
  out: Grid,
  id: CharacterId,
  box: Box,
  side: -1 | 1,
  { elbow, hand: end }: Reach = UP,
  at: readonly [number, number] = [CHEER_ROOM, 0],
): void {
  const wear = SLEEVES[id];
  const sx = at[0] + (side < 0 ? box.x + box.w - 3 : box.x + 2);
  const sy = at[1] + box.y + 3;
  const joints = [
    [0, 0],
    [elbow[0] * side, elbow[1]],
    [end[0] * side, end[1]],
  ] as const;
  const wide = out[0]!.length;
  const placed = new Map<number, number>();
  const top = Math.min(0, elbow[1], end[1]) - 5;
  const foot = Math.max(0, elbow[1], end[1]) + 5;
  const far = Math.max(elbow[0], end[0]) + 6;
  for (let y = sy + top; y <= sy + foot; y++) {
    for (let x = sx - far; x <= sx + far; x++) {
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
      if (best > thick || y < 0 || y >= out.length || x < 0 || x >= wide) continue;
      const lit = (-dx * 0.5 - dy * 0.85) / thick;
      const [bright, dim] = hand ? wear.hand : wear.cuff;
      const sleeve = lit > 0.4 ? wear.hi : lit < -0.35 ? wear.lo : wear.main;
      out[y]![x] = cuff ? (lit < -0.3 ? dim : bright) : sleeve;
      placed.set(y * wide + x, along);
    }
  }
  // An outline where the arm passes over the hair, but none where it grows out of the shoulder.
  for (const [spot, along] of placed) {
    if (along < SHOULDER) continue;
    const x = spot % wide;
    const y = (spot - x) / wide;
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

/** A box of pixels: x, y, width, height. */
type Patch = readonly [number, number, number, number];

/** A face that laughs: the skin over the calm eyes, two closed eyes like small roofs, a mouth. */
interface Joy {
  skin: string;
  line: string;
  blush: string;
  calm: readonly Patch[];
  /** Left end of each eye, and the row of its top. */
  eyes: readonly [number, number, number];
  /** Left end and top row of the mouth. */
  mouth: readonly [number, number];
}

const JOY: Record<CharacterId, Joy> = {
  pyro: {
    skin: "#fddcbd",
    line: "#3a1216",
    blush: "#f0a48c",
    calm: [
      [21, 21, 3, 1],
      [31, 21, 4, 1],
      [31, 22, 2, 3],
    ],
    eyes: [22, 30, 21],
    mouth: [26, 24],
  },
  hydro: {
    skin: "#fce3cc",
    line: "#101a44",
    blush: "#f2b09a",
    calm: [
      [22, 20, 3, 4],
      [31, 20, 4, 4],
    ],
    eyes: [22, 30, 21],
    mouth: [26, 24],
  },
  geo: {
    skin: "#fcdcba",
    line: "#4a2614",
    blush: "#f2ab86",
    calm: [
      [21, 18, 5, 5],
      [31, 18, 4, 5],
    ],
    eyes: [21, 31, 20],
    mouth: [26, 23],
  },
  electro: {
    skin: "#c18c74",
    line: "#1d1026",
    blush: "#ad6a62",
    calm: [
      [22, 19, 3, 3],
      [30, 19, 3, 3],
    ],
    eyes: [22, 30, 20],
    mouth: [26, 23],
  },
  cryo: {
    skin: "#f6eff3",
    line: "#28406f",
    blush: "#eebfd0",
    calm: [
      [22, 16, 3, 4],
      [30, 16, 4, 4],
    ],
    eyes: [22, 30, 18],
    mouth: [26, 21],
  },
};

const MOUTH = { in: "#8c2436", tongue: "#e27b82" };

/** Closes the eyes in a laugh and opens the mouth. */
function laugh(out: Grid, id: CharacterId): void {
  const joy = JOY[id];
  const put = (color: string, x: number, y: number, w = 1, h = 1): void => {
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) out[y + r]![CHEER_ROOM + x + c] = color;
  };
  for (const [x, y, w, h] of joy.calm) put(joy.skin, x, y, w, h);
  const [left, right, top] = joy.eyes;
  for (const x of [left, right]) {
    put(joy.line, x + 1, top, 2);
    put(joy.line, x, top + 1);
    put(joy.line, x + 3, top + 1);
  }
  put(joy.blush, left, top + 3, 2);
  put(joy.blush, right + 2, top + 3, 2);
  const [x, y] = joy.mouth;
  put(MOUTH.in, x, y, 4);
  put(MOUTH.tongue, x + 1, y + 1, 2);
}

/** How the legs take part: both feet apart, or one foot kicked up to its side. */
export type Step = "wide" | "left" | "right";

/** Draws the legs again under the coat: each slants out from the hem, a kicked one comes up too. */
function dance(out: Grid, art: Grid, rig: Rig, step: Step): void {
  const legs = art.length - rig.feet;
  for (let y = rig.feet; y < art.length; y++) out[y]!.fill(null);
  for (const side of [-1, 1] as const) {
    const kicked = step === (side < 0 ? "left" : "right");
    const from = side < 0 ? 0 : rig.mid;
    const to = side < 0 ? rig.mid : art[0]!.length;
    for (let r = 0; r < legs; r++) {
      const shift = side * Math.round(((r + 1) / legs) * (kicked ? 6 : 3));
      const y = rig.feet + r - (kicked ? 4 : 0);
      for (let x = from; x < to; x++) {
        const color = art[rig.feet + r]![x];
        const at = CHEER_ROOM + x + shift;
        if (color && !out[y]![at]) out[y]![at] = color;
      }
    }
  }
}

/** The hero without the arms that are not at rest, the feet apart, and empty columns at the sides. */
export function openGrid(id: CharacterId, up: Raised, step: Step = "wide"): Grid {
  const rig: Rig = RIG[id];
  const art = picture(id);
  const room = new Array<null>(CHEER_ROOM).fill(null);
  const out: Grid = art.map((row) => [...room, ...row, ...room]);
  dance(out, art, rig, step);
  const drape = DRAPE[id] ?? 0;
  if (up === "left" || up === "both") bareSide(out, art, rig.left, -1, drape);
  if (up === "right" || up === "both") bareSide(out, art, rig.right, 1, drape);
  return out;
}

/** The pixels of a cheering hero. */
export function cheerGrid(id: CharacterId, up: Raised, step: Step = "wide"): Grid {
  const { left, right } = RIG[id];
  const out = openGrid(id, up, step);
  laugh(out, id);
  if (up === "left" || up === "both") raise(out, id, left, -1);
  if (up === "right" || up === "both") raise(out, id, right, 1);
  return out;
}

const cache = new Map<string, HTMLCanvasElement>();

/** A hero after a win, with the arms that are up. */
export function cheerSprite(id: CharacterId, up: Raised, step: Step): HTMLCanvasElement {
  const key = `${id}:${up}:${step}`;
  let sprite = cache.get(key);
  if (!sprite) {
    sprite = bakeGrid(cheerGrid(id, up, step));
    cache.set(key, sprite);
  }
  return sprite;
}
