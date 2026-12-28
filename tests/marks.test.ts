import { describe, expect, it } from "vitest";
import type { WeaponElement } from "../src/game/battle/weapons";
import { arrowsOn, PIECES, SHELL, shellTones } from "../src/gfx/marks";

const ELEMENTS: WeaponElement[] = ["fire", "water", "geo", "electro", "ice"];

/** How many pixels of a shell are painted, and how far they reach. */
function painted(element: WeaponElement, left: number) {
  const { w, h, tones } = shellTones(element, 12, 9, left);
  let count = 0;
  let front = w;
  let back = 0;
  let top = h;
  tones.forEach((t, i) => {
    if (t === SHELL.none) return;
    count++;
    front = Math.min(front, i % w);
    back = Math.max(back, i % w);
    top = Math.min(top, Math.floor(i / w));
  });
  return { count, front, back, top, w, h };
}

describe("Shields of the foes", () => {
  it("a shell breaks away piece by piece, until nothing of it is left", () => {
    for (const element of ELEMENTS) {
      const full = painted(element, PIECES);
      const half = painted(element, PIECES / 2);
      expect(full.count, element).toBeGreaterThan(half.count);
      expect(half.count, element).toBeGreaterThan(painted(element, 1).count);
      expect(painted(element, 1).count, element).toBeGreaterThan(0);
      expect(painted(element, 0).count, element).toBe(0);
    }
  });

  it("the ends break first, so what is left still stands between the hero and the foe", () => {
    for (const element of ELEMENTS) {
      const full = painted(element, PIECES);
      const worn = painted(element, 4);
      expect(worn.back, element).toBeLessThan(worn.w / 2);
      expect(worn.top, element).toBeGreaterThan(full.top);
      expect(worn.front, element).toBeLessThan(worn.w / 4);
    }
  });

  it("each element has a shape of its own", () => {
    const shapes = ELEMENTS.map((e) =>
      shellTones(e, 12, 9, PIECES).tones.map((t) => (t === SHELL.none ? 0 : 1)),
    );
    for (let a = 0; a < shapes.length; a++) {
      for (let b = a + 1; b < shapes.length; b++) {
        const differ = shapes[a]!.reduce((n, v, i) => n + (v === shapes[b]![i] ? 0 : 1), 0);
        expect(differ, `${ELEMENTS[a]} and ${ELEMENTS[b]}`).toBeGreaterThan(300);
      }
    }
  });
});

describe("The path of an attack", () => {
  const LANE: [number, number][] = [
    [150, 90],
    [20, 80],
  ];

  it("lights up from the foe to its target, and is whole when the attack leaves", () => {
    const lit = (t: number) => arrowsOn(LANE, t).filter((a) => a.state > 0).length;
    const all = arrowsOn(LANE, 1).length;
    expect(all).toBeGreaterThan(8);
    expect(lit(0)).toBe(0);
    expect(lit(1)).toBe(all);
    for (let t = 0; t < 1; t += 0.05) expect(lit(t + 0.05)).toBeGreaterThanOrEqual(lit(t));
    // What is lit is always the part nearest to the foe, and only its tip is fresh.
    const half = arrowsOn(LANE, 0.5).map((a) => a.state);
    expect(half).toEqual([...half].sort((a, b) => Number(b > 0) - Number(a > 0)));
    expect(half.filter((s) => s === 2).length).toBe(1);
  });

  it("stands on the path, points along it, and stays clear of the muzzle", () => {
    const marks = arrowsOn(LANE, 0.5);
    for (const { x, y, dir } of marks) {
      expect(y).toBeCloseTo(80 + ((x - 20) / 130) * 10, 5);
      expect(Math.abs(dir - 16)).toBeLessThanOrEqual(1);
      expect(x).toBeLessThan(145.1);
      expect(x).toBeGreaterThan(20);
    }
  });

  it("follows a bend, and a path that is too short has no marks", () => {
    const bend = arrowsOn(
      [
        [60, 20],
        [30, 20],
        [30, 80],
      ],
      0,
    );
    expect(bend[0]!.dir).toBe(16);
    expect(bend[bend.length - 1]!.dir).toBe(8);
    expect(
      arrowsOn(
        [
          [5, 5],
          [8, 5],
        ],
        0.5,
      ),
    ).toEqual([]);
    expect(arrowsOn([[5, 5]], 0.5)).toEqual([]);
  });
});
