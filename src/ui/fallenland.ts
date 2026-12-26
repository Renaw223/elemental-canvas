// The scene after a lost fight, in the drawing of the story scenes: the hero stands alone under the eclipse,
// eyes shut, and the weapon drags on the grass of the land they fought for.
// Everything is painted once, in steps, when the screen opens.

import type { CharacterId } from "../game/party/characters";
import { mix } from "../gfx/color";
import { el } from "./dom";
import { fallenFigure } from "./herofigure";
import { sameLight, underFeet } from "./heroland";
import { flatStep, stepped } from "./pixelstage";
import { paintFloor } from "./storyground";
import { airOf, lightLand, paintLand } from "./storyland";
import { personOf, underLight } from "./storystage";

/** The picture: rows above the horizon and the ground under it, and where the hero's feet are. */
export const VIEW = { w: 700, horizon: 310, floor: 200, x: 190, feet: 30 } as const;
/** The light of the eclipse. */
export const ECLIPSE = 0xb0405e;
/** The sky from its top to the horizon. */
const SKY = [0x0a0816, 0x170d22, 0x35142c] as const;
/** How bright the grass and the land are. */
const LAND = 0.62;
/** The radius of the dark disc, in pixels. */
const DISC = 66;

const parts = (color: number): number[] => [16, 8, 0].map((s) => (color >> s) & 255);
const packed = (color: number): number => {
  const [r, g, b] = parts(color) as [number, number, number];
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
};

/** The light around the dark disc of the eclipse, -1 on the disc: a thin ring, brightest below. */
export function eclipseLight(dx: number, dy: number): number {
  const far = Math.sqrt(dx * dx + dy * dy);
  if (far < DISC - 2) return -1;
  if (far <= DISC + 1) return 0.62 + (dy / far) * 0.38;
  if (far >= DISC + 110) return 0;
  return (1 - (far - DISC) / 110) ** 2.4 * 0.42;
}

function paintSky(lightY: number): ImageData {
  const { w, horizon, x: cx } = VIEW;
  const image = new ImageData(w, horizon);
  const pixels = new Uint32Array(image.data.buffer);
  for (let y = 0; y < horizon; y++) {
    const v = y / horizon;
    const [from, to, t] =
      v < 0.55 ? [SKY[0], SKY[1], v / 0.55] : [SKY[1], SKY[2], (v - 0.55) / 0.45];
    const row = Array.from({ length: 8 }, (_, x) => mix(from, to, stepped(t, x, y, 7)));
    for (let x = 0; x < w; x++) {
      const lit = eclipseLight(x + 0.5 - cx, y + 0.5 - lightY);
      const color = lit < 0 ? 0x07050f : mix(row[x % 8]!, ECLIPSE, flatStep(lit, x, y, 12, 0.6));
      pixels[y * w + x] = packed(color);
    }
  }
  return image;
}

/** Puts the sky of one picture where the land leaves it open. */
function fillSky(land: ImageData, sky: ImageData, open: Uint8Array): void {
  const [out, from] = [new Uint32Array(land.data.buffer), new Uint32Array(sky.data.buffer)];
  for (let k = 0; k < open.length; k++) if (open[k]) out[k] = from[k]!;
}

/** Sinks the side away from the hero a little into the dark, in steps, so that the eye goes to them. */
function shadeSide(image: ImageData, top: number): void {
  const { w, x: cx } = VIEW;
  const d = image.data;
  const night = parts(0x0b0a1c);
  for (let y = 0; y < image.height; y++)
    for (let x = cx + 70; x < w; x++) {
      const t = stepped(Math.min(1, (x - cx - 70) / 160), x, y + top, 8) * 0.5;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) d[i + k]! += (night[k]! - d[i + k]!) * t;
    }
}

/** Sinks a figure into the dark. */
function dim(image: ImageData, by: number): ImageData {
  const d = image.data;
  const shade = parts(0x2a1a48);
  for (let i = 0; i < d.length; i += 4)
    for (let k = 0; k < 3; k++) d[i + k]! += (shade[k]! - d[i + k]!) * by;
  return image;
}

export interface FallenScene {
  /** It has the class "painted" once it is finished. */
  land: HTMLCanvasElement;
  /** The hero as they stand, and with the body a pixel lower, for the breath. */
  hero: readonly [HTMLCanvasElement, HTMLCanvasElement];
}

const imageOf = (canvas: HTMLCanvasElement): ImageData | null =>
  canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height) ?? null;

function* paint(
  { land, hero: [first, second] }: FallenScene,
  id: CharacterId,
  tone: readonly number[],
): Generator<void, void> {
  const { w, horizon, floor: rows, x, feet } = VIEW;
  const ctx = land.getContext("2d");
  const [clean, sunk] = [imageOf(first), imageOf(second)];
  if (!ctx || !clean || !sunk) return;
  const lit = dim(underLight(clean, ECLIPSE, 0), 0.2);
  first.getContext("2d")?.putImageData(lit, 0, 0);
  second.getContext("2d")?.putImageData(sameLight(sunk, clean, lit), 0, 0);
  yield;

  const lightY = horizon + feet - Math.round(personOf(id).height * 0.95);
  const sky = paintSky(lightY);
  yield;
  const grass = tone.map((v, k) => (v * 0.8 + parts(SKY[2])[k]! * 0.22) * LAND);
  const scene = paintLand(sky, new Uint8Array(w * horizon).fill(1), horizon, grass, false);
  yield;
  const upper = lightLand(scene, x, lightY, ECLIPSE, LAND, 0, horizon);
  fillSky(upper, sky, airOf(scene));
  shadeSide(upper, 0);
  yield;
  const standing = { picture: clean, cx: x, feet, mirrored: false };
  const floor = paintFloor(w, grass, ECLIPSE, x, [standing], 0, rows);
  underFeet(floor, x, feet);
  shadeSide(floor, horizon);
  ctx.putImageData(upper, 0, 0);
  ctx.putImageData(floor, 0, horizon);
  land.classList.add("painted");
}

let timer = 0;

/** The scene of a loss. It is painted while the page is already up. `tone` is that of the grass. */
export function fallenScene(id: CharacterId, tone: readonly number[]): FallenScene {
  const land = el("canvas", "fallen-land");
  [land.width, land.height] = [VIEW.w, VIEW.horizon + VIEW.floor];
  const hero = [fallenFigure(id, 0), fallenFigure(id, 1)] as const;
  const steps = paint({ land, hero }, id, tone);
  const next = (): void => {
    if (!steps.next().done) timer = window.setTimeout(next, 0);
  };
  window.clearTimeout(timer);
  next();
  return { land, hero };
}
