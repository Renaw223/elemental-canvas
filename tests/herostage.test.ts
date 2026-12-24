import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/party/characters";
import { iconRows, teeth } from "../src/ui/herostage";

describe("Heroes screen", () => {
  it("draws a small picture of 12 by 12 pixels for every element and ability", () => {
    for (const name of [...PARTY.map((c) => c.id), "burst", "charge", "brush"] as const) {
      const rows = iconRows(name);
      expect(rows.length, name).toBe(12);
      for (const row of rows) expect(row, name).toMatch(/^[.o#x]{12}$/);
      expect(new Set(rows.join("")).size, name).toBeGreaterThan(2);
    }
  });

  it("makes teeth that rise from 0 to 1 and fall back, one to each length", () => {
    expect(teeth(0, 40, 0)).toBe(0);
    expect(teeth(20, 40, 0)).toBe(1);
    expect(teeth(40, 40, 0)).toBe(0);
    for (let x = 0; x < 200; x++) {
      expect(teeth(x, 37, 0.3)).toBeGreaterThanOrEqual(0);
      expect(teeth(x, 37, 0.3)).toBeLessThanOrEqual(1);
    }
  });
});
