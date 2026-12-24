import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { summarize } from "./balance-harness";

// The enemies take turns, with openings after each combo (see balance-start.test.ts).
describe("Balance: enemies take turns", () => {
  const last = LEVELS[LEVELS.length - 1]!;

  it("enemy attacks take turns on every level, never piling up", () => {
    for (const level of LEVELS) {
      const idle = summarize("idle", [1, 2], level);
      expect(idle.shortestAttackGap).toBeGreaterThanOrEqual(1);
      expect(idle.busiestTwoSeconds).toBeLessThanOrEqual(2);
    }
    const mash = summarize("mash", [1], last);
    expect(mash.shortestAttackGap).toBeGreaterThanOrEqual(1);
    expect(mash.busiestTwoSeconds).toBeLessThanOrEqual(2);
  }, 480000);
});
