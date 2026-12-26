import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/party/characters";
import { LEVELS } from "../src/game/campaign/levels";
import {
  EPILOGUE,
  REWARD,
  sceneAfter,
  sceneBefore,
  type StoryLine,
} from "../src/game/campaign/script";

const SPEAKERS = new Set<string>([...PARTY.map((c) => c.id), "herald", "orin", "lumi"]);
const all = (): StoryLine[] => [
  ...LEVELS.flatMap((l) => [...sceneBefore(l.id), ...sceneAfter(l.id)]),
  ...EPILOGUE,
];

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

  it("every boss but the last gets a few words when it falls; the last one gets the epilogue", () => {
    const last = LEVELS[LEVELS.length - 1]!.id;
    for (const level of LEVELS) {
      const n = sceneAfter(level.id).length;
      if (level.id === last) expect(n).toBe(0);
      else expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(4);
    }
  });

  it("the Herald's name is kept until the last level, and his face until the epilogue", () => {
    const early = LEVELS.slice(0, -1).flatMap((l) => [...sceneBefore(l.id), ...sceneAfter(l.id)]);
    expect(early.some((l) => /Orin/.test(l.text))).toBe(false);
    const before = LEVELS.flatMap((l) => [...sceneBefore(l.id), ...sceneAfter(l.id)]);
    expect(before.some((l) => l.who === "orin")).toBe(false);
    const face = EPILOGUE.findIndex((l) => l.who === "orin");
    expect(face).toBeGreaterThan(0);
    // Once the mask is off, the Herald does not speak again.
    expect(EPILOGUE.slice(face).some((l) => l.who === "herald")).toBe(false);
  });

  it("only known characters speak, and every hero gets a line", () => {
    for (const line of all()) expect(SPEAKERS.has(line.who)).toBe(true);
    for (const c of PARTY) expect(all().some((l) => l.who === c.id)).toBe(true);
  });

  it("lines are short enough for the panel, with no sound effects in the scenes", () => {
    for (const line of all()) {
      expect(line.text.length).toBeLessThanOrEqual(110);
      expect(line.text).not.toContain("—");
      // Big sound effects belong to skills and bursts, not to the story.
      // A line may only add what the speaker does (storyacting.ts).
      expect(Object.keys(line).filter((key) => key !== "act")).toEqual(["who", "text"]);
    }
  });
});
