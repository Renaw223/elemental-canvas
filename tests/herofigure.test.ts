import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/party/characters";
import { HERO_ART_HEIGHT } from "../src/gfx/heroes";
import { rotate2d } from "../src/gfx/shapes";
import { ARMS, POLE } from "../src/ui/heroarms";
import { FIGURE, STANCE, weaponAt } from "../src/ui/herofigure";

const heroes = PARTY.map((c) => c.id);

describe("the hero of the Heroes screen", () => {
  it.each(heroes)("%s holds the whole weapon inside the picture", (id) => {
    for (const breath of [0, 1] as const) {
      const [left, top] = weaponAt(id, breath);
      for (const [, ...shape] of ARMS[id])
        for (const point of shape) {
          const [x, y] = rotate2d(point, STANCE[id].angle);
          expect(left + x).toBeGreaterThan(0);
          expect(left + x).toBeLessThan(FIGURE.w);
          expect(top + y).toBeGreaterThan(0);
        }
    }
  });

  it.each(["geo", "electro", "cryo"] as const)("%s stands the weapon on the ground", (id) => {
    const ground = FIGURE.top + HERO_ART_HEIGHT;
    for (const breath of [0, 1] as const)
      expect(Math.abs(weaponAt(id, breath)[1] + POLE - ground)).toBeLessThanOrEqual(3);
  });
});
