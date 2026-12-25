import { describe, expect, it } from "vitest";
import { flatStep, ledgeEdge, stepped } from "../src/ui/pixelstage";

describe("boss stage at the sprites' pixel size", () => {
  it("cuts light into a few steps and keeps nothing and full light as they are", () => {
    const seen = new Set<number>();
    for (let i = 0; i <= 100; i++)
      for (let k = 0; k < 16; k++) seen.add(stepped(i / 100, k & 3, k >> 2, 5));
    expect([...seen].sort((a, b) => a - b)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    for (let k = 0; k < 16; k++) {
      expect(stepped(0, k & 3, k >> 2, 5)).toBe(0);
      expect(stepped(1, k & 3, k >> 2, 5)).toBe(1);
      expect(stepped(1.4, k & 3, k >> 2, 5)).toBe(1);
      expect(stepped(-1, k & 3, k >> 2, 5)).toBe(0);
    }
  });

  it("keeps the brightness of an area while it cuts it into steps", () => {
    for (const value of [0.1, 0.33, 0.5, 0.77, 0.9]) {
      let sum = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) sum += stepped(value, x, y, 5);
      expect(Math.abs(sum / 64 - value)).toBeLessThan(0.03);
    }
  });

  it("gives the rock a nearly flat top and a foot that tapers off at both ends", () => {
    for (const w of [90, 200, 340]) {
      const edges = Array.from({ length: w }, (_, x) => ledgeEdge(x, w, 15));
      for (const e of edges) {
        expect(e.top).toBeGreaterThanOrEqual(0);
        expect(e.foot).toBeGreaterThanOrEqual(e.top);
        expect(e.foot).toBeLessThanOrEqual(15);
      }
      const middle = edges.slice(Math.round(w * 0.3), Math.round(w * 0.7));
      expect(Math.max(...middle.map((e) => e.top))).toBeLessThanOrEqual(2);
      expect(Math.min(...middle.map((e) => e.foot - e.top))).toBeGreaterThan(3);
      expect(edges[0]!.foot - edges[0]!.top).toBeLessThanOrEqual(1);
      expect(edges[w - 1]!.foot - edges[w - 1]!.top).toBeLessThanOrEqual(1);
    }
  });
});

describe("The light of the boss card", () => {
  it("cuts a value into flat steps with a pattern only in the seam between two", () => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        expect(flatStep(0, x, y, 4, 0.3)).toBe(0);
        expect(flatStep(1, x, y, 4, 0.3)).toBe(1);
        expect(flatStep(0.05, x, y, 4, 0.3)).toBe(0);
        expect(flatStep(0.2, x, y, 4, 0.3)).toBe(0.25);
        expect(flatStep(0.07, x, y, 4, 1)).toBe(stepped(0.07, x, y, 4));
      }
    const seam = new Set([0, 1, 2, 3].map((x) => flatStep(0.125, x, 0, 4, 0.3)));
    expect(seam.size).toBe(2);
  });
});
