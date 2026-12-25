// The frame around the words of the Heroes screen, painted dot by dot in the tones of the hero's
// element: a rim with a lit and a shaded side, a cap with a cut stone on each corner, and a band of
// color behind the name that breaks up into dots.

import type { CharacterId } from "../game/party/characters";
import { mix } from "../gfx/color";
import type { Tone } from "../gfx/palette";
import { stepped } from "./pixelstage";

const INK = 0x0b0a1c;
const FILL = 0x15122a;

/** The side of the picture, and how much of it each corner takes. */
export const FRAME = { side: 21, corner: 9 } as const;

// k ink, h lit rim, r rim, d shaded rim, w g m n the stone from its glint to its shade, f the inside.
const CAP = [
  ".kkkkkkk.",
  "khhhhhhdk",
  "khkkkkkdk",
  "khkwgmkdk",
  "khkgmmkdk",
  "khkmmnkdk",
  "khkkkkkdk",
  "kdddddddk",
  ".kkkkkkk.",
] as const;
const RIM = "..khrdkff";

/** The frame as rows of letters. */
export function frameRows(): string[] {
  const { side, corner } = FRAME;
  const last = side - 1;
  return Array.from({ length: side }, (_, y) =>
    Array.from({ length: side }, (_, x) => {
      // Every corner holds the same cap, so that the light falls on all four from one side.
      const inX = x < corner ? x : x >= side - corner ? x - (side - corner) : -1;
      const inY = y < corner ? y : y >= side - corner ? y - (side - corner) : -1;
      if (inX >= 0 && inY >= 0) {
        const dot = CAP[inY]![inX]!;
        const outside = (x === 0 || x === last) && (y === 0 || y === last);
        return dot === "." && !outside ? "f" : dot;
      }
      const depth = Math.min(x, y, last - x, last - y);
      const dot = RIM[Math.min(depth, RIM.length - 1)]!;
      // The rim is lit from above and from the left, so its lower and right sides turn over.
      const far = depth === last - x || depth === last - y;
      return far && dot === "h" ? "d" : far && dot === "d" ? "h" : dot;
    }).join(""),
  );
}

function paint(w: number, h: number, at: (x: number, y: number) => number | null): string {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "none";
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const color = at(x, y);
      if (color === null) continue;
      ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
      ctx.fillRect(x, y, 1, 1);
    }
  return `url(${canvas.toDataURL()})`;
}

const kept = new Map<CharacterId, { frame: string; band: string }>();

/** The two pictures of a hero's page, ready for a style sheet. They are painted once and kept. */
export function heroFrame(id: CharacterId, tone: Tone): { frame: string; band: string } {
  const had = kept.get(id);
  if (had) return had;
  const fill = mix(FILL, tone.deep, 0.1);
  const colors: Record<string, number> = {
    k: INK,
    h: mix(tone.main, tone.hi, 0.45),
    r: mix(tone.main, tone.deep, 0.35),
    d: mix(tone.deep, INK, 0.25),
    w: 0xffffff,
    g: tone.hi,
    m: tone.main,
    n: tone.deep,
    f: fill,
  };
  const rows = frameRows();
  const pictures = {
    frame: paint(FRAME.side, FRAME.side, (x, y) => colors[rows[y]![x]!] ?? null),
    band: paint(180, 24, (x, y) =>
      y < 1 || y > 22
        ? mix(mix(tone.deep, tone.main, 0.6), fill, stepped(x / 180, x, y, 6))
        : mix(mix(tone.deep, INK, 0.12), fill, stepped(x / 165, x, y, 6)),
    ),
  };
  kept.set(id, pictures);
  return pictures;
}
