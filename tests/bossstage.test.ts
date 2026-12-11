import { describe, expect, it } from "vitest";
import { blurAlpha, floorShade, gradePixel, rayAlpha, RAYS } from "../src/gfx/bossstage";

describe("boss stage: night grade of the backdrop", () => {
  it("keeps black black and turns white into a darker gray", () => {
    expect(gradePixel(0, 0, 0)).toEqual([0, 0, 0]);
    const [r, g, b] = gradePixel(255, 255, 255);
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBeLessThan(128);
  });

  it("never makes a pixel brighter, and stays in range", () => {
    for (const [r, g, b] of [
      [200, 40, 40],
      [30, 180, 90],
      [90, 120, 250],
      [255, 255, 0],
    ] as const) {
      const out = gradePixel(r, g, b);
      expect(Math.max(...out)).toBeLessThanOrEqual(Math.max(r, g, b));
      for (const v of out) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(255);
        expect(Number.isInteger(v)).toBe(true);
      }
    }
  });

  it("keeps the hue: the strongest channel stays the strongest", () => {
    const [r, g, b] = gradePixel(220, 90, 60);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThanOrEqual(b);
  });
});

describe("boss stage: light rays", () => {
  /** The angle of a point `t` of the way across the first slice. */
  const inSlice = (t: number, radius: number): [number, number] => {
    const a = (t / RAYS) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  };

  it("lights the middle of a ray and leaves the gap dark", () => {
    const ray = rayAlpha(...inSlice(1 / 6, 0.2));
    const gap = rayAlpha(...inSlice(2 / 3, 0.2));
    expect(ray).toBeGreaterThan(0.6);
    expect(gap).toBe(0);
  });

  it("fades out before the rim of the disc", () => {
    expect(rayAlpha(...inSlice(1 / 6, 0.1))).toBeGreaterThan(rayAlpha(...inSlice(1 / 6, 0.5)));
    expect(rayAlpha(...inSlice(1 / 6, 0.78))).toBeCloseTo(0, 6);
    expect(rayAlpha(0.9, 0.9)).toBe(0);
  });

  it("looks the same turned a quarter turn (only a quarter of the disc is computed)", () => {
    expect(RAYS % 4).toBe(0);
    for (const [x, y] of [
      [0.1, 0.05],
      [0.3, -0.2],
      [-0.45, 0.12],
      [0.02, 0.6],
    ] as const) {
      expect(rayAlpha(-y, x)).toBeCloseTo(rayAlpha(x, y), 6);
    }
  });
});

describe("boss stage: checkered floor", () => {
  const w = 160;
  const h = 60;

  it("is clear at the far edge and solid near the camera", () => {
    expect(floorShade(10, 0, w, h).alpha).toBe(0);
    expect(floorShade(10, h - 1, w, h).alpha).toBe(1);
  });

  it("blends from the far color to the near color going forward", () => {
    let last = -1;
    for (let y = 0; y < h; y += 5) {
      const { near } = floorShade(0, y, w, h);
      expect(near).toBeGreaterThanOrEqual(last);
      last = near;
    }
    expect(floorShade(0, 0, w, h).near).toBe(0);
    expect(floorShade(0, h - 1, w, h).near).toBe(1);
  });

  it("alternates light and dark tiles", () => {
    const a = floorShade(0, 0, w, h).shade;
    const right = floorShade(8, 0, w, h).shade;
    const below = floorShade(0, 6, w, h).shade;
    const diagonal = floorShade(8, 6, w, h).shade;
    expect(right).not.toBe(a);
    expect(below).not.toBe(a);
    expect(diagonal).toBe(a);
  });

  it("puts the boss in a pool of light, dimmer toward the sides", () => {
    const under = floorShade(w / 2, Math.round(h * 0.78), w, h).light;
    const side = floorShade(4, Math.round(h * 0.78), w, h).light;
    const back = floorShade(w / 2, 2, w, h).light;
    expect(under).toBeGreaterThan(1);
    expect(side).toBeCloseTo(0.6, 5);
    expect(back).toBeLessThan(under);
  });
});

describe("boss stage: glow blur", () => {
  it("spreads a point into a soft, even spot and keeps its total", () => {
    const w = 31;
    const h = 31;
    const alpha = new Float32Array(w * h);
    alpha[15 * w + 15] = 1;
    const soft = blurAlpha(alpha, w, h, 2);
    const total = soft.reduce((sum, v) => sum + v, 0);
    expect(total).toBeCloseTo(1, 5);
    expect(soft[15 * w + 15]!).toBeLessThan(1);
    // The same in every direction.
    expect(soft[15 * w + 18]!).toBeCloseTo(soft[18 * w + 15]!, 6);
    expect(soft[15 * w + 12]!).toBeCloseTo(soft[15 * w + 18]!, 6);
    // Three passes of radius 2 reach 6 pixels and no further.
    expect(soft[15 * w + 21]!).toBeGreaterThan(0);
    expect(soft[15 * w + 22]!).toBe(0);
  });

  it("does not change the map it is given", () => {
    const alpha = new Float32Array([0, 1, 0, 0]);
    blurAlpha(alpha, 4, 1, 1);
    expect(Array.from(alpha)).toEqual([0, 1, 0, 0]);
  });
});
