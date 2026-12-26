import { describe, expect, it } from "vitest";
import { rowsOf } from "../src/gfx/font";
import { Part, cutLetter } from "../src/gfx/numerals";
import { blastGlow } from "../src/gfx/blast";

describe("Damage numbers at the sprites' pixel size", () => {
  it("cuts the corners of a digit and keeps its holes open", () => {
    const { w, h, parts } = cutLetter(rowsOf("8", true), 3, 2);
    expect([w, h]).toEqual([6 * 3 + 4, 8 * 3 + 5]);
    const body = (x: number, y: number): boolean => parts[(y + 2) * w + x + 2]! > Part.Rim;
    // The corner pixel of the block is gone, its neighbours stay.
    expect(body(3, 0)).toBe(false);
    expect(body(4, 0)).toBe(true);
    // The upper hole.
    expect(body(8, 7)).toBe(false);
  });

  it("closes a rim around every letter at each size", () => {
    for (const px of [2, 3, 4])
      for (const ch of "0123456789") {
        const { w, h, parts } = cutLetter(rowsOf(ch, true), px, px > 2 ? 2 : 1);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            if (parts[y * w + x]! <= Part.Rim) continue;
            for (const at of [y * w + x - 1, y * w + x + 1, (y - 1) * w + x, (y + 1) * w + x])
              expect(parts[at]).toBeGreaterThan(Part.None);
          }
      }
  });

  it("lights a blast most in its middle and not at all at the end of its reach", () => {
    expect(blastGlow(0)).toBe(1);
    expect(blastGlow(1)).toBeCloseTo(0, 9);
    for (let d = 0.02; d <= 1; d += 0.02)
      expect(blastGlow(d)).toBeLessThanOrEqual(blastGlow(d - 0.02));
  });
});
