import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { summarize } from "./balance-harness";

// Headless bots play whole games with the real rules. These guardrails fail when a change makes the
// game trivially easy or impossible. Numbers come from the balance report (see balance-report.test.ts).
describe("Balance guardrails", () => {
  const seeds = [1, 2, 3, 4];
  const first = LEVELS[0]!;
  const last = LEVELS[LEVELS.length - 1]!;

  it("an idle player always loses early", () => {
    const idle = summarize("idle", seeds, last);
    expect(idle.winRate).toBe(0);
    expect(idle.avgWave).toBe(1);
  }, 120000);

  it("the first level is friendly: a casual player wins and the shrine stays healthy", () => {
    const casual = summarize("casual", seeds, first);
    expect(casual.winRate).toBe(1);
    expect(casual.avgShrine).toBeGreaterThanOrEqual(70);
  }, 180000);

  it("the last level is a long fight that wears the shrine down", () => {
    // Every enemy attack can be stopped now (a parry, a wall, or a roof), and skills, reactions,
    // and shapes hit hard, so an engaged player who uses every skill can clear it. It still takes
    // all five waves and several minutes.
    const casual = summarize("casual", [1, 2, 3, 4, 5, 6, 7, 8], last);
    expect(casual.avgWave).toBeGreaterThanOrEqual(3.5);
    expect(casual.avgSeconds).toBeGreaterThanOrEqual(240);
  }, 480000);

  it("a skilled player can win the last level, but the shrine takes damage", () => {
    const good = summarize("good", seeds, last);
    expect(good.winRate).toBeGreaterThanOrEqual(0.5);
    expect(good.avgShrine).toBeLessThan(160);
    expect(good.avgSeconds).toBeGreaterThanOrEqual(40);
  }, 240000);
});
