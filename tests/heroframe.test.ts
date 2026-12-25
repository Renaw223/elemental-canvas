import { describe, expect, it } from "vitest";
import { FRAME, frameRows } from "../src/ui/heroframe";

describe("the frame of the Heroes screen", () => {
  const rows = frameRows();

  it("is a square whose corners all hold the same cap", () => {
    expect(rows).toHaveLength(FRAME.side);
    for (const row of rows) expect(row).toHaveLength(FRAME.side);
    const far = FRAME.side - FRAME.corner;
    const stone = (x: number, y: number) =>
      [3, 4, 5].map((k) => rows[y + k]!.slice(x + 3, x + 6)).join();
    for (const [x, y] of [
      [far, 0],
      [0, far],
      [far, far],
    ] as const)
      expect(stone(x, y)).toBe(stone(0, 0));
  });

  it("is lit from above on every side, and can be stretched between its corners", () => {
    const middle = rows[FRAME.corner]!;
    expect(middle.indexOf("h")).toBeLessThan(middle.indexOf("d"));
    for (let y = FRAME.corner; y < FRAME.side - FRAME.corner; y++) expect(rows[y]).toBe(middle);
  });
});
