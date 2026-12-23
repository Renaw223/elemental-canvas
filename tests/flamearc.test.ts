import { describe, expect, it } from "vitest";
import { arcPoints, arcWidth } from "../src/gfx/flamearc";

describe("Flame Arc", () => {
  it("runs from the sword to the foe, bowing up by the lift, in even steps", () => {
    const pts = arcPoints(0, 100, 200, 100, 30, 2);
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    expect(first[0]).toBeCloseTo(0);
    expect(first[1]).toBeCloseTo(100);
    expect(last[0]).toBeCloseTo(200, 3);
    expect(last[1]).toBeCloseTo(100, 3);
    const top = Math.min(...pts.map((p) => p[1]));
    expect(top).toBeCloseTo(70, 1);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]!;
      const [x1, y1] = pts[i]!;
      expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThanOrEqual(2.001);
    }
  });

  it("bows up whichever way it goes, and down to a lower foe as well", () => {
    for (const [x0, y0, x1, y1] of [
      [200, 100, 0, 100],
      [0, 100, 160, 60],
    ] as const) {
      const pts = arcPoints(x0, y0, x1, y1, 25, 2);
      const top = Math.min(...pts.map((p) => p[1]));
      expect(top).toBeLessThan(Math.min(y0, y1) - 5);
      const last = pts[pts.length - 1]!;
      expect(Math.hypot(last[0] - x1, last[1] - y1)).toBeLessThan(0.01);
    }
  });

  it("is thin at the sword and widest past the middle", () => {
    expect(arcWidth(0)).toBe(0);
    expect(arcWidth(0.7)).toBeGreaterThan(arcWidth(0.3));
    expect(arcWidth(0.7)).toBeGreaterThan(arcWidth(1));
    expect(arcWidth(1)).toBeGreaterThan(1);
  });
});
