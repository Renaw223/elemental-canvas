import { describe, expect, it } from "vitest";
import { HERO_PIXELS, PIXEL_ALPHABET } from "../src/gfx/heropixels";
import { HERO_ART_HEIGHT, HERO_ART_WIDTH, RIG } from "../src/gfx/heroes";
import type { CharacterId } from "../src/game/party/characters";
import { CHEER_ROOM, cheerGrid } from "../src/ui/cheer";

const IDS = Object.keys(RIG) as CharacterId[];

/** The longest straight run of rows on which the figure ends at the same column on the right. */
function straightSide(grid: (string | null)[][], from: number, to: number): number {
  let longest = 0;
  let run = 0;
  let last = -1;
  for (let y = from; y < to; y++) {
    const edge = grid[y]!.map((color) => color !== null).lastIndexOf(true);
    run = edge === last ? run + 1 : 1;
    last = edge;
    longest = Math.max(longest, run);
  }
  return longest;
}

describe("the cheering party", () => {
  it("keeps the size of the picture in every pose", () => {
    for (const id of IDS) {
      for (const up of ["none", "left", "right", "both"] as const) {
        const grid = cheerGrid(id, up);
        expect(grid).toHaveLength(HERO_ART_HEIGHT);
        for (const row of grid) expect(row).toHaveLength(HERO_ART_WIDTH + 2 * CHEER_ROOM);
      }
    }
  });

  it("lifts the hand over the shoulder and away from the head", () => {
    for (const id of ["pyro", "geo", "electro"] as const) {
      const rest = cheerGrid(id, "none");
      const up = cheerGrid(id, "both");
      const { left } = RIG[id];
      const above = (grid: (string | null)[][]): number =>
        grid
          .slice(left.y - 20, left.y - 8)
          .reduce((n, row) => n + row.slice(0, CHEER_ROOM + left.x + 1).filter(Boolean).length, 0);
      expect(above(up), id).toBeGreaterThan(above(rest));
    }
  });

  it("leaves no body cut off in a long straight line where the arm used to hang", () => {
    for (const id of ["pyro", "hydro", "geo"] as const) {
      const { right, feet } = RIG[id];
      expect(straightSide(cheerGrid(id, "right"), right.y + 4, feet), id).toBeLessThan(18);
    }
  });

  it("stands on at least one foot, and kicks the other up", () => {
    const lowest = (grid: (string | null)[][], from: number, to: number): number =>
      grid.map((row) => row.slice(from, to).some(Boolean)).lastIndexOf(true);
    for (const id of IDS) {
      const middle = CHEER_ROOM + RIG[id].mid;
      const width = HERO_ART_WIDTH + 2 * CHEER_ROOM;
      const grid = cheerGrid(id, "both", "right");
      const standing = lowest(grid, 0, middle);
      expect(standing, id).toBeGreaterThanOrEqual(HERO_ART_HEIGHT - 2);
      expect(lowest(grid, middle + 3, width), id).toBeLessThan(standing);
    }
  });

  it("laughs: the face changes, the rest of the head does not", () => {
    for (const id of IDS) {
      const { rows, palette } = HERO_PIXELS[id];
      const grid = cheerGrid(id, "none");
      for (let y = 0; y < 14; y++) {
        const drawn = grid[y]!.slice(CHEER_ROOM, CHEER_ROOM + HERO_ART_WIDTH);
        const own = [...rows[y]!].map((ch) =>
          ch === "." ? null : palette[PIXEL_ALPHABET.indexOf(ch)],
        );
        expect(drawn, id).toEqual(own);
      }
    }
  });
});
