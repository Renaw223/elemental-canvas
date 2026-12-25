import { describe, expect, it } from "vitest";
import { leanOf, shadowSource } from "../src/ui/storyground";
import { TOWER, paintTower } from "../src/ui/storyshrine";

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
    const { data, lit } = paintTower();
    const cells = [...lit.keys()].filter((k) => lit[k]);
    const rows = cells.map((k) => Math.floor(k / TOWER.w));
    const cols = cells.map((k) => k % TOWER.w);
    expect(cells.length).toBeGreaterThan(100);
    // Between the upper roof and the lower one, in the middle of the wall.
    expect(Math.min(...rows)).toBeGreaterThan(34);
    expect(Math.max(...rows)).toBeLessThan(66);
    expect(Math.max(...cols.map((x) => Math.abs(x - TOWER.w / 2)))).toBeLessThan(12);
    for (const k of cells) expect(data[k * 4 + 3]).toBe(255);
  });

  it("builds a shrine that stands on its last row and fills its picture", () => {
    const { data } = paintTower();
    const solid = (x: number, y: number): boolean => data[(y * TOWER.w + x) * 4 + 3] === 255;
    const foot = Array.from({ length: TOWER.w }, (_, x) => solid(x, TOWER.h - 1));
    expect(foot.filter(Boolean).length).toBeGreaterThan(TOWER.w * 0.9);
    expect(solid(TOWER.w / 2, 0)).toBe(true);
  });
});
