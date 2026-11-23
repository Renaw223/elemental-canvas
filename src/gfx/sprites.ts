import { css } from "./color";

/**
 * Pixel sprites built from a few rectangles and then given a one pixel outline, so the art
 * stays easy to tweak in code. Each sprite is baked once into a small canvas and reused.
 */

type Draw = (rect: (color: string, x: number, y: number, w: number, h: number) => void) => void;

const PAD = 1; // room for the outline

function bake(width: number, height: number, outline: string, draw: Draw): HTMLCanvasElement {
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

// Enemy ------------------------------------------------------------------------------------------

/** Body colors per wave: [cloak, shadow, highlight, trim]. Each wave gets a new look. */
const ENEMY_LOOKS: [number, number, number, number][] = [
  [0x3b2a5a, 0x2b1f45, 0x52408a, 0x6b4c9a], // violet
  [0x1f4f5a, 0x143741, 0x2f7080, 0x4fa3b0], // teal
  [0x5a2a35, 0x41202a, 0x7e3b4a, 0xb0505f], // crimson
  [0x2f5a3a, 0x20412a, 0x45804f, 0x6fb06f], // moss
  [0x5a4a2a, 0x41351f, 0x80693a, 0xe0b84f], // gold
];

const enemyCache = new Map<string, HTMLCanvasElement>();

/** The enemy for a wave, 16x24 plus outline. `glow` colors the outline when it carries an aura. */
export function enemySprite(wave: number, glow: number | null, bob: 0 | 1): HTMLCanvasElement {
  const key = `${wave}:${glow ?? "none"}:${bob}`;
  const cached = enemyCache.get(key);
  if (cached) return cached;

  const [cloak, shadow, light, trim] = ENEMY_LOOKS[(wave - 1) % ENEMY_LOOKS.length]!;
  const eye = glow === null ? "#ff5252" : css(glow);
  const y = bob; // the upper body bobs by one pixel
  const sprite = bake(16, 24, glow === null ? "#140d26" : css(glow), (r) => {
    r(css(trim), 3, 0 + y, 2, 3); // horns
    r(css(trim), 11, 0 + y, 2, 3);
    r(css(trim), 3, 2 + y, 10, 8); // head
    r(css(shadow), 4, 5 + y, 8, 4); // face shadow
    r(eye, 5, 6 + y, 2, 2);
    r(eye, 9, 6 + y, 2, 2);
    r(css(shadow), 0, 11 + y, 2, 8); // arms
    r(css(shadow), 14, 11 + y, 2, 8);
    r(css(cloak), 1, 10 + y, 14, 11 - y); // cloak
    r(css(light), 1, 10 + y, 2, 11 - y);
    r(css(trim), 1, 19, 14, 2);
    r(glow === null ? "#ff5252" : css(glow), 7, 12 + y, 2, 3); // chest gem
    r(css(shadow), 3, 21, 4, 3); // feet
    r(css(shadow), 9, 21, 4, 3);
  });
  enemyCache.set(key, sprite);
  return sprite;
}

// Shrine -----------------------------------------------------------------------------------------

const shrineCache = new Map<number, HTMLCanvasElement>();

/** The shrine, 12x18 plus outline. damage is 0 (fresh), 1 (hurt), or 2 (badly hurt). */
export function shrineSprite(damage: 0 | 1 | 2): HTMLCanvasElement {
  const cached = shrineCache.get(damage);
  if (cached) return cached;
  const wall = ["#e8e1d0", "#cfc5ac", "#b0a58d"][damage]!;
  const sprite = bake(12, 18, "#2a1d1d", (r) => {
    r("#b23a48", 4, 0, 4, 2); // roof
    r("#b23a48", 2, 2, 8, 2);
    r("#8e2c3a", 0, 4, 12, 2);
    r(wall, 1, 6, 10, 12); // walls
    r("#b8ad96", 1, 6, 1, 12);
    r("#b8ad96", 10, 6, 1, 12);
    r("#3b2f2f", 4, 11, 4, 7); // door
    if (damage >= 1) r("#7a6f5a", 8, 8, 1, 3); // cracks
    if (damage >= 2) {
      r("#7a6f5a", 3, 7, 1, 2);
      r("#7a6f5a", 7, 13, 2, 1);
    }
  });
  shrineCache.set(damage, sprite);
  return sprite;
}
