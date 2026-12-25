import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOSS_INTRO, BOSS_LIGHT } from "../src/ui/bossintro";
import { CLOSE, NEAR_SUN, nearAir, nearDusk } from "../src/ui/bosscloseup";

const pngSize = (path: string): [number, number] => {
  const bytes = readFileSync(path);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

describe("close shot of the boss card", () => {
  it("has a picture of the right size for every boss", () => {
    for (const kind of Object.keys(BOSS_LIGHT))
      expect(pngSize(`src/assets/bosses/${kind}.png`), kind).toEqual([CLOSE.w, CLOSE.h]);
  });

  it("keeps the eclipse inside the picture, behind the face", () => {
    expect(NEAR_SUN.y - NEAR_SUN.r).toBeGreaterThan(0);
    expect(NEAR_SUN.y + NEAR_SUN.r).toBeLessThan(CLOSE.h);
    expect(Math.abs(NEAR_SUN.dx)).toBeLessThan(NEAR_SUN.r);
  });

  it("lets the light in the air fall off to nothing", () => {
    for (let far = 0; far < 300; far += 10)
      expect(nearAir(far + 10)).toBeLessThanOrEqual(nearAir(far));
    expect(nearAir(300)).toBe(0);
  });

  it("darkens the side of the words and leaves the face in the light", () => {
    expect(nearDusk(10, 170, false)).toBe(1);
    for (let y = 0; y < CLOSE.h; y += 6) expect(nearDusk(CLOSE.face, y, false)).toBe(0);
    // Upright the words stand below the picture.
    expect(nearDusk(CLOSE.face, 110, true)).toBe(0);
    expect(nearDusk(CLOSE.face, CLOSE.h, true)).toBe(1);
  });

  it("leaves time to read the words after the camera has moved", () => {
    expect(BOSS_INTRO.out - BOSS_INTRO.name).toBeGreaterThanOrEqual(2400);
  });
});
