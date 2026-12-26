import { describe, expect, it } from "vitest";
import { eclipseLight } from "../src/ui/fallenland";

/** The light along one ray from the middle outward. */
const along = (light: (dx: number, dy: number) => number, angle: number): number[] =>
  Array.from({ length: 400 }, (_, r) => light(r * Math.cos(angle), r * Math.sin(angle)));

describe("the light behind the hero after a loss", () => {
  it("keeps the disc of the eclipse dark, with a ring that is brightest below", () => {
    const [down, up] = [along(eclipseLight, Math.PI / 2), along(eclipseLight, -Math.PI / 2)];
    expect(down[0]).toBe(-1);
    const ring = down.findIndex((t) => t >= 0);
    expect(down[ring]).toBeGreaterThan(up[ring]!);
    expect(down[ring]).toBe(Math.max(...down));
    expect(down.at(-1)).toBe(0);
  });
});
