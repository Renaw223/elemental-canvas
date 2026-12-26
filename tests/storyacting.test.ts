import { describe, expect, it } from "vitest";
import {
  EPILOGUE,
  sceneAfter,
  sceneBefore,
  type Act,
  type StoryLine,
} from "../src/game/campaign/script";
import { PARTY } from "../src/game/party/characters";
import { actsOf, bodyOf, lidsOf, poseOf, stageOf } from "../src/ui/storyacting";
import { personOf } from "../src/ui/storystage";

const heroes = PARTY.map((c) => c.id);
const levels = [1, 2, 3, 4, 5, 6, 7, 8];
const lines: StoryLine[] = [
  ...levels.flatMap((n) => [...sceneBefore(n), ...sceneAfter(n)]),
  ...EPILOGUE,
];
const HERO_ACTS: Act[] = ["rest", "open", "ready", "low"];
const HERALD_ACTS: Act[] = ["rest", "open", "threat", "low"];
const cast = [
  ...heroes.flatMap((who) => HERO_ACTS.map((act) => [who, act] as const)),
  ...HERALD_ACTS.map((act) => ["herald", act] as const),
  ...HERALD_ACTS.map((act) => ["orin", act] as const),
];

describe("the people of the story act", () => {
  it("gives every speaker only what they can do", () => {
    for (const { who, act, text } of lines) {
      if (!act) continue;
      if (who === "lumi") expect.fail(`Lumi has no hands: ${text}`);
      const can = who === "herald" || who === "orin" ? HERALD_ACTS : HERO_ACTS;
      expect(can, text).toContain(act);
    }
    // Enough of them that a scene does not stand still.
    expect(lines.filter((line) => line.act).length).toBeGreaterThan(lines.length / 2);
  });

  it.each(cast)("%s can %s inside the picture, on both feet", (who, act) => {
    const { w, h } = stageOf(who);
    const held = poseOf(who, act, "held");
    for (const moment of ["held", "breath", "half"] as const) {
      const { left, top, width, height, px } = poseOf(who, act, moment);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(w);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top + height).toBeGreaterThanOrEqual(h - 3);
      expect(top + height).toBeLessThanOrEqual(h);
      // Nobody loses a part of the body on the way.
      const body = bodyOf(who).px.reduce((n, v) => n + (v ? 1 : 0), 0);
      expect(px.reduce((n, v) => n + (v ? 1 : 0), 0)).toBeGreaterThan(body * 0.93);
    }
    if (act !== "rest") {
      const rest = poseOf(who, "rest", "held");
      expect([held.left, held.top, held.width, held.px.length]).not.toEqual([
        rest.left,
        rest.top,
        rest.width,
        rest.px.length,
      ]);
    }
  });

  it("lets a hero lift the weapon when the Herald threatens, and nobody else", () => {
    const on = { left: "pyro", right: "herald" } as const;
    expect(actsOf({ who: "herald", text: "", act: "threat" }, on)).toEqual({
      left: "ready",
      right: "threat",
    });
    expect(actsOf({ who: "herald", text: "", act: "low" }, on).left).toBe("rest");
    expect(actsOf({ who: "pyro", text: "", act: "ready" }, on)).toEqual({
      left: "ready",
      right: "rest",
    });
    expect(actsOf({ who: "geo", text: "" }, { left: "geo", right: "lumi" }).left).toBe("rest");
  });

  it.each(heroes)("%s has a smaller head there, and stands as tall on the same feet", (id) => {
    const [small, own] = [bodyOf(id), personOf(id)];
    expect([small.width, small.height]).toEqual([own.width, own.height]);
    const count = (px: Uint32Array): number => px.reduce((n, v) => n + (v ? 1 : 0), 0);
    const head = own.width * 45;
    expect(count(small.px.subarray(0, head))).toBeLessThan(count(own.px.subarray(0, head)) * 0.9);
    expect(small.px.subarray(own.width * 120)).toEqual(own.px.subarray(own.width * 120));
  });

  it.each(heroes)("%s blinks inside the face", (id) => {
    for (const act of ["rest", "open", "ready"] as const) {
      const lids = lidsOf(id, act)!;
      const { left, top, width, height, px } = poseOf(id, act, "held");
      expect(lids.height).toBe(8);
      expect(lids.width).toBeLessThan(24);
      for (let y = 0; y < lids.height; y++)
        for (let x = 0; x < lids.width; x++) {
          if (!lids.px[y * lids.width + x]) continue;
          const [u, v] = [lids.left + x - left, lids.top + y - top];
          expect(u >= 0 && v >= 0 && u < width && v < height).toBe(true);
          expect(px[v * width + u]).not.toBe(0);
        }
    }
    expect(lidsOf(id, "low")).toBeNull();
    expect(lidsOf("herald", "rest")).toBeNull();
  });
});
