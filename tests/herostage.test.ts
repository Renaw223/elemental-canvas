import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/party/characters";
import { iconRows } from "../src/ui/herostage";

describe("Heroes screen", () => {
  it("draws a small picture of 12 by 12 pixels for every element and ability", () => {
    for (const name of [...PARTY.map((c) => c.id), "burst", "charge", "brush"] as const) {
      const rows = iconRows(name);
      expect(rows.length, name).toBe(12);
      for (const row of rows) expect(row, name).toMatch(/^[.o#x]{12}$/);
      expect(new Set(rows.join("")).size, name).toBeGreaterThan(2);
    }
  });
});
