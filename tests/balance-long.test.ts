import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { summarize } from "./balance-harness";

// The last level, played eight times by a casual bot (see balance-start.test.ts).
describe("Balance: the last level", () => {
  const last = LEVELS[LEVELS.length - 1]!;

  it("the last level is a long fight that wears the shrine down", () => {
    // Every enemy attack can be stopped now (a parry, a wall, or a roof), and skills, reactions,
    // and shapes hit hard, so an engaged player who uses every skill can clear it. It still takes
    // all five waves and several minutes.
    const casual = summarize("casual", [1, 2, 3, 4, 5, 6, 7, 8], last);
    expect(casual.avgWave).toBeGreaterThanOrEqual(3.5);
    expect(casual.avgSeconds).toBeGreaterThanOrEqual(240);
  }, 480000);
});
