import { describe, expect, it } from "vitest";
import type { Speaker } from "../src/game/campaign/script";
import { PIXEL_ALPHABET } from "../src/gfx/heropixels";
import { STORY_PIXELS } from "../src/ui/storypixels";
import {
  bodyLight,
  edgeLight,
  enter,
  openingCast,
  speakerLight,
  stepsToAir,
  type Cast,
} from "../src/ui/storystage";

const lines = (...who: Speaker[]) => who.map((w) => ({ who: w, text: "Words." }));

/** Plays a scene and returns the cast at every line. */
function play(...who: Speaker[]): Cast[] {
  let cast = openingCast(lines(...who));
  let spoke: Speaker | null = null;
  return who.map((w) => {
    cast = enter(cast, w, spoke);
    spoke = w;
    return cast;
  });
}

describe("story stage", () => {
  it("opens with the first to speak and the first to answer", () => {
    expect(openingCast(lines("herald", "herald", "hydro"))).toEqual({
      left: "hydro",
      right: "herald",
    });
    expect(openingCast(lines("cryo", "geo"))).toEqual({ left: "cryo", right: "geo" });
    expect(openingCast([])).toEqual({ left: null, right: null });
  });

  it("gives Lumi and the Herald a hero to talk to when nobody answers", () => {
    expect(openingCast(lines("herald", "herald"))).toEqual({ left: "pyro", right: "herald" });
    expect(play("lumi", "lumi", "herald")).toEqual([
      { left: "pyro", right: "lumi" },
      { left: "pyro", right: "lumi" },
      { left: "pyro", right: "herald" },
    ]);
  });

  it("keeps the one who speaks and the one who spoke before in sight", () => {
    const talk: Speaker[] = ["cryo", "herald", "cryo", "orin", "pyro", "geo", "electro", "lumi"];
    play(...talk).forEach((cast, i) => {
      expect([cast.left, cast.right], `line ${i}`).toContain(talk[i]);
    });
    const heroes: Speaker[] = ["cryo", "geo", "electro", "hydro", "cryo"];
    play(...heroes).forEach((cast, i) => {
      expect([cast.left, cast.right]).toContain(heroes[i]);
      if (i > 0) expect([cast.left, cast.right]).toContain(heroes[i - 1]);
    });
  });

  it("never puts a hero in the place of Lumi or the Herald while they talk", () => {
    for (const cast of play("lumi", "pyro", "hydro", "geo", "lumi"))
      expect(cast.right).toBe("lumi");
  });

  it("keeps one brightness in the disc behind the speaker and falls to nothing around it", () => {
    expect(speakerLight(0)).toBeGreaterThan(0.5);
    expect(speakerLight(49)).toBe(speakerLight(0));
    const around = [51, 70, 90, 110, 123].map(speakerLight);
    expect(around[0]).toBeLessThan(speakerLight(0));
    for (let k = 1; k < around.length; k++) expect(around[k]).toBeLessThan(around[k - 1]!);
    expect(speakerLight(124)).toBe(0);
  });

  it("lets the light go around the edge of things and not through them", () => {
    expect(bodyLight(1)).toBe(1);
    expect(bodyLight(2)).toBeGreaterThan(bodyLight(5));
    expect(bodyLight(10)).toBe(0);
    // Air to the right of column 5, and the light far on the right.
    const open = (x: number): boolean => x > 5;
    expect(stepsToAir(open, 5, 0, 100, 0)).toBe(1);
    expect(stepsToAir(open, 2, 0, 100, 0)).toBe(4);
    expect(stepsToAir(open, 5, 0, -100, 0)).toBe(10);
  });

  it("draws everyone whole on one grid, the Herald taller than any hero", () => {
    const tall: Record<string, number> = {};
    for (const [id, art] of Object.entries(STORY_PIXELS)) {
      const rows = art.rows.split("/");
      for (const row of rows) {
        const runs = [...row.matchAll(/(\d*)([a-zA-Z.])/g)];
        const wide = runs.reduce((sum, [, count]) => sum + (count ? Number(count) : 1), 0);
        expect(wide, id).toBe(art.width);
        for (const [, , ch] of runs)
          if (ch !== ".")
            expect(PIXEL_ALPHABET.indexOf(ch!), id).toBeLessThan(art.palette.length / 6);
      }
      // Head and feet reach the first and the last row, so everyone stands on the ground.
      expect(rows[0], id).toMatch(/[a-zA-Z]/);
      expect(rows.at(-1), id).toMatch(/[a-zA-Z]/);
      // About as many colors for each, so nobody looks plainer than the others.
      expect(art.palette.length / 6, id).toBeGreaterThan(40);
      tall[id] = rows.length;
    }
    const { herald, ...heroes } = tall;
    for (const [id, rows] of Object.entries(heroes)) {
      expect(rows, id).toBeGreaterThan(130);
      // The stage has room for this many rows (style.css, --tallest).
      expect(rows, id).toBeLessThanOrEqual(180);
      expect(rows, id).toBeLessThan(herald!);
    }
    expect(herald).toBeLessThanOrEqual(245);
  });

  it("keeps the light on a figure at its edge, and spends it toward the feet", () => {
    expect(edgeLight(0, 0)).toBeGreaterThan(edgeLight(1, 0));
    expect(edgeLight(0, 1)).toBeLessThan(edgeLight(0, 0));
    expect(edgeLight(2, 0)).toBe(0);
  });
});
