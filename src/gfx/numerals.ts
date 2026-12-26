// Damage numbers and the names over them, at the sprites' pixel size. A letter of the font is only
// 4 to 8 pixels high. Drawn larger as blocks, its pixels would be two to four times as large as those of
// the fighters. So here its corners are cut round on the fine grid, and the letter is shaded like
// a thing in the scene: a lit edge on top, two tones that meet in a dither, a deep foot, a dark rim.
//
// Every word, and every set of ten digits in one color and size, is painted once and kept.

import { BAYER } from "./blast";
import { mix } from "./color";

/** The tones of a letter: its upper half, its lower half, and the rim around it. */
export interface Tones {
  hi: number;
  main: number;
  edge: number;
}

/** Parts of a painted letter. */
export const enum Part {
  None = 0,
  Rim = 1,
  Foot = 2,
  Main = 3,
  High = 4,
  Lit = 5,
}

/**
 * Cuts a letter out of its rows, `px` canvas pixels to a font pixel, with a rim of `rim` pixels all
 * around and one more below. Gives one part for each pixel of a picture of `w` by `h`.
 */
export function cutLetter(
  rows: readonly string[],
  px: number,
  rim: number,
): { w: number; h: number; parts: Uint8Array } {
  const across = rows[0]!.length * px;
  const tall = rows.length * px;
  const w = across + rim * 2;
  const h = tall + rim * 2 + 1;
  const at = (c: number, r: number): number => (rows[r]?.[c] === "1" ? 1 : 0);
  /** Whether a pixel of the fine grid lies in the letter: its font pixels, blended, more than half. */
  const inside = (x: number, y: number): boolean => {
    const u = (x + 0.5) / px - 0.5;
    const v = (y + 0.5) / px - 0.5;
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - c, v - r];
    const top = at(c, r) * (1 - s) + at(c + 1, r) * s;
    const low = at(c, r + 1) * (1 - s) + at(c + 1, r + 1) * s;
    return top * (1 - t) + low * t >= 0.5;
  };
  const parts = new Uint8Array(w * h);
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < across; x++) {
      if (!inside(x, y)) continue;
      // The two tones meet a little above the middle, over a quarter of the height.
      const down = (y + 0.5) / tall;
      const grain = (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16;
      // Strokes of two pixels have no room for edges of their own: only the whole letter has them.
      const thin = px < 3;
      const part = (thin ? y === 0 : !inside(x, y - 1))
        ? Part.Lit
        : (thin ? y === tall - 1 : !inside(x, y + 1) || !inside(x, y + 2))
          ? Part.Foot
          : (down - 0.32) / 0.25 < grain
            ? Part.High
            : Part.Main;
      parts[(y + rim) * w + x + rim] = part;
    }
  }
  const reach = rim * rim + (rim > 1 ? 1 : 0);
  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && parts[y * w + x]! > Part.Rim;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (parts[y * w + x]) continue;
      let near = false;
      for (let j = -rim; j <= rim && !near; j++)
        for (let i = -rim; i <= rim && !near; i++)
          near = i * i + j * j <= reach && (solid(x + i, y + j) || solid(x + i, y + j - 1));
      if (near) parts[y * w + x] = Part.Rim;
    }
  }
  return { w, h, parts };
}

/** Letters painted side by side: where each one starts, and how wide it is, rim included. */
interface Sheet {
  canvas: HTMLCanvasElement;
  at: Map<string, { x: number; w: number }>;
}

const sheets = new Map<string, Sheet | null>();

/** The letters `chars` in one color and size, painted on first use. */
function sheetOf(
  chars: string,
  rowsOf: (ch: string) => readonly string[],
  px: number,
  rim: number,
  tones: Tones,
): Sheet | null {
  const key = `${chars}:${px}:${rim}:${tones.hi}:${tones.main}:${tones.edge}`;
  const have = sheets.get(key);
  if (have !== undefined) return have;
  const letters = [...new Set(chars)].map((ch) => ({ ch, ...cutLetter(rowsOf(ch), px, rim) }));
  const canvas = document.createElement("canvas");
  canvas.width = letters.reduce((sum, l) => sum + l.w, 0);
  canvas.height = Math.max(...letters.map((l) => l.h));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    sheets.set(key, null);
    return null;
  }
  const color: Record<Part, number> = {
    [Part.None]: 0,
    [Part.Rim]: tones.edge,
    [Part.Foot]: mix(tones.main, tones.edge, 0.26),
    [Part.Main]: tones.main,
    [Part.High]: tones.hi,
    [Part.Lit]: mix(tones.hi, 0xffffff, 0.7),
  };
  const at: Sheet["at"] = new Map();
  let left = 0;
  for (const { ch, w, h, parts } of letters) {
    const image = ctx.createImageData(w, h);
    parts.forEach((part, i) => {
      if (part === Part.None) return;
      const rgb = color[part as Part];
      image.data.set([(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255], i * 4);
    });
    ctx.putImageData(image, left, 0);
    at.set(ch, { x: left, w });
    left += w;
  }
  const sheet = { canvas, at };
  sheets.set(key, sheet);
  return sheet;
}

/**
 * Draws a text with the top left corner of its first letter on canvas pixel (x, y), the rim outside
 * of it, while the context draws in cells of `cell` canvas pixels. `chars` are the letters painted
 * together: all that a text of this kind may need.
 */
export function drawCut(
  ctx: CanvasRenderingContext2D,
  text: string,
  chars: string,
  rowsOf: (ch: string) => readonly string[],
  x: number,
  y: number,
  px: number,
  cell: number,
  tones: Tones,
  rim: number,
): void {
  const sheet = sheetOf(chars, rowsOf, px, rim, tones);
  if (!sheet) return;
  const { height } = sheet.canvas;
  let left = x;
  for (const ch of text) {
    const from = sheet.at.get(ch);
    if (!from) continue;
    ctx.drawImage(
      sheet.canvas,
      from.x,
      0,
      from.w,
      height,
      (left - rim) / cell,
      (y - rim) / cell,
      from.w / cell,
      height / cell,
    );
    left += from.w - rim * 2 + px;
  }
}
