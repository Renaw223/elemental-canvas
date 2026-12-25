import { describe, expect, it } from "vitest";
import { buildScenery, type Stage } from "../src/gfx/scenery";
import { putOutLight } from "../src/ui/onelight";
import { footShine } from "../src/ui/pixelstage";

const W = 192;
const H = 108;
const GROUND = 100;

describe("the one light of the boss card", () => {
  it("takes the sun or the moon out of every backdrop and leaves the rest alone", () => {
    for (const stage of ["day", "dusk", "night", "frost"] as const satisfies Stage[]) {
      const { picture, scale } = buildScenery(stage, W, H, GROUND);
      const w = W * scale;
      const before = new Uint8ClampedArray(new Uint32Array(picture).buffer);
      const after = before.slice();
      putOutLight(after, w, GROUND * scale);
      const sum = (d: Uint8ClampedArray, x: number, y: number): number => {
        const i = (Math.round(y * scale) * w + Math.round(x * scale)) * 4;
        return d[i]! + d[i + 1]! + d[i + 2]!;
      };
      // The lit side of the disc, against the open sky of the same row beside its halo.
      for (const [x, y] of [
        [98, 40],
        [104, 45],
      ] as const) {
        const sky = sum(after, 80, y);
        expect(sum(before, x, y) - sky, `${stage} had a light at ${x},${y}`).toBeGreaterThan(60);
        expect(Math.abs(sum(after, x, y) - sky), `${stage} at ${x},${y}`).toBeLessThan(45);
      }
      // The floor, the top of the picture and both sides stay as they were.
      let changed = 0;
      for (let y = 0; y < H * scale; y++)
        for (let x = 0; x < w; x++)
          if (y >= GROUND * scale || y < 12 * scale || x < 70 * scale || x > 146 * scale)
            for (let k = 0; k < 3; k++)
              if (before[(y * w + x) * 4 + k] !== after[(y * w + x) * 4 + k]) changed++;
      expect(changed, stage).toBe(0);
    }
  });

  it("lays the light behind the feet low and in the middle", () => {
    expect(footShine(0, 0)).toBe(1);
    expect(footShine(0, 1)).toBe(0);
    expect(footShine(-1, 0)).toBe(0);
    for (let v = 0; v < 1; v += 0.1)
      expect(footShine(0.3, v)).toBeGreaterThan(footShine(0.3, v + 0.1));
    expect(footShine(0.4, 0.2)).toBeCloseTo(footShine(-0.4, 0.2));
  });
});
