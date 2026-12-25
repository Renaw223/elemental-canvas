// Small pictures over the numbers of a run, eleven pixels wide: a clock, two colors that meet, a
// burst of light and a sword. Each letter is a color, a dot is empty.

const INK: Record<string, string> = {
  k: "#0c0716",
  g: "#efcd82",
  d: "#a06a30",
  w: "#fff6dc",
  r: "#f0793c",
  b: "#4fb6ee",
  v: "#b88cf2",
};

const ICONS = {
  time: [
    "....ggg....",
    "..ggwwwgg..",
    ".gwwwkwwwg.",
    ".gwwwkwwwg.",
    "gwwwwkwwwwd",
    "gwwwwkkkwwd",
    "gwwwwwwwwwd",
    ".gwwwwwwwd.",
    ".gwwwwwwwd.",
    "..ddwwwdd..",
    "....ddd....",
  ],
  reactions: [
    "...r.......",
    "...rr......",
    "..rrrr.....",
    ".rrgrrr.b..",
    ".rgggrr.b..",
    ".rgwgrrbbb.",
    "..rrrrbbbb.",
    "....bbbwbbb",
    "....bbwbbbb",
    "....bbbbbbb",
    ".....bbbbb.",
  ],
  bursts: [
    ".....v.....",
    ".....v.....",
    "..v..v..v..",
    "...vvwvv...",
    "...vwwwv...",
    "vvvwwwwwvvv",
    "...vwwwv...",
    "...vvwvv...",
    "..v..v..v..",
    ".....v.....",
    ".....v.....",
  ],
  damage: [
    ".........ww",
    "........wwg",
    ".......wwg.",
    "......wwg..",
    ".....wwg...",
    ".d..wwg....",
    ".dgwwg.....",
    "..dgg......",
    ".ddgdd.....",
    "dd...d.....",
    "d..........",
  ],
} as const;

export type StatIcon = keyof typeof ICONS;

/** A picture as rows of colors, for the test and the canvas. */
export function iconRows(icon: StatIcon): (string | null)[][] {
  return ICONS[icon].map((row) => [...row].map((ch) => INK[ch] ?? null));
}

export function iconCanvas(icon: StatIcon): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const rows = iconRows(icon);
  canvas.className = "result-icon";
  canvas.width = rows[0]!.length;
  canvas.height = rows.length;
  const ctx = canvas.getContext("2d");
  rows.forEach((row, y) =>
    row.forEach((color, x) => {
      if (!ctx || !color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}
