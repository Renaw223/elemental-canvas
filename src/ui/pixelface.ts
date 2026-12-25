// The typeface of the interface, drawn for this game on a pixel grid and built into a real font
// when the page opens, so every label, button and line of story is set in the same pixels as the
// sprites. Capitals are 10 pixels tall and small letters 7; one em is 16 pixels, so the type is
// sharp at 16, 32, 48 and 64 px.
//
// A glyph is a list of rows from the top down: "#" is ink, "*4" repeats a row, and "3:" in front
// starts on row 3 (the top of the small letters). Row 9 stands on the baseline.

const GLYPHS: Record<string, string> = {
  A: "..##..*2/.#..#.*3/.####./#....#*4",
  B: "#####./#....#*3/#####./#....#*4/#####.",
  C: ".####./#....#/#.....*6/#....#/.####.",
  D: "####../#...#./#....#*6/#...#./####..",
  E: "######/#.....*3/#####./#.....*4/######",
  F: "######/#.....*3/#####./#.....*5",
  G: ".####./#....#/#.....*2/#..###/#....#*4/.####.",
  H: "#....#*4/######/#....#*5",
  I: "###/.#.*8/###",
  J: "..###/...#.*7/#..#./.##..",
  K: "#....#/#...#./#..#../#.#.../##..../#.#.../#..#../#...#./#....#*2",
  L: "#.....*9/######",
  M: "#.....#/##...##/#.#.#.#*2/#..#..#*2/#.....#*4",
  N: "#....#/##...#*2/#.#..#*2/#..#.#*2/#...##*2/#....#",
  O: ".####./#....#*8/.####.",
  P: "#####./#....#*4/#####./#.....*4",
  Q: ".####./#....#*6/#..#.#/#...#./.###.#",
  R: "#####./#....#*4/#####./#..#../#...#./#....#*2",
  S: ".####./#....#/#.....*2/.####./.....#*3/#....#/.####.",
  T: "#######/...#...*9",
  U: "#....#*9/.####.",
  V: "#....#*4/.#..#.*4/..##..*2",
  W: "#.....#*4/#..#..#*3/#.#.#.#/##...##/#.....#",
  X: "#....#*2/.#..#.*2/..##..*2/.#..#.*2/#....#*2",
  Y: "#.....#*2/.#...#.*2/..#.#../...#...*5",
  Z: "######/.....#/....#./...#../..#.../.#..../#.....*3/######",
  a: "3:.###./#...#/....#/.####/#...#*2/.####",
  b: "#....*3/####./#...#*5/####.",
  c: "3:.###./#...#/#....*3/#...#/.###.",
  d: "....#*3/.####/#...#*5/.####",
  e: "3:.###./#...#*2/#####/#..../#...#/.###.",
  f: "..##/.#..*2/####/.#..*6",
  g: "3:.####/#...#*5/.####/....#/#...#/.###.",
  h: "#....*3/####./#...#*6",
  i: "1:#/./#*7",
  j: "1:..#/.../..#*8/#.#/.#.",
  k: "#....*3/#...#/#..#./#.#../##.../#.#../#..#./#...#",
  l: "##./.#.*8/.##",
  m: "3:###.##./#..#..#*6",
  n: "3:####./#...#*6",
  o: "3:.###./#...#*5/.###.",
  p: "3:####./#...#*5/####./#....*3",
  q: "3:.####/#...#*5/.####/....#*3",
  r: "3:#.##/##../#...*5",
  s: "3:.###./#...#/#..../.###./....#/#...#/.###.",
  t: "1:.#..*2/####/.#..*5/..##",
  u: "3:#...#*6/.####",
  v: "3:#...#*3/.#.#.*3/..#..",
  w: "3:#..#..#*6/.##.##.",
  x: "3:#...#*2/.#.#./..#../.#.#./#...#*2",
  y: "3:#...#*6/.####/....#/#...#/.###.",
  z: "3:#####/....#/...#./..#../.#.../#..../#####",
  "0": ".###./#...#*8/.###.",
  "1": "..#../.##../#.#../..#..*6/#####",
  "2": ".###./#...#*2/....#*2/...#./..#../.#.../#..../#####",
  "3": ".###./#...#/....#*2/..##./....#*3/#...#/.###.",
  "4": "....#./...##./..#.#./.#..#./#...#.*2/######/....#.*3",
  "5": "#####/#....*3/####./....#*3/#...#/.###.",
  "6": ".###./#...#/#....*2/####./#...#*4/.###.",
  "7": "#####/....#*2/...#.*3/..#..*4",
  "8": ".###./#...#*3/.###./#...#*4/.###.",
  "9": ".###./#...#*4/.####/....#*2/#...#/.###.",
  " ": "....",
  "\u00a0": "....",
  ".": "8:##*2",
  ",": "8:.#*3/#.",
  ":": "4:##*2/..*2/##*2",
  ";": "4:.#*2/..*2/.#*3/#.",
  "!": "#*7/./#*2",
  "?": ".###./#...#*2/....#/...#./..#..*2/...../..#..*2",
  "'": "#*3",
  "\u2018": "#*3",
  "\u2019": "#*3",
  '"': "#.#*3",
  "\u201c": "#.#*3",
  "\u201d": "#.#*3",
  "-": "6:####",
  "+": "4:..#..*2/#####/..#..*2",
  "=": "5:####/..../####",
  "/": "....#*2/...#.*2/..#..*2/.#...*2/#....*2",
  "(": "..#/.#.*2/#..*5/.#.*2/..#",
  ")": "#../.#.*2/..#*5/.#.*2/#..",
  "<": "3:...#/..#./.#../#.../.#../..#./...#",
  ">": "3:#.../.#../..#./...#/..#./.#../#...",
  "%": "2:###...#/#.#..#./###.#../...#...*2/..#.###/.#..#.#/#...###",
  "&": ".##.../#..#..*2/.##.../.#..../#.#..#/#..##./#...#./#..##./.##..#",
  "\u00b7": "5:##*2",
  "\u00d7": "4:#...#/.#.#./..#../.#.#./#...#",
  "\u2026": "8:##.##.##*2",
};

const EM = 16;
/** Rows above the baseline and below it. */
const ASCENT = 12;
const DESCENT = 4;
const BASELINE = 10;
/** Font units in one pixel of the grid. */
const UNIT = 64;

/** The rows of a glyph, all of one width, with row 0 at the top of the capitals. */
export function glyphRows(code: string): string[] {
  const at = /^(\d+):/.exec(code);
  const rows = code
    .slice(at ? at[0].length : 0)
    .split("/")
    .flatMap((part) => {
      const [row, times] = part.split("*") as [string, string?];
      return Array<string>(Number(times ?? 1)).fill(row);
    });
  const blank = ".".repeat(rows[0]!.length);
  return [...Array<string>(at ? Number(at[1]) : 0).fill(blank), ...rows];
}

/** A bold glyph is the plain one with every pixel drawn twice, side by side. */
export function embolden(rows: string[]): string[] {
  return rows.map((row) =>
    Array.from({ length: row.length + 1 }, (_, x) =>
      row[x] === "#" || row[x - 1] === "#" ? "#" : ".",
    ).join(""),
  );
}

/** Rectangles that cover the ink: runs of a row, joined with the same run in the rows below. */
export function inkBoxes(rows: string[]): { x: number; y: number; w: number; h: number }[] {
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/#+/g)) {
      const above = boxes.find(
        (b) => b.x === run.index && b.w === run[0].length && b.y + b.h === y,
      );
      if (above) above.h++;
      else boxes.push({ x: run.index, y, w: run[0].length, h: 1 });
    }
  });
  return boxes;
}

/** A growing list of big-endian numbers, the way font files store them. */
class Bytes {
  readonly data: number[] = [];
  u8(...v: number[]): this {
    for (const n of v) this.data.push(n & 255);
    return this;
  }
  u16(...v: number[]): this {
    for (const n of v) this.u8(n >> 8, n);
    return this;
  }
  u32(...v: number[]): this {
    for (const n of v) this.u16(n >>> 16, n);
    return this;
  }
  text(s: string): this {
    return this.u8(...[...s].map((c) => c.charCodeAt(0)));
  }
  pad(): this {
    while (this.data.length % 4) this.data.push(0);
    return this;
  }
}

/** The outline of a glyph: four corners per rectangle, clockwise, y up from the baseline. */
function outline(rows: string[]): Bytes {
  const out = new Bytes();
  const boxes = inkBoxes(rows);
  if (boxes.length === 0) return out;
  const points = boxes.flatMap(({ x, y, w, h }) => {
    const [l, r, t, b] = [x, x + w, BASELINE - y, BASELINE - y - h].map((n) => n * UNIT) as [
      number,
      number,
      number,
      number,
    ];
    return [
      [l, b],
      [l, t],
      [r, t],
      [r, b],
    ] as [number, number][];
  });
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  out.u16(boxes.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  boxes.forEach((_, i) => out.u16(i * 4 + 3));
  out.u16(0); // no hinting
  for (const _ of points) out.u8(1); // every point is on the curve, both steps in 16 bits
  for (const axis of [xs, ys]) axis.forEach((n, i) => out.u16(n - (axis[i - 1] ?? 0)));
  return out.pad();
}

/** Builds a TrueType font from the grids above. */
export function buildFace(bold: boolean): ArrayBuffer {
  const chars = Object.keys(GLYPHS).sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0));
  const box = ["#####", ...Array<string>(8).fill("#...#"), "#####"];
  const glyphs = [box, ...chars.map((c) => glyphRows(GLYPHS[c]!))].map((rows) =>
    bold ? embolden(rows) : rows,
  );
  const glyf = new Bytes();
  const loca = new Bytes();
  const hmtx = new Bytes();
  let widest = 0;
  for (const rows of glyphs) {
    loca.u32(glyf.data.length);
    for (const n of outline(rows).data) glyf.data.push(n);
    const advance = (rows[0]!.length + (bold && !rows.join("").includes("#") ? 0 : 1)) * UNIT;
    widest = Math.max(widest, advance);
    const left = Math.min(...inkBoxes(rows).map((b) => b.x), rows[0]!.length) * UNIT;
    hmtx.u16(advance, left);
  }
  loca.u32(glyf.data.length);

  // One segment per character keeps the character map simple.
  const segments = chars.length + 1;
  const power = 2 ** Math.floor(Math.log2(segments));
  const codes = chars.map((c) => c.charCodeAt(0));
  const cmap = new Bytes().u16(0, 1, 3, 1).u32(12);
  cmap.u16(4, 16 + segments * 8, 0, segments * 2);
  cmap.u16(power * 2, Math.log2(power), (segments - power) * 2);
  cmap.u16(...codes, 0xffff, 0, ...codes, 0xffff);
  cmap.u16(...codes.map((c, i) => i + 1 - c), 1);
  for (let i = 0; i < segments; i++) cmap.u16(0);

  const up = ASCENT * UNIT;
  const down = -DESCENT * UNIT;
  const weight = bold ? 700 : 400;
  const names = ["Elemental Canvas", bold ? "Bold" : "Regular"] as const;
  const full = `${names[0]} ${names[1]}`;
  const name = new Bytes().u16(0, 5, 6 + 5 * 12);
  const words = new Bytes();
  const entries: [number, string][] = [
    [1, names[0]],
    [2, names[1]],
    [3, full],
    [4, full],
    [6, full.replaceAll(" ", "")],
  ];
  for (const [id, text] of entries) {
    name.u16(3, 1, 0x409, id, text.length * 2, words.data.length);
    for (const c of text) words.u16(c.charCodeAt(0));
  }
  name.u8(...words.data);

  const tables: Record<string, Bytes> = {
    "OS/2": new Bytes()
      .u16(4, 7 * UNIT, weight, 5, 0)
      .u16(...[10, 10, 0, 2, 10, 10, 0, 5].map((n) => n * UNIT), UNIT, 4 * UNIT, 0)
      .u8(...Array<number>(10).fill(0))
      .u32(1, 0, 0, 0)
      .text("ECNV")
      .u16(bold ? 0x20 : 0x40, codes[0]!, codes.at(-1)!, up, down, 0, up, -down)
      .u32(1, 0)
      .u16(7 * UNIT, 10 * UNIT, 0, 32, 1),
    cmap,
    glyf,
    head: new Bytes()
      .u32(0x10000, 0x10000, 0, 0x5f0f3cf5)
      .u16(3, EM * UNIT)
      .u32(0, 0, 0, 0)
      .u16(0, down, widest, up, bold ? 1 : 0, 8, 2, 1, 0),
    hhea: new Bytes()
      .u32(0x10000)
      .u16(up, down, 0, widest, 0, 0, widest, 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length),
    hmtx,
    loca,
    maxp: new Bytes().u32(0x10000).u16(glyphs.length, 200, 50, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0),
    name,
    post: new Bytes().u32(0x30000, 0).u16(-UNIT, UNIT).u32(0, 0, 0, 0, 0),
  };
  const tags = Object.keys(tables).sort();
  const near = 2 ** Math.floor(Math.log2(tags.length));
  const file = new Bytes().u32(0x10000);
  file.u16(tags.length, near * 16, Math.log2(near), (tags.length - near) * 16);
  const body = new Bytes();
  for (const tag of tags) {
    const length = tables[tag]!.data.length;
    const data = tables[tag]!.pad().data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4)
      sum =
        (sum + ((data[i]! << 24) | (data[i + 1]! << 16) | (data[i + 2]! << 8) | data[i + 3]!)) >>>
        0;
    file.text(tag).u32(sum, 12 + tags.length * 16 + body.data.length, length);
    for (const n of data) body.data.push(n);
  }
  return new Uint8Array([...file.data, ...body.data]).buffer;
}

/** Adds the typeface to the page under the name the styles ask for. */
export function installPixelFace(): void {
  for (const [bold, weight] of [
    [false, "100 500"],
    [true, "600 900"],
  ] as const) {
    const face = new FontFace("Elemental Canvas", buildFace(bold), { weight });
    document.fonts.add(face);
    // Without it the text falls back to the serif stack, and the game goes on.
    face.load().catch(() => {});
  }
}

/** Every character the typeface can write. */
export const WRITES = Object.keys(GLYPHS);
export const GLYPH_CODE: Readonly<Record<string, string>> = GLYPHS;
