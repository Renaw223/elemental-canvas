// What a heavy blow looks like: a burst of the element thrown out from behind the enemy, and for
// Ember's skill the fire of her swing (flameswing.ts). Both are painted pixel by pixel
// at the sprites' pixel size and redrawn only when they change, like the reaction blasts.
//
// The burst is a wheel of flame. For each direction the painter knows how far its tongues reach; a
// pixel's heat comes from how deep inside that rim it lies, shaken by noise, and from how near the
// middle it is, which is white-hot. The enemy stands dark in front of it, so its shape has the
// strongest contrast on the screen. The tongues curl back as the wheel turns, then it opens from the
// middle, breaks into flecks and is gone.

import { CONFIG } from "../config";
import type { CharacterId } from "../game/party/characters";
import { BAYER, hash, noise, tile } from "./blast";
import { mix, pack } from "./color";
import {
  SWING_STEPS,
  layFire,
  paintSwing,
  type Fire,
  type Laying,
  type Region,
  type Path,
  type Swing,
} from "./flameswing";
import { THEME } from "./palette";

/** Canvas pixels to a cell. */
const S = CONFIG.grid.renderScale;
/** Side of a burst's picture, in canvas pixels. */
export const BURST = 256;
const HALF = BURST / 2;
/** Steps a burst lasts, and how many of them before it opens. */
export const BURST_STEPS = 24;
const HOLD = 6;
/** The largest a burst gets, in canvas pixels, so its flicker stays inside the picture. */
const MAX_REACH = 100;
const TONGUES = 13;
/** Parts of a full turn in the tables below. */
const TURN = 1024;
const INK = 0x0b0f1a;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** The colors of a flame in each element: its dark edge, deep, main, high, and white. */
export const RAMP = Object.fromEntries(
  (["pyro", "hydro", "geo", "electro", "cryo"] as const).map((id) => {
    const { deep, main, hi } = THEME[id];
    return [id, Uint32Array.from([mix(deep, INK, 0.45), deep, main, hi, 0xffffff].map(pack))];
  }),
) as Record<CharacterId, Uint32Array>;

/** Side of the picture of the fire on a blade drawn back, and where the hand that holds it is in it. */
const KINDLED = 104;
export const KINDLED_AT = [56, 96] as const;
/** How many different fires a blade can catch. */
export const KINDLINGS = 3;
const kindled = new Map<number, HTMLCanvasElement>();

/**
 * Ember's blade catching fire as she draws it back: tongues that stand up from it, higher at the tip
 * and with every step (`left` counts them down). Painted once and kept. The blade is `long` canvas
 * pixels and points along `angle`.
 */
export function kindling(
  left: number,
  which: number,
  angle: number,
  long: number,
): HTMLCanvasElement {
  const key = left * KINDLINGS + which;
  const have = kindled.get(key);
  if (have) return have;
  const canvas = document.createElement("canvas");
  canvas.width = KINDLED;
  canvas.height = KINDLED;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not supported");
  const image = ctx.createImageData(KINDLED, KINDLED);
  const out = new Uint32Array(image.data.buffer);
  const seed = which * 137 + 11;
  const grown = 1.2 - left / 6;
  for (let k = 4; k < long; k++) {
    const high = (12 + 34 * (k / long) * hash(seed + left * 7, k >> 2)) * grown;
    for (let i = 0; i < high; i++) {
      const t = i / high;
      // They lean back over her, and thin out toward their points.
      if (t > 0.55 && hash(seed + k, i + left) < t * 0.7) continue;
      const x = Math.round(KINDLED_AT[0] + Math.cos(angle) * k + i * 0.35);
      const y = Math.round(KINDLED_AT[1] + Math.sin(angle) * k) - i;
      if (x >= 0 && y >= 0 && x < KINDLED)
        out[y * KINDLED + x] = RAMP.pyro[t < 0.3 ? 3 : t < 0.7 ? 2 : 1]!;
    }
  }
  ctx.putImageData(image, 0, 0);
  kindled.set(key, canvas);
  return canvas;
}

export interface Burst {
  /** The middle, in cells. */
  readonly x: number;
  readonly y: number;
  /** How far its longest tongues reach, in canvas pixels. */
  readonly reach: number;
  readonly tone: CharacterId;
  readonly seed: number;
  /** How far its white heart lies from the middle, toward the hero, in canvas pixels. */
  readonly heart: number;
  /** True when it flies on the way of the blow, to the right, and not to all sides. */
  readonly aimed: boolean;
  age: number;
}

// The direction (in 1024ths of a turn) and the distance of every pixel from the middle of the
// picture, worked out once.
let direction: Uint16Array | null = null;
let distance: Float32Array | null = null;
function tables(): [Uint16Array, Float32Array] {
  if (direction && distance) return [direction, distance];
  direction = new Uint16Array(BURST * BURST);
  distance = new Float32Array(BURST * BURST);
  for (let y = 0; y < BURST; y++) {
    for (let x = 0; x < BURST; x++) {
      const dx = x + 0.5 - HALF;
      const dy = y + 0.5 - HALF;
      const turn = Math.atan2(dy, dx) / (Math.PI * 2);
      direction[y * BURST + x] = Math.floor((turn + 1) * TURN) & (TURN - 1);
      distance[y * BURST + x] = Math.hypot(dx, dy);
    }
  }
  return [direction, distance];
}

/** How far the flame reaches in each direction: a round body with tongues of uneven length. */
const RIM = new Float32Array(TURN);
function shapeRim(b: Burst, r: number, body: number): void {
  for (let j = 0; j < TURN; j++) RIM[j] = r * body * lean(b, j);
  for (let i = 0; i < TONGUES; i++) {
    const at = Math.round(((i + 0.9 * hash(b.seed, i)) / TONGUES) * TURN);
    const long = (i % 2 === 0 ? 1 : 0.7) * (0.7 + 0.3 * hash(b.seed, 20 + i));
    const half = Math.round((TURN / TONGUES) * (0.55 + 0.45 * hash(b.seed, 40 + i)));
    const way = lean(b, at & (TURN - 1));
    for (let k = -half; k <= half; k++) {
      const p = 1 - Math.abs(k) / half;
      const reach = r * (body + (long * way - body) * p * p);
      const j = (at + k + TURN) & (TURN - 1);
      if (reach > RIM[j]!) RIM[j] = reach;
    }
  }
}

/** How far fire gets in a direction: all of it the way the blow went, two thirds of it back. */
function lean(b: Burst, j: number): number {
  return b.aimed ? 0.9 + 0.45 * (0.5 + 0.5 * Math.cos((j / TURN) * Math.PI * 2)) : 1;
}

/** Paints a burst at its age into `out`, BURST pixels on a side. */
export function paintBurst(b: Burst, out: Uint32Array): void {
  out.fill(0);
  const tex = tile();
  const [turn, far] = tables();
  const ramp = RAMP[b.tone];
  const open = 1 - Math.pow(1 - Math.min(1, (b.age + 2) / 4), 3);
  const cool = clamp01((b.age - HOLD) / (BURST_STEPS - HOLD));
  const r = b.reach * (0.6 + 0.4 * open) * (1 + 0.12 * cool);
  shapeRim(b, r, 0.5 - 0.15 * cool);
  // Once it cools, a hole that grows from the middle.
  const hole = cool > 0 ? r * (0.12 + 0.74 * cool) : -r;
  const spin = b.aimed ? 0 : b.age * 3;
  const curl = (b.aimed ? 30 : 90) / b.reach;
  const ox = hash(b.seed, 60) * 64;
  const oy = hash(b.seed, 61) * 64;
  const ext = Math.min(HALF - 1, Math.ceil(r * 1.16));
  for (let y = HALF - ext; y < HALF + ext; y++) {
    for (let x = HALF - ext; x < HALF + ext; x += 2) {
      // Noise changes slowly, so one sample serves two pixels.
      const n = noise(tex, x * 0.11 + ox, y * 0.11 + oy + b.age * 0.25) - 0.5;
      if (cool > 0 && noise(tex, x * 0.16 + oy, y * 0.16 + ox) < cool * 1.05 - 0.1) continue;
      for (let i = y * BURST + x, end = i + 2; i < end; i++) {
        const d = far[i]!;
        const a = (turn[i]! + spin + Math.round(d * curl)) & (TURN - 1);
        // How deep inside the rim it lies, in parts of the reach.
        const inside = (RIM[a]! - d) / r + n * 0.3;
        if (inside <= 0) continue;
        const grain = (BAYER[((y & 3) << 2) | (i & 3)]! - 7.5) * 0.012;
        const within = (d - hole) / r + n * 0.3;
        if (within < 0) continue;
        // Hottest in the heart, and along the spine of every tongue. With the heart off to the side,
        // the rest stays below white, so a foe in the middle keeps its shape.
        const off = b.heart ? Math.hypot(i - y * BURST + 0.5 - HALF + b.heart, y + 0.5 - HALF) : d;
        const core = Math.max(0, (b.heart ? 0.52 : 0.56) - off / r) * 3.4;
        const depth = b.heart ? Math.min(inside * 2.2, 0.72) : inside * 2.7;
        const heat = Math.min(within * 8, depth + core) * (1 - 0.45 * cool) + grain;
        const k = heat > 1.42 ? 4 : heat > 0.86 ? 3 : heat > 0.4 ? 2 : heat > 0.15 ? 1 : 0;
        out[i] = ramp[k]!;
      }
    }
  }
}

/** A canvas that holds a painted picture until it has to change. */
export class Pane {
  readonly canvas: HTMLCanvasElement;
  readonly px: Uint32Array;
  private readonly context: CanvasRenderingContext2D;
  private readonly image: ImageData;
  /** What it shows now, and at which age. */
  of: object | null = null;
  age = -1;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    const context = this.canvas.getContext("2d");
    if (!context) throw new Error("2D canvas is not supported");
    this.context = context;
    this.image = context.createImageData(w, h);
    this.px = new Uint32Array(this.image.data.buffer);
  }

  /** Brings the picture to its canvas, or only a part of it. */
  show(top = 0, bottom = this.h, left = 0, right = this.w): void {
    this.context.putImageData(this.image, 0, 0, left, top, right - left, bottom - top);
  }

  /** Empties a part of the picture. */
  wipe({ left, top, right, bottom }: Region): void {
    for (let y = top; y < bottom; y++) this.px.fill(0, y * this.w + left, y * this.w + right);
  }
}

/** The same part of the field, grown to whole pixels of the small picture its glow comes from. */
const aligned = ({ left, top, right, bottom }: Region): Region => ({
  left: Math.floor(left / SOFT) * SOFT,
  top: Math.floor(top / SOFT) * SOFT,
  right: Math.min(FIELD_W, Math.ceil(right / SOFT) * SOFT),
  bottom: Math.min(FIELD_H, Math.ceil(bottom / SOFT) * SOFT),
});

const MAX_BURSTS = 3;
/** Canvas pixels to a pixel of the small picture that the glow of a swing comes from. */
const SOFT = 8;
/** Steps a swing still glows once something else has gone off. */
const EMBERS = 13;
const FIELD_W = CONFIG.grid.width * S;
const FIELD_H = CONFIG.grid.height * S;

/** The bursts and the swing on screen. */
export class Strikes {
  readonly bursts: Burst[] = [];
  swing: Swing | null = null;
  /** Steps left in which a new swing is no more than its embers. */
  private quench = 0;
  private readonly burstPanes: Pane[] = [];
  private swingPane: Pane | null = null;
  /** The part of it that the last fire was painted in. */
  private swingBox: Region | null = null;
  private small: HTMLCanvasElement | null = null;
  private haze: HTMLCanvasElement | null = null;

  constructor() {
    // Build the tables now, at load, so the first blow never waits.
    tables();
    tile();
  }

  clear(): void {
    this.bursts.length = 0;
    this.swing = null;
    this.quench = 0;
  }

  /** A burst behind an enemy. One that has just opened at the same place stands for both. */
  burst(
    x: number,
    y: number,
    reach: number,
    tone: CharacterId,
    seed: number,
    heart = 0,
    aimed = false,
  ): void {
    if (this.bursts.some((b) => b.age < 4 && Math.abs(b.x - x) < 20)) return;
    if (this.bursts.length >= MAX_BURSTS) this.bursts.shift();
    this.bursts.push({
      x,
      y,
      reach: Math.min(MAX_REACH, reach * S),
      tone,
      seed,
      heart: heart * S,
      aimed,
      age: 0,
    });
  }

  /** Takes back the bursts of an element that have just opened: its skill has a shape of its own. */
  quiet(tone: CharacterId): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      if (b.tone === tone && b.age < 4) this.bursts.splice(i, 1);
    }
  }

  /** The fire of a swing along its way, `width` canvas pixels deep, to be laid out piece by piece. */
  lay(path: Path, width: number, seed: number): Laying {
    return layFire(path, width, seed, FIELD_W, FIELD_H);
  }

  /** The fire of Ember's swing. It takes the last one's place. */
  cut(fire: Fire): void {
    this.swing = {
      fire,
      age: this.quench > 0 ? SWING_STEPS - EMBERS : 0,
    };
  }

  /**
   * The swing burns out at once, also one that comes in this very moment: what it has set off takes
   * the eye now.
   */
  douse(): void {
    this.quench = 4;
    if (this.swing) this.swing.age = Math.max(this.swing.age, SWING_STEPS - EMBERS);
  }

  step(): void {
    if (this.quench > 0) this.quench--;
    for (const b of this.bursts) b.age++;
    if (this.swing && ++this.swing.age >= SWING_STEPS) this.swing = null;
    while (this.bursts.length > 0 && this.bursts[0]!.age >= BURST_STEPS) this.bursts.shift();
  }

  /** The same fire very small and blurred: drawn large again, it is the glow around the flames. */
  private soften(fire: HTMLCanvasElement): void {
    const w = FIELD_W / SOFT;
    const h = FIELD_H / SOFT;
    this.small ??= document.createElement("canvas");
    this.haze ??= document.createElement("canvas");
    // Setting the size also clears a canvas.
    this.small.width = this.haze.width = w;
    this.small.height = this.haze.height = h;
    this.small.getContext("2d")?.drawImage(fire, 0, 0, w, h);
    const ctx = this.haze.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = "lighter";
    for (let y = -2; y <= 2; y++) {
      for (let x = -2; x <= 2; x++) {
        ctx.globalAlpha = ((3 - Math.abs(x)) * (3 - Math.abs(y))) / 81;
        ctx.drawImage(this.small, x * 1.5, y * 1.5);
      }
    }
  }

  /** Under the fighters. */
  drawBehind(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bursts) {
      let pane = this.burstPanes.find((p) => p.of === b);
      if (!pane) {
        pane = this.burstPanes.find((p) => !this.bursts.some((o) => o === p.of));
        if (!pane) this.burstPanes.push((pane = new Pane(BURST, BURST)));
        pane.of = b;
        pane.age = -1;
      }
      // Painted again every step while it opens, then every other step.
      const age = b.age < HOLD ? b.age : b.age & ~1;
      if (pane.age !== age) {
        paintBurst(b, pane.px);
        pane.show();
        pane.age = age;
      }
      const left = Math.round(b.x * S - HALF) / S;
      const top = Math.round(b.y * S - HALF) / S;
      ctx.drawImage(pane.canvas, left, top, BURST / S, BURST / S);
    }
    const w = this.swing;
    if (!w) return;
    const pane = (this.swingPane ??= new Pane(FIELD_W, FIELD_H));
    const age = w.age < 8 ? w.age : w.age & ~1;
    if (pane.of !== w || pane.age !== age) {
      // Only the part that the fire can touch, and for a new one also where the last one was.
      const old = this.swingBox;
      const box = (this.swingBox = aligned(w.fire.box));
      if (old && pane.of !== w) {
        pane.wipe(old);
        pane.show(old.top, old.bottom, old.left, old.right);
      }
      pane.wipe(box);
      paintSwing(w, age, RAMP.pyro, pane.px, FIELD_W);
      pane.show(box.top, box.bottom, box.left, box.right);
      pane.of = w;
      pane.age = age;
      this.soften(pane.canvas);
    }
    const crisp = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.32;
    if (this.haze) ctx.drawImage(this.haze, 0, 0, FIELD_W / S, FIELD_H / S);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = crisp;
    const { left, top, right, bottom } = this.swingBox!;
    const [wide, high] = [right - left, bottom - top];
    ctx.drawImage(pane.canvas, left, top, wide, high, left / S, top / S, wide / S, high / S);
  }
}
