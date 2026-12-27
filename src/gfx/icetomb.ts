// The ice that holds a frozen fighter, and the shards it breaks into. A tomb is a cluster of crystal
// shafts with a lit and a shaded face, one picture that stands behind the figure and one in front of
// it that lets the figure show through. Both are painted at the sprites' own pixel size, once for
// each size, and kept. Shards fly out of the tomb, turn, fall, and bounce on the ground.

import { CONFIG } from "../config";
import { hash } from "./blast";
import { mix, pack } from "./color";
import { Pane } from "./strike";

const S = CONFIG.grid.renderScale;

/** The tones of the ice, from its glints to the rim around it. */
const TONE = {
  hi: 0xffffff,
  light: 0xcdf3fc,
  main: 0x86cfec,
  deep: 0x4188ba,
  dark: 0x23507f,
  rim: 0x0c1c38,
} as const;

/** Room around the figure in a tomb's picture, in canvas pixels: at the sides, above, and below. */
const SIDE = 34;
const TOP = 40;
const UNDER = 26;

/** One crystal: where it stands, how far its tip leans, and how wide and tall it is. */
interface Shaft {
  x: number;
  lean: number;
  half: number;
  tall: number;
  /** Where the sides end and the point begins, 0 at the foot and 1 at the tip. */
  shoulder: number;
  /** The line between the lit and the shaded face, -1 (left) to 1. */
  ridge: number;
  /** Down instead of up: it hangs under a foe that flies. */
  hangs?: boolean;
}

export interface TombArt {
  w: number;
  h: number;
  /** The column of the middle of the figure, and the row under its feet. */
  centerX: number;
  foot: number;
  back: Uint32Array;
  front: Uint32Array;
}

/** The tones of a crystal by number, the solid ones already sunk toward the deep of the ice. */
const FACES = [TONE.hi, TONE.light, TONE.main, TONE.deep, TONE.dark] as const;
const [HI, LIGHT, MAIN, DEEP, DARK] = [0, 1, 2, 3, 4] as const;
const CLEAR = FACES.map((rgb) => pack(rgb) & 0xffffff);
const SOLID = FACES.map((rgb) => pack(mix(rgb, TONE.deep, 0.28)));
const SOLID_TOP = FACES.map((rgb) => pack(mix(rgb, TONE.deep, 0.1)));

/** Paints one crystal. With `glass` its faces let the figure behind them show through. */
function shaft(px: Uint32Array, w: number, foot: number, c: Shaft, glass: boolean): void {
  const rows = px.length / w;
  const way = c.hangs ? 1 : -1;
  for (let k = 0; k < c.tall; k++) {
    const y = foot + way * k + (c.hangs ? 0 : -1);
    if (y < 0 || y >= rows) continue;
    const v = k / c.tall;
    const point = Math.max(0, (v - c.shoulder) / (1 - c.shoulder));
    const half = c.half * (point > 0 ? 1 - point : 0.82 + (0.18 * v) / c.shoulder);
    // The point is cut at a slant, so its tip stands over the ridge.
    const cx = c.x + c.lean * v + c.half * c.ridge * 0.8 * point;
    const left = Math.round(cx - half);
    const right = Math.round(cx + half);
    const ridge = Math.round(cx + half * c.ridge * (1 - point));
    const top = point > 0;
    const solid = top ? SOLID_TOP : SOLID;
    for (let x = Math.max(0, left); x <= Math.min(w - 1, right); x++) {
      const edge = x === left || x === right;
      let face: number = x < ridge ? LIGHT : MAIN;
      let alpha = x < ridge ? 58 : 44;
      if (top) {
        face = x < ridge ? HI : LIGHT;
        alpha = 165;
      } else if (x > cx + half * 0.62) {
        face = DEEP;
        alpha = 104;
      } else if (x < ridge - 2 && (x + (y >> 1) + (c.tall | 0)) % 23 < 3) {
        // The sheen on the lit face, in slanted bars.
        face = HI;
        alpha = 140;
      }
      if (x === ridge) {
        face = HI;
        alpha = 215;
      }
      if (edge) {
        face = x === left ? HI : DARK;
        alpha = 255;
      }
      px[y * w + x] = glass ? (CLEAR[face]! | (alpha << 24)) >>> 0 : solid[face]!;
    }
  }
}

/** A dark line of one pixel around everything painted so far. */
function rim(px: Uint32Array, w: number): void {
  const src = px.slice();
  const ink = pack(TONE.rim);
  const rows = px.length / w;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i]) continue;
      if (
        (x > 0 && src[i - 1]) ||
        (x < w - 1 && src[i + 1]) ||
        (y > 0 && src[i - w]) ||
        (y < rows - 1 && src[i + w])
      )
        px[i] = ink;
    }
  }
}

/** White cracks that run through the ice from one place, with a dark side to each. */
function crack(px: Uint32Array, w: number, x: number, y: number, reach: number, seed: number) {
  const white = pack(TONE.hi);
  const shade = pack(TONE.dark);
  for (let k = 0; k < 6; k++) {
    let a = ((k + hash(seed, 40 + k) * 0.7) / 6) * Math.PI * 2;
    const len = reach * (0.55 + 0.45 * hash(seed, 50 + k));
    let [cx, cy] = [x, y];
    for (let d = 0; d < len; d++) {
      if (d % 7 === 0) a += (hash(seed, 60 + k * 31 + d) - 0.5) * 1.5;
      cx += Math.cos(a);
      cy += Math.sin(a);
      const i = Math.round(cy) * w + Math.round(cx);
      // Only in the ice, never in the open air beside it.
      if (!px[i]) break;
      px[i] = white;
      if (px[i + 1] && px[i + 1] !== white) px[i + 1] = shade;
    }
  }
}

/**
 * Paints the ice around a figure of `w` by `h` canvas pixels. `cracks` is 0 for whole ice, 1 and 2
 * as it is about to break. `flies` hangs crystals under it instead of rooting it to the ground.
 */
export function paintTomb(
  w: number,
  h: number,
  seed: number,
  cracks: number,
  flies: boolean,
): TombArt {
  const pw = w + SIDE * 2;
  const ph = h + TOP + UNDER;
  const foot = TOP + h;
  const centerX = SIDE + w / 2;
  const back = new Uint32Array(pw * ph);
  const front = new Uint32Array(pw * ph);
  const r = (i: number): number => hash(seed, i);

  // Behind: a few tall crystals that lean outward past the figure.
  const tall = Math.max(4, Math.round(w / 26));
  for (let i = 0; i < tall; i++) {
    const t = ((i + 0.5) / tall) * 2 - 1;
    shaft(
      back,
      pw,
      foot,
      {
        x: centerX + t * w * 0.5,
        lean: t * 22 + (r(i) - 0.5) * 8,
        half: 8 + r(10 + i) * 5,
        tall: h * (1.12 - 0.42 * Math.abs(t)) + r(20 + i) * 16,
        shoulder: 0.72,
        ridge: -0.3,
      },
      false,
    );
  }
  rim(back, pw);

  // In front: blocks of clear ice that hold the body, the tallest in the middle.
  const blocks = Math.max(3, Math.round(w / 34));
  const order = Array.from({ length: blocks }, (_, i) => i).sort(
    (a, b) => Math.abs(b - (blocks - 1) / 2) - Math.abs(a - (blocks - 1) / 2),
  );
  for (const i of order) {
    const t = ((i + 0.5) / blocks) * 2 - 1;
    shaft(
      front,
      pw,
      foot,
      {
        x: centerX + t * w * 0.42,
        lean: t * 9,
        half: (w / blocks) * 0.66 + 3,
        // The point begins over the head, so the face stays clear.
        tall: h * (1.24 - 0.36 * Math.abs(t)) + r(30 + i) * 10,
        shoulder: 0.83,
        ridge: -0.35 + r(35 + i) * 0.3,
      },
      true,
    );
  }
  // At the feet: small, solid crystals that root it to the ground, or hang in the air under it.
  const small = Math.max(5, Math.round(w / 15));
  for (let i = 0; i < small; i++) {
    const t = ((i + 0.2 + r(70 + i) * 0.6) / small) * 2 - 1;
    const c: Shaft = {
      x: centerX + t * (w * 0.5 + 9),
      lean: t * 11,
      half: 4 + r(80 + i) * 4,
      tall: 13 + r(90 + i) * 17,
      shoulder: 0.45,
      ridge: -0.2,
    };
    shaft(front, pw, foot, c, false);
    if (flies) shaft(front, pw, foot, { ...c, tall: c.tall * 0.85, hangs: true }, false);
  }
  if (cracks > 0) crack(front, pw, centerX - w * 0.1, foot - h * 0.55, h * 0.75, seed);
  if (cracks > 1) crack(front, pw, centerX + w * 0.16, foot - h * 0.3, h * 0.6, seed + 7);
  rim(front, pw);
  return { w: pw, h: ph, centerX, foot, back, front };
}

interface Tomb {
  art: TombArt;
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
}
const tombs = new Map<string, Tomb>();

function tombOf(w: number, h: number, seed: number, cracks: number, flies: boolean): Tomb {
  // Sizes in steps of two cells, so a foe that breathes keeps one picture.
  const step = S * 2;
  const [tw, th] = [Math.ceil(w / step) * step, Math.ceil(h / step) * step];
  const key = `${tw},${th},${seed},${cracks},${flies}`;
  let tomb = tombs.get(key);
  if (tomb) return tomb;
  const art = paintTomb(tw, th, seed, cracks, flies);
  const show = (px: Uint32Array): HTMLCanvasElement => {
    const pane = new Pane(art.w, art.h);
    pane.px.set(px);
    pane.show();
    return pane.canvas;
  };
  tomb = { art, back: show(art.back), front: show(art.front) };
  tombs.set(key, tomb);
  return tomb;
}

/** Steps in which the ice shoots up, and the last steps, in which it cracks. */
const RISE = 5;
const CRACKS = 24;

/** What is known of the ice around a fighter: how long it held at its last look, and its age. */
const held = new WeakMap<object, { left: number; age: number }>();

/** The age of the ice around a fighter in steps, from the steps it has left to hold. */
export function iceAge(who: object, left: number): number {
  const last = held.get(who);
  if (!last || last.left <= 0 || left <= 0) {
    held.set(who, { left, age: 0 });
    return 0;
  }
  // Ice that is made to hold longer goes on; it does not grow again.
  last.age += Math.max(0, last.left - left);
  last.left = left;
  return last.age;
}

export interface TombPlace {
  /** The middle and the feet of the figure, and its size, in cells. */
  x: number;
  foot: number;
  w: number;
  h: number;
  seed: number;
  flies: boolean;
}

/** Draws the part of the ice behind the figure, or the part in front of it. */
export function drawTomb(
  ctx: CanvasRenderingContext2D,
  place: TombPlace,
  age: number,
  left: number,
  part: "back" | "front",
): void {
  const cracks = left < CRACKS / 2 ? 2 : left < CRACKS ? 1 : 0;
  const { art, ...pictures } = tombOf(
    place.w * S,
    place.h * S,
    place.seed % 3,
    cracks,
    place.flies,
  );
  // It shoots up out of the ground, a few rows more at each step.
  const up = Math.min(1, (age + 1) / RISE);
  const rows = Math.round((art.h - UNDER) * up) + (up === 1 ? UNDER : 0);
  // As it is about to break it trembles, by one pixel.
  const shiver = left < CRACKS / 2 ? ((left >> 1) & 1) * 2 - 1 : 0;
  const x = Math.round(place.x * S - art.centerX) + shiver;
  const y = Math.round(place.foot * S) - (up === 1 ? art.foot : rows);
  ctx.drawImage(pictures[part], 0, 0, art.w, rows, x / S, y / S, art.w / S, rows / S);
}

// Shards --------------------------------------------------------------------------------------

/** Lengths of the shards in canvas pixels, and the side of the box each is painted in. */
const SIZES = [34, 21, 12] as const;
const BOX = 40;
const TURNS = 16;
/** Corners of each kind of shard along its length: how far along (-1 to 1) and how far aside. */
const KINDS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [1, 0],
    [0.1, 0.34],
    [-0.8, 0.22],
    [-1, -0.08],
    [-0.2, -0.3],
  ],
  [
    [1, 0.1],
    [-0.35, 0.46],
    [-1, 0.05],
    [-0.5, -0.36],
  ],
  [
    [1, -0.06],
    [0.35, 0.26],
    [-1, 0.16],
    [-0.75, -0.24],
    [0.2, -0.34],
  ],
];

/** Paints a shard turned by `turn` steps of a full circle into a box of side BOX. */
export function paintShard(kind: number, size: number, turn: number, out: Uint32Array): void {
  out.fill(0);
  const a = (turn / TURNS) * Math.PI * 2;
  const [ca, sa] = [Math.cos(a), Math.sin(a)];
  const long = SIZES[size]! / 2;
  const corners = KINDS[kind]!.map(([u, v]): [number, number] => [
    (u * ca - v * sa) * long,
    (u * sa + v * ca) * long,
  ]);
  // Its two faces, on either side of the line from end to end, take the light from the upper left.
  const lit = (nx: number, ny: number): number => {
    const d = nx * -0.55 + ny * -0.83;
    return d > 0.45 ? TONE.hi : d > -0.1 ? TONE.light : d > -0.6 ? TONE.main : TONE.deep;
  };
  const near = pack(lit(-sa, ca));
  const far = pack(lit(sa, -ca));
  const ridge = pack(TONE.hi);
  for (let y = 0; y < BOX; y++) {
    for (let x = 0; x < BOX; x++) {
      const px = x + 0.5 - BOX / 2;
      const py = y + 0.5 - BOX / 2;
      if (Math.hypot(px, py) > long + 1) continue;
      const inside = corners.every(([x0, y0], k) => {
        const [x1, y1] = corners[(k + 1) % corners.length]!;
        return (x1 - x0) * (py - y0) - (y1 - y0) * (px - x0) >= 0;
      });
      if (!inside) continue;
      const aside = -px * sa + py * ca;
      out[y * BOX + x] = size < 2 && Math.abs(aside) < 0.6 ? ridge : aside > 0 ? near : far;
    }
  }
  rim(out, BOX);
}

let sheet: HTMLCanvasElement | null = null;
function shardSheet(): HTMLCanvasElement {
  if (sheet) return sheet;
  const pane = new Pane(BOX * TURNS, BOX * KINDS.length * SIZES.length);
  const one = new Uint32Array(BOX * BOX);
  for (let row = 0; row < KINDS.length * SIZES.length; row++) {
    for (let turn = 0; turn < TURNS; turn++) {
      paintShard(row % KINDS.length, Math.floor(row / KINDS.length), turn, one);
      for (let y = 0; y < BOX; y++) {
        const at = (row * BOX + y) * pane.w + turn * BOX;
        pane.px.set(one.subarray(y * BOX, (y + 1) * BOX), at);
      }
    }
  }
  pane.show();
  return (sheet = pane.canvas);
}

export interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  readonly row: number;
  readonly size: number;
  readonly behind: boolean;
  readonly life: number;
  age: number;
}

const MAX_SHARDS = 90;

/** Every shard of broken ice in the air and on the ground. Positions are in cells. */
export class IceShards {
  readonly all: Shard[] = [];

  /** With reduced motion only a third of the shards fly. */
  constructor(private readonly reduced = false) {
    // Painted now, at load, so the first ice that breaks never waits for it.
    if (typeof document !== "undefined") shardSheet();
  }

  /** Ice of `w` by `h` cells around (x, y) breaks, and its shards fly apart with this force. */
  burst(x: number, y: number, w: number, h: number, seed: number, force = 1): void {
    const count = this.reduced ? 8 : 26;
    for (let i = 0; i < count; i++) {
      if (this.all.length >= MAX_SHARDS) this.all.shift();
      const r = (k: number): number => hash(seed, 800 + i * 8 + k);
      // Large ones first, then more and more small ones.
      const size = i < count * 0.27 ? 0 : i < count * 0.6 ? 1 : 2;
      const a = ((i * 0.618 + r(0) * 0.2) % 1) * Math.PI * 2;
      const from = 0.45 + 0.5 * r(1);
      const speed = (0.75 + 0.75 * r(2) + size * 0.22) * force;
      this.all.push({
        x: x + Math.cos(a) * from * (w / 2),
        y: y + Math.sin(a) * from * (h / 2),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed * 0.85 - 0.45 * force,
        // The point of a shard leads the way.
        turn: (a / (Math.PI * 2)) * TURNS,
        spin: (r(3) - 0.5) * (0.35 + size * 0.35),
        row: size * KINDS.length + Math.floor(r(4) * KINDS.length),
        size,
        behind: i % 3 === 0,
        life: 40 + Math.round(r(5) * 26),
        age: 0,
      });
    }
  }

  step(groundY: number): void {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const s = this.all[i]!;
      if (++s.age >= s.life) {
        this.all.splice(i, 1);
        continue;
      }
      s.vx *= 0.965;
      s.vy = s.vy * 0.975 + 0.05;
      s.x += s.vx;
      s.y += s.vy;
      s.turn += s.spin;
      const floor = groundY - SIZES[s.size]! / S / 6;
      if (s.y > floor && s.vy > 0) {
        s.y = floor;
        // One hop, and then it slides to a stop.
        s.vy = s.vy > 0.35 ? -s.vy * 0.38 : 0;
        s.vx *= 0.62;
        s.spin *= 0.45;
        // It comes to rest on its side.
        const flat = Math.round(s.turn / (TURNS / 2)) * (TURNS / 2);
        s.turn += (flat - s.turn) * 0.4;
      }
    }
  }

  clear(): void {
    this.all.length = 0;
  }

  /** The shards behind the fighters, or the ones in front of them. */
  draw(ctx: CanvasRenderingContext2D, behind: boolean): void {
    if (this.all.length === 0) return;
    const art = shardSheet();
    for (const s of this.all) {
      if (s.behind !== behind) continue;
      // At the end it blinks out.
      if (s.age > s.life - 12 && s.age & 2) continue;
      const turn = ((Math.round(s.turn) % TURNS) + TURNS) % TURNS;
      const left = Math.round(s.x * S) - BOX / 2;
      const top = Math.round(s.y * S) - BOX / 2;
      ctx.drawImage(art, turn * BOX, s.row * BOX, BOX, BOX, left / S, top / S, BOX / S, BOX / S);
    }
  }
}
