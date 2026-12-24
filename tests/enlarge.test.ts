import { describe, expect, it } from "vitest";
import { enlarge, scale2x } from "../src/gfx/enlarge";
import { paintShrine, SHRINE_H, SHRINE_PAD, SHRINE_W } from "../src/gfx/shrine";

const A = 0xff2040c0;
const count = (px: Uint32Array): number => px.filter((v) => v !== 0).length;

describe("Enlarged pixel art", () => {
  it("doubles a picture and rounds its slanted edges", () => {
    // A staircase: the doubled one fills the inside corner and cuts the outside one.
    const px = Uint32Array.from([A, 0, 0, A, A, 0, A, A, A]);
    const big = scale2x({ px, width: 3, height: 3 });
    expect([big.width, big.height]).toEqual([6, 6]);
    // The stairs are now one pixel high: every row has at least as many as the row over it, down to
    // the last one, whose outer corners are rounded off.
    const rows = [0, 1, 2, 3, 4, 5].map((y) => count(big.px.slice(y * 6, y * 6 + 6)));
    for (let y = 1; y < 5; y++) expect(rows[y]!).toBeGreaterThanOrEqual(rows[y - 1]!);
    expect(new Set(rows).size).toBeGreaterThan(3);
  });

  it("adds no new colors and fills the size asked for", () => {
    const px = Uint32Array.from({ length: 64 }, (_, i) => (i % 3 ? A + (i % 5) * 24 : 0));
    const big = enlarge({ px, width: 8, height: 8 }, 1.5);
    expect([big.width, big.height]).toEqual([12, 12]);
    const known = new Set(px);
    for (const v of big.px) expect(known.has(v)).toBe(true);
  });
});

describe("The shrine tower", () => {
  const w = SHRINE_W + SHRINE_PAD * 2;

  it("stands on its base and keeps inside its picture", () => {
    const px = paintShrine(0);
    expect(px).toHaveLength(w * (SHRINE_H + SHRINE_PAD * 2));
    const row = (y: number): number => count(px.slice(y * w, y * w + w));
    expect(row(SHRINE_PAD + SHRINE_H - 1)).toBeGreaterThan(SHRINE_W);
    expect(row(0)).toBe(0);
  });

  it("cracks as it takes damage", () => {
    const states = ([0, 1, 2] as const).map(paintShrine);
    const apart = (a: Uint32Array, b: Uint32Array): number => a.filter((v, i) => v !== b[i]).length;
    expect(apart(states[0]!, states[1]!)).toBeGreaterThan(500);
    expect(apart(states[1]!, states[2]!)).toBeGreaterThan(500);
  });
});
