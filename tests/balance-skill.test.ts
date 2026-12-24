import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { summarize } from "./balance-harness";

// Skill decides the last level, not spamming: the party's skills and bursts are choices with a cost
// in time (see balance-start.test.ts). Both tests need the skilled bot's games, played once.
describe("Balance: skill against spam", () => {
  const seeds = [1, 2, 3, 4];
  const last = LEVELS[LEVELS.length - 1]!;
  let played: ReturnType<typeof summarize> | undefined;
  const skilled = () => (played ??= summarize("good", seeds, last));

  it("a skilled player can win the last level, but the shrine takes damage", () => {
    const good = skilled();
    expect(good.winRate).toBeGreaterThanOrEqual(0.5);
    expect(good.avgShrine).toBeLessThan(160);
    expect(good.avgSeconds).toBeGreaterThanOrEqual(40);
  }, 240000);

  it("mashing every skill and burst loses to a player who thinks", () => {
    const mash = summarize("mash", seeds, last);
    const good = skilled();
    expect(mash.winRate).toBeLessThan(good.winRate);
    // Even pressing everything the moment it is ready, skills and bursts stay rare.
    expect(mash.skillsPerMin).toBeLessThanOrEqual(26);
    expect(mash.burstsPerMin).toBeLessThanOrEqual(6.5);
  }, 480000);
});
