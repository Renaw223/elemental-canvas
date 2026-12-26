/**
 * The second shot of the boss card: as the name is written, the camera stands close to the boss,
 * whose face turns up in front of the eclipse. The pictures are cut by tools/boss-closeups.py;
 * the light of the eclipse is put on their edges here.
 */

import bruteUrl from "../assets/bosses/brute.png";
import dragonUrl from "../assets/bosses/dragon.png";
import drakeUrl from "../assets/bosses/drake.png";
import heraldUrl from "../assets/bosses/herald.png";
import phantomUrl from "../assets/bosses/phantom.png";
import slimeUrl from "../assets/bosses/slime.png";
import wispUrl from "../assets/bosses/wisp.png";
import witchUrl from "../assets/bosses/witch.png";
import type { BossKind } from "../game/battle/enemies";

const URLS: Record<BossKind, string> = {
  herald: heraldUrl,
  wisp: wispUrl,
  brute: bruteUrl,
  drake: drakeUrl,
  phantom: phantomUrl,
  slime: slimeUrl,
  witch: witchUrl,
  dragon: dragonUrl,
};

/**
 * The size of the pictures, and the column the faces stand in or near (tools/boss-closeups.py). The sky, the
 * eclipse and the dark are painted on the same pixels.
 */
export const CLOSE = { w: 420, h: 180, face: 189 } as const;
/** The eclipse behind the head: its middle, from the face and from the top, and its disc. */
export const NEAR_SUN = { dx: 22, y: 75, r: 65 } as const;

const pictures = new Map<BossKind, HTMLImageElement>();

function pictureOf(kind: BossKind): HTMLImageElement {
  let img = pictures.get(kind);
  if (!img) {
    img = new Image();
    img.src = URLS[kind];
    pictures.set(kind, img);
  }
  return img;
}

/** Starts to load the picture of a boss, or tells whether it is there. */
export function closeupReady(kind: BossKind): boolean {
  const img = pictureOf(kind);
  return img.complete && img.naturalWidth > 0;
}

/** Resolves once the picture is there, or once it is clear that it will not come. */
export async function loadCloseup(kind: BossKind): Promise<void> {
  try {
    await pictureOf(kind).decode();
  } catch {
    // The card stays with its first shot; the next one asks for the picture again.
    if (!closeupReady(kind)) pictures.delete(kind);
  }
}

/** Where the rings of light around the eclipse end, in pixels from its edge. */
const RINGS = [5, 12, 21, 32, 45, 60, 77, 96, 118, 144, 174];

/** The light around the eclipse in flat rings, 1 at its edge, 0 far away: `far` pixels from the edge. */
export function nearAir(far: number): number {
  const ring = RINGS.findIndex((r) => far < r);
  return ring < 0 ? 0 : 1 - ring / RINGS.length;
}

/** How dark it is under the words, 0 to 1. `tall`: they stand below the picture, not beside it. */
export function nearDusk(x: number, y: number, tall: boolean): number {
  // Beside the words the body of the boss stays in the light down to the edge.
  const beside = Math.min(1, Math.max(0, (CLOSE.face - 23 - x) / 60));
  const low = tall ? (y - 138) / 32 : ((y - 110) / 84) * beside;
  const side = tall ? 0 : (CLOSE.face - 66 - x) / 66;
  const dusk = Math.min(1, Math.max(0, low)) + Math.min(1, Math.max(0, side));
  return Math.floor(Math.min(1, dusk) * 10 + 0.5) / 10;
}

const channels = (color: number): number[] => [16, 8, 0].map((s) => (color >> s) & 255);

/** The boss, close, with the light of the eclipse around its edges. Empty until it has loaded. */
export function nearBoss(kind: BossKind, color: number, tall: boolean): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CLOSE.w;
  canvas.height = CLOSE.h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !closeupReady(kind)) return canvas;
  ctx.drawImage(pictures.get(kind)!, 0, 0);
  const image = ctx.getImageData(0, 0, CLOSE.w, CLOSE.h);
  const d = image.data;
  const solid = new Uint8Array(CLOSE.w * CLOSE.h);
  for (let i = 0; i < solid.length; i++) solid[i] = d[i * 4 + 3]! >= 128 ? 1 : 0;
  const open = (x: number, y: number): boolean =>
    x >= 0 && x < CLOSE.w && y >= 0 && y < CLOSE.h && !solid[y * CLOSE.w + x];
  const lamp = channels(color);
  const sun = CLOSE.face + NEAR_SUN.dx;
  for (let y = 0; y < CLOSE.h; y++)
    for (let x = 0; x < CLOSE.w; x++) {
      const i = (y * CLOSE.w + x) * 4;
      if (d[i + 3]! < 128) continue;
      // The dark line around the figure glows where the light behind it comes past.
      const edge = open(x - 1, y) || open(x + 1, y) || open(x, y - 1) || open(x, y + 1);
      const far = Math.hypot(x - sun, y - NEAR_SUN.y) - NEAR_SUN.r;
      // Behind it a band of two pixels on the side of the light catches some of it too.
      const [sx, sy] = [Math.sign(Math.round((sun - x) / 40)), y > NEAR_SUN.y + 40 ? -1 : 0];
      const band = !edge && (open(x + sx * 2, y + sy * 2) || open(x + sx * 3, y + sy * 3));
      const lit = far > -4 ? 0.9 * nearAir(Math.max(0, far - 10)) : 0.42;
      const rim = edge ? lit : band ? lit * 0.5 : 0;
      const dusk = 1 - 0.86 * nearDusk(x, y, tall);
      for (let k = 0; k < 3; k++) d[i + k] = (d[i + k]! + (lamp[k]! - d[i + k]!) * rim) * dusk;
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** How far the column `x` of the boss is moved at the time `t` (seconds), in whole pixels: down is positive. */
export function swayAt(x: number, t: number): number {
  // The face only breathes. What is far from it, wings, cloth and flames, swings after it.
  const far = Math.min(1, Math.max(0, Math.abs(x - CLOSE.face) - 26) / 90);
  return Math.round(
    0.8 * Math.sin(t * 2.6) + 2.6 * far * Math.sin(t * 3.4 - Math.abs(x - CLOSE.face) * 0.045),
  );
}

/** Draws the boss as it stands at the time `t`, out of its still picture. */
export function drawSway(to: CanvasRenderingContext2D, still: HTMLCanvasElement, t: number): void {
  const { w, h } = CLOSE;
  to.clearRect(0, 0, w, h);
  for (let x = 0; x < w;) {
    const dy = swayAt(x, t);
    let end = x + 1;
    while (end < w && swayAt(end, t) === dy) end++;
    to.drawImage(still, x, 0, end - x, h, x, dy, end - x, h);
    // Where the strip has left the edge of the picture, its last rows stand in.
    if (dy < 0) to.drawImage(still, x, h + dy, end - x, -dy, x, h + dy, end - x, -dy);
    if (dy > 0) to.drawImage(still, x, 0, end - x, dy, x, 0, end - x, dy);
    x = end;
  }
}
