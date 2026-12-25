import { describe, expect, it } from "vitest";
import { KINDLE_STEPS, Kindle } from "../src/gfx/kindle";

const foe = { x: 100, y: 30, w: 24, h: 40 };

/** How many cells of the band that Flame Arc sets alight show. */
function shown(k: Kindle, from = 98, to = 126): number {
  let n = 0;
  for (let y = 36; y <= 40; y++) for (let x = from; x <= to; x++) if (!k.hides(x, y)) n++;
  return n;
}

describe("flames that catch", () => {
  it("show a few at first and all of them in the end, so the band is never a brick", () => {
    const k = new Kindle();
    const all = shown(k);
    k.light(foe);
    expect(shown(k)).toBeGreaterThan(0);
    expect(shown(k)).toBeLessThan(all * 0.3);
    expect(shown(k, 98, 100) + shown(k, 124, 126)).toBeLessThan(5);
    for (let i = 0; i < KINDLE_STEPS / 2; i++) k.step();
    expect(shown(k)).toBeLessThan(all * 0.5);
    for (let i = 0; i < KINDLE_STEPS; i++) k.step();
    expect(shown(k)).toBe(all);
  });

  it("leave fire that is painted anywhere else alone", () => {
    const k = new Kindle();
    k.light(foe);
    for (let x = 0; x < 90; x++) expect(k.hides(x, 38)).toBe(false);
    for (let x = 90; x < 140; x++) expect(k.hides(x, 60)).toBe(false);
  });
});
