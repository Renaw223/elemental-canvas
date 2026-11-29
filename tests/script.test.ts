import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/characters";
import { LEVELS } from "../src/game/levels";
import { EPILOGUE, REWARD, sceneBefore, type StoryLine } from "../src/game/script";

const SPEAKERS = new Set<string>([...PARTY.map((c) => c.id), "herald", "lumi"]);
const all = (): StoryLine[] => [...LEVELS.flatMap((l) => sceneBefore(l.id)), ...EPILOGUE];

describe("Story", () => {
  it("every level opens with a scene, and level 1 with the full prologue", () => {
    for (const level of LEVELS) expect(sceneBefore(level.id).length).toBeGreaterThan(0);
    expect(sceneBefore(1).length).toBeGreaterThan(sceneBefore(2).length);
    expect(sceneBefore(99)).toEqual([]);
  });

  it("the prologue says what is at stake and the epilogue gives the reward", () => {
    const prologue = sceneBefore(1)
      .map((l) => l.text)
      .join(" ");
    expect(prologue).toContain("Lumi");
    expect(prologue).toMatch(/shrine/i);
    expect(EPILOGUE.some((l) => l.text.includes(REWARD.name))).toBe(true);
  });

  it("only known characters speak, and every hero gets a line", () => {
    for (const line of all()) expect(SPEAKERS.has(line.who)).toBe(true);
    for (const c of PARTY) expect(all().some((l) => l.who === c.id)).toBe(true);
  });

  it("lines are short enough for the panel, and sound effects are loud capitals", () => {
    for (const line of all()) {
      expect(line.text.length).toBeLessThanOrEqual(110);
      expect(line.text).not.toContain("—");
      if (line.sfx) expect(line.sfx).toMatch(/^[A-Z-]+$/);
    }
    // A manga page hits hard now and then, not on every line.
    const hits = all().filter((l) => l.sfx).length;
    expect(hits).toBeGreaterThan(5);
    expect(hits).toBeLessThan(all().length / 2);
  });
});
