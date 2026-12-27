/**
 * The Journey: every level is a window into its place, with the one who waits there before the light. A boss
 * that is not beaten yet is only a dark shape with lit edges. The land is that of the story scenes, in a color of
 * its own for each level, and the bosses are those of the field. Everything is painted once, a window at a time
 * after the screen is there, and kept.
 */

import type { BossKind } from "../game/battle/enemies";
import { css, mix } from "../gfx/color";
import type { Pixels } from "../gfx/enlarge";
import { ENEMY_PIXELS } from "../gfx/enemypixels";
import { BOSS_EYES, decodePixels } from "../gfx/foes";
import { el } from "./dom";
import { flatStep } from "./pixelstage";
import { onGrid, starCanvas } from "./results";
import { T } from "./strings";
import { paintFloor } from "./storyground";
import { airOf, landSteps, lightLand, type Land } from "./storyland";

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
const CARD = 0x160c28;
const parts = (color: number): number[] => [16, 8, 0].map((s) => (color >> s) & 255);

/** The land is one long picture: every level looks at a part of it, and it lies low, to leave the sky open. */
const LONG = 560;
const LOW = 24;
let land: Land | null = null;

function* landAt(left: number): Generator<void, Land> {
  const { w, ground } = VIEW;
  if (!land) {
    const sky = new ImageData(LONG, ground);
    const open = new Uint8Array(LONG * ground).fill(1);
    land = yield* landSteps(sky, open, ground, parts(0x4a5a4c), false);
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
function paintBoss(
  d: Uint8ClampedArray,
  art: Pixels,
  kind: BossKind,
  id: number,
  standing: Standing,
): void {
  const { w, h } = VIEW;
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
  const known = suns.get(kind);
  if (known) return known;
  const { width, rows } = ENEMY_PIXELS[kind].boss!;
  const eyes = BOSS_EYES[kind];
  const { x, y } = PLACE[kind];
  const sun = {
    x: Math.round(x + eyes.x * width) + 8,
    y: Math.round(y + eyes.y * rows.split("/").length) - (kind === "slime" ? 36 : 2),
    r: 31,
  };
  suns.set(kind, sun);
  return sun;
}
const suns = new Map<BossKind, { x: number; y: number; r: number }>();

/** How many rows are lit in one step. */
const BAND = 16;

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

/** The window into a level, in steps small enough to paint while the screen is open. */
export function* levelSteps(
  id: number,
  kind: BossKind,
  standing: Standing,
): Generator<void, ImageData> {
  const { w, h, ground } = VIEW;
  const color = lightOf(id);
  const lamp = parts(color);
  const image = new ImageData(w, h);
  const d = image.data;
  const sun = sunOf(kind);
  const here = yield* landAt(((id * 3) % 8) * 54);
  const lit = new Uint8ClampedArray(w * ground * 4);
  for (let y = 0; y < ground; y += BAND) {
    yield;
    const band = lightLand(here, sun.x, sun.y, color, 0.9, y, Math.min(ground, y + BAND));
    wash(band.data, lamp, id === SNOW ? 1.9 : 1.1);
    lit.set(band.data, y * w * 4);
  }
  const air = airOf(here);
  const [night, disc, glow] = [NIGHT, mix(color, 0xffffff, 0.35), mix(color, NIGHT, 0.25)].map(
    parts,
  ) as [number[], number[], number[]];
  for (let y = 0, at = 0; y < ground; y++) {
    if (y % BAND === 0) yield;
    for (let x = 0; x < w; x++, at++) {
      const far = Math.hypot(x - sun.x, y - sun.y) - sun.r;
      // The light belongs to the one who waits: it stands whole behind the head, before the land.
      if (far >= 0 && !air[at]) {
        for (let k = 0; k < 3; k++) d[at * 4 + k] = lit[at * 4 + k]!;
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
  }
  yield;
  const grass = parts(mix(mix(color, 0x3a4a44, 0.6), NIGHT, 0.45));
  const floor =
    id === SEA
      ? paintSea(lamp, sun.x)
      : paintFloor(w, id === SNOW ? parts(0x9fb4c8) : grass, color, sun.x, [], 0, h - ground);
  d.set(floor.data, ground * w * 4);
  yield;
  const art = decodePixels(ENEMY_PIXELS[kind].boss!);
  yield;
  paintBoss(d, art, kind, id, standing);
  if (standing === "closed")
    for (let i = 0; i < d.length; i += 4) {
      const gray = d[i]! * 0.35 + d[i + 1]! * 0.45 + d[i + 2]! * 0.2;
      for (let k = 0; k < 3; k++)
        d[i + k] = (d[i + k]! * 0.7 + gray * 0.3) * 0.62 + night[k]! * 0.38;
    }
  return image;
}

/** How long the painter works before the screen has its turn, in milliseconds. */
const TURN = 16;

function* windowOf(level: LevelCard): Generator<void, HTMLElement> {
  const image = yield* levelSteps(level.id, level.boss ?? "herald", standingOf(level));
  const canvas = el("canvas", "level-view");
  [canvas.width, canvas.height] = [VIEW.w, VIEW.h];
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return onGrid(canvas);
}

/** Three small stars, the won ones of gold. */
function* starsOf({ stars }: LevelCard): Generator<void, HTMLElement> {
  const row = el("span", "level-stars");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", T.starsWon(stars));
  for (let k = 0; k < 3; k++) {
    row.append(onGrid(starCanvas(6, k < stars)));
    yield;
  }
  return row;
}

/** A padlock, where the stars of an open level are: "#" the bow, "o" the body, "x" its shade. */
const LOCK = (
  "...#####.../..#######../..##...##../..##...##../..##...##../ooooooooooo/ooooooooooo/" +
  "oooo...oooo/oooo...oooo/ooooo.ooooo/ooooo.ooooo/ooooooooooo/xxxxxxxxxxx"
).split("/");

function* lockOf({ id }: LevelCard): Generator<void, HTMLElement> {
  const canvas = el("canvas", "");
  [canvas.width, canvas.height] = [LOCK[0]!.length + 2, LOCK.length + 2];
  const ctx = canvas.getContext("2d");
  const metal = mix(lightOf(id), 0xe6e0f4, 0.6);
  const paint = (color: number, grow: number, ink = "#ox"): void => {
    if (ctx) ctx.fillStyle = css(color);
    LOCK.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (ink.includes(c)) ctx?.fillRect(x + 1 - grow, y + 1 - grow, 1 + grow * 2, 1 + grow * 2);
      }),
    );
  };
  paint(NIGHT, 1);
  paint(mix(metal, NIGHT, 0.25), 0, "#");
  paint(metal, 0, "o");
  paint(mix(metal, NIGHT, 0.45), 0, "x");
  const slot = el("span", "level-stars");
  slot.append(onGrid(canvas));
  yield;
  return slot;
}

/** The gold stars in front of a rule. */
function* goldStars(count: number): Generator<void, HTMLElement> {
  const row = el("span", "");
  for (let k = 0; k < count; k++) {
    row.append(onGrid(starCanvas(6, true)));
    yield;
  }
  return row;
}

export interface Job {
  /** What the picture shows: one that was painted before is taken from the shelf. */
  key: string;
  frame: HTMLElement;
  paint: () => Generator<void, HTMLElement>;
}

const shelf = new Map<string, HTMLElement>();
/** Counts the visits: a painter left over from an earlier one stops. */
let visit = 0;
let busy = false;

/** True while windows are being painted: other work for free moments should wait. */
export const journeyBusy = (): boolean => busy;

/** Hangs the pictures that are there already, and the others as soon as they are painted. */
export function hang(jobs: readonly Job[], turn = TURN): void {
  const mine = ++visit;
  const wait = jobs.filter(({ key, frame }) => {
    const known = shelf.get(key);
    if (known) frame.append(known);
    return !known;
  });
  let steps: Generator<void, HTMLElement> | null = null;
  const next = (): void => {
    const until = performance.now() + turn;
    const job = wait[0];
    if (mine !== visit) return;
    // Whoever leaves takes no paint along: the rest is painted at the next visit.
    busy = job !== undefined && job.frame.isConnected && !job.frame.closest("[hidden]");
    if (!job || !busy) return;
    steps ??= job.paint();
    let step = steps.next();
    while (!step.done && performance.now() < until) step = steps.next();
    if (step.done) {
      shelf.set(job.key, step.value);
      job.frame.append(step.value);
      steps = null;
      wait.shift();
    }
    later();
  };
  // One turn for each frame, after it has been drawn: timers alone would run ahead of the frames.
  const later = (): unknown => requestAnimationFrame(() => window.setTimeout(next, 0));
  busy = wait.length > 0;
  // The screen comes first: the painter starts when it has been shown.
  requestAnimationFrame(() => requestAnimationFrame(later));
}

/** The colors of a card: its light, and what is left of it on the frame, in the sky and on the plate. */
function tonesOf(light: number): Record<string, string> {
  return {
    "--light": css(light),
    "--edge": css(mix(CARD, light, 0.45)),
    "--air": css(mix(NIGHT, light, 0.3)),
    "--plate": css(mix(CARD, light, 0.26)),
    "--foot": css(mix(CARD, light, 0.08)),
  };
}

/** The window of a level with its stars or its lock, and the plate with its name. */
function faceOf(level: LevelCard, jobs: Job[]): [frame: HTMLElement, plate: HTMLElement] {
  const { id, stars, locked } = level;
  const frame = el("span", "level-window");
  if (level.boss) frame.style.setProperty("--head", String(sunOf(level.boss).y));
  if (stars > 0) jobs.push({ key: `stars ${id} ${stars}`, frame, paint: () => starsOf(level) });
  if (locked) jobs.push({ key: `lock ${id}`, frame, paint: () => lockOf(level) });
  jobs.push({ key: `${standingOf(level)} ${id}`, frame, paint: () => windowOf(level) });
  const plate = el("span", "level-plate");
  plate.append(el("span", "level-number", String(id)), el("span", "level-name", level.name));
  return [frame, plate];
}

/** A window, and the bar that speaks of it, take the light of the level or of the hero. */
export function lightBy(light: number, node: HTMLElement): void {
  for (const [name, color] of Object.entries(tonesOf(light))) node.style.setProperty(name, color);
}

/** Where the party stands while the fight is paused: the window of its level, the wave, and the hint or another word. */
export function pauseView(level: LevelCard, wave: string, word = wordOf(level)): HTMLElement {
  const card = el("div", "level-card");
  const jobs: Job[] = [];
  lightBy(lightOf(level.id), card);
  const [frame, plate] = faceOf(level, jobs);
  plate.append(el("span", "level-wave", wave), el("span", "level-word", word));
  card.append(frame, plate);
  // The fight is drawn behind it, so a frame has less room for the painter.
  hang(jobs, 10);
  return card;
}

/**
 * One window per level; closed ones cannot be entered. Under them stand the hint of one level, the next one or
 * the one that is pointed at, and what the stars are given for.
 */
export function journeyParts(
  levels: readonly LevelCard[],
  rules: string,
  onPick: (id: number) => void,
): HTMLElement[] {
  const grid = el("div", "level-grid");
  const foot = el("div", "level-foot");
  const hint = el("p", "level-hint");
  const jobs: Job[] = [];
  const tell = (level: LevelCard | undefined): void => {
    if (!level) return;
    lightBy(lightOf(level.id), foot);
    hint.replaceChildren(el("b", "", String(level.id)), el("span", "", wordOf(level)));
  };
  const first = chosenAt(levels);
  tell(first);
  for (const level of levels) {
    const { id, locked } = level;
    const card = el("button", `level-card ${standingOf(level)}`);
    card.type = "button";
    card.disabled = locked;
    card.setAttribute("aria-label", `${id} ${level.name}. ${wordOf(level)}`);
    lightBy(lightOf(id), card);
    card.append(...faceOf(level, jobs));
    if (!locked) card.addEventListener("click", () => onPick(id));
    card.addEventListener("pointerenter", () => tell(level));
    card.addEventListener("focus", () => tell(level));
    card.addEventListener("pointerleave", () => tell(first));
    card.addEventListener("blur", () => tell(first));
    grid.append(card);
  }
  const legend = el("p", "star-rules");
  for (const { rule, count, words } of rulesOf(rules)) {
    const line = el("span", "star-rule");
    const frame = el("span", "rule-stars");
    frame.style.setProperty("--n", String(count));
    line.setAttribute("aria-label", rule);
    line.append(frame, el("span", "", words));
    legend.append(line);
    jobs.unshift({ key: `rule ${count}`, frame, paint: () => goldStars(count) });
  }
  hang(jobs);
  foot.append(hint, legend);
  return [grid, foot];
}

/** The level the foot speaks of until another one is pointed at: the next one, or the first. */
export const chosenAt = (levels: readonly LevelCard[]): LevelCard | undefined =>
  levels.find((l) => standingOf(l) === "next") ?? levels.find((l) => !l.locked);

/** The rules for the stars, taken apart: how many stars, and the words after them. */
export const rulesOf = (rules: string): { rule: string; count: number; words: string }[] =>
  rules.split(/\s{2,}/).map((rule) => ({
    rule,
    count: rule.split("★").length - 1,
    words: rule.replace(/★+\s*/, ""),
  }));

/** What is said about a level: its hint, or that it is closed. */
const wordOf = ({ locked, subtitle }: LevelCard): string => (locked ? T.locked : subtitle);
