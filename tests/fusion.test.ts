import { describe, expect, it } from "vitest";
import { Effects } from "../src/gfx/effects";
import { recognizeShape, type Pt } from "../src/game/drawing/gesture";

function square(): Pt[] {
  const out: Pt[] = [];
  const c: [number, number][] = [
    [60, 40],
    [80, 40],
    [80, 60],
    [60, 60],
    [60, 40],
  ];
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 10; k++) {
      out.push({
        x: c[i]![0] + ((c[i + 1]![0] - c[i]![0]) * k) / 10,
        y: c[i]![1] + ((c[i + 1]![1] - c[i]![1]) * k) / 10,
      });
    }
  }
  out.push({ x: 60, y: 40 });
  return out;
}

describe("Fusion of a drawing into a solid", () => {
  it("sends sparks flowing from the drawn path into its middle", () => {
    const fx = new Effects();
    const path = square();
    const shape = recognizeShape(path)!;
    expect(fx.particleCount).toBe(0);
    fx.fuse(shape, path, "water");
    expect(fx.particleCount).toBeGreaterThan(15);
  });

  it("is over after a short moment, with nothing left behind", () => {
    const fx = new Effects();
    const path = square();
    fx.fuse(recognizeShape(path)!, path, "geo");
    const enemy = { rect: { x: 0, y: 0, w: 1, h: 1 } };
    const battle = { baseHp: 100, phase: "fighting", enemy, foes: [], hero: { frozen: 0 } };
    for (let i = 0; i < 60; i++) fx.step(battle as never);
    expect(fx.particleCount).toBe(0);
  });
});
