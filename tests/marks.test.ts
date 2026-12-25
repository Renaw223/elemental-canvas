import { describe, expect, it } from "vitest";
import type { WeaponElement } from "../src/game/battle/weapons";
import { PIECES, SHELL, shellTones } from "../src/gfx/marks";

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
