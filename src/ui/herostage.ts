// The small pictures of the elements and abilities, for the Heroes screen and the fight bar.

import { el } from "./dom";
import type { Tone } from "../gfx/palette";

/** Small pictures of 12 by 12 pixels: `o` is the light tone, `#` the main one, `x` the deep one. */
const ICON_ROWS = {
  pyro: ".....o......|....oo......|....o#......|...o##.#....|..o###.##...|..o#####x...|.o##oo##x...|.o#oooo#xx..|.##oooo##x..|.x#oooo#xx..|..x#oo#xx...|...xxxxx....",
  hydro:
    ".....o......|.....o#.....|....oo#.....|....o##.....|...oo##x....|...o###x....|..oo###xx...|..o####xx...|..o#o##xx...|..##o##xx...|...####x....|....xxx.....",
  geo: "....oooo....|...oo##xx...|..oo####xx..|.oo#oo##xxx.|.o##oo##xxx.|.o#######xx.|.########xx.|.########xx.|..######xx..|...####xx...|....##xx....|.....xx.....",
  electro:
    "......ooo...|.....oo#....|....oo#.....|...oo#......|..oo#oooo...|..ooooo#x...|.....o#x....|....o#x.....|....o#......|...o#.......|...#x.......|..x.........",
  cryo: ".....oo.....|..o..##..o..|..##.##.##..|...##oo##...|..#.#oo#.#..|oo##oooo##oo|oo##oooo##oo|..#.#oo#.#..|...##oo##...|..##.##.##..|..o..##..o..|.....oo.....",
  burst:
    ".....oo.....|.....oo.....|....o##o....|....o##o....|..oo####oo..|oo########oo|oo########oo|..oo####oo..|....o##o....|....o##o....|.....oo.....|.....oo.....",
  charge:
    ".....oo.....|....oo##....|...oo####...|..oo######..|.oo##oo####.|....oo##....|....o###....|....o##x....|............|....x##x....|............|....x##x....",
  brush:
    ".........oo.|........oo#.|.......oo#..|......oo#...|.....oo#....|...xxo#.....|..#xxx......|.####x......|.o###.......|o###........|oo..........|............",
} as const;
export type IconName = keyof typeof ICON_ROWS;

export function iconRows(name: IconName): string[] {
  return ICON_ROWS[name].split("|");
}

export function pixelIcon(name: IconName, tone: Tone): HTMLCanvasElement {
  const canvas = el("canvas", "pixel-icon");
  canvas.width = canvas.height = 12;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const colors: Record<string, number> = { o: tone.hi, "#": tone.main, x: tone.deep };
  iconRows(name).forEach((row, y) =>
    [...row].forEach((dot, x) => {
      const color = colors[dot];
      if (color === undefined) return;
      ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}
