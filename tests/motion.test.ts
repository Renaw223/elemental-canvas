import { describe, expect, it } from "vitest";
import { enemyOffset } from "../src/game/battle/motion";

describe("Boss movement", () => {
  it("hovers: it is never on the ground and it moves over time", () => {
    const ys = new Set<number>();
    for (let t = 0; t < 300; t++) {
      const o = enemyOffset(t, false, 0, 0);
      expect(o.dy).toBeLessThanOrEqual(-1);
      expect(Math.abs(o.dx)).toBeLessThanOrEqual(2);
      ys.add(o.dy);
    }
    expect(ys.size).toBeGreaterThanOrEqual(2);
  });

  it("pulls back while charging, then lunges forward when it fires", () => {
    const idle = enemyOffset(100, false, 0, 0);
    const charging = enemyOffset(100, true, 0, 0);
    const lunging = enemyOffset(100, false, 8, 0);
    expect(charging.dx).toBeGreaterThan(idle.dx);
    expect(lunging.dx).toBeLessThan(idle.dx);
  });

  it("shudders when hit", () => {
    const a = enemyOffset(100, false, 0, 3).dx;
    const b = enemyOffset(100, false, 0, 2).dx;
    expect(a).not.toBe(b);
  });

  it("a walker stomps on the ground instead of floating", () => {
    for (let t = 0; t < 120; t++) {
      const o = enemyOffset(t, false, 0, 0, false);
      expect(o.dy).toBeLessThanOrEqual(0);
      expect(o.dy).toBeGreaterThanOrEqual(-1);
    }
  });
});
