import { describe, expect, it } from "vitest";
import { BURST, BURST_STEPS, RAMP, paintBurst, type Burst } from "../src/gfx/strike";
import { handOf } from "../src/gfx/heroes";

function paint(age: number, reach = 84): Uint32Array {
  const b: Burst = { x: 0, y: 0, reach, tone: "pyro", seed: 77, age };
  const out = new Uint32Array(BURST * BURST);
  paintBurst(b, out);
  return out;
}
const count = (px: Uint32Array): number => px.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0);

describe("The burst of a heavy blow", () => {
  it("has a dark heart behind the foe and a bright ring of flame around it", () => {
    const px = paint(3);
    const middle = px[(BURST / 2) * BURST + BURST / 2]!;
    expect(middle).toBe(RAMP.pyro[5]);
    // The heart and the flame each fill at least a quarter of it.
    const share = (from: number, to: number): number =>
      px.filter((v) => v !== 0 && RAMP.pyro.slice(from, to).includes(v)).length / count(px);
    expect(share(5, 6)).toBeGreaterThan(0.25);
    expect(share(2, 5)).toBeGreaterThan(0.25);
  });

  it("opens fast, breaks up and is gone, and never leaves its picture", () => {
    expect(count(paint(3))).toBeGreaterThan(count(paint(0)));
    expect(count(paint(BURST_STEPS - 1))).toBeLessThan(count(paint(3)) * 0.05);
    for (const age of [0, 3, 8, 14]) {
      const px = paint(age, 100);
      for (let i = 0; i < BURST; i++) {
        expect(px[i]).toBe(0);
        expect(px[(BURST - 1) * BURST + i]).toBe(0);
        expect(px[i * BURST]).toBe(0);
        expect(px[i * BURST + BURST - 1]).toBe(0);
      }
    }
  });
});

describe("The hero's hand", () => {
  it("reaches out in a lunge and goes up to parry", () => {
    for (const id of ["pyro", "hydro", "geo", "electro", "cryo"] as const) {
      const rest = handOf(id, "idle", false, 0);
      const strike = handOf(id, "strike", false, 0);
      const parry = handOf(id, "parry", true, 0);
      expect(strike[0], id).toBeGreaterThan(rest[0] + 12);
      expect(parry[1], id).toBeLessThan(rest[1] - 15);
    }
  });
});
