import { describe, expect, it } from "vitest";
import { summarize } from "./balance-harness";

// Headless bots play whole games with the real rules. These guardrails fail when a change makes the
// game trivially easy or impossible. Numbers come from the balance report (see balance-report.test.ts).
describe("Balance guardrails", () => {
  const seeds = [1, 2, 3, 4];

  it("an idle player always loses early", () => {
    const idle = summarize("idle", seeds);
    expect(idle.winRate).toBe(0);
    expect(idle.avgWave).toBe(1);
  }, 120000);

  it("a casual player gets far but is not guaranteed to win", () => {
    const casual = summarize("casual", seeds);
    expect(casual.winRate).toBeLessThanOrEqual(0.75);
    expect(casual.avgWave).toBeGreaterThanOrEqual(3.5);
    expect(casual.avgSeconds).toBeGreaterThanOrEqual(120);
  }, 180000);

  it("a skilled player usually wins, with the shrine not untouched", () => {
    const good = summarize("good", seeds);
    expect(good.winRate).toBeGreaterThanOrEqual(0.75);
    expect(good.avgShrine).toBeLessThan(100);
    expect(good.avgSeconds).toBeGreaterThanOrEqual(40);
  }, 180000);
});
