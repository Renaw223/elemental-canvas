import { describe, expect, it } from "vitest";
import { RunStats } from "../src/game/campaign/stats";
import { PARTY } from "../src/game/party/characters";
import { lineUp, resultStats, starFacet } from "../src/ui/results";

describe("results screen", () => {
  it("shows the numbers of the run as separate tiles", () => {
    const run = new RunStats();
    run.steps = 60 * 222;
    run.reactions = 18;
    run.bursts = 3;
    run.damage = 4860.4;
    expect(resultStats(run).map((s) => s.value)).toEqual(["3:42", "18", "3", "4,860"]);
  });

  it("puts the fighting hero in the middle and everyone else around them", () => {
    for (const { id } of PARTY) {
      const line = lineUp(id);
      expect(line[2]).toBe(id);
      expect([...line].sort()).toEqual(PARTY.map((c) => c.id).sort());
    }
  });

  it("cuts the star into ten facets with five tips", () => {
    // Just inside each tip is star, and the same distance out between two tips is not.
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5;
      const inside = starFacet(Math.sin(a) * 18, -Math.cos(a) * 18, 20) >= 0;
      expect(inside).toBe(k % 2 === 0);
    }
    const facets = new Set<number>();
    for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) facets.add(starFacet(x, y, 20));
    expect([...facets].sort((a, b) => a - b)).toEqual([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
