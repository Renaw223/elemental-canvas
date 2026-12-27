/** A tiny 3x5 pixel font (digits, capital letters, a few marks) so text stays crisp at 192x108. */

import { packCss } from "./sprites";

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
      const rows = ROWS[upper[i]!] ?? ROWS[" "]!;
      for (let r = 0; r < GLYPH_HEIGHT; r++) {
        for (let c = 0; c < 3; c++) {
          if (rows[r]![c] === "1") {
            ctx.fillRect(x + (i * 4 + c) * scale + offset, y + r * scale + offset, scale, scale);
          }
        }
      }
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
  for (const grow of [edgeOf(scale), 0]) {
    ctx.fillStyle = grow ? edge : color;
    for (let i = 0; i < upper.length; i++) {
      const rows = ROWS[upper[i]!] ?? ROWS[" "]!;
      for (let r = 0; r < GLYPH_HEIGHT; r++) {
        for (let c = 0; c < 3; c++) {
          if (rows[r]![c] !== "1") continue;
          ctx.fillRect(
            x + (i * 4 + c) * scale - grow,
            y + r * scale - grow,
            scale + grow * 2,
            scale + grow * 2,
          );
        }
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
const MAX_PICTURES = 48;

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
  const letters = [...upper].map((ch) => rowsOf(ch, heavy));
  const w = letters.reduce((sum, rows) => sum + (rows[0]!.length + 1) * px, 0) - px + rim * 2;
  const h = Math.max(0, ...letters.map((rows) => rows.length)) * px + rim * 2;
  canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = w > 0 && h > 0 ? canvas.getContext("2d") : null;
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const out = new Uint32Array(image.data.buffer);
  const square = (x: number, y: number, side: number, tone: number): void => {
    for (let r = y; r < y + side; r++) out.fill(tone, r * w + x, r * w + x + side);
  };
  for (const pass of [0, 1]) {
    let left = 0;
    for (const rows of letters) {
      rows.forEach((row, r) => {
        const tone = packCss(pass === 0 ? edge : r < 4 ? color : low);
        for (let c = 0; c < row.length; c++) {
          if (row[c] !== "1") continue;
          if (pass === 0) square(left + c * px, r * px, px + rim * 2, tone);
          else square(rim + left + c * px, rim + r * px, px, tone);
        }
      });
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
 * `color` over their upper rows and `low` under them. `heavy` draws digits in the heavy cut.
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
): void {
  const upper = text.toUpperCase();
  const grown = px + rim * 2;
  // In full strength the same words are one picture. As they fade every square is laid down by itself,
  // since the letters let their dark edge show through.
  if (ctx.globalAlpha === 1 && Number.isInteger(x) && Number.isInteger(y)) {
    const picture = titlePicture(upper, px, color, low, edge, rim, heavy);
    if (picture) {
      const { width, height } = picture;
      ctx.drawImage(picture, (x - rim) / cell, (y - rim) / cell, width / cell, height / cell);
      return;
    }
  }
  for (const pass of [0, 1]) {
    let left = x;
    for (const ch of upper) {
      const rows = rowsOf(ch, heavy);
      const width = rows[0]!.length;
      for (let r = 0; r < rows.length; r++) {
        ctx.fillStyle = pass === 0 ? edge : r < 4 ? color : low;
        for (let c = 0; c < width; c++) {
          if (rows[r]![c] !== "1") continue;
          const gx = left + c * px;
          const gy = y + r * px;
          if (pass === 0)
            ctx.fillRect((gx - rim) / cell, (gy - rim) / cell, grown / cell, grown / cell);
          else ctx.fillRect(gx / cell, gy / cell, px / cell, px / cell);
        }
      }
      left += (width + 1) * px;
    }
  }
}
