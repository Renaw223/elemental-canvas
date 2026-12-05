import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { RunStats } from "../src/game/campaign/stats";

describe("RunStats", () => {
  it("formats a run as one short line", () => {
    const s = new RunStats();
    s.steps = (4 * 60 + 12) * CONFIG.loop.simHz;
    s.reactions = 23;
    s.bursts = 1;
    s.damage = 5230.4;
    expect(s.summary()).toBe("4:12 · 23 reactions · 1 burst · 5,230 damage");
  });

  it("pads seconds and starts from zero after a reset", () => {
    const s = new RunStats();
    s.steps = 65 * CONFIG.loop.simHz;
    s.reactions = 1;
    expect(s.summary()).toBe("1:05 · 1 reaction · 0 bursts · 0 damage");
    s.reset();
    expect(s.summary()).toBe("0:00 · 0 reactions · 0 bursts · 0 damage");
  });
});
