// The stage of the story scenes: two people stand on the ground of the level's own world, drawn
// whole and at one pixel size. The one who speaks is lit, with a round light in their color in the
// sky behind them; the other listens in the half dark.

import type { Speaker, StoryLine } from "../game/campaign/script";
import { PARTY } from "../game/party/characters";
import { BOSS_EYES, FOE_MARGIN, foeSprite } from "../gfx/foes";
import { heroSprite } from "../gfx/heroes";
import { SHRINE_H, SHRINE_PAD, SHRINE_W, shrinePicture } from "../gfx/shrine";
import { el } from "./dom";

export type Side = "left" | "right";

/** Who stands where. Heroes come from the left; Lumi, the Herald and Orin keep to the right. */
export interface Cast {
  left: Speaker | null;
  right: Speaker | null;
}

const isGuest = (who: Speaker | null): boolean =>
  who === "lumi" || who === "herald" || who === "orin";

/** The cast once `who` begins to speak. `spoke` is the one who spoke before, who stays in sight. */
export function enter(cast: Cast, who: Speaker, spoke: Speaker | null): Cast {
  if (cast.left === who || cast.right === who) return cast;
  if (isGuest(who)) return { ...cast, right: who };
  if (!cast.left || isGuest(cast.right)) return { ...cast, left: who };
  return cast.right && spoke === cast.right ? { ...cast, left: who } : { ...cast, right: who };
}

/** Who listens to a guest when no hero answers. */
const LISTENER: Speaker = "pyro";

/** The cast at the start of a scene: the first to speak, and a hero who will answer. */
export function openingCast(lines: readonly StoryLine[]): Cast {
  const first = lines[0]?.who;
  if (!first) return { left: null, right: null };
  const cast = enter({ left: null, right: null }, first, null);
  const answer = isGuest(first)
    ? (lines.find((line) => !isGuest(line.who))?.who ?? LISTENER)
    : lines.find((line) => line.who !== first)?.who;
  return answer ? enter(cast, answer, first) : cast;
}

/** The Herald's art without the margin around it. */
const HERALD = { w: 104, h: 160 } as const;

function herald(): HTMLCanvasElement {
  const canvas = el("canvas", "");
  canvas.width = HERALD.w;
  canvas.height = HERALD.h;
  canvas
    .getContext("2d")
    ?.drawImage(foeSprite("herald", "boss", 0).canvas, -FOE_MARGIN, -FOE_MARGIN);
  return canvas;
}

/** The same man with the mask off: where the porcelain was, a tired face in the hood's shade. */
function orin(): HTMLCanvasElement {
  const canvas = herald();
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const eyes = { x: BOSS_EYES.herald.x * HERALD.w, y: BOSS_EYES.herald.y * HERALD.h };
  const image = ctx.getImageData(0, 0, HERALD.w, HERALD.h);
  const d = image.data;
  for (let y = 0; y < HERALD.h; y++) {
    for (let x = 0; x < HERALD.w; x++) {
      const i = (y * HERALD.w + x) * 4;
      if (!d[i + 3] || Math.hypot((x - eyes.x) * 1.3, y - eyes.y) > 14) continue;
      const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!];
      const light = (r + g + b) / 765;
      if (r > 130 && g < 110) [d[i], d[i + 1], d[i + 2]] = [52, 34, 40];
      else if (light > 0.42)
        [d[i], d[i + 1], d[i + 2]] = [70 + light * 160, 40 + light * 140, 36 + light * 112];
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const LUMI = 56;
/** How high over the ground Lumi floats, in pixels. */
const LUMI_RISE = 38;

/**
 * Lumi has no body: a point of light with a glow that falls off with the square of the distance,
 * drawn in a few flat steps with ordered dithering between them.
 */
function lumi(): HTMLCanvasElement {
  const canvas = el("canvas", "");
  canvas.width = LUMI;
  canvas.height = LUMI + LUMI_RISE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const steps = ["#3b2f4a", "#7a5a52", "#c99a5e", "#f0cf8e", "#fff0c8", "#ffffff"];
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const mid = LUMI / 2 - 0.5;
  for (let y = 0; y < LUMI; y++) {
    for (let x = 0; x < LUMI; x++) {
      const d = Math.hypot(x - mid, y - mid);
      // Four soft rays, like light seen through wet eyes.
      const ray = 1 + 0.35 * Math.cos(4 * Math.atan2(y - mid, x - mid));
      const light = (ray * 120) / (d * d + 14) - 0.12 - d * 0.004;
      const level = Math.min(steps.length, light * 3.2) + bayer[(y & 3) * 4 + (x & 3)]! / 16 - 0.5;
      const i = Math.floor(level);
      if (i < 0) continue;
      ctx.fillStyle = steps[Math.min(steps.length - 1, i)]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

/** The picture of a person, whole, with their feet on its last row. A hero has two, for the breath. */
export function figureOf(who: Speaker): HTMLCanvasElement[] {
  if (who === "lumi") return [lumi()];
  if (who === "herald") return [herald()];
  if (who === "orin") return [orin()];
  const hero = PARTY.find((c) => c.id === who)!;
  return ([0, 1] as const).map((bob) => {
    const from = heroSprite(hero.id, false, bob);
    const canvas = el("canvas", "");
    canvas.width = from.width;
    canvas.height = from.height;
    canvas.getContext("2d")?.drawImage(from, 0, 0);
    return canvas;
  });
}

/** The shrine the party keeps, with its lamps lit. */
export function shrine(): HTMLCanvasElement {
  const canvas = el("canvas", "");
  canvas.width = SHRINE_W;
  canvas.height = SHRINE_H;
  canvas.getContext("2d")?.drawImage(shrinePicture(0, false), -SHRINE_PAD, -SHRINE_PAD);
  return canvas;
}

/** How high over the ground the middle of the light behind a speaker is, in pixels. */
export const lightHeight = (who: Speaker): number =>
  who === "herald" || who === "orin" ? 112 : who === "lumi" ? LUMI_RISE + LUMI / 2 : 62;

/** The rings of the light behind the speaker: reach in pixels, and how much color they hold. */
const RINGS = [
  [50, 0.72],
  [66, 0.46],
  [88, 0.27],
  [116, 0.13],
] as const;

export function speakerLight(far: number): number {
  for (const [reach, light] of RINGS) if (far <= reach) return light;
  return 0;
}

/** Whether the sky is open around a pixel: most of the 25 pixels about it are. Leaves no specks. */
export function openSky(sky: Uint8Array, w: number, x: number, y: number): boolean {
  let open = 0;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      // Past the edge of the picture, the edge goes on.
      const at = Math.min(w - 1, Math.max(0, x + dx));
      const row = Math.min(sky.length / w - 1, Math.max(0, y + dy));
      open += sky[row * w + at]!;
    }
  return open > 14;
}

/**
 * Paints the light behind the speaker on a layer over the scene, its middle at column `cx` and row
 * `cy`. What stands in front of the sky takes a quarter of it.
 */
export function paintLight(
  canvas: HTMLCanvasElement,
  sky: Uint8Array,
  cx: number,
  cy: number,
  color: number,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  const reach = RINGS[RINGS.length - 1]![0];
  const left = Math.max(0, Math.floor(cx - reach));
  const top = Math.max(0, Math.floor(cy - reach));
  const right = Math.min(w, Math.ceil(cx + reach));
  const foot = Math.min(h, Math.floor(sky.length / w), Math.ceil(cy + reach));
  if (right <= left || foot <= top) return;
  const image = ctx.createImageData(right - left, foot - top);
  for (let y = top; y < foot; y++)
    for (let x = left; x < right; x++) {
      const light = speakerLight(Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
      if (light === 0) continue;
      const i = ((y - top) * image.width + x - left) * 4;
      image.data[i] = (color >> 16) & 255;
      image.data[i + 1] = (color >> 8) & 255;
      image.data[i + 2] = color & 255;
      image.data[i + 3] = (openSky(sky, w, x, y) ? light : light / 4) * 255;
    }
  ctx.putImageData(image, left, top);
}

/** The point of the box of words, 13 by 8 pixels, toward the one who speaks. */
export function paintTail(canvas: HTMLCanvasElement, edge: string, fill: string): void {
  canvas.width = 13;
  canvas.height = 8;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  for (let y = 0; y < 8; y++) {
    const half = 6 - Math.max(0, y - 1);
    if (half < 0) continue;
    ctx.fillStyle = edge;
    ctx.fillRect(6 - half, y, half * 2 + 1, 1);
    if (half < 1) continue;
    ctx.fillStyle = fill;
    ctx.fillRect(7 - half, y, half * 2 - 1, 1);
  }
}
