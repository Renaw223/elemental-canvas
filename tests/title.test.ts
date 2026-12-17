import { describe, expect, it } from "vitest";
import {
  MASK_H,
  MASK_W,
  VIEW_H,
  VIEW_W,
  brushStroke,
  drain,
  dryPoint,
  gaze,
  heldColor,
} from "../src/gfx/titleart";
import { coverView, stepMenu } from "../src/ui/titlescreen";

const share = (progress: number): number => {
  let sum = 0;
  for (let y = 0; y < MASK_H; y += 4)
    for (let x = 0; x < MASK_W; x += 4) sum += heldColor(x, y, progress);
  return sum / ((MASK_W / 4) * (MASK_H / 4));
};

describe("Title picture: the color the valley holds", () => {
  it("starts around the shrine and spreads with every level", () => {
    expect(heldColor(320, 56, 0)).toBe(1);
    expect(heldColor(60, 60, 0)).toBe(0);
    const steps = [0, 1, 2, 3, 4, 5, 6, 7].map((won) => share(won / 8));
    steps.forEach((s, i) => i && expect(s).toBeGreaterThan(steps[i - 1]!));
    expect(steps[0]!).toBeLessThan(0.25);
  });

  it("is whole again once the journey is won", () => {
    expect(share(1)).toBeCloseTo(1, 9);
  });

  it("dries in dots and pools, always somewhere between nothing and full color", () => {
    const seen = new Set<number>();
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 40; x++) {
        const v = dryPoint(x, y);
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(1);
        seen.add(Math.round(v * 10));
      }
    expect(seen.size).toBeGreaterThan(5);
  });

  it("drains a color to a dark, cold gray", () => {
    const [r, g, b] = drain(230, 120, 60);
    expect(r - b).toBeLessThan(20);
    expect(Math.max(r, g, b)).toBeLessThan(120);
    const [gr, , gb] = drain(128, 128, 128);
    expect(gb).toBeGreaterThan(gr);
  });
});

describe("Title picture: details", () => {
  it("a brush stroke is full where it starts and thin where it lifts off", () => {
    const column = (u: number): number => {
      let sum = 0;
      for (let v = 0.05; v < 1; v += 0.07) sum += brushStroke(u, v);
      return sum;
    };
    expect(column(0)).toBe(0);
    expect(column(1)).toBe(0);
    expect(column(0.2)).toBeGreaterThan(column(0.9));
  });

  it("the eyes in the mist are shut most of the time, and open slowly", () => {
    let open = 0;
    for (let t = 0; t < 13; t += 0.1) {
      const v = gaze(t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0.5) open++;
    }
    expect(open / 130).toBeLessThan(0.5);
    expect(open).toBeGreaterThan(0);
  });
});

describe("Title menu", () => {
  it("walks around both ends", () => {
    expect(stepMenu(0, -1, 6)).toBe(5);
    expect(stepMenu(5, 1, 6)).toBe(0);
    expect(stepMenu(2, 1, 6)).toBe(3);
  });

  it("fills any window with the picture and leaves no gap", () => {
    for (const [w, h] of [
      [1280, 720],
      [812, 375],
      [390, 844],
      [1024, 768],
    ] as const) {
      const v = coverView(w, h);
      expect(v.x).toBeLessThanOrEqual(0);
      expect(v.y).toBeLessThanOrEqual(0);
      expect(v.x + VIEW_W * v.scale).toBeGreaterThanOrEqual(w - 0.001);
      expect(v.y + VIEW_H * v.scale).toBeGreaterThanOrEqual(h - 0.001);
      // The shrine (column 641 of the picture) is always in view.
      expect(v.x + 641 * v.scale).toBeLessThan(w);
    }
  });
});
