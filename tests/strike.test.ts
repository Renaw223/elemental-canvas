import { describe, expect, it } from "vitest";
import { BURST, BURST_STEPS, RAMP, paintBurst, type Burst } from "../src/gfx/strike";
import { handOf } from "../src/gfx/heroes";

function paint(age: number, reach = 84, heart = 0, aimed = false): Uint32Array {
  const b: Burst = { x: 0, y: 0, reach, tone: "pyro", seed: 77, heart, aimed, age };
  const out = new Uint32Array(BURST * BURST);
  paintBurst(b, out);
  return out;
}
const count = (px: Uint32Array): number => px.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0);

describe("The burst of a heavy blow", () => {
  it("flies on the way the blow went when it is aimed", () => {
    const px = paint(3, 84, 0, true);
    let left = 0;
    let right = 0;
    for (let i = 0; i < px.length; i++) {
      if (!px[i]) continue;
      if (i % BURST < BURST / 2) left++;
      else right++;
    }
    expect(right).toBeGreaterThan(left * 1.2);
  });

  it("is white-hot behind the foe, and its tongues end in a dark edge", () => {
    const px = paint(3);
    expect(px[(BURST / 2) * BURST + BURST / 2]).toBe(RAMP.pyro[4]);
    // Half of it or more is bright, so a dark foe stands out, and it still has every color.
    const share = (k: number): number => px.filter((v) => v === RAMP.pyro[k]).length / count(px);
    expect(share(2) + share(3) + share(4)).toBeGreaterThan(0.5);
    for (let k = 0; k < 5; k++) expect(share(k)).toBeGreaterThan(0.04);
  });

  it("with its heart toward the hero, is white there and never behind the foe", () => {
    const px = paint(3, 84, 34);
    const row = (BURST / 2) * BURST + BURST / 2;
    expect(px[row - 34]).toBe(RAMP.pyro[4]);
    for (let dx = 12; dx < 60; dx++) expect(px[row + dx]).not.toBe(RAMP.pyro[4]);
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
