import { beforeAll, describe, expect, it } from "vitest";
import { airOf, lightLand, nearHill, paintLand, ruinHill, type Land } from "../src/ui/storyland";

const [W, GROUND, ROWS] = [480, 270, 285];

/** Node has no ImageData; the painters only need its pixels and its size. */
class Picture {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  constructor(first: Uint8ClampedArray | number, second: number, third?: number) {
    this.data = typeof first === "number" ? new Uint8ClampedArray(first * second * 4) : first;
    this.width = typeof first === "number" ? first : second;
    this.height = typeof first === "number" ? second : third!;
  }
}

describe("the land of a story scene", () => {
  let land: Land;
  let sky: Uint8Array;

  beforeAll(() => {
    (globalThis as { ImageData?: unknown }).ImageData ??= Picture;
    const scene = new ImageData(W, ROWS);
    for (let k = 0; k < scene.data.length; k += 4) scene.data.set([60, 50, 110, 255], k);
    land = paintLand(scene, new Uint8Array(W * GROUND).fill(1), GROUND, [60, 80, 70]);
    sky = airOf(land);
  });

  const share = (from: number, to: number): number =>
    sky.slice(from * W, to * W).reduce((sum, v) => sum + v, 0) / ((to - from) * W);

  it("leaves the sky open around the people's heads and closes it toward the ground", () => {
    expect(share(90, 150)).toBeGreaterThan(0.8);
    expect(share(GROUND - 15, GROUND)).toBe(0);
  });

  it("keeps the light behind the Herald clear of the frame of leaves", () => {
    for (let x = 250; x < 370; x++) expect(sky[100 * W + x], `column ${x}`).toBe(1);
  });

  it("leaves the ground under the scene as it was", () => {
    expect([...land.picture.data.slice(GROUND * W * 4, GROUND * W * 4 + 4)]).toEqual([
      60, 50, 110, 255,
    ]);
  });

  it("shows the hill of the ruins over the near one almost everywhere", () => {
    const columns = Array.from({ length: W }, (_, k) => k - W / 2);
    const shown = columns.filter((x) => ruinHill(x) > nearHill(x));
    expect(shown.length / columns.length).toBeGreaterThan(0.9);
  });

  it("gives the same picture in bands as in one piece", () => {
    const whole = lightLand(land, 300, 150, 0xff6699, 0.9, 0, GROUND);
    const band = lightLand(land, 300, 150, 0xff6699, 0.9, 96, 144);
    expect(band.height).toBe(48);
    const same = whole.data.slice(96 * W * 4, 144 * W * 4);
    expect(band.data.every((v, k) => v === same[k])).toBe(true);
  });

  it("lights the land near the light more than the land far from it", () => {
    const lit = lightLand(land, 400, 150, 0xffffff, 0.9, 0, GROUND);
    const gain = (from: number, to: number): number => {
      let sum = 0;
      for (let y = 180; y < 250; y++)
        for (let x = from; x < to; x++) {
          const i = (y * W + x) * 4;
          sum += lit.data[i]! - land.picture.data[i]!;
        }
      return sum;
    };
    expect(gain(360, 440)).toBeGreaterThan(gain(20, 100));
  });
});
