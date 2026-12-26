import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/party/characters";
import { ARMS, POLE } from "../src/ui/heroarms";
import { FALLEN, FIGURE, STANCE, weaponPixels, weaponPoint } from "../src/ui/herofigure";
import { sameLight } from "../src/ui/heroland";
import { personOf } from "../src/ui/storystage";

const heroes = PARTY.map((c) => c.id);

describe("the hero of the Heroes screen", () => {
  it.each(heroes)("%s fits into the picture with the whole weapon", (id) => {
    const { width, height } = personOf(id);
    const left = FIGURE.w / 2 - STANCE[id].feet;
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left + width).toBeLessThanOrEqual(FIGURE.w);
    expect(height).toBeLessThanOrEqual(FIGURE.h);
    for (const [, ...shape] of ARMS[id])
      for (const point of shape) {
        const [x, y] = weaponPoint(id, point);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(FIGURE.w - 1);
        expect(y).toBeGreaterThan(0);
      }
  });

  it.each(["geo", "electro", "cryo"] as const)("%s stands the weapon on the ground", (id) => {
    expect(Math.abs(weaponPoint(id, [-POLE, 0])[1] - FIGURE.h)).toBeLessThanOrEqual(4);
  });

  it.each(heroes)("%s holds the weapon in the fist", (id) => {
    const { feet, fist } = STANCE[id];
    const x = FIGURE.w / 2 - feet + fist[0];
    const y = FIGURE.h - personOf(id).height + fist[1];
    const pixels = weaponPixels(id);
    let near = 0;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) if (pixels[(y + dy) * FIGURE.w + x + dx]) near++;
    expect(near).toBeGreaterThan(20);
  });

  it.each(heroes)("%s lets the weapon hang after a loss", (id) => {
    const tips = ARMS[id].flatMap(([, ...shape]) =>
      shape.map((p) => {
        const [x, y] = weaponPoint(id, p, true);
        expect(x).toBeGreaterThanOrEqual(0);
        return FALLEN.h - y;
      }),
    );
    expect(Math.min(...tips)).toBeLessThan(60);
    expect(Math.max(...tips)).toBeLessThan(personOf(id).height);
  });

  it("takes the light along with a pixel that has sunk by one row", () => {
    const image = (...pixels: number[]): ImageData =>
      ({ width: 1, height: 3, data: { buffer: new Uint32Array(pixels).buffer } }) as never;
    const lower = image(0, 5, 7);
    sameLight(lower, image(5, 6, 7), image(50, 60, 70));
    expect([...new Uint32Array(lower.data.buffer)]).toEqual([0, 50, 70]);
  });
});
