import { describe, expect, it } from "vitest";
import type { Speaker } from "../src/game/campaign/script";
import { enter, openSky, openingCast, speakerLight, type Cast } from "../src/ui/storystage";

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

  it("takes specks out of the sky and out of what stands before it", () => {
    const sky = new Uint8Array(100).fill(1);
    sky[55] = 0;
    expect(openSky(sky, 10, 5, 5)).toBe(true);
    const wall = new Uint8Array(100);
    wall[55] = 1;
    expect(openSky(wall, 10, 5, 5)).toBe(false);
    expect(openSky(sky, 10, 0, 0)).toBe(true);
  });

  it("dims the light behind the speaker in steps", () => {
    expect(speakerLight(0)).toBe(0.72);
    expect(speakerLight(500)).toBe(0);
    for (let far = 1; far < 200; far++)
      expect(speakerLight(far)).toBeLessThanOrEqual(speakerLight(far - 1));
  });
});
