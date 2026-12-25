// The stage of the story scenes: two people stand on the ground of the level's own world, drawn
// whole and at one pixel size. The one who speaks is lit, with a round light in their color in the
// sky behind them; the other listens in the half dark.

import type { Speaker, StoryLine } from "../game/campaign/script";
import { PARTY } from "../game/party/characters";
import { BOSS_EYES, FOE_MARGIN, foeSprite } from "../gfx/foes";
import { PIXEL_ALPHABET, type HeroPixels } from "../gfx/heropixels";
import { SHRINE_H, SHRINE_PAD, SHRINE_W, shrinePicture } from "../gfx/shrine";
import { el } from "./dom";
import { flatStep } from "./pixelstage";
import { litEdge } from "./resultsstage";
import { STORY_PIXELS } from "./storypixels";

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
      // The two darkest tones would stand as a dirty ring before the light behind it.
      if (i < 2) continue;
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
  return ([0, 1] as const).map((breath) => heroFigure(STORY_PIXELS[hero.id], breath));
}

/** The first row of the legs: what is above it sinks by a pixel with every breath. */
const LEGS = 90;

/** A hero for the story scenes, drawn finer than on the field (storypixels.ts). */
function heroFigure({ palette, rows }: HeroPixels, breath: 0 | 1): HTMLCanvasElement {
  const canvas = el("canvas", "");
  canvas.width = rows[0]!.length;
  canvas.height = rows.length;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  for (let y = breath; y < rows.length; y++) {
    const row = rows[y < LEGS ? y - breath : y]!;
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      ctx.fillStyle = palette[PIXEL_ALPHABET.indexOf(row[x]!)]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

/**
 * How much of the light behind the speaker a pixel near the edge of a figure takes, 0 to 1: the one
 * inside the dark outline, and faintly the next, so the outline stays sharp. `v` runs from 0 at the head to 1 at the feet, where
 * the light is spent.
 */
export function edgeLight(depth: number, v: number): number {
  return depth > 1 ? 0 : (depth === 0 ? 0.8 : 0.3) * (1 - 0.55 * v);
}

/**
 * Puts the light behind the speaker on the edges of a figure, so both people stand in the same
 * light. `side` is where it comes from: -1 the left, 1 the right, 0 from behind the figure itself.
 * Toward the feet both sink into the same dusk.
 */
export function underLight(clean: ImageData, color: number, side: number): ImageData {
  const { width: w, height: h } = clean;
  // The one who listens is dimmed as a whole (style.css); the light on their edge stays bright.
  const bright = side === 0 ? 1.12 : 1.3;
  const share = side === 0 ? 0.75 : 1;
  const image = new ImageData(new Uint8ClampedArray(clean.data), w, h);
  const d = image.data;
  const solid = Uint8Array.from({ length: w * h }, (_, k) => (d[k * 4 + 3]! > 127 ? 1 : 0));
  const outline = litEdge(solid, w, h, 0);
  const body = solid.map((on, k) => (on && !outline[k] ? 1 : 0));
  const rim = litEdge(body, w, h, side);
  const inner = litEdge(
    body.map((on, k) => (on && !rim[k] ? 1 : 0)),
    w,
    h,
    side,
  );
  for (let k = 0; k < w * h; k++) {
    if (!solid[k]) continue;
    const v = Math.floor(k / w) / h;
    const light = rim[k] ? edgeLight(0, v) : inner[k] ? edgeLight(1, v) : 0;
    const dusk = 1 - 0.34 * Math.max(0, v - 0.45);
    for (let c = 0; c < 3; c++) {
      const own = d[k * 4 + c]! * dusk;
      const lamp = Math.min(255, ((color >> (16 - c * 8)) & 255) * bright);
      d[k * 4 + c] = own + (Math.max(own, lamp) - own) * light * share;
    }
  }
  return image;
}

/** What is left of the light in the windows: warm, and less than the light behind the speaker. */
const LAMP = [1, 0.82, 0.5] as const;

/** The panes of a tower's windows (1): bright patches that turn to orange toward their edge. */
export function panes(d: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const bright = (k: number): boolean => d[k * 4]! > 200 && d[k * 4 + 3]! > 127;
  const seen = new Uint8Array(w * h);
  const lit = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !bright(start)) continue;
    const patch = [start];
    seen[start] = 1;
    let orange = 0;
    for (let n = 0; n < patch.length; n++) {
      const k = patch[n]!;
      if (d[k * 4]! - d[k * 4 + 2]! > 110) orange++;
      const x = k % w;
      for (const next of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w])
        if (next >= 0 && next < w * h && !seen[next] && bright(next)) {
          seen[next] = 1;
          patch.push(next);
        }
    }
    if (orange > patch.length * 0.25) for (const k of patch) lit[k] = 1;
  }
  return lit;
}

/** The shrine the party keeps, dark in the dusk, with the lamps in its windows lit. */
export function shrine(grim: boolean): HTMLCanvasElement {
  const canvas = el("canvas", "");
  canvas.width = SHRINE_W;
  canvas.height = SHRINE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.drawImage(shrinePicture(0, false), -SHRINE_PAD, -SHRINE_PAD);
  const image = ctx.getImageData(0, 0, SHRINE_W, SHRINE_H);
  const d = image.data;
  const dusk = grim ? [0.35, 0.24, 0.38] : [0.33, 0.37, 0.54];
  const lit = panes(d, SHRINE_W, SHRINE_H);
  for (let i = 0; i < d.length; i += 4) {
    const tint = lit[i / 4] ? LAMP : dusk;
    for (let k = 0; k < 3; k++) d[i + k] = d[i + k]! * tint[k]!;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** How high over the ground the middle of the light behind a speaker is, in pixels. */
export const lightHeight = (who: Speaker): number =>
  who === "herald" || who === "orin" ? 112 : who === "lumi" ? LUMI_RISE + LUMI / 2 : 78;

/** How deep the low light reaches into a thing that stands before the sky, in pixels. */
const DEEP = 9;

/**
 * How much light a pixel takes that stands `steps` pixels behind the open air on the side of the
 * light: a bright edge, then a soft fall, so a flat shape gets a round body. 0 past DEEP.
 */
export function bodyLight(steps: number): number {
  if (steps <= 1) return 1;
  return steps > DEEP ? 0 : 0.5 * (1 - (steps - 1) / DEEP) ** 1.3;
}

/** How many pixels lie between a pixel and the open air on its way to the light; DEEP + 1 for more. */
export function stepsToAir(
  open: (x: number, y: number) => boolean,
  x: number,
  y: number,
  lightX: number,
  lightY: number,
): number {
  const far = Math.max(1, Math.sqrt((lightX - x) ** 2 + (lightY - y) ** 2));
  const [dx, dy] = [(lightX - x) / far, (lightY - y) / far];
  for (let s = 1; s <= DEEP; s++)
    if (open(Math.round(x + dx * s), Math.round(y + dy * s))) return s;
  return DEEP + 1;
}

/**
 * The hills, trees and towers of a scene in the light behind the speaker. They stand against it, so
 * they are dark, and the light goes around the side that is turned to it, less the further it is.
 * `open` tells where there is air; `reach` is how far the light carries.
 */
export function backLight(
  clean: ImageData,
  rows: number,
  open: (x: number, y: number) => boolean,
  lightX: number,
  lightY: number,
  color: number,
  shade: number,
): ImageData {
  const { width: w } = clean;
  const image = new ImageData(new Uint8ClampedArray(clean.data), w, clean.height);
  const d = image.data;
  const lamp = [16, 8, 0].map((s) => (color >> s) & 255);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3]! < 128 || open(x, y)) continue;
      const far = Math.sqrt((x - lightX) ** 2 + (y - lightY) ** 2);
      const carry = Math.max(0.16, 1 - far / 300);
      const body = bodyLight(stepsToAir(open, x, y, lightX, lightY)) * carry;
      const lit = body > 0 ? flatStep(body, x, y, 8, 0.7) : 0;
      // The pattern of the thing itself stays in the light, so leaves and stones show.
      const own = (d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11) / 255;
      for (let k = 0; k < 3; k++) {
        const dark = d[i + k]! * shade;
        d[i + k] = Math.min(255, dark + lamp[k]! * lit * (0.42 + own * 0.9));
      }
    }
  return image;
}

/** The dark of the evening around the light. */
const NIGHT = [12, 8, 28] as const;

/** How far the light behind the speaker reaches, in pixels, and the disc in its middle. */
const REACH = 124;
const DISC = 50;

/** The light behind the speaker, 0 to 1, `far` pixels from its middle: a disc, then a soft fall. */
export function speakerLight(far: number): number {
  if (far <= DISC) return 0.84;
  return far >= REACH ? 0 : 0.56 * (1 - (far - DISC) / (REACH - DISC)) ** 1.5;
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

/** openSky() for every pixel of the sky at once. */
export function openMap(sky: Uint8Array<ArrayBuffer>, w: number): Uint8Array<ArrayBuffer> {
  return sky.map((_, k) => (openSky(sky, w, k % w, Math.floor(k / w)) ? 1 : 0));
}

/**
 * Paints the light behind the speaker on a layer over the scene, its middle at column `cx` and row
 * `cy`; `sky` is an openMap(). What stands in front of the sky takes a quarter of it.
 */
export function paintLight(
  canvas: HTMLCanvasElement,
  sky: Uint8Array,
  cx: number,
  cy: number,
  color: number,
): ImageData | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  const foot = Math.min(h, Math.floor(sky.length / w));
  if (foot <= 0) return null;
  const image = ctx.createImageData(w, foot);
  for (let y = 0; y < foot; y++)
    for (let x = 0; x < w; x++) {
      const far = Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2);
      // Outside the disc it falls in fine steps with a pattern in every seam, like the painted sky.
      const light = far <= DISC ? speakerLight(far) : flatStep(speakerLight(far), x, y, 14, 0.8);
      const i = (y * w + x) * 4;
      if (light === 0) {
        // Away from the light the evening closes in, so the eye stays with the speaker.
        const night = flatStep(Math.min(1, (far - REACH) / 190), x, y, 9, 0.8);
        [image.data[i], image.data[i + 1], image.data[i + 2]] = NIGHT;
        image.data[i + 3] = night * 170;
        continue;
      }
      image.data[i] = (color >> 16) & 255;
      image.data[i + 1] = (color >> 8) & 255;
      image.data[i + 2] = color & 255;
      image.data[i + 3] = (sky[y * w + x] ? light : light / 4) * 255;
    }
  ctx.putImageData(image, 0, 0);
  return image;
}
