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

// Neither side wins by spamming: the party's skills and bursts are choices with a cost in time,
// and the enemies take turns, with openings after each combo.
describe("No spam", () => {
  const seeds = [1, 2, 3, 4];
  const first = LEVELS[0]!;
  const last = LEVELS[LEVELS.length - 1]!;

  it("mashing every skill and burst loses to a player who thinks", () => {
    const mash = summarize("mash", seeds, last);
    const good = summarize("good", seeds, last);
    expect(mash.winRate).toBeLessThan(good.winRate);
    // Even pressing everything the moment it is ready, skills and bursts stay rare.
    expect(mash.skillsPerMin).toBeLessThanOrEqual(26);
    expect(mash.burstsPerMin).toBeLessThanOrEqual(6.5);
  }, 480000);

  it("a burst does not pay for the next one", () => {
    const mash = summarize("mash", seeds, first);
    expect(mash.burstsPerMin).toBeLessThanOrEqual(6.5);
  }, 120000);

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
