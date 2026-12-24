import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import {
  CUBE_EDGES,
  CUBE_VERTICES,
  PYRAMID_EDGES,
  PYRAMID_VERTICES,
  circlePixels,
  linePixels,
  lightningPath,
  polygonSpans,
  projectPerspective,
  projectShape,
  regularPolygon,
  rotate2d,
  rotate3d,
  scale2d,
  kochSnowflake,
  starPolygon,
  translate2d,
} from "../src/gfx/shapes";
import { drawSigil, type Sigil } from "../src/gfx/sigils";

describe("2D transforms", () => {
  it("rotates a quarter turn", () => {
    const [x, y] = rotate2d([1, 0], Math.PI / 2);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(1);
  });

  it("keeps the distance from the origin when rotating", () => {
    const [x, y] = rotate2d([3, 4], 1.234);
    expect(Math.hypot(x, y)).toBeCloseTo(5);
  });

  it("scales and translates", () => {
    expect(scale2d([2, 3], 2)).toEqual([4, 6]);
    expect(scale2d([2, 3], 2, 0.5)).toEqual([4, 1.5]);
    expect(translate2d([1, 1], 4, -1)).toEqual([5, 0]);
  });

  it("builds regular polygons and stars with the right number of corners", () => {
    expect(regularPolygon(0, 0, 10, 6)).toHaveLength(6);
    expect(starPolygon(0, 0, 10, 4, 5)).toHaveLength(10);
    for (const [x, y] of regularPolygon(5, 5, 10, 7)) {
      expect(Math.hypot(x - 5, y - 5)).toBeCloseTo(10);
    }
  });
});

describe("Koch snowflake", () => {
  it("has four times the corners with every step and stays inside its circle", () => {
    for (const [depth, corners] of [
      [0, 3],
      [1, 12],
      [2, 48],
    ] as const) {
      const flake = kochSnowflake(0, 0, 10, depth);
      expect(flake).toHaveLength(corners);
      for (const [x, y] of flake) expect(Math.hypot(x, y)).toBeLessThanOrEqual(10.001);
    }
    // The new corners stand outward: the first step makes a star with six tips.
    const tips = kochSnowflake(0, 0, 10, 1).filter(([x, y]) => Math.hypot(x, y) > 9.9);
    expect(tips).toHaveLength(6);
  });
});

describe("Bresenham line", () => {
  it("includes both ends and has one pixel per step along the long axis", () => {
    const px = linePixels(0, 0, 10, 3);
    expect(px[0]).toEqual([0, 0]);
    expect(px[px.length - 1]).toEqual([10, 3]);
    expect(px).toHaveLength(11);
  });

  it("draws a single pixel for a zero-length line and handles every direction", () => {
    expect(linePixels(4, 4, 4, 4)).toEqual([[4, 4]]);
    for (const [x1, y1] of [
      [9, 2],
      [-9, 2],
      [9, -2],
      [-9, -2],
      [2, 9],
      [-2, -9],
    ] as const) {
      const px = linePixels(0, 0, x1, y1);
      expect(px[px.length - 1]).toEqual([x1, y1]);
      for (let i = 1; i < px.length; i++) {
        expect(Math.abs(px[i]![0] - px[i - 1]![0])).toBeLessThanOrEqual(1);
        expect(Math.abs(px[i]![1] - px[i - 1]![1])).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("Midpoint circle", () => {
  it("puts every pixel about one radius from the center", () => {
    for (const r of [3, 8, 20]) {
      for (const [x, y] of circlePixels(50, 40, r)) {
        expect(Math.abs(Math.hypot(x - 50, y - 40) - r)).toBeLessThan(0.8);
      }
    }
  });

  it("is symmetric in all four quadrants and handles a radius of zero", () => {
    const set = new Set(circlePixels(0, 0, 9).map(([x, y]) => `${x},${y}`));
    for (const key of set) {
      const [x, y] = key.split(",").map(Number) as [number, number];
      expect(set.has(`${-x},${y}`)).toBe(true);
      expect(set.has(`${x},${-y}`)).toBe(true);
      expect(set.has(`${y},${x}`)).toBe(true);
    }
    expect(circlePixels(3, 3, 0)).toEqual([[3, 3]]);
  });
});

describe("Scanline polygon fill", () => {
  it("fills a square completely", () => {
    const spans = polygonSpans([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]);
    // Rows 0 to 9 are inside (the bottom edge is excluded by the even-odd rule).
    expect(spans.length).toBe(10);
    for (const [, x0, x1] of spans) {
      expect(x0).toBe(0);
      expect(x1).toBe(10);
    }
  });

  it("makes a triangle narrower towards its tip", () => {
    const spans = polygonSpans([
      [10, 0],
      [20, 20],
      [0, 20],
    ]);
    const widths = spans.map(([, a, b]) => b - a);
    for (let i = 1; i < widths.length; i++)
      expect(widths[i]!).toBeGreaterThanOrEqual(widths[i - 1]!);
  });

  it("leaves the hole of a concave shape empty", () => {
    // A "U" shape: the notch in the middle must not be filled on the top rows.
    const u = polygonSpans([
      [0, 0],
      [3, 0],
      [3, 6],
      [7, 6],
      [7, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]);
    const topRow = u.filter(([y]) => y === 1);
    expect(topRow).toHaveLength(2);
  });

  it("returns nothing for fewer than three points", () => {
    expect(
      polygonSpans([
        [0, 0],
        [5, 5],
      ]),
    ).toEqual([]);
  });
});

describe("3D rotation and perspective", () => {
  it("rotates without changing the distance from the center", () => {
    for (const v of CUBE_VERTICES) {
      const r = rotate3d(v, 0.7, 1.9);
      expect(Math.hypot(...r)).toBeCloseTo(Math.hypot(...v));
    }
  });

  it("draws nearer points larger", () => {
    const near = projectPerspective([1, 1, -1], 4);
    const far = projectPerspective([1, 1, 1], 4);
    expect(near[0]).toBeGreaterThan(far[0]);
  });

  it("projects every vertex of the cube and the pyramid, and the edges point at real vertices", () => {
    expect(projectShape(CUBE_VERTICES, 5, 0.4, 0.8)).toHaveLength(8);
    expect(projectShape(PYRAMID_VERTICES, 5, 0.4, 0.8)).toHaveLength(5);
    for (const [a, b] of CUBE_EDGES) {
      expect(a).toBeLessThan(8);
      expect(b).toBeLessThan(8);
    }
    for (const [a, b] of PYRAMID_EDGES) {
      expect(a).toBeLessThan(5);
      expect(b).toBeLessThan(5);
    }
    expect(CUBE_EDGES).toHaveLength(12);
    expect(PYRAMID_EDGES).toHaveLength(8);
  });
});

describe("Fractal lightning", () => {
  it("keeps its end points and doubles the segments at every level", () => {
    const rng = new Rng(3);
    const path = lightningPath([0, 0], [0, 80], () => rng.next(), 0.3, 4);
    expect(path[0]).toEqual([0, 0]);
    expect(path[path.length - 1]).toEqual([0, 80]);
    expect(path).toHaveLength(2 ** 4 + 1);
  });

  it("is the same for the same seed and wanders sideways", () => {
    const make = (seed: number) => {
      const rng = new Rng(seed);
      return lightningPath([0, 0], [0, 80], () => rng.next());
    };
    expect(make(5)).toEqual(make(5));
    expect(make(5)).not.toEqual(make(6));
    expect(make(5).some(([x]) => Math.abs(x) > 0.5)).toBe(true);
  });
});

describe("Sigils at the sprites' pixel size", () => {
  /** A context that only notes the box filled, in the units it is drawing in when filled. */
  function box(
    k: number,
    kind: Sigil["kind"] = "hexes",
  ): { left: number; right: number; top: number; bottom: number } {
    const b = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    let scale = 1;
    const ctx = {
      fillStyle: "",
      globalAlpha: 1,
      save() {},
      restore() {
        scale = 1;
      },
      scale(sx: number) {
        scale *= sx;
      },
      fillRect(x: number, y: number, w: number, h: number) {
        b.left = Math.min(b.left, x * scale);
        b.right = Math.max(b.right, (x + w) * scale);
        b.top = Math.min(b.top, y * scale);
        b.bottom = Math.max(b.bottom, (y + h) * scale);
      },
    } as unknown as CanvasRenderingContext2D;
    const hexagon: Sigil = {
      kind,
      x: 60,
      y: 40,
      age: 10,
      life: 34,
      scale: 1,
      big: false,
      seed: 1,
    };
    drawSigil(ctx, hexagon, { main: "#f00", hi: "#ff0", white: "#fff" }, k);
    return b;
  }

  it("a bolt comes all the way down from the sky to its target", () => {
    const bolt = box(4, "bolt");
    expect(bolt.top).toBeLessThanOrEqual(0);
    expect(bolt.bottom).toBeGreaterThanOrEqual(40);
    expect(bolt.right - bolt.left).toBeGreaterThan(10);
  });

  it("draws the same shape in the same place, only finer", () => {
    const coarse = box(1);
    const fine = box(4);
    for (const side of ["left", "right", "top", "bottom"] as const) {
      expect(Math.abs(fine[side] - coarse[side])).toBeLessThanOrEqual(1.5);
    }
  });
});
