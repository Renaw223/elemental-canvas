// The controls of a fight, painted on the pixel grid of the heroes: one tile per hero, one per
// ability, and the small round-the-edge buttons. Every tile is a small canvas that is painted again
// only when what it shows has changed; the page scales them by --hp, the size of one painted pixel.

import type { Aura } from "../game/battle/battle";
import type { Character, CharacterId } from "../game/party/characters";
import { mix, pack } from "../gfx/color";
import { heroSprite } from "../gfx/heroes";
import { THEME, cssColor, type Tone } from "../gfx/palette";
import { el } from "./dom";
import { iconRows, type IconName } from "./herostage";
import { GLYPH_CODE, glyphRows } from "./pixelface";
import { stepped } from "./pixelstage";

const INK = 0x070a16;
const PIT = 0x10162a;
const METAL = { hi: 0xd8c08c, main: 0x96835c, deep: 0x54492f };
const SEAL = 0xb77cff;

/** Letters and digits of the key tags, three or four pixels wide and five high. */
export const TAGS: Readonly<Record<string, string>> = {
  "1": ".#.|##.|.#.|.#.|###",
  "2": "##.|..#|.#.|#..|###",
  "3": "##.|..#|.#.|..#|##.",
  "4": "#.#|#.#|###|..#|..#",
  "5": "###|#..|##.|..#|##.",
  Q: ".##.|#..#|#..#|#.#.|.#.#",
  E: "###|#..|##.|#..|###",
  R: "##.|#.#|##.|#.#|#.#",
};

/** The sign of each element, seven by seven: `o` is the light tone, `#` the main one. */
export const SIGNS: Readonly<Record<CharacterId, string>> = {
  pyro: "...#...|..##...|..###.#|.#####.|##oo##.|##oo##.|.####..",
  hydro: "...#...|...#...|..###..|.##o##.|.#o###.|.#####.|..###..",
  geo: "...#...|..#o#..|.#oo##.|#oo####|.#o###.|..###..|...#...",
  electro: "...oo..|..oo...|.oo....|.o####.|...##..|..##...|..#....",
  cryo: "...o...|.#.#.#.|..#o#..|o#ooo#o|..#o#..|.#.#.#.|...o...",
};

const SIGN_OF: Readonly<Record<Aura, CharacterId>> = {
  fire: "pyro",
  water: "hydro",
  electro: "electro",
  ice: "cryo",
};

/** Pictures without an element: the parry, the clean field, and the buttons in the corner. */
const PICTURES = {
  shield:
    "............|..oo#oo#xx..|..o######x..|..o##oo##x..|..o#oooo#x..|..o#oooo#x..|..o##oo##x..|...o####x...|...o####x...|....o##x....|.....#x.....|............",
  clear:
    "............|.oo......oo.|.ooo....ooo.|..ooo..ooo..|...oooooo...|....oooo....|....oooo....|...oooooo...|..ooo..ooo..|.ooo....ooo.|.oo......oo.|............",
  pause:
    "............|............|..ooo..ooo..|..ooo..ooo..|..ooo..ooo..|..ooo..ooo..|..ooo..ooo..|..ooo..ooo..|..ooo..ooo..|..ooo..ooo..|............|............",
  sound:
    "............|.....o....o.|....oo.....o|.ooooo..o..o|.ooooo...o.o|.ooooo...o.o|.ooooo...o.o|.ooooo...o.o|.ooooo..o..o|....oo.....o|.....o....o.|............",
  mute: "............|.....o......|....oo......|.ooooo.#..#.|.ooooo.#..#.|.ooooo..##..|.ooooo..##..|.ooooo.#..#.|.ooooo.#..#.|....oo......|.....o......|............",
} as const;

export type PictureName = keyof typeof PICTURES;

/** What stands beside the bars at the top left: what the shrine has left, and the ink. */
const SMALL = {
  shrine:
    "....o....|...ooo...|.o##o##o.|...#.#...|..#####..|o##ooo##o|..#x.x#..|..#x.x#..|.#######.",
  ink: "....o....|....o....|...o##...|...o##...|..o####..|.oo#####.|.o######.|.#######.|..#####..",
} as const;

/** Tones of the three bars. The light one is the top row, the deep one the bottom row. */
const CREAM: Tone = { hi: THEME.ui.cream, main: THEME.ui.gold, deep: METAL.deep };
const WATER: Tone = { hi: 0xf2f8ff, main: 0x9ad4f0, deep: 0x4f87b8 };

/** Sizes in painted pixels. On a touch screen the abilities are as large as a thumb needs. */
export const SIZES = {
  bar: { bench: 30, front: 42, tile: 24, burst: 30, skill: 30, parry: 26, clear: 18, corner: 20 },
  touch: { bench: 29, front: 29, tile: 24, burst: 36, skill: 30, parry: 26, clear: 20, corner: 22 },
} as const;

export type Layout = keyof typeof SIZES;

/** Where the face is on each hero's sprite: the middle of it, in the sprite's own pixels. */
const FACE = { x: 29, y: 25 };

/** Draws rows of dots. Dots of one color side by side go down as one rectangle. */
function dots(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  colors: Readonly<Record<string, number>>,
): void {
  let last = -1;
  rows.forEach((row, v) => {
    for (let u = 0; u < row.length;) {
      const color = colors[row[u]!];
      let long = 1;
      while (u + long < row.length && colors[row[u + long]!] === color) long++;
      if (color !== undefined) {
        if (color !== last) ctx.fillStyle = cssColor(color);
        last = color;
        ctx.fillRect(x + u, y + v, long, 1);
      }
      u += long;
    }
  });
}

/** Sets the size of a tile in painted pixels and wipes it. */
function sheet(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  canvas.width = w;
  canvas.height = h;
  canvas.style.setProperty("--w", String(w));
  canvas.style.setProperty("--h", String(h));
  return canvas.getContext("2d");
}

/** A dark rim, a ring of metal lit from the upper left, and open corners. */
function frame(ctx: CanvasRenderingContext2D, w: number, h: number, metal: Tone): void {
  ctx.fillStyle = cssColor(INK);
  ctx.fillRect(1, 0, w - 2, h);
  ctx.fillRect(0, 1, w, h - 2);
  ctx.fillStyle = cssColor(metal.main);
  ctx.fillRect(1, 1, w - 2, h - 2);
  ctx.fillStyle = cssColor(metal.hi);
  ctx.fillRect(2, 1, w - 5, 1);
  ctx.fillRect(1, 2, 1, h - 5);
  ctx.fillStyle = cssColor(metal.deep);
  ctx.fillRect(3, h - 2, w - 4, 1);
  ctx.fillRect(w - 2, 3, 1, h - 4);
  ctx.fillStyle = cssColor(PIT);
  ctx.fillRect(2, 2, w - 4, h - 4);
}

/** The insides of the tiles that were painted: a tile changes often, what lies behind it never. */
const grounds = new Map<string, HTMLCanvasElement>();
/** Only so that a window dragged from one layout to another does not keep them all. */
const MAX_GROUNDS = 48;

/** The inside of a tile: the element's own dark at the top, its light rising from the bottom. */
function glowGround(w: number, h: number, tone: Tone, strength: number): HTMLCanvasElement {
  const key = `${tone.deep}|${tone.main}|${strength}|${w}|${h}`;
  const kept = grounds.get(key);
  if (kept) return kept;
  const canvas = el("canvas", "");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const low = mix(PIT, tone.deep, 0.35);
  const high = mix(PIT, tone.main, strength);
  const STEPS = 4;
  const tones = Array.from({ length: STEPS + 1 }, (_, i) => pack(mix(low, high, i / STEPS)));
  const image = ctx.createImageData(w, h);
  const out = new Uint32Array(image.data.buffer);
  for (let v = 0; v < h; v++)
    for (let u = 0; u < w; u++) {
      const away = Math.hypot((u - w / 2) / w, (v - h * 0.62) / h) * 1.5;
      out[v * w + u] = tones[stepped(Math.max(0, 1 - away), u, v, STEPS) * STEPS]!;
    }
  ctx.putImageData(image, 0, 0);
  if (grounds.size >= MAX_GROUNDS) grounds.clear();
  grounds.set(key, canvas);
  return canvas;
}

/** A key's letter on a dark tag in the lower left corner. */
function tag(ctx: CanvasRenderingContext2D, key: string, x: number, bottom: number): void {
  const rows = TAGS[key]?.split("|");
  if (!rows) return;
  const w = rows[0]!.length;
  ctx.fillStyle = cssColor(INK);
  ctx.fillRect(x, bottom - 7, w + 2, 7);
  dots(ctx, rows, x + 1, bottom - 6, { "#": THEME.ui.cream });
}

function seal(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = "rgba(14, 8, 34, 0.62)";
  ctx.fillRect(x, y, w, h);
  const n = Math.min(w, h) - 6;
  const ox = x + Math.floor((w - n) / 2);
  const oy = y + Math.floor((h - n) / 2);
  ctx.fillStyle = cssColor(SEAL);
  for (let k = 0; k < n; k++) {
    ctx.fillRect(ox + k, oy + k, 2, 1);
    ctx.fillRect(ox + n - 1 - k, oy + k, 2, 1);
  }
}

/**
 * What is left of the ink or the shrine, as the number beside its bar. The shrine stands as long as anything is
 * left of it, so it is never rounded down to 0; ink is never shown before it can be spent.
 */
export function leftOf(which: "ink" | "shrine", fraction: number, most: number): number {
  const left = fraction * most;
  return Math.max(0, which === "shrine" ? Math.ceil(left - 1e-6) : Math.floor(left + 1e-6));
}

/** How many of `of` pixels a share from 0 to 1 fills. Only nothing is empty, only all is full. */
export function filled(share: number, of: number): number {
  if (share <= 0) return 0;
  if (share >= 1) return of;
  return Math.max(1, Math.min(of - 1, Math.round(share * of)));
}

export interface MemberLook {
  /** 0 to 1. */
  energy: number;
  selected: boolean;
  sealed: boolean;
}

/** One hero: the energy for their burst in a tube on the left, the face, their key and element. */
export function paintMember(
  canvas: HTMLCanvasElement,
  c: Character,
  key: string,
  look: MemberLook,
  layout: Layout,
): void {
  const size = SIZES[layout];
  const w = look.selected ? size.front : size.bench;
  const h = size.tile;
  const ctx = sheet(canvas, w, h);
  if (!ctx) return;
  const ready = look.energy >= 1;
  frame(ctx, w, h, look.selected ? { hi: 0xffffff, main: c.tone.hi, deep: c.tone.main } : METAL);
  const inner = h - 4;
  const left = 5;
  const wide = w - left - 2;
  ctx.drawImage(glowGround(wide, inner, c.tone, look.selected ? 0.95 : 0.6), left, 2);
  const sprite = heroSprite(c.id, false, 0);
  const sx = FACE.x - Math.floor(wide / 2);
  ctx.drawImage(sprite, sx, FACE.y - 11, wide, inner, left, 2, wide, inner);
  ctx.fillStyle = cssColor(INK);
  ctx.fillRect(4, 2, 1, inner);
  const full = filled(look.energy, inner);
  ctx.fillStyle = cssColor(ready ? c.tone.hi : c.tone.main);
  ctx.fillRect(2, 2 + inner - full, 2, full);
  if (full > 0) {
    ctx.fillStyle = cssColor(ready ? 0xffffff : c.tone.hi);
    ctx.fillRect(2, 2 + inner - full, ready ? 1 : 2, ready ? full : 1);
  }
  if (look.sealed) seal(ctx, left, 2, wide, inner);
  if (layout === "bar") tag(ctx, key, left, h - 2);
  ctx.fillStyle = cssColor(INK);
  ctx.fillRect(w - 11, h - 11, 9, 9);
  dots(ctx, SIGNS[c.id].split("|"), w - 10, h - 10, { "#": c.tone.main, o: c.tone.hi });
}

export interface AbilityLook {
  picture: IconName | PictureName;
  tone: Tone;
  key: string;
  ready: boolean;
  /** Always at hand, so it never calls for attention: the frame stays plain. */
  calm?: boolean;
  /** How much of the tile the light has filled from below, 0 to 1. */
  charge: number;
  /** Shown in place of the picture while the ability rests. */
  seconds: string;
  sealed: boolean;
}

/** The rows of a picture on a tile, twelve by twelve. */
export function pictureRows(name: IconName | PictureName): readonly string[] {
  return name in PICTURES ? PICTURES[name as PictureName].split("|") : iconRows(name as IconName);
}

/** An ability: its picture in the light of the hero, which rises from below as it gets ready. */
export function paintAbility(
  canvas: HTMLCanvasElement,
  look: AbilityLook,
  w: number,
  h: number,
  layout: Layout,
): void {
  const ctx = sheet(canvas, w, h);
  if (!ctx) return;
  const { tone } = look;
  const called = look.ready && !look.calm;
  frame(ctx, w, h, called ? { hi: 0xffffff, main: tone.hi, deep: tone.main } : METAL);
  const iw = w - 4;
  const ih = h - 4;
  const full = look.ready ? ih : filled(look.charge, ih);
  if (full > 0) {
    const ground = glowGround(iw, ih, tone, called ? 0.85 : 0.4);
    ctx.drawImage(ground, 0, ih - full, iw, full, 2, 2 + ih - full, iw, full);
    if (full < ih) {
      ctx.fillStyle = cssColor(tone.main);
      ctx.fillRect(2, 2 + ih - full, iw, 1);
    }
  }
  const x = Math.floor((w - 12) / 2);
  const y = Math.floor((h - 12) / 2);
  const rows = pictureRows(look.picture);
  const shade = { o: INK, "#": INK, x: INK };
  dots(ctx, rows, x, y + 1, shade);
  dots(ctx, rows, x + 1, y, shade);
  dots(ctx, rows, x - 1, y, shade);
  const rest = (color: number): number => mix(PIT, color, look.seconds ? 0.3 : 0.55);
  const colors = look.ready
    ? { o: 0xffffff, "#": tone.hi, x: tone.main }
    : { o: rest(tone.hi), "#": rest(tone.main), x: rest(tone.deep) };
  dots(ctx, rows, x, y, colors);
  if (look.seconds) number(ctx, look.seconds, w / 2, y + 1);
  if (look.sealed) seal(ctx, 2, 2, iw, ih);
  if (layout === "bar") tag(ctx, look.key, 2, h - 2);
}

/** The seconds left, in the game's own type, with a dark rim. */
function number(ctx: CanvasRenderingContext2D, text: string, middle: number, y: number): void {
  const glyphs = [...text].map((d) => glyphRows(GLYPH_CODE[d] ?? ""));
  const wide = glyphs.reduce((sum, rows) => sum + rows[0]!.length + 1, -1);
  let x = Math.round(middle - wide / 2);
  for (const rows of glyphs) {
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const)
      dots(ctx, rows, x + u, y + v, { "#": INK });
    dots(ctx, rows, x, y, { "#": THEME.ui.cream });
    x += rows[0]!.length + 1;
  }
}

/** A quiet button: the clean field, the pause and the sound. */
export function paintButton(
  canvas: HTMLCanvasElement,
  picture: PictureName,
  w: number,
  h = w,
): void {
  const ctx = sheet(canvas, w, h);
  if (!ctx) return;
  frame(ctx, w, h, METAL);
  dots(ctx, PICTURES[picture].split("|"), Math.floor((w - 12) / 2), Math.floor((h - 12) / 2), {
    o: THEME.ui.cream,
    "#": THEME.rose,
  });
}

/** The element that clings to a foe, on a dark plate. */
export function paintAura(canvas: HTMLCanvasElement, aura: Aura, tone: Tone): void {
  const ctx = sheet(canvas, 11, 11);
  if (!ctx) return;
  ctx.fillStyle = cssColor(INK);
  ctx.fillRect(1, 0, 9, 11);
  ctx.fillRect(0, 1, 11, 9);
  dots(ctx, SIGNS[SIGN_OF[aura]].split("|"), 2, 2, { "#": tone.main, o: tone.hi });
}

/** The small picture beside a bar. */
export function barSign(which: keyof typeof SMALL): HTMLCanvasElement {
  const canvas = el("canvas", "tile-art bar-sign");
  const ctx = sheet(canvas, 11, 11);
  if (!ctx) return canvas;
  const tone = which === "shrine" ? CREAM : WATER;
  const rows = SMALL[which].split("|");
  for (const [u, v] of [
    [0, 1],
    [2, 1],
    [1, 0],
    [1, 2],
  ] as const)
    dots(ctx, rows, u, v, { o: INK, "#": INK, x: INK });
  dots(ctx, rows, 1, 1, { o: tone.hi, "#": tone.main, x: tone.deep });
  return canvas;
}

/** The cut stone at each end of the enemy's bar. */
export function barGem(): HTMLCanvasElement {
  const canvas = el("canvas", "tile-art bar-gem");
  const ctx = sheet(canvas, 11, 11);
  if (!ctx) return canvas;
  for (let v = 0; v < 11; v++)
    for (let u = 0; u < 11; u++) {
      const d = Math.abs(u - 5) + Math.abs(v - 5);
      if (d > 5) continue;
      const lit = u + v < 10;
      const color =
        d === 5 ? INK : d >= 3 ? (lit ? METAL.hi : METAL.main) : lit ? 0xf0a4b4 : THEME.rose;
      ctx.fillStyle = cssColor(color);
      ctx.fillRect(u, v, 1, 1);
    }
  return canvas;
}

/** A disc of `size` pixels as an image for a style: `shade` gives the color at a distance, or null. */
function disc(size: number, shade: (r: number, u: number, v: number) => string | null): string {
  const canvas = el("canvas", "");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "none";
  const mid = (size - 1) / 2;
  for (let v = 0; v < size; v++)
    for (let u = 0; u < size; u++) {
      const color = shade(mid - Math.hypot(u - mid, v - mid), u - mid, v - mid);
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(u, v, 1, 1);
    }
  return `url(${canvas.toDataURL()})`;
}

/** Paints the thumb stick: a dark well with a metal rim and four arrows, and a knob of brass. */
export function dressStick(stick: HTMLElement): void {
  const well = (size: number): string =>
    disc(size, (rim, u, v) => {
      if (rim < -0.4) return null;
      if (rim < 0.7) return cssColor(INK);
      if (rim < 1.8) return cssColor(u + v < 0 ? METAL.hi : METAL.main);
      if (rim < 2.8) return cssColor(INK);
      const [far, near] = [Math.max(Math.abs(u), Math.abs(v)), Math.min(Math.abs(u), Math.abs(v))];
      const tip = size / 2 - 6;
      if (far <= tip && far > tip - 4 && near <= tip - far) return cssColor(METAL.hi);
      return "rgba(12, 17, 36, 0.62)";
    });
  const knob = (size: number): string =>
    disc(size, (rim, u, v) => {
      if (rim < -0.4) return null;
      if (rim < 0.7) return cssColor(INK);
      const lit = -(u + v) / size;
      const color =
        lit > 0.42 ? 0xfff3cf : lit > 0.02 ? 0xe8c987 : lit > -0.42 ? 0xc29a55 : 0x86632f;
      return cssColor(color);
    });
  stick.style.setProperty("--well", well(54));
  stick.style.setProperty("--well-small", well(46));
  stick.style.setProperty("--knob", knob(24));
  stick.style.setProperty("--knob-small", knob(20));
}
