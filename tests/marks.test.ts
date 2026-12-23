import { describe, expect, it } from "vitest";
import { PLATES, RING, ringTones } from "../src/gfx/marks";

/** How many pixels of a ring show a standing plate, and where the leftmost of them lies. */
function standing(lit: number): { count: number; left: number; w: number; faint: number } {
  const { w, tones } = ringTones(12, 9, lit);
  let count = 0;
  let faint = 0;
  let left = w;
  tones.forEach((t, i) => {
    if (t === RING.main || t === RING.hi) {
      count++;
      left = Math.min(left, i % w);
    }
    if (t === RING.faint) faint++;
  });
  return { count, left, w, faint };
}

describe("Shield marks", () => {
  it("a shield loses its plates as it wears down, and the fallen ones leave a faint line", () => {
    const full = standing(PLATES);
    const half = standing(PLATES / 2);
    const none = standing(0);
    expect(full.count).toBeGreaterThan(half.count);
    expect(half.count).toBeGreaterThan(0);
    expect(none.count).toBe(0);
    expect(full.faint).toBe(0);
    expect(none.faint).toBeGreaterThan(half.faint);
  });

  it("the plates stand clockwise from the top, so half a shield is its right half", () => {
    const half = standing(PLATES / 2);
    expect(half.left).toBeGreaterThanOrEqual(half.w / 2 - 2);
    expect(standing(PLATES).left).toBeLessThan(6);
  });
});
