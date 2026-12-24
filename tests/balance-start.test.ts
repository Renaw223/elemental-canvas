import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { summarize } from "./balance-harness";

// Headless bots play whole games with the real rules. These guardrails fail when a change makes the
// game trivially easy or impossible. Numbers come from the balance report (see balance-report.test.ts).
// They are spread over the balance-*.test.ts files because files run side by side, and whole games
// take a while. This one holds the way in: an idle player, and the first level.
describe("Balance: the way in", () => {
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

  it("a burst does not pay for the next one", () => {
    const mash = summarize("mash", seeds, first);
    expect(mash.burstsPerMin).toBeLessThanOrEqual(6.5);
  }, 120000);
});
