import { describe, expect, it } from "vitest";
import { HeroMotion, enemyOffset } from "../src/game/motion";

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
});

describe("Hero movement", () => {
  it("runs toward the target at a fixed speed and stops there", () => {
    const hero = new HeroMotion(26);
    hero.update(1, 100, 26, 100);
    expect(hero.x).toBeGreaterThan(26);
    expect(hero.x).toBeLessThan(28);
    expect(hero.walking).toBe(true);
    for (let i = 0; i < 100; i++) hero.update(1, 60, 26, 100);
    expect(hero.x).toBeCloseTo(60);
    expect(hero.walking).toBe(false);
    expect(hero.walkFrame).toBe(0);
  });

  it("never leaves its allowed range", () => {
    const hero = new HeroMotion(26);
    for (let i = 0; i < 200; i++) hero.update(1, 999, 26, 90);
    expect(hero.x).toBeLessThanOrEqual(90);
    for (let i = 0; i < 400; i++) hero.update(1, -50, 26, 90);
    expect(hero.x).toBeGreaterThanOrEqual(26);
  });

  it("alternates legs while walking", () => {
    const hero = new HeroMotion(26);
    const frames = new Set<number>();
    for (let i = 0; i < 40; i++) {
      hero.update(1, 100, 26, 100);
      frames.add(hero.walkFrame);
    }
    expect(frames.has(1)).toBe(true);
    expect(frames.has(2)).toBe(true);
  });

  it("hops in an arc: up, then back down to the ground", () => {
    const hero = new HeroMotion(26);
    expect(hero.lift).toBe(0);
    hero.hop();
    let peak = 0;
    for (let i = 0; i < 30; i++) {
      hero.update(1, 26, 26, 90);
      peak = Math.max(peak, hero.lift);
    }
    expect(peak).toBeGreaterThan(3);
    expect(hero.lift).toBe(0);
  });

  it("follows the brush but stays in front of the boss and behind the shrine's front", () => {
    expect(HeroMotion.followTarget(0, 26, 160)).toBe(26);
    expect(HeroMotion.followTarget(80, 26, 160)).toBe(70);
    expect(HeroMotion.followTarget(190, 26, 160)).toBeLessThan(160);
  });
});
