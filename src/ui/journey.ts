/**
 * The Journey: every level is a window into its place, with the one who waits there before the light. A boss
 * that is not beaten yet is only a dark shape with lit edges. The land is that of the story scenes, in a color of
 * its own for each level, and the bosses are those of the field. Everything is painted once, a window at a time
 * after the screen is there, and kept.
 */

import type { BossKind } from "../game/battle/enemies";
import { mix } from "../gfx/color";
import type { Pixels } from "../gfx/enlarge";
import { ENEMY_PIXELS } from "../gfx/enemypixels";
import { BOSS_EYES, decodePixels } from "../gfx/foes";
import { el } from "./dom";
import { flatStep } from "./pixelstage";
import { onGrid, starCanvas } from "./results";
import { T } from "./strings";
import { paintFloor } from "./storyground";
import { airOf, lightLand, paintLand, type Land } from "./storyland";

export interface LevelCard {
  id: number;
  name: string;
  subtitle: string;
  boss?: BossKind | undefined;
  locked: boolean;
  /** 0 when not cleared yet. */
  stars: number;
}

/** How a level stands: won, open and next, or still closed. */
export type Standing = "won" | "next" | "closed";

export const standingOf = ({ locked, stars }: Pick<LevelCard, "locked" | "stars">): Standing =>
  locked ? "closed" : stars > 0 ? "won" : "next";

/** The size of a picture in its own pixels, and the row the grass begins in. The middle is always in sight. */
export const VIEW = { w: 176, h: 104, ground: 86 } as const;

/** One light for each level, from the first morning to the ice at the end of the road. */
const LIGHTS = [
  0xffe08a, 0x8fe0d2, 0xffb347, 0xff6a3c, 0xb9b4ff, 0x4fc3e0, 0xd07cf0, 0xc8f4ff,
] as const;
export const lightOf = (id: number): number => LIGHTS[(id - 1) % LIGHTS.length]!;

/** Where the upper left corner of each boss lies in the picture. All look to the left, over the road. */
export const PLACE: Record<BossKind, { x: number; y: number }> = {
  herald: { x: 62, y: 7 },
  wisp: { x: 62, y: 3 },
  brute: { x: 44, y: 5 },
  drake: { x: 46, y: 24 },
  phantom: { x: 40, y: 8 },
  slime: { x: 44, y: 12 },
  witch: { x: 58, y: 4 },
  dragon: { x: 46, y: -36 },
};

const NIGHT = 0x0b0a1c;
const parts = (color: number): number[] => [16, 8, 0].map((s) => (color >> s) & 255);

/** The land is one long picture: every level looks at a part of it, and it lies low, to leave the sky open. */
const LONG = 560;
const LOW = 24;
let land: Land | null = null;

function landAt(left: number): Land {
  const { w, ground } = VIEW;
  if (!land) {
    const sky = new ImageData(LONG, ground);
    land = paintLand(sky, new Uint8Array(LONG * ground).fill(1), ground, parts(0x4a5a4c), false);
  }
  const picture = new ImageData(w, ground);
  // Above the land there is nothing but sky.
  const depth = new Float32Array(w * ground).fill(Math.max(...land.depth.subarray(0, LONG)));
  for (let y = LOW; y < ground; y++) {
    const from = (y - LOW) * LONG + left;
    picture.data.set(land.picture.data.subarray(from * 4, (from + w) * 4), y * w * 4);
    depth.set(land.depth.subarray(from, from + w), y * w);
  }
  return { picture, depth };
}

/** Draws the tones of the land together in the color of its one light. */
function wash(d: Uint8ClampedArray, lamp: readonly number[], bright: number): void {
  const most = Math.max(...lamp);
  for (let i = 0; i < d.length; i += 4) {
    const gray = (d[i]! * 0.35 + d[i + 1]! * 0.45 + d[i + 2]! * 0.2) * bright;
    for (let k = 0; k < 3; k++)
      d[i + k] = d[i + k]! * 0.3 + gray * (0.22 + (0.6 * lamp[k]!) / most);
  }
}

/** The one who waits there, in the light behind them: in full color once beaten, before that only a shape. */
function paintBoss(d: Uint8ClampedArray, kind: BossKind, id: number, standing: Standing): void {
  const { w, h } = VIEW;
  const art: Pixels = decodePixels(ENEMY_PIXELS[kind].boss!);
  const { x: left, y: top } = PLACE[kind];
  const sun = sunOf(kind);
  const lamp = parts(lightOf(id));
  const dark = parts(NIGHT);
  const solid = (u: number, v: number): boolean =>
    u >= 0 && u < art.width && v >= 0 && v < art.height && art.px[v * art.width + u]! >>> 24 > 127;
  for (let y = Math.max(0, top); y < Math.min(h, top + art.height); y++)
    for (let x = Math.max(0, left); x < Math.min(w, left + art.width); x++) {
      const [u, v] = [x - left, y - top];
      if (!solid(u, v)) continue;
      const own = art.px[v * art.width + u]!;
      const edge = !solid(u - 1, v) || !solid(u + 1, v) || !solid(u, v - 1);
      const inner = !solid(u - 2, v) || !solid(u, v - 2);
      const near = Math.max(0, 1 - Math.max(0, Math.hypot(x - sun.x, y - sun.y) - sun.r) / 80);
      const rim = edge ? 0.3 + 0.6 * near : inner ? 0.28 * near : 0;
      for (let k = 0; k < 3; k++) {
        const tone = (own >> (k * 8)) & 255;
        const base =
          standing === "won" ? tone * 0.95 : dark[k]! + tone * 0.1 + (lamp[k]! * 0.1 * y) / h;
        d[(y * w + x) * 4 + k] = base + (lamp[k]! - base) * rim;
      }
    }
}

/** The light behind a boss: at the head, or at the crown of the king, whose face is deep in his body. */
export function sunOf(kind: BossKind): { x: number; y: number; r: number } {
  const { width, rows } = ENEMY_PIXELS[kind].boss!;
  const eyes = BOSS_EYES[kind];
  const { x, y } = PLACE[kind];
  return {
    x: Math.round(x + eyes.x * width) + 8,
    y: Math.round(y + eyes.y * rows.split("/").length) - (kind === "slime" ? 36 : 2),
    r: 31,
  };
}

/** The levels that end at the sea, and in the snow. */
const SEA = 6;
const SNOW = 8;

/** Still water, with the light on it in short strokes, wide at the far shore. */
function paintSea(lamp: readonly number[], sunX: number): ImageData {
  const { w, h, ground } = VIEW;
  const image = new ImageData(w, h - ground);
  const deep = parts(0x0c1a34);
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < w; x++) {
      const off = Math.abs(x - sunX - 5 * Math.sin(y * 2.1));
      const wave = Math.sin(x * 0.42 + y * 2.7) + Math.sin(x * 0.17 - y * 1.3);
      const light = y === 0 ? 0.55 : wave > 0.5 ? Math.max(0.1, 0.95 - off / (30 + y * 2)) : 0.06;
      const at = (y * w + x) * 4;
      for (let k = 0; k < 3; k++)
        image.data[at + k] = deep[k]! + (lamp[k]! - deep[k]!) * flatStep(light, x, y, 6, 0.4);
      image.data[at + 3] = 255;
    }
  return image;
}

/** The window into a level. */
export function paintLevel(id: number, kind: BossKind, standing: Standing): ImageData {
  const { w, h, ground } = VIEW;
  const color = lightOf(id);
  const lamp = parts(color);
  const image = new ImageData(w, h);
  const d = image.data;
  const sun = sunOf(kind);
  const here = landAt(((id * 3) % 8) * 54);
  const lit = lightLand(here, sun.x, sun.y, color, 0.9, 0, ground);
  wash(lit.data, lamp, id === SNOW ? 1.9 : 1.1);
  const air = airOf(here);
  const [night, disc, glow] = [NIGHT, mix(color, 0xffffff, 0.35), mix(color, NIGHT, 0.25)].map(
    parts,
  ) as [number[], number[], number[]];
  for (let y = 0, at = 0; y < ground; y++)
    for (let x = 0; x < w; x++, at++) {
      const far = Math.hypot(x - sun.x, y - sun.y) - sun.r;
      // The light belongs to the one who waits: it stands whole behind the head, before the land.
      if (far >= 0 && !air[at]) {
        for (let k = 0; k < 3; k++) d[at * 4 + k] = lit.data[at * 4 + k]!;
      } else {
        const ring = flatStep(Math.max(0, 1 - far / 96) ** 1.4, x, y, 9, 0.5);
        for (let k = 0; k < 3; k++)
          d[at * 4 + k] =
            far < -2
              ? disc[k]!
              : far < 0
                ? 255 - (255 - disc[k]!) * 0.4
                : night[k]! + (glow[k]! - night[k]!) * (0.12 + 0.7 * ring);
      }
      d[at * 4 + 3] = 255;
    }
  const grass = parts(mix(mix(color, 0x3a4a44, 0.6), NIGHT, 0.45));
  const floor =
    id === SEA
      ? paintSea(lamp, sun.x)
      : paintFloor(w, id === SNOW ? parts(0x9fb4c8) : grass, color, sun.x, [], 0, h - ground);
  d.set(floor.data, ground * w * 4);
  paintBoss(d, kind, id, standing);
  if (standing === "closed")
    for (let i = 0; i < d.length; i += 4) {
      const gray = d[i]! * 0.35 + d[i + 1]! * 0.45 + d[i + 2]! * 0.2;
      for (let k = 0; k < 3; k++)
        d[i + k] = (d[i + k]! * 0.7 + gray * 0.3) * 0.62 + night[k]! * 0.38;
    }
  return image;
}

const painted = new Map<string, HTMLCanvasElement>();
let timer = 0;

/** The pictures of the levels: those that are there already, and the others as soon as they are painted. */
function hang(windows: readonly { frame: HTMLElement; level: LevelCard }[]): void {
  window.clearTimeout(timer);
  const wait = windows.filter(({ frame, level }) => {
    const known = painted.get(level.id + standingOf(level));
    if (known) frame.prepend(known);
    return !known;
  });
  const next = (): void => {
    const one = wait.shift();
    if (!one || !one.frame.isConnected) return;
    const { frame, level } = one;
    const standing = standingOf(level);
    const canvas = el("canvas", "level-view");
    [canvas.width, canvas.height] = [VIEW.w, VIEW.h];
    canvas
      .getContext("2d")
      ?.putImageData(paintLevel(level.id, level.boss ?? "herald", standing), 0, 0);
    painted.set(level.id + standing, onGrid(canvas));
    frame.prepend(canvas);
    timer = window.setTimeout(next, 16);
  };
  // The words come first.
  timer = window.setTimeout(next, 30);
}

/** Three small stars, the won ones of gold. */
function stars(won: number): HTMLElement {
  const row = el("span", "level-stars");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", T.starsWon(won));
  for (let k = 0; k < 3; k++) row.append(onGrid(starCanvas(6, k < won)));
  return row;
}

/** One window per level; closed ones cannot be entered. */
export function journeyGrid(
  levels: readonly LevelCard[],
  onPick: (id: number) => void,
): HTMLElement {
  const grid = el("div", "level-grid");
  const windows = levels.map((level) => {
    const card = el("button", `level-card ${standingOf(level)}`);
    card.type = "button";
    card.disabled = level.locked;
    card.style.setProperty("--light", `#${lightOf(level.id).toString(16).padStart(6, "0")}`);
    const frame = el("span", "level-window");
    if (level.boss) frame.style.setProperty("--head", String(sunOf(level.boss).y));
    if (level.stars > 0) frame.append(stars(level.stars));
    const plate = el("span", "level-plate");
    plate.append(
      el("span", "level-number", String(level.id)),
      el("span", "level-name", level.name),
      el("span", "level-sub", level.locked ? T.locked : level.subtitle),
    );
    card.append(frame, plate);
    if (!level.locked) card.addEventListener("click", () => onPick(level.id));
    grid.append(card);
    return { frame, level };
  });
  // The grid has to be on the page before its windows are painted.
  window.setTimeout(() => hang(windows), 0);
  return grid;
}
