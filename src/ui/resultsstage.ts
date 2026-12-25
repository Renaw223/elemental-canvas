// The world behind the results screen. The camera is close to the party: the level's own backdrop at
// the sprites' pixel size, with the light of the moment laid over it. A boss brings an eclipse, so a
// win brings the sun back: it comes up behind the party in flat rings and rays, lights the edges of
// the heroes, and drops of paint fall. After a loss the world is nearly dark. Under the feet the
// picture goes on as earth, and the words and buttons stand on that.
// Everything is painted once, when the screen opens; the page only moves the finished pictures.

import type { Tone } from "../gfx/palette";
import { el } from "./dom";
import { withoutLight } from "./onelight";

export interface StageView {
  /** The backdrop of the level at the sprites' pixel size. */
  backdrop: HTMLCanvasElement;
  /** The row of the picture the ground starts at. */
  ground: number;
}

/** Rows of ground in sight under the party before the earth with the words begins. */
export const GROUND_ROWS = 15;
/** Rows of earth painted under that. */
const EARTH_ROWS = 170;

type Rgb = readonly [number, number, number];
/** The color the shade has, and the light that comes up behind a party that won. */
const WON_SHADE: Rgb = [26, 14, 58];
const LOST_SHADE: Rgb = [22, 8, 22];
/** The light of a story scene, as parts of red, green and blue: late blue, or red with the Herald. */
const STORY_LIGHT: Rgb = [0.8, 0.84, 1.16];
const GRIM_LIGHT: Rgb = [1.12, 0.6, 0.86];
const EARTH_SHADE: Rgb = [15, 9, 26];
const SUN: Rgb = [255, 214, 138];
const GLOW: Rgb = [255, 158, 92];

/** Up to this distance from its middle (in pixels) the rising sun is a disc... */
const DISC = 62;
const DISC_LIGHT = 0.92;
/** ...with rings around it: their reach, and how much light they hold. */
const RINGS = [
  [70, 0.6],
  [92, 0.42],
  [124, 0.27],
  [168, 0.14],
] as const;

/** How far over the ground the middle of the sun stands, in pixels. */
const SUN_RISE = 62;
/** Rays around the sun, and how far they reach. */
const RAYS = 18;
const RAY_REACH = 250;

/** The sun's light at a point, in flat steps, `dx` and `dy` pixels from its middle. */
export function sunLight(dx: number, dy: number): number {
  const far = Math.sqrt(dx * dx + dy * dy);
  if (far <= DISC) return DISC_LIGHT;
  if (far > RAY_REACH) return 0;
  let light = 0;
  for (const [reach, ring] of RINGS)
    if (far <= reach) {
      light = ring;
      break;
    }
  // Every second wedge around the disc is a ray, one step brighter than the ring it crosses.
  const wedge = Math.floor((Math.atan2(dy, dx) / (Math.PI * 2) + 1) * RAYS * 2 + 0.5) % 2 === 0;
  return wedge ? light + 0.09 : light;
}

/**
 * How much shade lies on a point of the scene, 0 to 1: `u` from -1 to 1 across the picture, `v` the
 * height over the ground (1 at the top of the picture).
 */
export function sceneShade(u: number, v: number, won: boolean): number {
  const far = Math.sqrt((u * 1.25) ** 2 + (v * 1.1) ** 2);
  return won ? Math.min(0.78, 0.2 + far * 0.72) : Math.min(0.95, 0.66 + far * 0.4);
}

/** How bright a story scene is: light low over the ground, dark toward the top. */
export function storyLight(v: number): number {
  return Math.max(0.2, 0.72 - Math.max(0, v) * 0.8);
}

/** How dark the earth is `depth` rows under the ground line; words stand on it from row 20 down. */
export function earthShade(depth: number, won: boolean): number {
  return Math.min(0.93, (won ? 0.1 : 0.5) + depth * 0.034);
}

/** What the scene is painted for: a win, a loss, a talk, or a talk with the Herald. */
export type Mood = "won" | "lost" | "story" | "grim";

export interface Stage {
  /** Everything over the earth: its last row is GROUND_ROWS under the ground line. */
  scene: HTMLCanvasElement;
  /** The earth below, joining the scene without a seam. */
  earth: HTMLCanvasElement;
  /** Blades of grass that stand in front of the party's feet. */
  grass: HTMLCanvasElement;
  /** A one for each pixel over the ground that is open sky; empty after a loss. */
  sky: Uint8Array<ArrayBuffer>;
}

/** The middle of the colors of a row, each of the three by itself. */
function middleOfRow(d: Uint8ClampedArray, w: number, y: number): [number, number, number] {
  const middle = (part: number): number =>
    Uint8Array.from({ length: w }, (_, x) => d[(y * w + x) * 4 + part]!).sort()[w >> 1]!;
  return [middle(0), middle(1), middle(2)];
}

/**
 * Which pixels of the backdrop are open sky (1). `d` is RGBA.
 * The top of a picture may be leaves and its foot is hills, so the search starts in between, on a row
 * that is mostly sky. From there it follows the sky's color row by row, up and down, since that color
 * changes only a little from one row to the next. Arches, towers and clouds stand out from it.
 */
export function skyMask(d: Uint8ClampedArray, w: number, rows: number): Uint8Array<ArrayBuffer> {
  const sky = new Uint8Array(w * rows);
  const start = Math.floor(rows * SKY_ROW);
  const first = middleOfRow(d, w, start);
  const near = first[0] + first[1] + first[2] < NIGHT ? NEAR_SKY.night : NEAR_SKY.day;
  for (const step of [-1, 1]) {
    let [r, g, b] = first;
    let lean = 0;
    for (let y = start; y >= 0 && y < rows && lean < LEAN_ROWS; y += step) {
      const sum = [0, 0, 0];
      let found = 0;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (Math.abs(d[i]! - r) + Math.abs(d[i + 1]! - g) + Math.abs(d[i + 2]! - b) > near)
          continue;
        sky[y * w + x] = 1;
        found++;
        for (let k = 0; k < 3; k++) sum[k]! += d[i + k]!;
      }
      // A row with little sky, like the rail of a bridge, keeps the color of the row before it.
      const little = found < w * 0.15;
      lean = little ? lean + 1 : 0;
      if (!little) [r, g, b] = [sum[0]! / found, sum[1]! / found, sum[2]! / found];
    }
  }
  return sky;
}

/** Where in the picture over the ground a row is mostly sky, as a share of its height. */
const SKY_ROW = 0.45;
/** How far a pixel may be from the sky's color in its row, all three colors summed. */
const NEAR_SKY = { day: 42, night: 38 } as const;
/** After so many rows in a line with little sky, the search is among the hills or the leaves. */
const LEAN_ROWS = 32;
/** A sky whose three colors sum to less than this is a night sky. */
const NIGHT = 180;
/** Whatever is brighter than this in the sky (clouds, stars, the moon) stands behind the sun. */
const SKY_THING = 150;

const toward = (from: number, to: number, t: number): number => from + (to - from) * t;

/** Cuts `rows` rows from `y` out of a picture. */
function cut(from: HTMLCanvasElement, y: number, rows: number, className: string) {
  const canvas = el("canvas", className);
  canvas.width = from.width;
  canvas.height = rows;
  canvas.getContext("2d")?.drawImage(from, 0, -y);
  return canvas;
}

/** Paints the world with the light of the moment on it. */
export function paintStage(view: StageView, mood: Mood): Stage {
  const won = mood === "won";
  const story = mood === "story" || mood === "grim";
  const { ground } = view;
  // The light that rises behind the party is the only sun: the level's own is out. (A story scene
  // comes with its light already out.)
  const backdrop = story ? view.backdrop : withoutLight(view.backdrop, ground);
  const w = backdrop.width;
  const h = ground + GROUND_ROWS + EARTH_ROWS;
  const whole = el("canvas", "");
  whole.width = w;
  whole.height = h;
  const ctx = whole.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { scene: whole, earth: whole, grass: whole, sky: new Uint8Array(0) };
  ctx.drawImage(backdrop, 0, 0);
  // The picture ends a little under the grass. Its earth goes on mirrored, then mirrored again.
  const soil = Math.max(1, Math.floor((backdrop.height - ground) / 2));
  for (let y = backdrop.height; y < h; y++) {
    const k = (y - backdrop.height) % (soil * 2);
    const from = backdrop.height - 1 - (k < soil ? k : soil * 2 - 1 - k);
    ctx.drawImage(backdrop, 0, from, w, 1, (y * 37) % 60 > 30 ? 0 : -(w >> 3), y, w, 1);
    ctx.drawImage(backdrop, 0, from, w >> 3, 1, w - (w >> 3), y, w >> 3, 1);
  }
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const dark = won ? WON_SHADE : LOST_SHADE;
  const [hr, hg, hb] = mood === "grim" ? GRIM_LIGHT : STORY_LIGHT;
  // After a loss the colors go out as well, and where the Herald speaks they fade.
  const grey = mood === "lost" ? 0.7 : mood === "grim" ? 0.25 : 0;
  const sunY = ground - SUN_RISE;
  const sky = mood === "lost" ? new Uint8Array(0) : skyMask(d, w, ground);
  for (let y = 0; y < h; y++) {
    const v = (ground - y) / ground;
    const under = y - ground;
    const [tr, tg, tb] = under < 0 ? dark : EARTH_SHADE;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = d[i]!;
      let g = d[i + 1]!;
      let b = d[i + 2]!;
      const luma = r * 0.3 + g * 0.59 + b * 0.11;
      let sun = 0;
      if (won && under < 0) {
        sun = sunLight(x + 0.5 - w / 2, y + 0.5 - sunY);
        // Hills, trees and towers stand in front of the rings and rays: little of their light shows.
        if (sun > 0 && sun < DISC_LIGHT && luma <= SKY_THING && !sky[y * w + x]) sun *= 0.35;
      }
      if (grey > 0) {
        r += (luma - r) * grey;
        g += (luma - g) * grey;
        b += (luma - b) * grey;
      }
      if (story && under < 0) {
        // The colors keep their depth: each is dimmed, none is washed over.
        const lit = storyLight(v);
        d[i] = r * hr * lit;
        d[i + 1] = g * hg * lit;
        d[i + 2] = b * hb * lit;
        continue;
      }
      const shade = under < 0 ? sceneShade((x / w) * 2 - 1, v, won) : earthShade(under, won);
      const [lr, lg, lb] = sun >= DISC_LIGHT ? SUN : GLOW;
      d[i] = toward(toward(r, tr, shade), lr, sun);
      d[i + 1] = toward(toward(g, tg, shade), lg, sun);
      d[i + 2] = toward(toward(b, tb, shade), lb, sun);
    }
  }
  ctx.putImageData(image, 0, 0);
  return {
    scene: cut(whole, 0, ground + GROUND_ROWS, "results-scene"),
    earth: cut(whole, ground + GROUND_ROWS, EARTH_ROWS, "results-soil"),
    grass: grassFront(d, w, ground),
    sky,
  };
}

/** Height of the blade of grass in a column, 0 for none: tufts of two to six blades with gaps. */
export function bladeHeight(x: number): number {
  const tuft = Math.sin(x * 0.21) + Math.sin(x * 0.087 + 1.3);
  if (tuft < 0.35) return 0;
  const tall = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1;
  return x % 2 === 0 ? Math.round(2 + tall * 4 * Math.min(1, tuft)) : Math.round(tall * 2);
}

const GRASS_ROWS = 10;

/** Blades in the colors of the ground they grow from. */
function grassFront(scene: Uint8ClampedArray, w: number, ground: number): HTMLCanvasElement {
  const canvas = el("canvas", "results-grass");
  canvas.width = w;
  canvas.height = GRASS_ROWS;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  for (let x = 0; x < w; x++) {
    const tall = bladeHeight(x);
    for (let k = 0; k < tall; k++) {
      const i = ((ground + 1) * w + x) * 4;
      const t = 0.62 + (k / 6) * 0.5;
      ctx.fillStyle = `rgb(${[0, 1, 2].map((c) => Math.round(Math.min(255, scene[i + c]! * t))).join()})`;
      ctx.fillRect(x, GRASS_ROWS - 1 - k, 1, 1);
    }
  }
  return canvas;
}

/**
 * The pixels of a figure that the open air touches from above or from the side of the sun (`side` -1
 * for the left, 1 for the right, 0 for both). `solid` holds 1 for each pixel of the figure. Gaps
 * inside it, between an arm and the body, are not open air: light there would only look like noise.
 */
export function litEdge(solid: Uint8Array, w: number, h: number, side: number): Uint8Array {
  // The open air, spread in from the border around the picture.
  const wide = w + 2;
  const air = new Uint8Array(wide * (h + 2));
  const open = [0];
  air[0] = 1;
  while (open.length > 0) {
    const k = open.pop()!;
    const x = k % wide;
    const y = Math.floor(k / wide);
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ] as const) {
      if (nx < 0 || ny < 0 || nx >= wide || ny >= h + 2 || air[ny * wide + nx]) continue;
      const inside = nx > 0 && ny > 0 && nx <= w && ny <= h;
      if (inside && solid[(ny - 1) * w + nx - 1]) continue;
      air[ny * wide + nx] = 1;
      open.push(ny * wide + nx);
    }
  }
  const lit = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!solid[y * w + x]) continue;
      const at = (y + 1) * wide + x + 1;
      if (air[at - wide] || (side <= 0 && air[at - 1]) || (side >= 0 && air[at + 1]))
        lit[y * w + x] = 1;
    }
  return lit;
}

/**
 * The sun's light along the edge of a hero, just inside the dark outline, so their shape stays
 * whole in front of the sun. Their feet sink a little into the shade.
 */
export function sunEdge(sprite: HTMLCanvasElement, side: number): HTMLCanvasElement {
  const { width: w, height: h } = sprite;
  const ctx = sprite.getContext("2d", { willReadFrequently: true });
  if (!ctx) return sprite;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const solid = Uint8Array.from({ length: w * h }, (_, k) => (d[k * 4 + 3]! > 127 ? 1 : 0));
  const outline = litEdge(solid, w, h, 0);
  const inner = solid.map((on, k) => (on && !outline[k] ? 1 : 0));
  const lit = litEdge(inner, w, h, side);
  for (let y = 0; y < h; y++) {
    const deep = (y / h) ** 2 * 0.3;
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      const t = lit[k] ? 0.62 - (y / h) * 0.3 : 0;
      for (let c = 0; c < 3; c++) {
        const own = toward(d[k * 4 + c]!, WON_SHADE[c]!, deep);
        d[k * 4 + c] = toward(own, SUN[c]!, t);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  return sprite;
}

/** A drop of paint, two sizes: rows of [first column, width]. */
const DROPS = [
  [
    [1, 1],
    [0, 3],
    [0, 3],
  ],
  [
    [2, 1],
    [1, 3],
    [0, 5],
    [0, 5],
    [1, 3],
  ],
] as const;

/**
 * Drops of paint in the party's colors, spread over a picture that repeats downward: its upper half
 * is the same as its lower half, so it can slide by half its height for ever.
 */
export function paintRain(tones: readonly Tone[], w: number, h: number): HTMLCanvasElement {
  const canvas = el("canvas", "results-rain");
  canvas.width = w;
  canvas.height = h * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const count = Math.round((w * h) / 2600);
  for (let k = 0; k < count; k++) {
    // An even spread without a random generator: steps of the golden ratio and its square.
    const x = Math.floor(((k * 0.7548776662) % 1) * (w - 6));
    const y = Math.floor(((k * 0.5698402911) % 1) * (h - 6));
    const tone = tones[k % tones.length]!;
    const drop = DROPS[k % 3 === 0 ? 1 : 0]!;
    for (const top of [y, y + h]) {
      drop.forEach(([from, long], row) => {
        ctx.fillStyle = `#${tone.main.toString(16).padStart(6, "0")}`;
        ctx.fillRect(x + from, top + row, long, 1);
      });
      ctx.fillStyle = `#${tone.hi.toString(16).padStart(6, "0")}`;
      ctx.fillRect(x + (drop.length > 3 ? 1 : 0), top + (drop.length > 3 ? 2 : 1), 1, 1);
    }
  }
  return canvas;
}
