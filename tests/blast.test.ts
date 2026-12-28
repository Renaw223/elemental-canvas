import { describe, expect, it } from "vitest";
import { BUF, Blasts, paintBlast, reachOf } from "../src/gfx/blast";
import type { ReactionName } from "../src/game/battle/reactions";

const NAMES: ReactionName[] = [
  "Vaporize",
  "Overloaded",
  "Electro-Charged",
  "Melt",
  "Freeze",
  "Shatter",
  "Crystallize",
];

/** Pixels a blast paints at its current age. */
function painted(blasts: Blasts): number {
  const b = blasts.all[0]!;
  const out = new Uint32Array(BUF * BUF);
  paintBlast(b, out, reachOf(b));
  let n = 0;
  for (const v of out) if (v !== 0) n++;
  return n;
}

describe("Reaction blasts", () => {
  it("every reaction paints a shape of its own and is gone when its time is up", () => {
    for (const name of NAMES) {
      const blasts = new Blasts();
      blasts.add(name, 100, 60, 14, 16, 1234);
      expect(blasts.sparkCount).toBeGreaterThan(0);
      for (let i = 0; i < 6; i++) blasts.step();
      // A real shape at the moment a player sees it, not a few stray pixels.
      expect(painted(blasts), name).toBeGreaterThan(300);
      for (let i = 0; i < 200 && blasts.all.length > 0; i++) blasts.step();
      expect(blasts.all.length, name).toBe(0);
      for (let i = 0; i < 100; i++) blasts.step();
      expect(blasts.sparkCount, name).toBe(0);
    }
  });

  it("stays inside its box, even on a large foe", () => {
    for (const name of NAMES) {
      const blasts = new Blasts();
      blasts.add(name, 100, 60, 40, 44, 99);
      const b = blasts.all[0]!;
      for (let age = 0; age < b.life; age += 5) {
        b.age = age;
        const h = reachOf(b);
        expect(h).toBeLessThanOrEqual(BUF / 2);
        // Painting writes only into the box, so a second box beside it stays empty.
        const out = new Uint32Array(BUF * BUF);
        paintBlast(b, out, h);
        let outside = 0;
        for (let y = 0; y < BUF; y++) {
          for (let x = 2 * h; x < BUF; x++) if (out[y * BUF + x] !== 0) outside++;
        }
        expect(outside, `${name} at age ${age}`).toBe(0);
      }
    }
  });

  it("its box is never so small that it cuts the shape off", () => {
    for (const name of NAMES) {
      const blasts = new Blasts();
      blasts.add(name, 100, 60, 14, 16, 31);
      const b = blasts.all[0]!;
      for (let age = 0; age < b.life; age += 3) {
        b.age = age;
        const count = (h: number): number => {
          const out = new Uint32Array(BUF * BUF);
          paintBlast(b, out, h);
          let n = 0;
          for (const v of out) if (v !== 0) n++;
          return n;
        };
        expect(count(reachOf(b)), `${name} at ${age}`).toBe(count(BUF / 2 - 2));
      }
    }
  });

  it("a fire blast burns, then smokes, through most of its life", () => {
    const blasts = new Blasts();
    blasts.add("Overloaded", 100, 60, 14, 16, 7);
    const counts: number[] = [];
    const life = blasts.all[0]!.life;
    for (let age = 0; age < life; age++) {
      if (age % 4 === 0) counts.push(painted(blasts));
      blasts.step();
    }
    // Still something to see past the middle of its life.
    expect(counts[Math.floor(counts.length * 0.6)]).toBeGreaterThan(100);
  });

  it("an explosion is white in its heart, red farther out, and inked at its edge", () => {
    const blasts = new Blasts();
    blasts.add("Overloaded", 100, 60, 14, 16, 7);
    for (let i = 0; i < 5; i++) blasts.step();
    const b = blasts.all[0]!;
    const h = reachOf(b);
    const out = new Uint32Array(BUF * BUF);
    paintBlast(b, out, h);
    const heart = out[h * BUF + h]!;
    expect(heart & 255).toBeGreaterThan(240);
    expect((heart >>> 8) & 255).toBeGreaterThan(200);
    // From the heart out to the left: the last pixel of the ball is dark.
    let x = h;
    while (x > 0 && out[h * BUF + x - 1] !== 0) x--;
    expect(out[h * BUF + x]! & 255).toBeLessThan(80);
    // By the end only smoke and rubble are left: nothing white.
    while (b.age < b.life * 0.7) blasts.step();
    paintBlast(b, out, reachOf(b));
    expect(out.some((v) => v >>> 0 === 0xffffffff)).toBe(false);
  });

  it("keeps a bounded number of blasts and sparks, and clears", () => {
    const blasts = new Blasts();
    for (let i = 0; i < 30; i++) blasts.add("Overloaded", 100, 60, 14, 16, i);
    expect(blasts.all.length).toBeLessThanOrEqual(6);
    expect(blasts.sparkCount).toBeLessThanOrEqual(240);
    blasts.clear();
    expect(blasts.all.length).toBe(0);
    expect(blasts.sparkCount).toBe(0);
  });

  it("on a boss waits for the blow, then burns without the arcs that would cross the body", () => {
    const calm = new Blasts();
    calm.add("Overloaded", 100, 60, 46, 40, 5, true);
    expect(calm.all[0]!.age).toBeLessThan(0);
    const plain = new Blasts();
    plain.add("Overloaded", 100, 60, 46, 40, 5);
    while (calm.all[0]!.age < 4) calm.step();
    while (plain.all[0]!.age < 4) plain.step();
    expect(painted(calm)).toBeGreaterThan(200);
    expect(painted(calm)).toBeLessThan(painted(plain));
  });

  it("the charged water runs round the foe, thick here and thin there", () => {
    for (const seed of [5, 77, 1234]) {
      const blasts = new Blasts();
      blasts.add("Electro-Charged", 100, 60, 14, 16, seed);
      const b = blasts.all[0]!;
      b.age = 7;
      const h = reachOf(b);
      const out = new Uint32Array(BUF * BUF);
      paintBlast(b, out, h);
      // How much of it lies on each of 24 lines from the middle outward, over the ground.
      const deep: number[] = [];
      for (let k = 0; k <= 24; k++) {
        const a = Math.PI + (k / 24) * Math.PI;
        let n = 0;
        for (let r = b.rx; r < h - 1; r++) {
          const x = Math.round(h + Math.cos(a) * r);
          const y = Math.round(h + Math.sin(a) * r);
          if (out[y * BUF + x] !== 0) n++;
        }
        deep.push(n);
      }
      expect(Math.min(...deep), `seed ${seed}`).toBeGreaterThan(0);
      expect(Math.max(...deep), `seed ${seed}`).toBeGreaterThan(2 * Math.min(...deep));
    }
  });

  it("a later shock shows the charged water again, without sparks and not twice", () => {
    const blasts = new Blasts();
    blasts.add("Electro-Charged", 100, 60, 14, 16, 5, false, false, 14);
    expect(blasts.all[0]!.age).toBe(14);
    expect(blasts.sparkCount).toBe(0);
    expect(painted(blasts)).toBeGreaterThan(300);
    // The foe has moved a little: the ring that is still there is enough.
    blasts.add("Electro-Charged", 108, 60, 14, 16, 6, false, false, 14);
    expect(blasts.all.length).toBe(1);
    // Another foe farther off gets its own, and so does the same one once the first is spent.
    blasts.add("Electro-Charged", 140, 60, 14, 16, 7, false, false, 14);
    expect(blasts.all.length).toBe(2);
    while (blasts.all.length > 0) blasts.step();
    blasts.add("Electro-Charged", 100, 60, 14, 16, 8, false, false, 14);
    expect(blasts.all.length).toBe(1);
  });

  it("looks the same for the same seed", () => {
    const shot = (seed: number): Uint32Array => {
      const blasts = new Blasts();
      blasts.add("Vaporize", 100, 60, 14, 16, seed);
      for (let i = 0; i < 8; i++) blasts.step();
      const b = blasts.all[0]!;
      const out = new Uint32Array(BUF * BUF);
      paintBlast(b, out, reachOf(b));
      return out;
    };
    expect(shot(5)).toEqual(shot(5));
    expect(shot(5)).not.toEqual(shot(6));
  });
});
