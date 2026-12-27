import { describe, expect, it } from "vitest";
import { blowArm, blowHand } from "../src/gfx/blowpose";
import {
  FLASH_AT,
  FLASH_H,
  FLASH_STEPS,
  FLASH_W,
  MAUL,
  TRAIL_AT,
  TRAIL_H,
  TRAIL_STEPS,
  TRAIL_W,
  maulFlash,
  maulTrail,
  paintFlash,
  paintTrail,
} from "../src/gfx/maulswing";
import { RAMP } from "../src/gfx/strike";

const trail = (age: number): Uint32Array => {
  const out = new Uint32Array(TRAIL_W * TRAIL_H);
  paintTrail(age, out);
  return out;
};
const flash = (age: number): Uint32Array => {
  const out = new Uint32Array(FLASH_W * FLASH_H);
  paintFlash(age, out);
  return out;
};
const count = (out: Uint32Array): number => out.reduce((n, p) => n + (p === 0 ? 0 : 1), 0);

describe("The way of Terra's maul", () => {
  it("ends where the head of the maul is in the key of the blow, and begins behind her head", () => {
    const cut = { who: "geo", step: "cut", aim: 0 } as const;
    const [hx, hy] = blowHand(cut);
    const x = Math.round(hx + Math.cos(blowArm(cut)) * MAUL + TRAIL_AT[0]);
    const y = Math.round(hy + Math.sin(blowArm(cut)) * MAUL + TRAIL_AT[1]);
    const out = trail(0);
    let near = 0;
    for (let j = -8; j <= 0; j++)
      for (let i = -6; i <= 6; i++) near += out[(y + j) * TRAIL_W + x + i] ? 1 : 0;
    expect(near).toBeGreaterThan(40);
    const left = out.findIndex((p, k) => p !== 0 && k % TRAIL_W < TRAIL_AT[0] + 10);
    expect(left).toBeGreaterThan(-1);
  });

  it("burns away toward the maul, and so does the light where it lands", () => {
    const way = [0, 3, 5, 7].map((age) => count(trail(age)));
    const light = [0, 3, 5].map((age) => count(flash(age)));
    for (const seen of [way, light])
      for (let i = 1; i < seen.length; i++) expect(seen[i]!).toBeLessThan(seen[i - 1]!);
    expect(way.at(-1)!).toBeLessThan(way[0]! * 0.2);
    expect(light.at(-1)!).toBeLessThan(light[0]! * 0.35);
  });

  it("uses only the five tones of stone, and nothing half seen", () => {
    const tones = new Set<number>([0, ...RAMP.geo]);
    for (const out of [trail(0), trail(3), flash(0), flash(3)])
      expect(out.every((p) => tones.has(p))).toBe(true);
  });

  it("stands on the ground, and is over before the body comes up again", () => {
    expect(FLASH_AT[1]).toBe(FLASH_H - 1);
    expect(Math.max(TRAIL_STEPS, FLASH_STEPS)).toBeLessThan(10);
    expect(maulTrail(TRAIL_STEPS)).toBeNull();
    expect(maulFlash(FLASH_STEPS)).toBeNull();
    expect(maulTrail(-1)).toBeNull();
  });
});
