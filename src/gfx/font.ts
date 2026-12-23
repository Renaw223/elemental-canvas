/** A tiny 3x5 pixel font (digits, capital letters, a few marks) so text stays crisp at 192x108. */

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
