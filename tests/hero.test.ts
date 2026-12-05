import { describe, expect, it } from "vitest";
import { Hero } from "../src/game/battle/hero";

const run = (hero: Hero, steps: number, min = 20, max = 100): void => {
  for (let i = 0; i < steps; i++) hero.update(min, max);
};

describe("Hero", () => {
  it("walks in the direction of the input at a fixed speed and stops when released", () => {
    const hero = new Hero(26);
    hero.dir = 1;
    run(hero, 10);
    const moved = hero.x - 26;
    expect(moved).toBeGreaterThan(4);
    expect(moved).toBeLessThan(8);
    expect(hero.walking).toBe(true);
    hero.dir = 0;
    run(hero, 10);
    expect(hero.x - 26).toBeCloseTo(moved);
    expect(hero.walking).toBe(false);
    expect(hero.walkFrame).toBe(0);
  });

  it("never leaves its allowed range", () => {
    const hero = new Hero(26);
    hero.dir = 1;
    run(hero, 400, 20, 90);
    expect(hero.x).toBe(90);
    hero.dir = -1;
    run(hero, 400, 20, 90);
    expect(hero.x).toBe(20);
  });

  it("alternates legs while walking", () => {
    const hero = new Hero(26);
    hero.dir = 1;
    const frames = new Set<number>();
    for (let i = 0; i < 40; i++) {
      hero.update(20, 200);
      frames.add(hero.walkFrame);
    }
    expect(frames.has(1)).toBe(true);
    expect(frames.has(2)).toBe(true);
  });

  it("jumps in an arc and lands, and cannot jump again in the air", () => {
    const hero = new Hero(26);
    hero.wantJump = true;
    let peak = 0;
    let airborne = 0;
    for (let i = 0; i < 80; i++) {
      hero.update(20, 100);
      peak = Math.max(peak, hero.lift);
      if (hero.lift > 0) airborne++;
      if (i === 5) hero.wantJump = true; // pressed again in the air: ignored
    }
    expect(peak).toBeGreaterThan(17); // nearly the hero's own height (22 cells)
    expect(peak).toBeLessThan(24);
    expect(airborne).toBeGreaterThan(35);
    expect(airborne).toBeLessThan(55);
    expect(hero.lift).toBe(0);
  });

  it("is stunned when hurt: knocked back, and it can neither move nor jump for a moment", () => {
    const hero = new Hero(60);
    hero.hurt(24);
    expect(hero.x).toBeLessThan(60);
    const x = hero.x;
    hero.dir = 1;
    hero.wantJump = true;
    run(hero, 10, 20, 100);
    expect(hero.x).toBe(x);
    expect(hero.stagger).toBeGreaterThan(0);
    run(hero, 60, 20, 100);
    expect(hero.stagger).toBe(0);
    expect(hero.x).toBeGreaterThan(x);
  });

  it("does not stack hits while it is stunned", () => {
    const hero = new Hero(60);
    hero.hurt(24);
    const x = hero.x;
    hero.hurt(24);
    expect(hero.x).toBe(x);
  });
});
