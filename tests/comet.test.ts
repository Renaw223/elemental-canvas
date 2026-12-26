import { describe, expect, it } from "vitest";
import { ballTone, rimPixels, tailTone, turnStep } from "../src/gfx/comet";
import { PYRAMID_VERTICES, projectShape, starPolygon } from "../src/gfx/shapes";

const R = 10;

describe("The fire behind a shot", () => {
  it("closes round in front of the body and trails off behind it", () => {
    expect(tailTone(R * 1.2, 0, R, 0)).toBe(0);
    expect(tailTone(R, R, R, 0)).toBe(0);
    expect(tailTone(-R * 0.5, 0, R, 0)).toBeGreaterThan(0);
    expect(tailTone(-R * 3.5, 0, R, 0)).toBe(0);
  });

  it("is hot at the body, dark at its end, and never the same from picture to picture", () => {
    const row = (u: number, frame: number): number[] =>
      Array.from({ length: R * 2 + 1 }, (_, k) => tailTone(u, k - R, R, frame));
    const heat = (u: number): number => {
      const lit = [0, 1, 2, 3].flatMap((f) => row(u, f)).filter((t) => t > 0);
      return lit.reduce((s, t) => s + t, 0) / Math.max(1, lit.length);
    };
    expect(heat(0)).toBeGreaterThan(heat(-R * 2));
    expect(row(-R * 1.5, 0)).not.toEqual(row(-R * 1.5, 1));
  });
});

describe("A ball of light", () => {
  it("has a dark rim, is light at the upper left and dark at the lower right", () => {
    expect(ballTone(R + 1, 0, R)).toBe(0);
    expect(ballTone(R * 0.95, 0, R)).toBe(1);
    expect(ballTone(-4, -5, R)).toBe(5);
    expect(ballTone(5, 6, R)).toBe(2);
  });

  it("has the rim of the midpoint circle algorithm, about a pixel from its edge at most", () => {
    for (const r of [5, 6, 8, 9]) {
      for (const [x, y] of rimPixels(r)) {
        expect(Math.abs(Math.hypot(x + 0.5, y + 0.5) - r)).toBeLessThan(1.1);
      }
      expect(rimPixels(r)).toContainEqual([-r, 0]);
      expect(rimPixels(r)).toContainEqual([r - 1, 0]);
    }
  });
});

describe("A turning shape", () => {
  it("takes the nearest kept angle, also when it turns backward", () => {
    const quarter = Math.PI / 2;
    expect(turnStep(0, quarter, 16)).toBe(0);
    expect(turnStep(quarter / 16, quarter, 16)).toBe(1);
    expect(turnStep(quarter * 3 + quarter / 8, quarter, 16)).toBe(2);
    expect(turnStep(-quarter / 16, quarter, 16)).toBe(15);
    expect(turnStep(quarter * 0.99, quarter, 16)).toBe(0);
  });

  it("stays inside its picture at every angle", () => {
    const far = (pts: readonly (readonly [number, number])[]): number =>
      Math.max(...pts.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)]));
    for (let turn = 0; turn < 6.3; turn += 0.05) {
      expect(far(projectShape(PYRAMID_VERTICES, 1, 0.35, turn, 4))).toBeLessThan(2.6);
      expect(far(starPolygon(0, 0, 1, 0.5, 5, turn))).toBeLessThanOrEqual(1);
    }
  });
});
