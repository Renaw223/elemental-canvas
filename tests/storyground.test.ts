import { describe, expect, it } from "vitest";
import { leanOf, shadowSource } from "../src/ui/storyground";
import { panes } from "../src/ui/storystage";

describe("story ground", () => {
  it("throws shadows away from the light, and straight at the viewer right in front of it", () => {
    expect(leanOf(0)).toBe(0);
    expect(leanOf(-120)).toBeLessThan(0);
    expect(leanOf(120)).toBeGreaterThan(0);
    // The middle of the shadow moves away from the light with every row of ground.
    expect(shadowSource(leanOf(120) * 10, 10, leanOf(120)).x).toBeCloseTo(0);
  });

  it("begins a shadow at the feet and climbs the figure from there", () => {
    expect(shadowSource(4, 0, 1)).toEqual({ x: 4, up: 0 });
    expect(shadowSource(0, 12, 0).up).toBeGreaterThan(shadowSource(0, 6, 0).up);
  });

  it("lights the windows of a tower and leaves its pale stone dark", () => {
    const [cream, orange, dark] = [
      [250, 240, 200, 255],
      [250, 170, 60, 255],
      [40, 40, 60, 255],
    ];
    const row = [cream, cream, dark, orange, cream, orange, dark, cream] as number[][];
    const lit = panes(Uint8ClampedArray.from(row.flat()), 8, 1);
    expect([...lit]).toEqual([0, 0, 0, 1, 1, 1, 0, 0]);
  });
});
