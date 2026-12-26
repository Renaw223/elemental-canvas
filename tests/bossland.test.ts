import { describe, expect, it } from "vitest";
import { CLOSE, NEAR_SUN } from "../src/ui/bosscloseup";
import { LAND, airLight } from "../src/ui/bossland";

describe("the land behind a boss that stands close", () => {
  it("lets the light of the eclipse fall off to nothing", () => {
    expect(airLight(0)).toBe(1);
    for (let far = 0; far < 300; far += 10)
      expect(airLight(far + 10)).toBeLessThanOrEqual(airLight(far));
    expect(airLight(300)).toBe(0);
  });

  it("puts the eclipse whole into the picture, and above the grass", () => {
    expect(NEAR_SUN.y + NEAR_SUN.r).toBeLessThan(LAND.ground);
    expect(LAND.ground).toBeLessThan(CLOSE.h);
  });

  it("reaches both edges of a very wide window", () => {
    // The face stands at 64 percent of the width (--at in style.css); 21 to 9 is the widest.
    const wide = (CLOSE.h * 21) / 9;
    const face = LAND.sun - NEAR_SUN.dx;
    expect(face).toBeGreaterThanOrEqual(wide * 0.64);
    expect(LAND.w - face).toBeGreaterThanOrEqual(wide * 0.36);
  });
});
