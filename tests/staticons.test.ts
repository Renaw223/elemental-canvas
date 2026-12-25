import { describe, expect, it } from "vitest";
import { resultStats } from "../src/ui/results";
import { iconRows } from "../src/ui/staticons";

describe("the pictures over the numbers of a run", () => {
  it("gives every number a picture of its own, on one size of grid", () => {
    const stats = resultStats({ clock: "3:42", reactions: 18, bursts: 3, damage: 4860 });
    expect(new Set(stats.map((s) => s.icon)).size).toBe(stats.length);
    for (const { icon } of stats) {
      const rows = iconRows(icon);
      expect(rows, icon).toHaveLength(11);
      for (const row of rows) expect(row, icon).toHaveLength(11);
    }
  });
});
