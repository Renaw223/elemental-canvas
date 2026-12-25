import { describe, expect, it } from "vitest";
import { CAST_STEPS, CastLight, castAt } from "../src/gfx/castlight";

describe("The light of a blow on the world", () => {
  it("is there at once, only fades, and is gone in a third of a second", () => {
    expect(castAt(0)).toBe(1);
    for (let age = 1; age <= CAST_STEPS; age++) {
      expect(castAt(age)).toBeLessThanOrEqual(castAt(age - 1));
    }
    expect(castAt(CAST_STEPS)).toBe(0);
    expect(CAST_STEPS).toBeLessThanOrEqual(24);
  });

  it("comes with every skill, but not with every one of many reactions", () => {
    const light = new CastLight();
    light.react(20, 20, "pyro");
    expect(light.now).toBe(1);
    for (let i = 0; i < CAST_STEPS; i++) light.step();
    light.react(20, 20, "pyro");
    expect(light.now).toBe(0);
    light.strike(20, 20, "electro");
    expect(light.now).toBe(1);
  });
});
