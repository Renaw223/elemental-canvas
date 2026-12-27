import { css, pack } from "./color";
import { THEME } from "./palette";
import { rememberPixels } from "./standout";

/**
 * Pixel sprites built from a few rectangles and then given a one pixel outline, so the art
 * stays easy to tweak in code. Each sprite is baked once into a small canvas and reused.
 */

export type Draw = (
  rect: (color: string, x: number, y: number, w: number, h: number) => void,
) => void;

const PAD = 1; // room for the outline

/** Colors of the form "#rrggbb" as packed pixels, each worked out once. */
const packed = new Map<string, number>();
export function packCss(color: string): number {
  let p = packed.get(color);
  if (p === undefined) packed.set(color, (p = pack(parseInt(color.slice(1), 16))));
  return p;
}

/**
 * Paints a sprite into its pixels directly: asking the canvas for them would cost more than the
 * whole picture, and a new pose or a new angle of a weapon is needed in the middle of a fight.
 * `litLater` keeps the pixels for a figure whose edges get the light of the land (standout.ts).
 */
export function bake(
  width: number,
  height: number,
  outline: string,
  draw: Draw,
  litLater = false,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width + PAD * 2;
  canvas.height = height + PAD * 2;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas is not supported");

  const image = ctx.createImageData(canvas.width, canvas.height);
  const out = new Uint32Array(image.data.buffer);
  const [W, H] = [canvas.width, canvas.height];
  draw((color, x, y, w, h) => {
    const p = packCss(color);
    const [x0, x1] = [Math.max(0, x + PAD), Math.min(W, x + PAD + w)];
    const y1 = Math.min(H, y + PAD + h);
    for (let row = Math.max(0, y + PAD); row < y1; row++)
      for (let i = row * W + x0; i < row * W + x1; i++) out[i] = p;
  });

  // Outline pass: every empty pixel next to a filled one gets the outline color.
  const src = out.slice();
  const ink = packCss(outline);
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      if (src[i]) continue;
      if (
        (x > 0 && src[i - 1]) ||
        (x < W - 1 && src[i + 1]) ||
        (y > 0 && src[i - W]) ||
        (y < H - 1 && src[i + W])
      )
        out[i] = ink;
    }
  }
  ctx.putImageData(image, 0, 0);
  if (litLater) rememberPixels(canvas, image);
  return canvas;
}

// Hit flash --------------------------------------------------------------------------------------

const whiteCache = new Map<string, HTMLCanvasElement>();

/** The same sprite with every filled pixel turned white, shown for a few frames after a hit. */
function whiteVersion(key: string, source: () => HTMLCanvasElement): HTMLCanvasElement {
  const cached = whiteCache.get(key);
  if (cached) return cached;
  const src = source();
  const canvas = document.createElement("canvas");
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  whiteCache.set(key, canvas);
  return canvas;
}

// Shrine -----------------------------------------------------------------------------------------

const shrineCache = new Map<number, HTMLCanvasElement>();

/**
 * The shrine tower: two teal roofs, a lantern window, marble walls, and a stepped base, 18x34
 * plus outline. damage is 0, 1, or 2.
 */
export function shrineSprite(damage: 0 | 1 | 2, flash = false): HTMLCanvasElement {
  if (flash) return whiteVersion(`shrine:${damage}`, () => shrineSprite(damage));
  const cached = shrineCache.get(damage);
  if (cached) return cached;
  const marble = ["#f1ece1", "#d9d2c2", "#bdb5a4"][damage]!;
  const shade = "#c4bcab";
  const stone = "#a79e8c";
  const roof = "#3f7c85";
  const roofDark = "#2e5f6a";
  const dark = "#24323a";
  const crack = "#7a7262";
  const gold = css(THEME.ui.gold);
  const sprite = bake(18, 34, "#1c2a30", (r) => {
    // Top roof: a pointed cap in tiers
    r(gold, 8, 0, 2, 1);
    r(roof, 7, 1, 4, 2);
    r(roof, 5, 3, 8, 2);
    r(roofDark, 3, 5, 12, 2);
    r(gold, 3, 7, 12, 1);
    // Upper room with an arched lantern window
    r(marble, 5, 8, 8, 6);
    r(shade, 5, 8, 1, 6);
    r(shade, 12, 8, 1, 6);
    r(dark, 8, 9, 2, 1);
    r(dark, 7, 10, 4, 4);
    r(gold, 8, 11, 2, 2);
    // Middle roof, wider than the top one
    r(roof, 3, 14, 12, 2);
    r(roofDark, 0, 16, 18, 2);
    r(gold, 1, 18, 16, 1);
    // Main walls with gold-capped pillars, two slit windows, and the door
    r(marble, 2, 19, 14, 12);
    r(shade, 2, 19, 2, 12);
    r(shade, 14, 19, 2, 12);
    r(gold, 2, 19, 2, 1);
    r(gold, 14, 19, 2, 1);
    r(dark, 5, 21, 2, 3);
    r(dark, 11, 21, 2, 3);
    r(dark, 7, 25, 4, 6);
    r(dark, 8, 24, 2, 1);
    r(gold, 8, 26, 2, 2);
    // Stepped base
    r(shade, 1, 31, 16, 1);
    r(stone, 0, 32, 18, 2);
    if (damage >= 1) {
      r(crack, 12, 21, 1, 3);
      r(crack, 13, 24, 1, 3);
      r(crack, 6, 11, 1, 2);
    }
    if (damage >= 2) {
      r(crack, 4, 24, 1, 4);
      r(crack, 5, 28, 2, 1);
      r(crack, 9, 19, 1, 3);
      r(crack, 11, 8, 1, 3);
      r(dark, 3, 16, 2, 2);
    }
  });
  shrineCache.set(damage, sprite);
  return sprite;
}
