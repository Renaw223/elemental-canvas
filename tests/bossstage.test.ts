import { describe, expect, it } from "vitest";
import {
  blurAlpha,
  coronaAlpha,
  CORONA_RADIUS,
  gradePixel,
  mistAt,
  rimAt,
} from "../src/gfx/bossstage";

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

describe("boss stage: the eclipse", () => {
  it("is dark inside, brightest at the rim, and gone before the edge of the canvas", () => {
    expect(coronaAlpha(0, 0)).toBeLessThan(0.001);
    const rim = coronaAlpha(CORONA_RADIUS, 0);
    expect(rim).toBeGreaterThan(0.6);
    expect(coronaAlpha(CORONA_RADIUS + 0.2, 0)).toBeLessThan(rim);
    expect(coronaAlpha(1, 0)).toBe(0);
    expect(coronaAlpha(0.9, 0.9)).toBe(0);
  });

  it("fades outward without a step, in every direction", () => {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      let last = 1;
      for (let r = CORONA_RADIUS + 0.005; r < 1; r += 0.02) {
        const v = coronaAlpha(Math.cos(a) * r, Math.sin(a) * r);
        expect(v).toBeLessThanOrEqual(last);
        last = v;
      }
    }
  });

  it("has soft, uneven streamers: no straight ray and no jump around the circle", () => {
    const ring = Array.from({ length: 360 }, (_, i) => {
      const a = (i / 180) * Math.PI;
      return coronaAlpha(Math.cos(a) * 0.62, Math.sin(a) * 0.62);
    });
    expect(Math.max(...ring) / Math.min(...ring)).toBeGreaterThan(1.5);
    ring.forEach((v, i) => expect(Math.abs(v - ring[(i + 1) % 360]!)).toBeLessThan(0.02));
  });
});

describe("boss stage: mist", () => {
  it("stays between 0 and 1 and repeats across without a seam", () => {
    for (let i = 0; i < 200; i++) {
      const x = (i * 0.137) % 8;
      const y = (i * 0.071) % 3;
      const v = mistAt(x, y, 8);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(mistAt(x + 8, y, 8)).toBeCloseTo(v, 9);
    }
  });

  it("is smooth: near points are nearly the same", () => {
    for (let x = 0; x < 8; x += 0.1)
      expect(Math.abs(mistAt(x, 1.3, 8) - mistAt(x + 0.01, 1.3, 8))).toBeLessThan(0.05);
  });
});

describe("boss stage: light along the edge", () => {
  const solid = (x: number, y: number): boolean => x >= 2 && x <= 8 && y >= 2 && y <= 8;

  it("lights the top most, the sides less, and leaves the inside and the underside black", () => {
    expect(rimAt(solid, 5, 2)).toBe(1);
    expect(rimAt(solid, 2, 5)).toBeGreaterThan(0);
    expect(rimAt(solid, 2, 5)).toBeLessThan(1);
    expect(rimAt(solid, 5, 5)).toBe(0);
    expect(rimAt(solid, 5, 8)).toBe(0);
    expect(rimAt(solid, 0, 0)).toBe(0);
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
