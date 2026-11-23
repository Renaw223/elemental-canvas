import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";

describe("CONFIG sanity", () => {
  it("keeps the battlefield 16:9", () => {
    expect(CONFIG.grid.width / CONFIG.grid.height).toBeCloseTo(16 / 9, 5);
  });

  it("has positive ink costs for every element", () => {
    for (const cost of Object.values(CONFIG.ink.cost)) {
      expect(cost).toBeGreaterThan(0);
    }
  });

  it("keeps the brush density a probability", () => {
    expect(CONFIG.brush.density).toBeGreaterThan(0);
    expect(CONFIG.brush.density).toBeLessThanOrEqual(1);
  });
});
