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
 * The size of the pictures, and the column every face stands in (tools/boss-closeups.py). The sky, the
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

/** The light around the eclipse in flat rings, 1 at its edge, 0 far away: `far` pixels from the edge. */
export function nearAir(far: number): number {
  const rings = [5, 12, 21, 32, 45, 60, 77, 96, 118, 144, 174];
  const ring = rings.findIndex((r) => far < r);
  return ring < 0 ? 0 : 1 - ring / rings.length;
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

/** The sky of the close shot with the eclipse in it, all in flat tones. */
export function nearSky(color: number, tall: boolean): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CLOSE.w * 2;
  canvas.height = CLOSE.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const image = ctx.createImageData(canvas.width, canvas.height);
  const lamp = channels(color);
  const night = [9, 7, 16];
  const cx = CLOSE.w;
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const far = Math.hypot(x + 0.5 - cx, y + 0.5 - NEAR_SUN.y) - NEAR_SUN.r;
      let light: number;
      let white = 0;
      if (far < -1) light = 0;
      else if (far < 1) {
        light = 1;
        white = 0.72;
      } else if (far < 3) light = 1;
      else {
        // Long clouds cut through the rings: they stay a step darker or catch a step more.
        const cloud =
          Math.sin(y * 0.216 + Math.sin(x * 0.0144) * 1.9) + Math.sin(y * 0.09 + x * 0.01 + 1.7);
        const step = cloud > 0.95 ? 1 / 11 : cloud < -1 ? -1 / 11 : 0;
        light = 0.6 * Math.max(0, nearAir(far) + (nearAir(far) > 0 ? step : 0)) ** 1.35;
      }
      if (tall) light *= 1 - nearDusk(x, y, true);
      const i = (y * canvas.width + x) * 4;
      for (let k = 0; k < 3; k++) {
        const tone = night[k]! * (far < -1 ? 0.55 : 1);
        const lit = tone + (lamp[k]! - tone) * Math.min(1, light);
        image.data[i + k] = lit + (255 - lit) * white * (tall ? 1 - nearDusk(x, y, true) : 1);
      }
      image.data[i + 3] = 255;
    }
  // Sparks that rise from below.
  const [r, g, b] = lamp.map((v) => v + (255 - v) * 0.35);
  for (let n = 0; n < 56; n++) {
    const x = cx + Math.round((((n * 0.754877 + Math.sin(n * 7.3) * 0.11 + 1) % 1) - 0.5) * 350);
    const y = 4 + Math.round(((n * 0.569841 + Math.sin(n * 3.1) * 0.13 + 1) % 1) * 164);
    if (Math.hypot(x - cx, y - NEAR_SUN.y) < NEAR_SUN.r + 8) continue;
    // None behind the words.
    if (nearDusk(x, y, tall) > 0 || (x < cx - 54 && y > 87) || (x < cx - 93 && y < 20)) continue;
    const i = (y * canvas.width + x) * 4;
    [image.data[i], image.data[i + 1], image.data[i + 2]] = [r!, g!, b!];
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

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
      const rim = edge && far > -4 ? 0.9 * nearAir(Math.max(0, far - 10)) : 0;
      const dusk = 1 - 0.86 * nearDusk(x, y, tall);
      for (let k = 0; k < 3; k++) d[i + k] = (d[i + k]! + (lamp[k]! - d[i + k]!) * rim) * dusk;
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
