import { describe, expect, it } from "vitest";
import { iceAge, IceShards, paintShard, paintTomb } from "../src/gfx/icetomb";

const alpha = (p: number): number => p >>> 24;

describe("The ice around a frozen fighter", () => {
  const [w, h] = [88, 96];
  const art = paintTomb(w, h, 1, 0, false);

  it("covers the figure with clear ice, so the figure shows through", () => {
    let [covered, clear, all] = [0, 0, 0];
    for (let y = art.foot - h * 0.8; y < art.foot - 34; y++) {
      for (let x = art.centerX - w * 0.35; x < art.centerX + w * 0.35; x++) {
        const p = art.front[Math.round(y) * art.w + Math.round(x)]!;
        all++;
        if (p) covered++;
        if (p && alpha(p) < 128) clear++;
      }
    }
    expect(covered / all).toBeGreaterThan(0.95);
    expect(clear / all).toBeGreaterThan(0.7);
  });

  it("stands on the ground, and hangs below a foe that flies", () => {
    const below = (px: Uint32Array): number =>
      px.subarray((art.foot + 3) * art.w).reduce((n, p) => n + (p ? 1 : 0), 0);
    expect(below(art.front) + below(art.back)).toBe(0);
    expect(below(paintTomb(w, h, 1, 0, true).front)).toBeGreaterThan(100);
  });

  it("cracks only where there is ice, and more the second time", () => {
    const [one, two] = [paintTomb(w, h, 1, 1, false), paintTomb(w, h, 1, 2, false)];
    const changed = (a: Uint32Array, b: Uint32Array): number =>
      a.reduce((n, p, i) => n + (p !== b[i] ? 1 : 0), 0);
    expect(changed(art.front, one.front)).toBeGreaterThan(60);
    expect(changed(art.front, two.front)).toBeGreaterThan(changed(art.front, one.front));
    one.front.forEach((p, i) => expect(Boolean(p)).toBe(Boolean(art.front[i])));
  });

  it("grows old by the steps that pass, and starts anew when it holds again", () => {
    const foe = {};
    expect(iceAge(foe, 60)).toBe(0);
    expect(iceAge(foe, 57)).toBe(3);
    // Held for longer: the ice that is there stays.
    expect(iceAge(foe, 90)).toBe(3);
    expect(iceAge(foe, 89)).toBe(4);
    expect(iceAge(foe, 0)).toBe(0);
    expect(iceAge(foe, 40)).toBe(0);
  });
});

describe("The shards of broken ice", () => {
  it("are closed in a dark rim at every turn and never touch the side of their box", () => {
    const out = new Uint32Array(1600);
    for (let kind = 0; kind < 3; kind++) {
      for (let turn = 0; turn < 16; turn++) {
        paintShard(kind, 0, turn, out);
        expect(out.some((p) => p !== 0)).toBe(true);
        for (let k = 0; k < 40; k++) {
          expect(out[k]! | out[39 * 40 + k]! | out[k * 40]! | out[k * 40 + 39]!).toBe(0);
        }
      }
    }
  });

  it("fly apart, stay above the ground, and are gone in the end", () => {
    const ice = new IceShards();
    ice.burst(100, 80, 20, 24, 5);
    const wide = (): number =>
      Math.max(...ice.all.map((s) => s.x)) - Math.min(...ice.all.map((s) => s.x));
    const first = wide();
    for (let k = 0; k < 12; k++) ice.step(94);
    expect(wide()).toBeGreaterThan(first * 1.5);
    for (let k = 0; k < 60; k++) {
      ice.step(94);
      for (const s of ice.all) expect(s.y).toBeLessThanOrEqual(94);
    }
    expect(ice.all.length).toBe(0);
  });

  it("are fewer with reduced motion, and never too many", () => {
    const [calm, full] = [new IceShards(true), new IceShards()];
    calm.burst(50, 50, 20, 20, 3);
    for (let k = 0; k < 9; k++) full.burst(50, 50, 20, 20, k);
    expect(calm.all.length).toBeLessThan(10);
    expect(full.all.length).toBeLessThanOrEqual(90);
  });
});
