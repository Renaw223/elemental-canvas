import { beforeAll, describe, expect, it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { decodePixels } from "../src/gfx/foes";
import { ENEMY_PIXELS } from "../src/gfx/enemypixels";
import {
  chosenAt,
  levelSteps,
  PLACE,
  rulesOf,
  standingOf,
  sunOf,
  VIEW,
  type Standing,
} from "../src/ui/journey";
import { T } from "../src/ui/strings";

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

const bosses = LEVELS.map(({ id, boss }) => ({ id, kind: boss!.kind }));

describe("the windows of the Journey", () => {
  beforeAll(() => {
    (globalThis as { ImageData?: unknown }).ImageData ??= Picture;
  });

  const paint = (n: number, standing: Standing): { data: Uint8ClampedArray; steps: number } => {
    const work = levelSteps(bosses[n]!.id, bosses[n]!.kind, standing);
    for (let steps = 1; ; steps++) {
      const step = work.next();
      if (step.done) return { data: step.value.data, steps };
    }
  };
  /** How much drawing is seen inside a boss: the steps from pixel to pixel, away from its lit edges. */
  const detail = (n: number, standing: Standing): number => {
    const { kind } = bosses[n]!;
    const { data } = paint(n, standing);
    const art = decodePixels(ENEMY_PIXELS[kind].boss!);
    const solid = (u: number, v: number): boolean =>
      u >= 0 && u < art.width && v >= 0 && art.px[v * art.width + u]! >>> 24 > 127;
    let [sum, count] = [0, 0];
    for (let v = 0; v < art.height; v++)
      for (let u = 0; u < art.width; u++) {
        const [x, y] = [u + PLACE[kind].x, v + PLACE[kind].y];
        if (x < 0 || y < 0 || x + 1 >= VIEW.w || y >= VIEW.h) continue;
        if (![-2, -1, 0, 1, 2].every((d) => solid(u + d, v)) || !solid(u, v - 1)) continue;
        if (!solid(u, v - 2) || !solid(u + 1, v - 1) || !solid(u + 1, v - 2)) continue;
        for (let k = 0; k < 3; k++) {
          const at = (y * VIEW.w + x) * 4 + k;
          sum += Math.abs(data[at]! - data[at + 4]!);
        }
        count++;
      }
    return sum / count;
  };

  it("tells won, next and closed levels apart", () => {
    expect(standingOf({ locked: true, stars: 0 })).toBe("closed");
    expect(standingOf({ locked: false, stars: 0 })).toBe("next");
    expect(standingOf({ locked: false, stars: 1 })).toBe("won");
  });

  it("shows a boss in full only after it is beaten", () => {
    bosses.forEach(({ kind }, n) => {
      const [won, next, closed] = [detail(n, "won"), detail(n, "next"), detail(n, "closed")];
      expect(won, kind).toBeGreaterThan(next * 3);
      expect(next, kind).toBeGreaterThan(closed);
    });
  });

  it("keeps the light behind every boss inside the window", () => {
    for (const { kind } of bosses) {
      const { x, y, r } = sunOf(kind);
      expect(x - r / 2, kind).toBeGreaterThan(0);
      expect(x + r / 2, kind).toBeLessThan(VIEW.w);
      expect(y, kind).toBeGreaterThan(8);
      expect(y, kind).toBeLessThan(VIEW.ground);
    }
  });

  it("fills every pixel, in many small steps", () => {
    bosses.forEach((_, n) => {
      const { data, steps } = paint(n, "next");
      for (let k = 3; k < data.length; k += 4) if (data[k] !== 255) expect.fail(`level ${n + 1}`);
      expect(steps).toBeGreaterThan(10);
    });
  });
});

describe("the foot of the Journey", () => {
  const card = (id: number, stars: number, locked = false) => ({
    ...{ id, stars, locked },
    ...{ name: `Level ${id}`, subtitle: `Hint ${id}` },
  });

  it("speaks of the next level, and of the first once all are won", () => {
    expect(chosenAt([card(1, 3), card(2, 0), card(3, 0, true)])?.id).toBe(2);
    expect(chosenAt([card(1, 3), card(2, 1)])?.id).toBe(1);
  });

  it("gives one, two and three stars their own words", () => {
    const rules = rulesOf(T.starRules(50, 80));
    expect(rules.map((r) => r.count)).toEqual([1, 2, 3]);
    expect(rules.map((r) => r.words)).toEqual(["Win", "Shrine 50%+", "Shrine 80%+"]);
  });
});
