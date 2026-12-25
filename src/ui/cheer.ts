// The party after a win. The arms go up and out in a V, and the side of the coat that an arm covered
// is drawn in behind it, so that nobody is cut off in a straight line where the arm used to hang.

import {
  OUTLINE,
  RIG,
  SPARK,
  bakeGrid,
  picture,
  type Box,
  type Grid,
  type Rig,
} from "../gfx/heroes";
import type { CharacterId } from "../game/party/characters";

/** Which arms are up. */
export type Raised = "none" | "left" | "right" | "both";

/** A raised arm reaches a little higher than it hangs low, and leans out by this much per row. */
const REACH = 1.25;
const LEAN = 0.34;
/** Rows of the shoulder that stay with the body, and rows of an arm that melt into it. */
const SHOULDER = 4;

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
function bareSide(out: Grid, art: Grid, box: Box, side: -1 | 1): void {
  const bottom = box.y + box.h;
  const hem = Math.max(1, widthAt(art, box, side, bottom));
  const inner = side < 0 ? box.x + box.w : box.x - 1;
  for (let y = box.y; y < bottom; y++) {
    const r = y - box.y;
    const t = r / (box.h - 1);
    const keep = Math.max(0, box.w - 1 - r);
    const wide = Math.max(r < SHOULDER ? keep : 0, 1 + Math.round((hem - 1) * t ** 1.6));
    // The cloth next to the arm: the first color inward that is no outline.
    let cloth = art[y]![inner] ?? OUTLINE;
    for (let i = 0; i < 4 && light(cloth) < 26; i++) cloth = art[y]![inner - side * i] ?? cloth;
    for (let i = 0; i < box.w; i++) {
      const x = inner + side * (i + 1);
      if (i >= wide) out[y]![x] = null;
      else if (r >= SHOULDER) out[y]![x] = i === wide - 1 && wide > 1 ? darker(cloth) : cloth;
    }
  }
}

/** Draws the arm raised from its shoulder and returns the middle of its hand. */
function raise(out: Grid, art: Grid, box: Box, side: -1 | 1): [number, number] {
  const tall = Math.round(box.h * REACH);
  const foot = box.y + SHOULDER;
  const placed = new Map<number, number>();
  const wide = out[0]!.length;
  for (let r = 0; r < tall; r++) {
    const from = box.y + Math.min(box.h - 1, Math.floor(r / REACH));
    const shift = side * Math.round(r * LEAN);
    for (let c = 0; c < box.w; c++) {
      const color = art[from]![box.x + c];
      const x = box.x + c + shift;
      const y = foot - r;
      if (!color || x < 0 || x >= wide || y < 0) continue;
      out[y]![x] = color;
      placed.set(y * wide + x, r);
    }
  }
  // An outline where the arm passes over the hair, but none where it grows out of the shoulder.
  for (const [at, r] of placed) {
    if (r < SHOULDER + 2) continue;
    const x = at % wide;
    const y = (at - x) / wide;
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
    ] as const) {
      if (nx < 0 || ny < 0 || nx >= wide || placed.has(ny * wide + nx)) continue;
      if (out[ny]![nx]) out[ny]![nx] = OUTLINE;
    }
  }
  const middle = box.x + Math.floor(box.w / 2) + side * Math.round((tall - 1) * LEAN);
  return [middle, foot - tall + 1];
}

/** A small diamond with a bright core, in the hero's element, over a raised hand. */
function spark(out: Grid, id: CharacterId, [cx, cy]: [number, number]): void {
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      const row = out[cy + dy];
      if (d > 3 || !row || cx + dx < 0 || cx + dx >= row.length) continue;
      row[cx + dx] = d <= 1 ? "#ffffff" : d <= 2 ? SPARK[id].hi : SPARK[id].main;
    }
  }
}

/** The pixels of a cheering hero. */
export function cheerGrid(id: CharacterId, up: Raised): Grid {
  const rig: Rig = RIG[id];
  const art = picture(id);
  const out = art.map((row) => row.slice());
  const left = up === "left" || up === "both";
  const right = up === "right" || up === "both";
  if (left) bareSide(out, art, rig.left, -1);
  if (right) bareSide(out, art, rig.right, 1);
  const hands: [number, number][] = [];
  if (left) hands.push(raise(out, art, rig.left, -1));
  if (right) hands.push(raise(out, art, rig.right, 1));
  const hand = hands[hands.length - 1];
  if (hand) spark(out, id, [hand[0], hand[1] - 4]);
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
