import { describe, expect, it } from "vitest";
import {
  bladeHeight,
  earthShade,
  litEdge,
  sceneShade,
  skyMask,
  sunLight,
} from "../src/ui/resultsstage";

describe("the world behind the results screen", () => {
  it("lights the sun in a few flat steps that never get brighter outward", () => {
    const seen = new Set<number>();
    for (let y = -200; y <= 200; y += 3)
      for (let x = -200; x <= 200; x += 3) seen.add(Math.round(sunLight(x, y) * 100));
    expect(seen.size).toBeLessThanOrEqual(11);
    expect(sunLight(0, 0)).toBe(0.92);
    // Along one ray the light only falls, and far away there is none.
    let last = 1;
    for (let r = 0; r < 260; r += 2) {
      const light = sunLight(r * Math.cos(0.02), r * Math.sin(0.02));
      expect(light).toBeLessThanOrEqual(last);
      last = light;
    }
    expect(sunLight(400, 0)).toBe(0);
  });

  it("leaves a lost world darker than a won one everywhere, and the earth dark under the words", () => {
    for (let u = -1; u <= 1; u += 0.25)
      for (let v = 0; v <= 1; v += 0.25)
        expect(sceneShade(u, v, false)).toBeGreaterThan(sceneShade(u, v, true));
    for (const won of [true, false])
      for (let depth = 22; depth < 180; depth++)
        expect(earthShade(depth, won)).toBeGreaterThanOrEqual(0.8);
  });

  it("finds the sky under leaves and over a hill, through a pattern of two tones, day and night", () => {
    const w = 16;
    const rows = 12;
    const paint = (sky: number[], dots: number[], hill: number[]) => {
      const d = new Uint8ClampedArray(w * rows * 4);
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < w; x++) {
          const dotted = y >= 4 && (x + y) % 2 === 0;
          const leaf = y < 2 && x > 3;
          d.set(
            [...(leaf ? [8, 20, 24] : y >= 9 ? hill : dotted ? dots : sky), 255],
            (y * w + x) * 4,
          );
        }
      return skyMask(d, w, rows);
    };
    const dusk = paint([150, 90, 120], [160, 99, 112], [40, 70, 50]);
    // At night the hills are only a little darker than the sky.
    const night = paint([39, 57, 114], [36, 54, 111], [21, 45, 54]);
    for (const sky of [dusk, night])
      for (let x = 0; x < w; x++) {
        expect(sky[x]).toBe(x > 3 ? 0 : 1);
        expect(sky[2 * w + x]).toBe(1);
        expect(sky[8 * w + x]).toBe(1);
        expect(sky[10 * w + x]).toBe(0);
      }
  });

  it("keeps the grass in front of the feet low and with gaps", () => {
    const tall = Array.from({ length: 768 }, (_, x) => bladeHeight(x));
    expect(Math.max(...tall)).toBeLessThanOrEqual(6);
    expect(tall.filter((t) => t === 0).length).toBeGreaterThan(200);
    expect(tall.filter((t) => t > 2).length).toBeGreaterThan(60);
  });

  it("lights a figure's outer edge toward the sun, and no gap inside it", () => {
    // A ring of 5 by 5 with a hole of 3 by 3.
    const solid = Uint8Array.from({ length: 25 }, (_, k) => {
      const x = k % 5;
      const y = Math.floor(k / 5);
      return x === 0 || y === 0 || x === 4 || y === 4 ? 1 : 0;
    });
    const rows = (side: number): string[] => {
      const lit = litEdge(solid, 5, 5, side);
      return [0, 1, 2, 3, 4].map((y) => [...lit.slice(y * 5, y * 5 + 5)].join(""));
    };
    expect(rows(1)).toEqual(["11111", "00001", "00001", "00001", "00001"]);
    expect(rows(-1)).toEqual(["11111", "10000", "10000", "10000", "10000"]);
    expect(rows(0)).toEqual(["11111", "10001", "10001", "10001", "10001"]);
  });
});
