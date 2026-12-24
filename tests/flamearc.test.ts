import { describe, expect, it } from "vitest";
import { ARC_STEPS, arcWidth, layArc, paintArc, pointAt, sweepOf } from "../src/gfx/flamearc";

const W = 320;
const H = 200;
const RAMP = Uint32Array.from([1, 2, 3, 4, 5, 6]);

/** Paints an arc at an age and returns its pixels as x, y pairs. */
function painted(age: number): [number, number][] {
  const arc = layArc(sweepOf(20, 150, 300, 150, 60), 60, 7, W, H);
  arc.age = age;
  const out = new Uint32Array(W * H);
  paintArc(arc, RAMP, out);
  const at: [number, number][] = [];
  out.forEach((v, i) => {
    if (v !== 0) at.push([i % W, Math.floor(i / W)]);
  });
  return at;
}

describe("Flame Arc", () => {
  it("runs from the sword to the foe and bows up by the lift, whichever way it goes", () => {
    for (const [x0, y0, x1, y1] of [
      [0, 100, 200, 100],
      [200, 100, 0, 100],
      [0, 100, 160, 60],
    ] as const) {
      const sweep = sweepOf(x0, y0, x1, y1, 30);
      const first = pointAt(sweep, 0);
      const last = pointAt(sweep, 1);
      expect(Math.hypot(first[0] - x0, first[1] - y0)).toBeLessThan(0.01);
      expect(Math.hypot(last[0] - x1, last[1] - y1)).toBeLessThan(0.01);
      // Its middle lies the lift above the middle of the straight line.
      const middle = pointAt(sweep, 0.5);
      const straight = [(x0 + x1) / 2, (y0 + y1) / 2] as const;
      expect(middle[1]).toBeLessThan(straight[1]);
      expect(Math.hypot(middle[0] - straight[0], middle[1] - straight[1])).toBeCloseTo(30, 1);
    }
  });

  it("comes to a point at both ends and is fullest past the middle", () => {
    expect(arcWidth(0)).toBe(0);
    expect(arcWidth(1)).toBe(0);
    expect(arcWidth(0.6)).toBeGreaterThan(arcWidth(0.3));
    expect(arcWidth(0.6)).toBeGreaterThan(arcWidth(0.9));
  });

  it("sweeps to the foe in three steps, is a broad slash, and burns out at the end", () => {
    const right = (at: [number, number][]): number => Math.max(...at.map((p) => p[0]));
    expect(right(painted(0))).toBeLessThan(150);
    expect(right(painted(2))).toBeGreaterThan(280);
    // Broad: at least 24 pixels of flame in some column of the full arc.
    const columns = new Map<number, number>();
    for (const [x] of painted(3)) columns.set(x, (columns.get(x) ?? 0) + 1);
    expect(Math.max(...columns.values())).toBeGreaterThan(24);
    // It burns away from the sword's end, and little is left in its last step.
    const full = painted(3).length;
    const late = painted(18);
    expect(late.length).toBeLessThan(full * 0.8);
    expect(painted(ARC_STEPS - 1).length).toBeLessThan(full * 0.15);
  });
});
