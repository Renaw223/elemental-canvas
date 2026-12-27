// The people of the story scenes act: a hand is held out, an element wakes over it, a head sinks, the
// Herald levels his brush at someone. Every pose is painted once from the picture of the person. Whole
// pixels are moved, row by row or column by column, so nothing is scaled and every pose has the grid of
// the picture it comes from.

import type { Act, Speaker, StoryLine } from "../game/campaign/script";
import type { CharacterId } from "../game/party/characters";
import type { Pixels } from "../gfx/enlarge";
import { decodePixels } from "../gfx/foes";
import { FIGURE, STANCE, heroPixels, type Stance } from "./herofigure";
import { STORY_HEADS } from "./storypixels";
import { legsOf, personOf, type Cast, type Side } from "./storystage";

/** A pose in the picture of a person: only the part with something in it, and where that lies. */
export interface Pose extends Pixels {
  left: number;
  top: number;
}

/** A part of a picture that moves as a whole while its person breathes, and by how many rows. */
export interface Slice {
  x: number;
  y: number;
  w: number;
  h: number;
  dy: number;
}

/** The picture of the Herald, with room for his brush and his cloak on both sides. */
const TALL = { w: 244, h: 242, side: 34 } as const;

const isHero = (who: Speaker): who is CharacterId =>
  who !== "lumi" && who !== "herald" && who !== "orin";

/** The size of the picture all poses of a person lie in. */
export const stageOf = (who: Exclude<Speaker, "lumi">): { w: number; h: number } =>
  isHero(who) ? FIGURE : TALL;

/** What the two people of a scene do while a line is spoken. */
export function actsOf(line: StoryLine, cast: Cast): Record<Side, Act> {
  const act = line.act ?? "rest";
  const other = (who: Speaker | null): Act =>
    // Nobody lets the Herald come closer with empty hands.
    act === "threat" && who && isHero(who) ? "ready" : "rest";
  return cast.left === line.who
    ? { left: act, right: other(cast.right) }
    : { left: other(cast.left), right: act };
}

/** Where the eyes are in the picture of a hero: their first columns and row, and their width. */
interface Eyes {
  at: readonly [number, number];
  top: number;
  wide: number;
  /** A point of the face, for the color of the lids. */
  skin: readonly [number, number];
}

const EYES: Record<CharacterId, Eyes> = {
  pyro: { at: [33, 45], top: 33, wide: 7, skin: [42, 39] },
  hydro: { at: [36, 47], top: 34, wide: 7, skin: [45, 41] },
  geo: { at: [18, 29], top: 30, wide: 8, skin: [27, 38] },
  electro: { at: [17, 25], top: 31, wide: 6, skin: [24, 38] },
  cryo: { at: [26, 35], top: 32, wide: 7, skin: [34, 39] },
};
/** The rows of an eye that a lid covers, and its color where the lashes are. */
const LID = 8;
const LASH = 0xff261f3a;

/**
 * The element of each hero as it wakes over the hand: edge, deep, middle, light and white. It has the same
 * grid as the hero, and its light falls on the hand and the sleeve.
 */
const WAKES: Record<CharacterId, { ramp: readonly number[]; rows: readonly string[] }> = {
  pyro: {
    ramp: [0x6e1a1c, 0xc8341f, 0xf2742a, 0xffb84a, 0xfff1b8],
    rows: [
      ".......k.........",
      ".......kk........",
      ".......kdk.......",
      "......kddk.......",
      "......kddk..k....",
      ".k...kddmk..kk...",
      ".kk..kdmmdk.kdk..",
      ".kdk.kdmmdkkddk..",
      "..kdkdmmmddkdmk..",
      "..kddmmlmmddmdk..",
      ".kkdmmllmmmmmdk..",
      ".kddmmlllmmmmdkk.",
      "kddmmllllmmmmddk.",
      "kdmmllllllmmmddk.",
      "kdmmllwlllmmmmdk.",
      "kdmmllwwlllmmmdk.",
      "kdmmllwwwlllmmdk.",
      "kddmmlwwwwllmmdk.",
      ".kdmmllwwwllmdk..",
      ".kddmmlwwwlmmdk..",
      "..kddmmllllmddk..",
      "...kkddmmmddkk...",
      ".....kkkkkkk.....",
    ],
  },
  hydro: {
    ramp: [0x16386e, 0x2468b4, 0x3fa2e0, 0x8ad8f6, 0xf0fcff],
    // The fish at her shoulder is the water, and it swims over the hand.
    rows: [],
  },
  geo: {
    ramp: [0x5a3410, 0xa8661c, 0xe0a030, 0xffd772, 0xfff6cc],
    rows: [
      ".......k.......",
      "......klk......",
      ".....kwlmk.....",
      "....kwwlmmk....",
      "...kwwwlmmmk...",
      "..kwwwwllmmmk..",
      ".kwwwwlllmmmmk.",
      ".kllwwlllmmddk.",
      ".kllwllmmddddk.",
      ".kllwllmmddddk.",
      ".kllwllmmddddk.",
      ".kllwllmmddddk.",
      "..kllllmmdddk..",
      "..kllllmmdddk..",
      "...klllmdddk...",
      "...klllmdddk...",
      "....kllmddk....",
      ".....klmdk.....",
      ".....klmdk.....",
      "......kmk......",
      ".......k.......",
    ],
  },
  electro: {
    ramp: [0x3a1c70, 0x6a3cc0, 0x9c6cf0, 0xcfb0ff, 0xfbf4ff],
    rows: [
      "..........kkkkkk..",
      ".........klllmmmk.",
      "........klwwlmmk..",
      ".......kllwlmmk...",
      "......kmlwlmmmk...",
      "......klwwlmmk....",
      ".....kmwwlmmk.....",
      "....kmlwlmmkkkk...",
      "....klwwlmmmmmmk..",
      "...kmwwlllllmmk...",
      "..kmlllllwwmmmk...",
      ".kmmmmmmmwmmmk....",
      "..kkkkkmwlmmk.....",
      "......kmwmmk......",
      "......kwlmk.......",
      ".....kmlmk........",
      ".....klmmk........",
      ".....klmk.........",
      "....kmmk..........",
      "....kmk...........",
      ".....k............",
      "..................",
      "..................",
    ],
  },
  cryo: {
    ramp: [0x2c4f86, 0x5c94cc, 0x94ccee, 0xc8ecfb, 0xffffff],
    rows: [
      "........k........",
      ".......kmk.......",
      "......klmk.......",
      "......kwmmk......",
      ".....klwmmmk.kk..",
      "....klwwmmmmkllk.",
      "....klwwmmmmklldk",
      "..kkklwwmmmmkldk.",
      ".kllklwwmmmmlldk.",
      "klllklwwmmmmlddk.",
      ".klldlwwmmmmldk..",
      ".kdlllwwmmmlddk..",
      "..kdlkwwmmmlddk..",
      "..kdddwwmmmddk...",
      "...kddllmmmddk...",
      "...kddllmmmdk....",
      "....kdllmmmdk....",
      ".....kllmmmk.....",
      "......klmmk......",
      ".......kmk.......",
      "........k........",
    ],
  },
};
/** How far the light of an element reaches, and how strong it is on the hand. */
const SHINE = { reach: 24, much: 0.5 } as const;

const people = new Map<string, Pixels>();

/** A hero as they stand beside the Herald, with the smaller head (tools/story-heroes.py). */
function heroOf(id: CharacterId): Pixels {
  let hero = people.get(id);
  if (!hero) {
    const { width, height, px } = personOf(id);
    hero = { width, height, px: px.slice() };
    hero.px.set(decodePixels(STORY_HEADS[id]).px);
    // The one eye that looks past the other person turns to them.
    const { at, top, wide } = EYES[id];
    for (let y = top + 2; y < top + LID - 1; y++) {
      const from = y * width + at[0];
      const row = hero.px.slice(from, from + wide);
      const face = row[0]!;
      if (row.every((v) => v === face)) continue;
      row.forEach((_, x) => (hero!.px[from + x] = row[(x + 2) % wide]!));
    }
    people.set(id, hero);
  }
  return hero;
}

/** Closes the eyes of a hero whose picture begins at `left` and `top`. */
function shutEyes(to: Pixels, id: CharacterId, left: number, top: number): void {
  const eyes = EYES[id];
  const hero = heroOf(id);
  const lid = hero.px[eyes.skin[1] * hero.width + eyes.skin[0]]!;
  for (const eye of eyes.at)
    for (let x = 0; x < eyes.wide; x++) {
      const edge = x === 0 || x === eyes.wide - 1;
      for (let y = 0; y < LID; y++) {
        // Beside the face there may be air between two locks of hair.
        if (!hero.px[(eyes.top + y) * hero.width + eye + x]) continue;
        const at = (top + eyes.top + y) * to.width + left + eye + x;
        to.px[at] = y === (edge ? 4 : 5) || (!edge && y === 6) ? LASH : lid;
      }
    }
}

/** A hero in a pose. All of them face the one on the other side: left in the picture. */
function heroPose(id: CharacterId, act: Act): Pixels {
  const { w, h } = FIGURE;
  const hero = heroOf(id);
  const own = STANCE[id];
  const [left, top] = [w / 2 - own.feet, h - hero.height];
  let picture: Pixels;
  if (act === "ready" || act === "open") {
    const [ex, ey] = own.elbow;
    const up = act === "ready";
    const fist: Stance["fist"] = up ? [ex - 16, ey - 13] : [ex - 17, ey - 7];
    picture = heroPixels(id, 0, hero, { ...own, fist }, false);
    if (up) wake(picture, id, left + fist[0], top + fist[1]);
  } else {
    picture = { width: w, height: h, px: new Uint32Array(w * h) };
    // A bowed head: it sinks over the collar.
    const bow = act === "low" ? 3 : 0;
    const neck = EYES[id].top + 15;
    for (let y = 0; y < hero.height; y++) {
      const from = y - (y < neck ? bow : 0);
      if (from < 0) continue;
      const row = hero.px.subarray(from * hero.width, (from + 1) * hero.width);
      picture.px.set(row, (top + y) * w + left);
    }
    if (act === "low") shutEyes(picture, id, left, top + bow);
  }
  // Who is ready to fight leans in.
  return act === "ready" ? leaning(picture, 4, top + legsOf(hero)) : picture;
}

/** Draws the element of a hero over the open hand at `x` and `y`, and its light on what is near. */
function wake({ width, height, px }: Pixels, id: CharacterId, x: number, y: number): void {
  const { ramp, rows } = WAKES[id];
  const colors = ramp.map((c) => pack(c >> 16, (c >> 8) & 255, c & 255));
  const [r, g, b] = parts(colors[2]!);
  const [left, top] = [x - ((rows[0]?.length ?? 0) >> 1), y - 5 - rows.length];
  const { reach, much } = SHINE;
  for (let v = Math.max(0, y - 8 - reach); v < Math.min(height, y + reach); v++)
    for (let u = Math.max(0, x - reach); u < Math.min(width, x + reach); u++) {
      const color = px[v * width + u];
      const near = 1 - Math.hypot(u - x, v - (y - 8)) / reach;
      if (!color || near <= 0) continue;
      // In four steps, as the light behind the people falls.
      const add = (Math.ceil(near * 4) / 4) * much;
      const [cr, cg, cb] = parts(color);
      const lit = (own: number, to: number): number =>
        Math.round(own + to * add * (0.25 + own / 340));
      px[v * width + u] = pack(lit(cr, r), lit(cg, g), lit(cb, b));
    }
  rows.forEach((row, v) =>
    [...row].forEach((dot, u) => {
      const at = (top + v) * width + left + u;
      if (dot !== "." && left + u >= 0) px[at] = colors["kdmlw".indexOf(dot)]!;
    }),
  );
}

/** The picture with every row above `foot` moved to the left, `by` pixels at the top. */
function leaning({ width, height, px }: Pixels, by: number, foot: number): Pixels {
  const out = new Uint32Array(px.length);
  for (let y = 0; y < height; y++) {
    const off = Math.round(by * Math.max(0, 1 - y / foot));
    out.set(px.subarray(y * width + off, (y + 1) * width), y * width);
  }
  return { width, height, px: out };
}

/** The middle of the Herald's mask in his picture. */
const MASK = { x: 41, y: 47 } as const;

const parts = (v: number): [number, number, number] => [v & 255, (v >> 8) & 255, (v >> 16) & 255];
const pack = (r: number, g: number, b: number): number =>
  (0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r)) >>> 0;

/** The Herald, or the same man with the mask off: where the porcelain was, a tired face in the shade. */
function heraldOf(who: "herald" | "orin"): Pixels {
  if (who === "herald") return personOf("herald");
  let orin = people.get("orin");
  if (!orin) {
    const { width, height, px } = personOf("herald");
    orin = { width, height, px: px.slice() };
    for (let k = 0; k < px.length; k++) {
      const [x, y] = [k % width, Math.floor(k / width)];
      if (!px[k] || Math.hypot((x - MASK.x) * 1.3, y - MASK.y) > 21) continue;
      const [r, g, b] = parts(px[k]!);
      const light = (r + g + b) / 765;
      if (r > 130 && g < 110) orin.px[k] = pack(52, 34, 40);
      else if (light > 0.42)
        orin.px[k] = pack(70 + light * 160, 40 + light * 140, 36 + light * 112);
    }
    people.set("orin", orin);
  }
  return orin;
}

/** A person as they stand, with nothing in the hands but what is drawn there. */
export const bodyOf = (who: Exclude<Speaker, "lumi">): Pixels =>
  isHero(who) ? heroOf(who) : heraldOf(who);

/** The hand on the brush in the picture of the Herald, and the rows from the first to the last of it. */
const HAND = { x: 15, y: 106, top: 99, end: 114 } as const;

/** Whether a pixel of the Herald's picture belongs to his brush or to the hand that holds it. */
function brush(x: number, y: number): boolean {
  if (y < HAND.top) return x <= 18;
  if (y <= HAND.end) return x <= 20 && !(x === 20 && y > 109);
  const middle = HAND.x + 0.5 + (y - HAND.end) * 0.065;
  return Math.abs(x - middle) <= 2.6;
}

/** What the Herald does with his body: all in pixels, except the slope of the brush. */
interface Bearing {
  /** How far the head is ahead of the feet, and how far it sinks. */
  lean: number;
  bow: number;
  /** Where the hand goes, and how many columns the brush moves for each row. */
  hand: readonly [number, number];
  slope: number;
  /** How high the tail of the cloak rises. */
  cloak: number;
}

const BEARING: Partial<Record<Act, Bearing>> = {
  rest: { lean: 0, bow: 0, hand: [0, 0], slope: 0, cloak: 0 },
  open: { lean: 3, bow: 1, hand: [-6, -5], slope: 0.1, cloak: 3 },
  threat: { lean: 9, bow: 2, hand: [-7, -14], slope: 0.36, cloak: 17 },
  low: { lean: 6, bow: 10, hand: [2, 4], slope: -0.05, cloak: 0 },
};

const split = new Map<string, { robe: Uint32Array; brush: Uint32Array }>();

/** The picture of the Herald in two layers: the brush with the hand, and the robe without a gap. */
function layersOf(who: "herald" | "orin"): { robe: Uint32Array; brush: Uint32Array } {
  let layers = split.get(who);
  if (!layers) {
    const { width, px } = heraldOf(who);
    const held = px.map((v, k) => (brush(k % width, Math.floor(k / width)) ? v : 0));
    const robe = px.map((v, k) => (held[k] ? 0 : v));
    for (let k = 0; k < px.length; k++) {
      const y = Math.floor(k / width);
      if (!held[k] || y < HAND.top + 3) continue;
      // Behind the staff the sleeve goes on, if there is cloth on both sides of it.
      const [from, to] = [y * width, (y + 1) * width];
      let [a, b] = [k, k];
      while (a > from && held[a]) a--;
      while (b < to - 1 && held[b]) b++;
      // Near the ground it stands before the hem.
      if (y > 170) {
        if (robe[b] && b - k < 6) robe[k] = robe[b]!;
      } else if (robe[a] && robe[b]) robe[k] = k - a < b - k ? robe[a]! : robe[b]!;
      else if (robe[b] && y < 150 && b - k < 4) robe[k] = robe[b]!;
    }
    split.set(who, (layers = { robe, brush: held }));
  }
  return layers;
}

/** The Herald in a pose. */
function heraldPose(who: "herald" | "orin", act: Act): Pixels {
  const full = BEARING[act] ?? BEARING.rest!;
  const { width: iw, height: ih } = heraldOf(who);
  const { robe, brush: held } = layersOf(who);
  const { w, h, side } = TALL;
  const px = new Uint32Array(w * h);
  const [hx, hy] = full.hand;
  const { bow } = full;
  const lean = (y: number): number => Math.round(full.lean * Math.max(0, 1 - y / 205) ** 1.2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let [u, v] = [x - side + lean(y), y];
      // The cloak behind him rises more the further it is from his back, in slow waves.
      const out = Math.max(0, u - 78) / 90;
      if (out > 0) {
        const wave = Math.sin(u * 0.13 + v * 0.05) * (1.2 + full.cloak * 0.12);
        v += Math.round(full.cloak * out ** 1.25 + wave * Math.min(1, out * 2.5));
      }
      // The head and the hood sink over the collar.
      if (v < 76) {
        u += Math.round(bow * 0.5);
        v -= bow;
      }
      // The sleeve follows the hand, less and less on the way to the shoulder.
      const near = Math.min(1, Math.max(0, 1 - (u - hx - 21) / 18));
      const drop = v < HAND.y + hy ? Math.max(0, 1 - (HAND.y + hy - v) / 26) : 1;
      const fall = Math.min(1, Math.max(0, 1 - (v - HAND.end) / 62));
      const pull = near * drop * fall;
      u -= Math.round(hx * pull);
      v -= Math.round(hy * pull);
      if (u < 0 || v < 0 || u >= iw || v >= ih) continue;
      px[y * w + x] = robe[v * iw + u]!;
    }
  tidy(px, w, side + 40);
  // The brush turns around the hand: every row moves as a whole.
  const base = side + hx - lean(HAND.y);
  for (let v = 0; v < ih; v++) {
    // The ink that has left the brush falls straight.
    const row = Math.max(v, 0);
    const off = base - Math.round((HAND.y - row) * full.slope);
    const y = v + hy;
    if (y < 0 || y >= h) continue;
    for (let u = 0; u < 32; u++) {
      const color = held[v * iw + u];
      const ink = u < 6 && v > 60 && v < 95;
      const x = u + (ink ? base - Math.round((HAND.y - 60) * full.slope) : off);
      if (color && x >= 0 && x < w) px[y * w + x] = color;
    }
  }
  if (act === "threat" && who === "herald") kindle(px, w);
  return { width: w, height: h, px };
}

/** Takes away the crumbs of the sleeve, the pieces of a few pixels left of `to`. */
function tidy(px: Uint32Array, w: number, to: number): void {
  const seen = new Uint8Array(px.length);
  for (let k = 0; k < px.length; k++) {
    if (!px[k] || seen[k] || k % w > to) continue;
    const piece = [k];
    seen[k] = 1;
    for (let i = 0; i < piece.length; i++)
      for (const near of [piece[i]! - 1, piece[i]! + 1, piece[i]! - w, piece[i]! + w])
        if (px[near] && !seen[near]) {
          seen[near] = 1;
          piece.push(near);
        }
    if (piece.length < 24) for (const at of piece) px[at] = 0;
  }
}

/** The red of the eyes behind the mask burns. */
function kindle(px: Uint32Array, w: number): void {
  for (let k = 30 * w; k < 62 * w; k++) {
    const v = px[k];
    if (!v) continue;
    const [r, g, b] = parts(v);
    if (r > 140 && g < 90 && b < 110) px[k] = pack(r + 70, g + 40, b + 30);
  }
}

/** Cuts the empty room around a picture off. */
function trimmed({ width, height, px }: Pixels): Pose {
  let [left, right, top, bottom] = [width, 0, height, 0];
  for (let y = 0, k = 0; y < height; y++)
    for (let x = 0; x < width; x++, k++) {
      if (!px[k]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  const [w, h] = [Math.max(1, right - left), Math.max(1, bottom - top)];
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    const from = (top + y) * width + left;
    out.set(px.subarray(from, from + w), y * w);
  }
  return { width: w, height: h, px: out, left, top };
}

const poses = new Map<string, Pose>();

/** The picture of a person in a pose. Painted once, then kept. */
export function poseOf(who: Exclude<Speaker, "lumi">, act: Act): Pose {
  const key = [who, act].join();
  let pose = poses.get(key);
  if (!pose) {
    pose = trimmed(isHero(who) ? heroPose(who, act) : heraldPose(who, act));
    poses.set(key, pose);
  }
  return pose;
}

/** The row the body of the Herald breathes above, the column his cloak hangs free from, and its folds. */
const CLOAK = { waist: 150, from: TALL.side + 98, fold: 12 } as const;

/**
 * How the picture of a pose is cut while its person breathes in: the body above the legs sinks by a row,
 * and the free part of the cloak goes up and down fold by fold. No picture is painted for it.
 */
export function breathOf(who: Exclude<Speaker, "lumi">, act: Act): Slice[] {
  const { left, top, width, height } = poseOf(who, act);
  const hero = isHero(who) ? heroOf(who) : null;
  const waist = (hero ? FIGURE.h - hero.height + legsOf(hero) : CLOAK.waist) - top;
  const back = hero ? width : Math.min(width, CLOAK.from - left);
  const slices: Slice[] = [
    { x: 0, y: 0, w: back, h: waist - 1, dy: 1 },
    { x: 0, y: waist, w: back, h: height - waist, dy: 0 },
  ];
  for (let x = back, n = 0; x < width; x += CLOAK.fold, n++) {
    const w = Math.min(CLOAK.fold, width - x);
    slices.push({ x, y: 0, w, h: height, dy: Math.round(1.3 * Math.sin(n * 1.3 + 0.6)) });
  }
  return slices;
}

/** Paints a pose ahead of time. False if it was there already. */
export function pose(who: Exclude<Speaker, "lumi">, act: Act): boolean {
  const before = poses.size;
  poseOf(who, act);
  return poses.size > before;
}

const lids = new Map<string, Pose>();

/** The closed eyes of a hero who stands with the head up, as a piece to lay over the picture. */
export function lidsOf(who: Speaker, act: Act): Pose | null {
  if (!isHero(who) || act === "low") return null;
  const key = [who, act].join();
  let lid = lids.get(key);
  if (!lid) {
    const { w, h } = FIGURE;
    const hero = heroOf(who);
    const [left, top] = [w / 2 - STANCE[who].feet, h - hero.height];
    const face: Pixels = { width: w, height: h, px: new Uint32Array(w * h) };
    shutEyes(face, who, left, top);
    lid = trimmed(act === "ready" ? leaning(face, 4, top + legsOf(hero)) : face);
    lids.set(key, lid);
  }
  return lid;
}
