import { describe, expect, it } from "vitest";
import type { Pic } from "../src/gfx/brush";
import { airAndLight, Depths, FAR, quiet, TONES, type Tones } from "../src/gfx/land";
import { buildScenery } from "../src/gfx/scenery";

const STAGES = ["day", "dusk", "night", "frost"] as const;
const light = (v: number): number => ((v & 255) + ((v >>> 8) & 255) + ((v >>> 16) & 255)) / 3;

/** One flat wall of a color, 40 pixels wide, with sky on both sides, lit from the right. */
function wall(far: number, t: Tones): Pic {
  const p: Pic = { px: new Uint32Array(120 * 40).fill(0xff806040), w: 120, h: 40 };
  const depths = new Depths(p);
  for (let y = 0; y < 40; y++) for (let x = 40; x < 80; x++) p.px[y * 120 + x] = 0xff201810;
  depths.mark(far);
  const pass = airAndLight(p, depths, t, { x: 119, y: 20, r: 4 }, 40, 0.01);
  while (!pass.next().done);
  return p;
}

describe("The land behind the fight", () => {
  it("remembers how far away each layer lies", () => {
    const p: Pic = { px: new Uint32Array(4).fill(1), w: 4, h: 1 };
    const depths = new Depths(p);
    p.px[1] = 2;
    depths.mark(FAR.peaks);
    p.px[2] = 3;
    depths.mark(FAR.wall);
    expect([...depths.far]).toEqual([FAR.sky, Math.fround(FAR.peaks), FAR.wall, FAR.sky]);
  });

  it("lights the edge that looks at the lamp and leaves the other one dark", () => {
    const { px } = wall(FAR.wall, TONES.night);
    const row = 20 * 120;
    expect(light(px[row + 79]!)).toBeGreaterThan(light(px[row + 60]!) + 40);
    expect(light(px[row + 40]!)).toBeLessThan(light(px[row + 79]!) - 40);
  });

  it("lays more air over what is far than over what is near", () => {
    const mean = (far: number): number => {
      const { px } = wall(far, TONES.day);
      let sum = 0;
      for (let x = 50; x < 70; x++) sum += light(px[20 * 120 + x]!);
      return sum / 20;
    };
    expect(mean(FAR.peaks)).toBeGreaterThan(mean(FAR.meadow) + 20);
    expect(mean(FAR.meadow)).toBeGreaterThan(mean(FAR.wall));
  });

  it("goes from pale far away to dark close by, in every region", () => {
    for (const stage of STAGES) {
      const { background: bg } = buildScenery(stage, 192, 108, 100);
      const mean = (x0: number, y0: number, x1: number, y1: number): number => {
        let sum = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += light(bg[y * 192 + x]!);
        return sum / ((x1 - x0) * (y1 - y0));
      };
      const bridge = mean(126, 56, 150, 64);
      expect(mean(186, 0, 192, 12), stage).toBeLessThan(bridge * 0.7);
      expect(mean(178, 50, 192, 64), stage).toBeLessThan(bridge);
    }
  });
});

describe("the land behind the fighters", () => {
  it("is quiet where they stand and shoot, and drawn in full over their heads and at the sides", () => {
    for (let xc = 24; xc <= 172; xc += 4)
      for (let up = 1; up <= 28; up += 3) expect(quiet(xc, up)).toBe(1);
    for (let xc = 0; xc < 192; xc += 4) expect(quiet(xc, 48)).toBe(0);
    expect(quiet(3, 10)).toBe(0);
    expect(quiet(191, 10)).toBeLessThan(0.05);
  });
});
