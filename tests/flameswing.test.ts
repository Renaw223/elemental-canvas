import { describe, expect, it } from "vitest";
import {
  SWING_FROM,
  SWING_STEPS,
  SWING_TO,
  bladeAt,
  layFire,
  paintSwing,
  pathTo,
  spanAt,
  type Swing,
} from "../src/gfx/flameswing";
import { ARM, shoulderOf, swingHand } from "../src/gfx/heroes";

const W = 640;
const H = 400;
const RAMP = Uint32Array.from([1, 2, 3, 4, 5]);
const [CX, CY] = [120, 300];
const swing: Swing = {
  fire: layFire(pathTo(CX, CY, 74, 560, 320), 80, 7, W, H),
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
  it("swings the blade from over her head to low in front, then lifts it", () => {
    for (let age = 1; age <= 7; age++) {
      expect(bladeAt(age)).toBeGreaterThanOrEqual(bladeAt(age - 1));
    }
    expect(bladeAt(0)).toBeGreaterThan(SWING_FROM);
    expect(bladeAt(7)).toBeCloseTo(SWING_TO, 5);
    expect(bladeAt(SWING_STEPS)).toBeLessThan(SWING_TO - 0.5);
  });

  it("moves her whole body: upright at first, then low and far forward, her hand on her arm", () => {
    const [x0, y0] = shoulderOf("pyro", -2);
    const [x1, y1] = shoulderOf("pyro", SWING_TO);
    expect(x1).toBeGreaterThan(x0 + 4);
    expect(y1).toBeGreaterThan(y0 + 4);
    const [hx, hy] = swingHand("pyro", 0);
    const [sx, sy] = shoulderOf("pyro", 0);
    expect(Math.hypot(hx - sx, hy - sy)).toBeCloseTo(ARM, 5);
  });

  it("takes the fire from the tip of the blade out to the foe, without a gap", () => {
    const { x, y, n } = swing.fire.path;
    // It leaves along the blade as she holds it two or three steps in.
    expect(Math.hypot(x[0]! - CX, y[0]! - CY)).toBeCloseTo(74, -1);
    const leaves = Math.atan2(y[0]! - CY, x[0]! - CX);
    expect(leaves).toBeGreaterThan(bladeAt(2) - 0.1);
    expect(leaves).toBeLessThan(bladeAt(3));
    expect(Math.hypot(x[n - 1]! - 560, y[n - 1]! - 320)).toBeLessThan(2);
    for (let i = 1; i < n; i++) {
      expect(Math.hypot(x[i]! - x[i - 1]!, y[i]! - y[i - 1]!)).toBeLessThan(2);
    }
    // Every pixel is laid out once.
    expect(new Set(swing.fire.at).size).toBe(swing.fire.at.length);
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
