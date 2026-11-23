import { css, mix } from "./color";
import { THEME } from "./palette";

/**
 * Pixel sprites built from a few rectangles and then given a one pixel outline, so the art
 * stays easy to tweak in code. Each sprite is baked once into a small canvas and reused.
 */

export type Draw = (
  rect: (color: string, x: number, y: number, w: number, h: number) => void,
) => void;

const PAD = 1; // room for the outline

export function bake(
  width: number,
  height: number,
  outline: string,
  draw: Draw,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width + PAD * 2;
  canvas.height = height + PAD * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not supported");

  draw((color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + PAD, y + PAD, w, h);
  });

  // Outline pass: every empty pixel next to a filled one gets the outline color.
  const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const out = ctx.createImageData(src.width, src.height);
  out.data.set(src.data);
  const alpha = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= src.width || y >= src.height
      ? 0
      : src.data[(y * src.width + x) * 4 + 3]!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(outline.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if (alpha(x, y) > 0) continue;
      if (alpha(x - 1, y) || alpha(x + 1, y) || alpha(x, y - 1) || alpha(x, y + 1)) {
        const i = (y * src.width + x) * 4;
        out.data[i] = r;
        out.data[i + 1] = g;
        out.data[i + 2] = b;
        out.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(out, 0, 0);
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

// Enemy ------------------------------------------------------------------------------------------

/** Accent color of each wave's enemy (lining, crystals, eyes): violet, teal, rose, jade, gold. */
const ENEMY_ACCENTS = [0x9a78e0, 0x45b0be, 0xe0607e, 0x55b890, 0xe3b855];

const enemyCache = new Map<string, HTMLCanvasElement>();

/**
 * A tall hooded herald in a flowing cloak, 16x24 plus outline. Floating crystals circle it.
 * `glow` tints the outline and the eyes when the enemy carries an aura.
 */
export function enemySprite(
  wave: number,
  glow: number | null,
  bob: 0 | 1,
  flash = false,
): HTMLCanvasElement {
  if (flash) return whiteVersion(`enemy:${wave}:${bob}`, () => enemySprite(wave, glow, bob));
  const key = `${wave}:${glow ?? "none"}:${bob}`;
  const cached = enemyCache.get(key);
  if (cached) return cached;

  const accent = ENEMY_ACCENTS[(wave - 1) % ENEMY_ACCENTS.length]!;
  const cloak = "#2a3150";
  const cloakLight = "#3f4b78";
  const trim = "#cfd8ec";
  const mask = "#eef0f6";
  const maskShade = "#c9cfde";
  const eye = css(glow ?? mix(accent, 0xffffff, 0.35));
  const lining = css(accent);
  const y = bob; // the upper body bobs by one pixel
  const sy = 1 - bob; // the crystals bob the other way

  const sprite = bake(16, 24, glow === null ? "#10152b" : css(glow), (r) => {
    // Hood and mask
    r(cloak, 5, 0 + y, 6, 2);
    r(cloak, 4, 2 + y, 8, 7);
    r(cloakLight, 4, 2 + y, 1, 7);
    r(mask, 6, 3 + y, 4, 5);
    r(maskShade, 6, 7 + y, 4, 1);
    r(eye, 6, 5 + y, 1, 1);
    r(eye, 9, 5 + y, 1, 1);
    r(trim, 7, 1 + y, 2, 1); // crest

    // Shoulders and mantle
    r(trim, 2, 9 + y, 12, 1);
    r(cloak, 2, 10 + y, 12, 3);
    r(cloakLight, 2, 10 + y, 1, 3);

    // Arms folded in the cloak
    r(cloakLight, 1, 11 + y, 1, 6);
    r(cloak, 14, 11 + y, 1, 6);

    // Robe
    r(cloak, 3, 13 + y, 10, 4);
    r(cloak, 2, 17, 12, 3);
    r(cloakLight, 2, 17, 1, 3);
    r(lining, 7, 13 + y, 2, 7 - y); // sash
    r(trim, 7, 14 + y, 2, 1);
    r(css(glow ?? accent), 7, 11 + y, 2, 2); // chest gem

    // Tattered hem
    for (let x = 1; x < 15; x++) r(cloak, x, 20, 1, 2 + (x % 3));

    // Floating crystals
    r(lining, 0, 12 + sy, 2, 3);
    r(trim, 0, 12 + sy, 1, 1);
    r(lining, 14, 15 + sy, 2, 3);
    r(trim, 14, 15 + sy, 1, 1);
  });
  enemyCache.set(key, sprite);
  return sprite;
}

// Shrine -----------------------------------------------------------------------------------------

const shrineCache = new Map<number, HTMLCanvasElement>();

/** A small marble shrine with a teal roof, 12x18 plus outline. damage is 0, 1, or 2. */
export function shrineSprite(damage: 0 | 1 | 2, flash = false): HTMLCanvasElement {
  if (flash) return whiteVersion(`shrine:${damage}`, () => shrineSprite(damage));
  const cached = shrineCache.get(damage);
  if (cached) return cached;
  const marble = ["#f1ece1", "#d9d2c2", "#bdb5a4"][damage]!;
  const shade = "#c4bcab";
  const gold = css(THEME.ui.gold);
  const sprite = bake(12, 18, "#1c2a30", (r) => {
    // Roof in three tiers
    r("#3f7c85", 4, 0, 4, 2);
    r("#3f7c85", 2, 2, 8, 2);
    r("#2e5f6a", 0, 4, 12, 2);
    r(gold, 0, 6, 12, 1); // trim under the roof
    // Walls with gold-capped pillars
    r(marble, 1, 7, 10, 11);
    r(shade, 1, 7, 1, 11);
    r(shade, 10, 7, 1, 11);
    r(gold, 1, 7, 1, 1);
    r(gold, 10, 7, 1, 1);
    // Door with a glowing seal
    r("#24323a", 4, 11, 4, 7);
    r(gold, 5, 12, 2, 2);
    if (damage >= 1) r("#8a8270", 8, 9, 1, 3);
    if (damage >= 2) {
      r("#8a8270", 3, 8, 1, 2);
      r("#8a8270", 7, 14, 2, 1);
    }
  });
  shrineCache.set(damage, sprite);
  return sprite;
}
