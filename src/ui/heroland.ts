// The land behind the Heroes screen: the hills, trees and ruins of the story scenes under a sky in the
// tones of the hero's element, with one round light behind the hero's head. The hero is lit by it from
// behind and throws a long shadow on the grass. Everything is painted at the hero's pixel size, once,
// when a page is turned to for the first time.

import type { CharacterId } from "../game/party/characters";
import { mix } from "../gfx/color";
import type { Tone } from "../gfx/palette";
import { el } from "./dom";
import { FIGURE, heroFigure } from "./herofigure";
import { stepped } from "./pixelstage";
import { FLOOR_ROWS, paintFloor } from "./storyground";
import { airOf, lightLand, paintLand } from "./storyland";
import { paintLight, personOf, underLight } from "./storystage";

/** The picture: rows above the horizon and the ground under it. */
export const LAND = {
  w: 560,
  horizon: 222,
  h: 222 + FLOOR_ROWS,
  /** The column the hero stands at, and how many rows below the horizon their feet are. */
  x: 160,
  feet: 22,
} as const;

const NIGHT = 0x0b0a1c;
const parts = (color: number): number[] => [16, 8, 0].map((s) => (color >> s) & 255);

/** A fixed number from 0 to 1 for a whole number. */
function fixed(k: number): number {
  const n = Math.sin(k * 127.1) * 43758.5453;
  return n - Math.floor(n);
}

/** The evening sky in the tones of an element, darkest on top, with a few stars. */
function evening(tone: Tone): ImageData {
  const { w, horizon } = LAND;
  const image = new ImageData(w, horizon);
  const pixels = new Uint32Array(image.data.buffer);
  const packed = (color: number): number => {
    const [r, g, b] = parts(color) as [number, number, number];
    return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  };
  const top = mix(tone.deep, NIGHT, 0.86);
  const low = mix(tone.deep, NIGHT, 0.42);
  for (let y = 0; y < horizon; y++) {
    // The pattern between two tones repeats every eight columns.
    const row = Array.from({ length: 8 }, (_, x) =>
      packed(mix(top, low, stepped(y / horizon, x, y, 9))),
    );
    for (let x = 0; x < w; x++) pixels[y * w + x] = row[x % 8]!;
  }
  for (let k = 0; k < 70; k++) {
    const y = Math.floor(fixed(k + 400) ** 1.6 * horizon * 0.6);
    const x = Math.floor(fixed(k) * w);
    pixels[y * w + x] = packed(mix(low, tone.hi, 0.3 + fixed(k + 90) * 0.6));
  }
  return image;
}

/** The dark right under the soles, so that the hero stands on the grass. */
export function underFeet(floor: ImageData, cx: number, feet: number): void {
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -25; dx <= 25; dx++) {
      const far = Math.hypot(dx / 25, dy / 3.4);
      if (far > 1) continue;
      const i = ((feet + dy) * floor.width + cx + dx) * 4;
      for (let k = 0; k < 3; k++) floor.data[i + k]! *= far < 0.72 ? 0.3 : 0.55;
    }
}

/**
 * The light of the first picture of a hero on the second: a pixel that has stayed, or that has sunk by
 * one row, takes its light along. That is much faster than to light the figure once more.
 */
export function sameLight(lower: ImageData, clean: ImageData, lit: ImageData): ImageData {
  const [out, from, light] = [lower, clean, lit].map((i) => new Uint32Array(i.data.buffer)) as [
    Uint32Array,
    Uint32Array,
    Uint32Array,
  ];
  for (let k = 0; k < out.length; k++) {
    const above = k - lower.width;
    if (out[k] === from[k]) out[k] = light[k]!;
    else if (above >= 0 && out[k] === from[above]) out[k] = light[above]!;
  }
  return lower;
}

export interface HeroView {
  /** The land has the class "painted" once it is finished. */
  land: HTMLCanvasElement;
  /** The hero as they stand, and with the body a pixel lower, for the breath. */
  body: readonly [HTMLCanvasElement, HTMLCanvasElement];
}

interface Work {
  view: HeroView;
  /** What is left to paint, a step at a time. */
  steps: Generator<void, void>;
  done: boolean;
}

const works = new Map<CharacterId, Work>();

/** Paints a hero in their land, in steps of about the same length: the hero first. */
function* paint({ land, body }: HeroView, id: CharacterId, tone: Tone): Generator<void, void> {
  const { w, h, horizon, x, feet } = LAND;
  [land.width, land.height] = [w, h];
  const ctx = land.getContext("2d");
  const [upper, lower] = [body[0].getContext("2d"), body[1].getContext("2d")];
  if (!ctx || !upper || !lower) return;

  const clean = upper.getImageData(0, 0, FIGURE.w, FIGURE.h);
  const lit = underLight(clean, tone.main, 0);
  const sunk = lower.getImageData(0, 0, FIGURE.w, FIGURE.h);
  upper.putImageData(lit, 0, 0);
  lower.putImageData(sameLight(sunk, clean, lit), 0, 0);
  yield;

  const light = mix(tone.main, tone.deep, 0.18);
  const lightY = horizon + feet - Math.round(personOf(id).height * 0.74);
  const grass = parts(mix(mix(tone.deep, 0x3a4a44, 0.55), NIGHT, 0.45));
  const scene = paintLand(evening(tone), new Uint8Array(w * horizon).fill(1), horizon, grass);
  yield;

  ctx.putImageData(lightLand(scene, x, lightY, light, 0.9, 0, horizon), 0, 0);
  yield;

  const glow = el("canvas", "");
  [glow.width, glow.height] = [w, horizon];
  const air = airOf(scene);
  glow.getContext("2d")?.putImageData(paintLight(w, air, x, lightY, light, 0, horizon), 0, 0);
  ctx.drawImage(glow, 0, 0);
  yield;

  const hero = { picture: clean, cx: x, feet, mirrored: false };
  const floor = paintFloor(w, grass, light, x, [hero], 0, FLOOR_ROWS);
  underFeet(floor, x, feet);
  ctx.putImageData(floor, 0, horizon);
  land.classList.add("painted");
}

function advance(work: Work): void {
  work.done = work.steps.next().done ?? false;
}

function workOn(id: CharacterId, tone: Tone): Work {
  const known = works.get(id);
  if (known) return known;
  const view: HeroView = {
    land: el("canvas", "hero-scene"),
    body: [heroFigure(id, 0), heroFigure(id, 1)],
  };
  view.body.forEach((c, k) => (c.className = k ? "hero-body breathe" : "hero-body"));
  const work: Work = { view, steps: paint(view, id, tone), done: false };
  works.set(id, work);
  advance(work);
  return work;
}

/** A hero, and the land around them, which paintAll finishes. Both are painted once and kept. */
export const heroView = (id: CharacterId, tone: Tone): HeroView => workOn(id, tone).view;

/** The rest between two steps, in milliseconds: for the first hero, and for those after them. */
const REST = [0, 90] as const;
let timer = 0;

/** Paints what is left of the given heroes, a step at a time, for as long as `wanted` says so. */
export function paintAll(
  heroes: readonly { id: CharacterId; tone: Tone }[],
  wanted: () => boolean,
): void {
  window.clearTimeout(timer);
  const next = (): void => {
    const at = heroes.findIndex(({ id }) => !works.get(id)?.done);
    if (at < 0 || !wanted()) return;
    const { id, tone } = heroes[at]!;
    const begun = works.get(id);
    if (begun) advance(begun);
    else workOn(id, tone);
    timer = window.setTimeout(next, REST[at === 0 ? 0 : 1]);
  };
  // The page itself comes first.
  timer = window.setTimeout(next, 30);
}
