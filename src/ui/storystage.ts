// The stage of the story scenes: two people stand on the ground of the level's own world, drawn
// whole and at one pixel size. The one who speaks is lit, with a round light in their color in the
// sky behind them; the other listens in the half dark.

import type { Speaker, StoryLine } from "../game/campaign/script";
import type { Pixels } from "../gfx/enlarge";
import { decodePixels } from "../gfx/foes";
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

/** Every person of these scenes is drawn on one pixel grid (storypixels.ts). */
const art = new Map<string, Pixels>();

/** The picture of a hero or the Herald. */
export function personOf(who: keyof typeof STORY_PIXELS): Pixels {
  let pixels = art.get(who);
  if (!pixels) art.set(who, (pixels = decodePixels(STORY_PIXELS[who])));
  return pixels;
}

/** A picture on a canvas of its own. The rows above `legs` sink by `breath` pixels. */
export function drawn(
  { width, height, px }: Pixels,
  breath: 0 | 1,
  legs: number,
): HTMLCanvasElement {
  const canvas = el("canvas", "");
  [canvas.width, canvas.height] = [width, height];
  const image = new ImageData(width, height);
  const out = new Uint32Array(image.data.buffer);
  out.set(px);
  if (breath) {
    out.fill(0, 0, width);
    out.set(px.subarray(0, (legs - 1) * width), width);
  }
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return canvas;
}

/** The middle of the Herald's mask in his picture. */
const MASK = { x: 41, y: 47 } as const;

/** The same man with the mask off: where the porcelain was, a tired face in the hood's shade. */
function orin(): HTMLCanvasElement {
  const canvas = drawn(personOf("herald"), 0, 0);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const { width: w, height: h } = canvas;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!d[i + 3] || Math.hypot((x - MASK.x) * 1.3, y - MASK.y) > 21) continue;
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
const LUMI_RISE = 84;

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

/** How much of a hero's height lies above the legs and sinks by a pixel with every breath. */
const BREATH = 0.86;
export const legsOf = ({ height }: Pixels): number => Math.round(height * BREATH);

/** The picture of a person, whole, with their feet on its last row. A hero has two, for the breath. */
export function figureOf(who: Speaker): HTMLCanvasElement[] {
  if (who === "lumi") return [lumi()];
  if (who === "herald") return [drawn(personOf("herald"), 0, 0)];
  if (who === "orin") return [orin()];
  const pixels = personOf(who);
  const legs = legsOf(pixels);
  return ([0, 1] as const).map((breath) => drawn(pixels, breath, legs));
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
  // The side that is turned away from the light sinks into the dark, so the figure gets a body.
  const away = side === 0 ? null : litEdge(body, w, h, -side);
  const behind =
    away &&
    litEdge(
      body.map((on, k) => (on && !away[k] ? 1 : 0)),
      w,
      h,
      -side,
    );
  for (let k = 0; k < w * h; k++) {
    if (!solid[k]) continue;
    const v = Math.floor(k / w) / h;
    const light = rim[k] ? edgeLight(0, v) : inner[k] ? edgeLight(1, v) : 0;
    const turned = rim[k] || inner[k] ? 1 : away?.[k] ? 0.66 : behind?.[k] ? 0.82 : 1;
    const dusk = (1 - 0.34 * Math.max(0, v - 0.45)) * turned;
    for (let c = 0; c < 3; c++) {
      const own = d[k * 4 + c]! * dusk;
      const lamp = Math.min(255, ((color >> (16 - c * 8)) & 255) * bright);
      d[k * 4 + c] = own + (Math.max(own, lamp) - own) * light * share;
    }
  }
  return image;
}

/** How far the head of a speaker is from the middle of their feet, in pixels: the light is there. */
export const headAt = (who: Speaker): number => (who === "herald" || who === "orin" ? -32 : 0);

/** How high over the feet the middle of the light behind a speaker is, in pixels: at the head. */
export const lightHeight = (who: Speaker): number =>
  who === "herald" || who === "orin"
    ? 184
    : who === "lumi"
      ? LUMI_RISE + LUMI / 2
      : Math.round(personOf(who).height * 0.76);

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

/**
 * The light behind the speaker for a layer over the scene, rows `from` up to `to`. Its middle is at
 * column `cx` and row `cy`; `sky` tells where there is only air. What stands in front of the sky
 * takes a little of the light, without the disc.
 */
export function paintLight(
  w: number,
  sky: Uint8Array,
  cx: number,
  cy: number,
  color: number,
  from: number,
  to: number,
): ImageData {
  const image = new ImageData(w, to - from);
  for (let y = from; y < to; y++)
    for (let x = 0; x < w; x++) {
      const far = Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2);
      // Outside the disc it falls in fine steps with a pattern in every seam, like the painted sky.
      const air = sky[y * w + x] === 1;
      const light = !air
        ? flatStep(Math.max(0, 0.17 * (1 - far / REACH)), x, y, 26, 0.8)
        : far <= DISC
          ? speakerLight(far)
          : flatStep(speakerLight(far), x, y, 14, 0.8);
      const i = ((y - from) * w + x) * 4;
      if (light === 0 && far < REACH) continue;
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
      image.data[i + 3] = light * 255;
    }
  return image;
}
