import { describe, expect, it } from "vitest";
import {
  SWING_STEPS,
  aimAt,
  layFire,
  paintSwing,
  pathTo,
  spanAt,
  type Swing,
} from "../src/gfx/flameswing";

const W = 640;
const H = 400;
const RAMP = Uint32Array.from([1, 2, 3, 4, 5]);
const [CX, CY] = [120, 300];
const swing: Swing = {
  fire: layFire(pathTo(CX, CY, 74, 560, 320), 80, 7, W, H).done(),
  age: 0,
};

/** Paints the swing at an age and returns its pixels as x, y and tone (0 dark to 4 white). */
function painted(age: number): { x: number; y: number; tone: number }[] {
  const out = new Uint32Array(W * H);
  paintSwing(swing, age, RAMP, out, W);
  const at: { x: number; y: number; tone: number }[] = [];
  out.forEach((v, i) => {
    if (v !== 0) at.push({ x: i % W, y: Math.floor(i / W), tone: v - 1 });
  });
  return at;
}

describe("Flame Arc", () => {
  it("takes the fire from the tip of the blade out to the foe, without a gap", () => {
    const { x, y, n } = swing.fire.path;
    // It leaves along the blade as she holds it out.
    expect(Math.hypot(x[0]! - CX, y[0]! - CY)).toBeCloseTo(74, -1);
    const leaves = Math.atan2(y[0]! - CY, x[0]! - CX);
    expect(leaves).toBeCloseTo(aimAt(Math.atan2(320 - CY, 560 - CX)), 1);
    expect(Math.hypot(x[n - 1]! - 560, y[n - 1]! - 320)).toBeLessThan(2);
    for (let i = 1; i < n; i++) {
      expect(Math.hypot(x[i]! - x[i - 1]!, y[i]! - y[i - 1]!)).toBeLessThan(2);
    }
    // Every pixel is laid out once.
    expect(new Set(swing.fire.at).size).toBe(swing.fire.at.length);
    // And the box that is copied to the screen holds all of them.
    const { left, top, right, bottom } = swing.fire.box;
    const cols = Array.from(swing.fire.at, (k) => k % W);
    expect([Math.min(...cols), Math.max(...cols) + 1]).toEqual([left, right]);
    expect(Math.floor(swing.fire.at.reduce((m, k) => Math.min(m, k)) / W)).toBe(top);
    expect(Math.floor(swing.fire.at.reduce((m, k) => Math.max(m, k)) / W) + 1).toBe(bottom);
  });

  it("is broad at the blade while it streams off it, and a point once it has left", () => {
    const deep = (age: number, from: number, to: number): number => {
      const rows = new Map<number, number>();
      for (const { x } of painted(age)) rows.set(x, (rows.get(x) ?? 0) + 1);
      return Math.max(0, ...[...rows].filter(([x]) => x >= from && x < to).map(([, n]) => n));
    };
    expect(deep(3, CX + 60, CX + 130)).toBeGreaterThan(20);
    const left = Math.min(...painted(10).map((p) => p.x));
    expect(deep(10, left, left + 12)).toBeLessThan(20);
  });

  it("reaches the foe in three steps, hottest at the cut, and burns away from her end", () => {
    expect(spanAt(0)[1]).toBeLessThan(0.7);
    expect(spanAt(3)[1]).toBe(1);
    expect(Math.max(...painted(3).map((p) => p.x))).toBeGreaterThan(545);
    const heat = (of: { tone: number }[]): number => of.reduce((s, p) => s + p.tone, 0) / of.length;
    const full = painted(3);
    expect(heat(full.filter((p) => p.x > 400))).toBeGreaterThan(
      heat(full.filter((p) => p.x < 260)) + 0.8,
    );
    const later = painted(12);
    expect(Math.min(...later.map((p) => p.x))).toBeGreaterThan(200);
    expect(later.length).toBeLessThan(full.length * 0.7);
    expect(painted(SWING_STEPS - 1).length).toBeLessThan(full.length * 0.06);
  });
});
