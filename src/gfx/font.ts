/** A tiny 3x5 pixel font (digits, capital letters, a few marks) so text stays crisp at 192x108. */

import { CONFIG } from "../config";
import { packCss } from "./sprites";

/** The three fonts of this file, as part of the key of a letter that is ready to draw. */
const SMALL = 0;
const TITLE = 1;
const HEAVY = 2;

const ROWS: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  A: ["010", "101", "111", "101", "101"],
  B: ["110", "101", "110", "101", "110"],
  C: ["011", "100", "100", "100", "011"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  F: ["111", "100", "110", "100", "100"],
  G: ["011", "100", "101", "101", "011"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  J: ["001", "001", "001", "101", "010"],
  K: ["101", "101", "110", "101", "101"],
  L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"],
  N: ["110", "101", "101", "101", "101"],
  O: ["010", "101", "101", "101", "010"],
  P: ["110", "101", "110", "100", "100"],
  Q: ["010", "101", "101", "111", "011"],
  R: ["110", "101", "110", "101", "101"],
  S: ["011", "100", "010", "001", "110"],
  T: ["111", "010", "010", "010", "010"],
  U: ["101", "101", "101", "101", "111"],
  V: ["101", "101", "101", "101", "010"],
  W: ["101", "101", "111", "111", "101"],
  X: ["101", "101", "010", "101", "101"],
  Y: ["101", "101", "010", "010", "010"],
  Z: ["111", "001", "010", "100", "111"],
  "-": ["000", "000", "111", "000", "000"],
  "+": ["000", "010", "111", "010", "000"],
  "!": ["010", "010", "010", "000", "010"],
  " ": ["000", "000", "000", "000", "000"],
};

export const GLYPH_HEIGHT = 5;

/** Width in pixels of the text (3 per letter plus 1 gap). Unknown characters count as spaces. */
export function textWidth(text: string, scale = 1): number {
  return Math.max(0, text.length * 4 - 1) * scale;
}

/**
 * Shapes made of squares are drawn as few rectangles, found once for each letter: a call to the canvas
 * costs far more than the pixels it fills. Four numbers to a rectangle: x, y, width and height.
 */
type Boxes = readonly number[];

/** Covers every cell of a grid that holds at least `least` with rectangles that do not overlap. */
function boxesOf(cells: Uint8Array, w: number, h: number, least: number): number[] {
  const open = cells.map((n) => (n >= least ? 1 : 0));
  const out: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!open[y * w + x]) continue;
      let wide = 1;
      while (x + wide < w && open[y * w + x + wide]) wide++;
      let tall = 1;
      const free = (r: number): boolean => {
        for (let u = x; u < x + wide; u++) if (!open[r * w + u]) return false;
        return true;
      };
      while (y + tall < h && free(y + tall)) tall++;
      for (let r = y; r < y + tall; r++) open.fill(0, r * w + x, r * w + x + wide);
      out.push(x, y, wide, tall);
    }
  return out;
}

/** The ink of a letter between two of its rows, one unit to a font pixel. */
function inkOf(rows: readonly string[], from = 0, to = rows.length): Boxes {
  const w = rows[0]!.length;
  const cells = new Uint8Array(w * rows.length);
  for (let r = from; r < Math.min(to, rows.length); r++)
    for (let c = 0; c < w; c++) if (rows[r]![c] === "1") cells[r * w + c] = 1;
  return boxesOf(cells, w, rows.length, 1);
}

/**
 * The dark edge of a letter: each of its font pixels, `px` units wide, grown by `rim` on every side.
 * Neighbours cover each other, which shows where the edge is see-through, so there is one set of
 * rectangles for all that is covered, one for what is covered twice, and so on. The first set alone
 * is the whole edge in full strength. The corner of the first one lies `rim` units up and left.
 */
function edgeBoxes(rows: readonly string[], px: number, rim: number): readonly Boxes[] {
  const w = rows[0]!.length * px + rim * 2;
  const h = rows.length * px + rim * 2;
  const cells = new Uint8Array(w * h);
  const side = px + rim * 2;
  let most = 0;
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== "1") continue;
      for (let y = r * px; y < r * px + side; y++)
        for (let x = c * px; x < c * px + side; x++) most = Math.max(most, ++cells[y * w + x]!);
    }
  });
  return Array.from({ length: most }, (_, n) => boxesOf(cells, w, h, n + 1));
}

/** What a letter is made of, found once for each letter and size. */
interface Cut {
  /** The upper and the lower part of its ink, which may have two tones. */
  upper: Boxes;
  lower: Boxes;
  edge: readonly Boxes[];
}

/** Rows of a letter that take the upper tone. */
const UPPER_ROWS = 4;
const cuts = new Map<string, Map<number, Cut>>();

function cutOf(ch: string, rows: readonly string[], px: number, rim: number, font: number): Cut {
  let sizes = cuts.get(ch);
  if (!sizes) cuts.set(ch, (sizes = new Map()));
  const key = (px * 64 + rim) * 4 + font;
  let cut = sizes.get(key);
  if (!cut) {
    const upper = inkOf(rows, 0, UPPER_ROWS);
    cut = { upper, lower: inkOf(rows, UPPER_ROWS), edge: rim ? edgeBoxes(rows, px, rim) : [] };
    sizes.set(key, cut);
  }
  return cut;
}

/** Fills rectangles whose corner lies at (x, y), with units of `u`. */
function fillBoxes(
  ctx: CanvasRenderingContext2D,
  boxes: Boxes,
  x: number,
  y: number,
  u: number,
): void {
  for (let i = 0; i < boxes.length; i += 4)
    ctx.fillRect(x + boxes[i]! * u, y + boxes[i + 1]! * u, boxes[i + 2]! * u, boxes[i + 3]! * u);
}

/** Fills the edge of a letter: once in full strength, and as often as it is covered as it fades. */
function fillEdge(
  ctx: CanvasRenderingContext2D,
  edge: readonly Boxes[],
  x: number,
  y: number,
  u: number,
): void {
  const n = ctx.globalAlpha === 1 ? 1 : edge.length;
  for (let k = 0; k < n && k < edge.length; k++) fillBoxes(ctx, edge[k]!, x, y, u);
}

/** Draws text with a shadow. (x, y) is the top-left corner. scale makes every pixel bigger. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  shadow = "#0b0f1a",
  scale = 1,
): void {
  const upper = text.toUpperCase();
  // Shadow first (shifted by one text pixel), then the text on top.
  for (const offset of [scale, 0]) {
    ctx.fillStyle = offset === 0 ? color : shadow;
    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i]!;
      const cut = cutOf(ch, ROWS[ch] ?? ROWS[" "]!, 1, 0, SMALL);
      fillBoxes(ctx, cut.upper, x + i * 4 * scale + offset, y + offset, scale);
      fillBoxes(ctx, cut.lower, x + i * 4 * scale + offset, y + offset, scale);
    }
  }
}

/**
 * The width of the dark edge around outlined text, in cells: about half a letter pixel, on whole
 * canvas pixels (a quarter cell), never thinner than one canvas pixel or thicker than three.
 */
export function edgeOf(scale: number): number {
  return Math.min(0.75, Math.max(0.25, Math.round(scale * 2) / 4));
}

/**
 * Draws text with a dark edge on every side, so it reads on any background: each pixel of a letter
 * is first drawn a little larger all around in the dark color, then the letter goes on top.
 */
export function drawOutlined(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  edge = "#0b0f1a",
): void {
  const upper = text.toUpperCase();
  // The edge is found on whole canvas pixels: that is what every size of it lies on.
  const S = CONFIG.grid.renderScale;
  const rim = edgeOf(scale) * S;
  for (const pass of [0, 1]) {
    ctx.fillStyle = pass === 0 ? edge : color;
    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i]!;
      const cut = cutOf(ch, ROWS[ch] ?? ROWS[" "]!, scale * S, rim, SMALL);
      const left = x + i * 4 * scale;
      if (pass === 0) fillEdge(ctx, cut.edge, left - rim / S, y - rim / S, 1 / S);
      else {
        fillBoxes(ctx, cut.upper, left, y, scale);
        fillBoxes(ctx, cut.lower, left, y, scale);
      }
    }
  }
}

/**
 * A 5x7 pixel font for titles (the name of a skill), drawn with one font pixel on `px` canvas
 * pixels, so it is finer than the 3x5 font scaled up. Letters are as wide as their ink, plus one
 * font pixel between them.
 */
const TITLE_ROWS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["111", "010", "010", "010", "010", "010", "111"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["010", "110", "010", "010", "010", "010", "111"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "-": ["000", "000", "000", "111", "000", "000", "000"],
  "!": ["1", "1", "1", "1", "1", "0", "1"],
  ".": ["0", "0", "0", "0", "0", "0", "1"],
  "'": ["1", "1", "0", "0", "0", "0", "0"],
  " ": ["000", "000", "000", "000", "000", "000", "000"],
};

export const TITLE_HEIGHT = 7;

/** Heavy digits, 6x8 with strokes two font pixels wide: the damage numbers. */
const NUMERAL_ROWS: Record<string, string[]> = {
  "0": ["011110", "111111", "110011", "110011", "110011", "110011", "111111", "011110"],
  "1": ["0011", "0111", "1111", "0011", "0011", "0011", "0011", "0011"],
  "2": ["111110", "111111", "000011", "011111", "111110", "110000", "111111", "111111"],
  "3": ["111110", "111111", "000011", "001111", "001111", "000011", "111111", "111110"],
  "4": ["110011", "110011", "110011", "111111", "111111", "000011", "000011", "000011"],
  "5": ["111111", "111111", "110000", "111110", "111111", "000011", "111111", "111110"],
  "6": ["011111", "111111", "110000", "111110", "111111", "110011", "111111", "011110"],
  "7": ["111111", "111111", "000011", "000111", "001110", "001100", "001100", "001100"],
  "8": ["011110", "111111", "110011", "011110", "111111", "110011", "111111", "011110"],
  "9": ["011110", "111111", "110011", "111111", "011111", "000011", "111111", "111110"],
};

export const NUMERAL_HEIGHT = 8;

/** The picture of a letter of the title font, or of a heavy digit. */
function rowsOf(ch: string, heavy: boolean): string[] {
  return (heavy ? NUMERAL_ROWS[ch] : undefined) ?? TITLE_ROWS[ch] ?? TITLE_ROWS[" "]!;
}

/**
 * Width in canvas pixels of a title drawn `px` canvas pixels to a font pixel, outline left out.
 * `heavy` counts digits in the heavy cut.
 */
export function titleWidth(text: string, px: number, heavy = false): number {
  let w = 0;
  for (const ch of text.toUpperCase()) w += (rowsOf(ch, heavy)[0]!.length + 1) * px;
  return Math.max(0, w - px);
}

/** The titles and numbers on screen lately, the oldest first. */
const pictures = new Map<string, HTMLCanvasElement>();
const MAX_PICTURES = 64;

/** A title in full strength, painted once: a number stands for a second and is drawn 60 times. */
function titlePicture(
  upper: string,
  px: number,
  color: string,
  low: string,
  edge: string,
  rim: number,
  heavy: boolean,
): HTMLCanvasElement | null {
  const key = `${upper}|${px}|${color}|${low}|${edge}|${rim}|${heavy}`;
  let canvas = pictures.get(key);
  if (canvas) return canvas;
  if (typeof document === "undefined") return null;
  const w = titleWidth(upper, px, heavy) + rim * 2;
  const h = (heavy ? NUMERAL_HEIGHT : TITLE_HEIGHT) * px + rim * 2;
  if (upper.length === 0) return null;
  canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const out = new Uint32Array(image.data.buffer);
  const fill = (boxes: Boxes, x: number, y: number, u: number, tone: number): void => {
    for (let i = 0; i < boxes.length; i += 4) {
      const from = x + boxes[i]! * u;
      const to = from + boxes[i + 2]! * u;
      const top = y + boxes[i + 1]! * u;
      for (let r = top; r < top + boxes[i + 3]! * u; r++) out.fill(tone, r * w + from, r * w + to);
    }
  };
  const [rimTone, high, deep] = [packCss(edge), packCss(color), packCss(low)];
  for (const pass of [0, 1]) {
    let left = 0;
    for (const ch of upper) {
      const rows = rowsOf(ch, heavy);
      const cut = cutOf(ch, rows, px, rim, heavy ? HEAVY : TITLE);
      if (pass === 0) {
        if (cut.edge[0]) fill(cut.edge[0], left, 0, 1, rimTone);
      } else {
        fill(cut.upper, rim + left, rim, px, high);
        fill(cut.lower, rim + left, rim, px, deep);
      }
      left += (rows[0]!.length + 1) * px;
    }
  }
  ctx.putImageData(image, 0, 0);
  if (pictures.size >= MAX_PICTURES) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, canvas);
  return canvas;
}

/**
 * Draws a title with its top left corner on canvas pixel (x, y), while the context draws in cells
 * of `cell` canvas pixels: a dark edge of `rim` canvas pixels all around, then the letters, in
 * `color` over their upper rows and `low` under them. `heavy` draws digits in the heavy cut. `brief`
 * is for words that change again within a few frames: they are not worth a picture of their own.
 */
export function drawTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  px: number,
  cell: number,
  color: string,
  low = color,
  edge = "#0b0f1a",
  rim = 1,
  heavy = false,
  brief = false,
): void {
  const upper = text.toUpperCase();
  const font = heavy ? HEAVY : TITLE;
  // In full strength the same words are one picture. As they fade every letter is laid down by itself,
  // since the letters let their dark edge show through.
  if (!brief && ctx.globalAlpha === 1 && Number.isInteger(x) && Number.isInteger(y)) {
    const picture = titlePicture(upper, px, color, low, edge, rim, heavy);
    if (picture) {
      const { width, height } = picture;
      ctx.drawImage(picture, (x - rim) / cell, (y - rim) / cell, width / cell, height / cell);
      return;
    }
  }
  // The dark edges of all letters first, then the letters.
  for (const pass of [0, 1]) {
    let left = x;
    for (const ch of upper) {
      const rows = rowsOf(ch, heavy);
      const cut = cutOf(ch, rows, px, rim, font);
      if (pass === 0) {
        ctx.fillStyle = edge;
        fillEdge(ctx, cut.edge, (left - rim) / cell, (y - rim) / cell, 1 / cell);
      } else {
        ctx.fillStyle = color;
        fillBoxes(ctx, cut.upper, left / cell, y / cell, px / cell);
        ctx.fillStyle = low;
        fillBoxes(ctx, cut.lower, left / cell, y / cell, px / cell);
      }
      left += (rows[0]!.length + 1) * px;
    }
  }
}
