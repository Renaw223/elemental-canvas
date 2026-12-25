import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { backlight } from "../src/gfx/backlight";
import { buildScenery } from "../src/gfx/scenery";

const W = 9;
const H = 9;

/** A gray square in the middle of an empty picture, lit from the right in orange. */
function lit(): (x: number, y: number) => [number, number, number, number] {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 1; y < 8; y++) {
    for (let x = 1; x < 8; x++) data.set([90, 90, 90, 255], (y * W + x) * 4);
  }
  backlight(data, W, H, 0xffa45c, 0.6);
  return (x, y) => [...data.slice((y * W + x) * 4, (y * W + x) * 4 + 4)] as never;
}

describe("The light of the eclipse", () => {
  it("falls on the edge that faces it and leaves the far side in shadow", () => {
    const at = lit();
    expect(at(6, 4)[0]).toBeGreaterThan(180);
    expect(at(6, 4)[0]).toBeGreaterThan(at(6, 4)[2]);
    expect(at(2, 4)[0]).toBeLessThan(90);
  });

  it("keeps the shape of the picture: nothing outside it is painted", () => {
    const at = lit();
    expect(at(0, 4)).toEqual([0, 0, 0, 0]);
    expect(at(1, 4)[3]).toBe(255);
  });

  it("an arena is darker far from the eclipse than near it, under every sky", () => {
    const { width, height } = CONFIG.grid;
    const groundY = height - CONFIG.battle.groundHeight;
    for (const stage of ["day", "dusk", "night", "frost"] as const) {
      const bg = buildScenery(stage, width, height, groundY, undefined, true).background;
      const light = (x0: number, y0: number): number => {
        let sum = 0;
        for (let y = y0; y < y0 + 12; y++) {
          for (let x = x0; x < x0 + 12; x++) {
            const v = bg[y * width + x]!;
            sum += (v & 255) + ((v >>> 8) & 255) + ((v >>> 16) & 255);
          }
        }
        return sum;
      };
      expect(light(2, 60), stage).toBeLessThan(light(104, 60) * 0.7);
    }
  });
});
