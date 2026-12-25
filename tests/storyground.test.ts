import { describe, expect, it } from "vitest";
import { leanOf, shadowSource } from "../src/ui/storyground";
import { SHRINE_PAD, SHRINE_W, paintShrine } from "../src/gfx/shrine";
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

  it("lights the lamp in the lantern room of the shrine and nothing below or beside it", () => {
    const w = SHRINE_W + SHRINE_PAD * 2;
    const tower = new Uint8ClampedArray(paintShrine(0).buffer);
    const floor = 55 + SHRINE_PAD;
    const lit = panes(tower, w, floor);
    const rows = [...lit.keys()].filter((k) => lit[k]).map((k) => Math.floor(k / w));
    expect(rows.length).toBeGreaterThan(100);
    expect(Math.max(...rows)).toBeLessThan(floor);
    // The roofs and their gold stay dark: the window begins below the upper roof.
    expect(Math.min(...rows)).toBeGreaterThan(30 + SHRINE_PAD);
  });
});
