/**
 * What stands behind a boss when the camera is close (bosscloseup.ts): the land of the story scenes in
 * the light of the eclipse, under long clouds. It is painted on the pixels of the boss, in steps, so that no
 * step holds up a frame of the fight that goes on meanwhile.
 */

import { CLOSE, NEAR_SUN } from "./bosscloseup";
import { flatStep } from "./pixelstage";
import { paintFloor } from "./storyground";
import { airOf, lightLand, paintLand, type Land } from "./storyland";

/** The picture: how wide it is, the column of the eclipse, and the rows above the grass. */
export const LAND = { w: 560, sun: 340, ground: 146 } as const;

/** Long clouds: the middle from the eclipse, the row of their belly, half the width, the rows. */
const CLOUDS = [
  [-208, 14, 96, 5],
  [-120, 27, 70, 6],
  [-262, 41, 74, 7],
  [-158, 55, 60, 4],
  [84, 13, 62, 5],
  [138, 40, 58, 6],
  [104, 60, 40, 3],
] as const;

const channels = (color: number): number[] => [16, 8, 0].map((s) => (color >> s) & 255);
const NIGHT = [9, 7, 16];

/** How much light is in the air, 1 at the eclipse, 0 far away: `far` pixels from its edge. */
export function airLight(far: number): number {
  return Math.max(0, 1 - Math.max(0, far) / 270) ** 1.9;
}

/** Whether the dark disc or its ring covers this pixel. */
const eclipse = (x: number, y: number): boolean =>
  Math.hypot(x + 0.5 - LAND.sun, y + 0.5 - NEAR_SUN.y) < NEAR_SUN.r + 3;

/** The sky: the dark disc with its ring, and the air around it in flat steps. */
function paintAir(lamp: readonly number[]): ImageData {
  const { w, sun, ground } = LAND;
  const image = new ImageData(w, ground);
  const d = image.data;
  for (let y = 0, i = 0; y < ground; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const [dx, dy] = [x + 0.5 - sun, y + 0.5 - NEAR_SUN.y];
      const far = Math.sqrt(dx * dx + dy * dy) - NEAR_SUN.r;
      const light = far < 0 ? 0 : flatStep(airLight(far), x, y, 14, 0.5) * 0.62;
      const white = far >= -1 && far < 1 ? 0.72 : 0;
      for (let k = 0; k < 3; k++) {
        const base = NIGHT[k]! * (far < -1 ? 0.55 : 1) + (lamp[k]! - NIGHT[k]!) * light;
        const lit = far >= -1 && far < 3 ? lamp[k]! : base;
        d[i + k] = lit + (255 - lit) * white;
      }
      d[i + 3] = 255;
    }
  return image;
}

/** Long clouds before the air, in flat strokes: dark, with a thread of light along the belly. */
function paintClouds(sky: ImageData, lamp: readonly number[]): void {
  const { w, sun, ground } = LAND;
  const d = sky.data;
  CLOUDS.forEach(([off, belly, half, rows], n) => {
    for (let r = 0; r < rows; r++) {
      // Every row is a stroke of its own, shorter to the top, and none starts where the last one did.
      const long = half * Math.sqrt(1 - ((r + 0.4) / rows) ** 2);
      const slip = Math.round(Math.sin(r * 2.3 + n * 1.9) * half * 0.16);
      const y = belly - r;
      if (y < 0 || y >= ground) continue;
      for (let x = Math.round(sun + off + slip - long); x < sun + off + slip + long; x++) {
        if (x < 0 || x >= w) continue;
        const far = Math.hypot(x - sun, y - NEAR_SUN.y) - NEAR_SUN.r;
        if (far < 5) continue;
        const air = airLight(far);
        const light = flatStep((r === 0 ? 0.92 : 0.36) * air, x, y, 18, 0.5);
        const at = (y * w + x) * 4;
        for (let k = 0; k < 3; k++) d[at + k] = NIGHT[k]! + (lamp[k]! - NIGHT[k]!) * light;
      }
    }
  });
}

/**
 * Gives the land the color of the one light, and calms it: its tones draw together, and the air before it glows
 * the more the nearer it stands to the eclipse. So the boss is the only thing with full contrast.
 */
function tint(image: ImageData, lamp: readonly number[], top: number, glow: number): void {
  const d = image.data;
  const most = Math.max(...lamp);
  const own = lamp.map((v) => 0.3 + (1.05 * v) / most);
  for (let y = 0, i = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++, i += 4) {
      const gray = 24 + (d[i]! * 0.35 + d[i + 1]! * 0.45 + d[i + 2]! * 0.2 - 24) * 0.9;
      const far = Math.hypot(x - LAND.sun, y + top - NEAR_SUN.y) - NEAR_SUN.r;
      const air = flatStep(airLight(far + 20) * glow, x, y, 24, 0.6);
      for (let k = 0; k < 3; k++) {
        const base = gray * own[k]!;
        d[i + k] = base + (lamp[k]! * 0.8 - base) * air;
      }
    }
}

/** Sinks what is behind the words into the dark. */
function darken(image: ImageData, top: number, tall: boolean): void {
  const d = image.data;
  const face = LAND.sun - NEAR_SUN.dx;
  for (let y = 0, i = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++, i += 4) {
      const v = y + top;
      const side = Math.min(1, Math.max(0, (face - 50 - x) / 110));
      const low = tall ? (v - 132) / 34 : ((v - 66) / 80) * side;
      const dusk = Math.min(tall ? 1 : 0.84, Math.max(0, low) + (tall ? 0 : 0.16 * side));
      const keep = 1 - flatStep(dusk, x, v, 14, 0.6);
      for (let k = 0; k < 3; k++) d[i + k] = NIGHT[k]! + (d[i + k]! - NIGHT[k]!) * keep;
    }
}

/** The land is the same for every boss, only its light is not. */
let land: Land | null = null;

/** Paints the picture step by step into `canvas`. */
function* paint(canvas: HTMLCanvasElement, color: number, tall: boolean): Generator<void, void> {
  const { w, sun, ground } = LAND;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const lamp = channels(color);
  const grass = NIGHT.map((n, k) => (n + (lamp[k]! - n) * 0.2) * 0.9 + 8);
  const sky = paintAir(lamp);
  yield;
  paintClouds(sky, lamp);
  yield;
  if (!land) {
    land = paintLand(sky, new Uint8Array(w * ground).fill(1), ground, grass, false);
    yield;
  }
  const upper = lightLand(land, sun, NEAR_SUN.y, color, 0.8, 0, ground);
  tint(upper, lamp, 0, 0.3);
  const [out, from] = [new Uint32Array(upper.data.buffer), new Uint32Array(sky.data.buffer)];
  // The eclipse belongs to the boss, not to the sky: it stands whole behind the head, before the land.
  airOf(land).forEach((open, k) => {
    if (open || eclipse(k % w, Math.floor(k / w))) out[k] = from[k]!;
  });
  yield;
  const floor = paintFloor(w, grass, color, sun, [], 0, CLOSE.h - ground);
  tint(floor, lamp, ground, 0.16);
  darken(upper, 0, tall);
  darken(floor, ground, tall);
  ctx.putImageData(upper, 0, 0);
  ctx.putImageData(floor, 0, ground);
}

/** The picture behind a boss, still empty, and the steps that paint it. */
export function bossLand(color: number, tall: boolean) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [LAND.w, CLOSE.h];
  return { canvas, steps: paint(canvas, color, tall) };
}

/**
 * Sparks of the eclipse in front of the boss, some close to the camera. They keep clear of the face and
 * of the words: the picture has the size of the boss's own.
 */
export function bossSparks(color: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [CLOSE.w, CLOSE.h];
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const lamp = channels(color);
  const tone = (white: number): string =>
    `rgb(${lamp.map((v) => Math.round(v + (255 - v) * white)).join()})`;
  for (let n = 0; n < 64; n++) {
    const x = Math.round(((n * 0.754877 + 0.31) % 1) * CLOSE.w);
    const y = Math.round(((n * 0.569841 + 0.12) % 1) * CLOSE.h);
    const size = n % 9 === 0 ? 3 : n % 3 === 0 ? 2 : 1;
    if (Math.abs(x - CLOSE.face) < 40 && y > 60) continue;
    if (x < CLOSE.face - 24 && y > 84) continue;
    ctx.fillStyle = tone(0.12);
    // The tail points down, where they rise from.
    if (size > 1) ctx.fillRect(x - size, y + size, size, size);
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = tone(0.72);
    ctx.fillRect(x, y, Math.max(1, size - 1), Math.max(1, size - 1));
  }
  return canvas;
}
