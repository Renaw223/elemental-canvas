import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { REACTIONS, type ReactionName } from "../src/game/battle/reactions";
import { DamageNumbers, colorOf, numberBox } from "../src/gfx/numbers";
import { REACTION_COLOR } from "../src/gfx/palette";

const body = { x: 120, y: 50, w: 20, h: 30 };
const NAMES = Object.keys(REACTIONS) as ReactionName[];

/** Hue, saturation, and lightness of #rrggbb. */
function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

describe("Damage numbers", () => {
  it("every reaction has its own color, well apart from the others", () => {
    const hues = NAMES.map((n) => hue(REACTION_COLOR[n])).sort((a, b) => a - b);
    hues.forEach((h, i) => {
      const next = i + 1 < hues.length ? hues[i + 1]! : hues[0]! + 360;
      expect(next - h).toBeGreaterThan(18);
    });
  });

  it("a reaction gets its own number in its own color, small hits add up into one", () => {
    const numbers = new DamageNumbers();
    for (let i = 0; i < 5; i++) numbers.hit({ amount: 2, rect: body, element: "fire" });
    expect(numbers.list).toHaveLength(1);
    expect(numbers.list[0]!.amount).toBe(10);
    const big = numbers.hit({ amount: 40, rect: body, element: "fire", reaction: "Vaporize" });
    expect(numbers.list).toHaveLength(2);
    expect(colorOf(big)).toBe(REACTION_COLOR.Vaporize);
    const other = numbers.hit({ amount: 30, rect: body, element: "fire", reaction: "Melt" });
    expect(other).not.toBe(big);
  });

  it("a reaction named before its damage ends up as one number", () => {
    const numbers = new DamageNumbers();
    numbers.word("Freeze", body);
    numbers.hit({ amount: 12, rect: body, reaction: "Freeze" });
    expect(numbers.list).toHaveLength(1);
    expect(numbers.list[0]!.amount).toBe(12);
  });

  it("stays on the screen wherever the enemy is", () => {
    const numbers = new DamageNumbers();
    for (const x of [-20, 0, 90, 180, 200]) {
      for (const y of [-30, 0, 60, 100]) {
        const n = numbers.hit({
          amount: 120,
          rect: { x, y, w: 20, h: 30 },
          reaction: "Electro-Charged",
        });
        // The whole number and its name, edges and all, stay on the screen.
        const box = numberBox(n);
        expect(n.x - box.half).toBeGreaterThan(0);
        expect(n.x + box.half).toBeLessThan(CONFIG.grid.width);
        expect(n.y).toBeGreaterThan(18);
        expect(n.y).toBeLessThan(CONFIG.grid.height - 5);
        numbers.clear();
      }
    }
  });

  it("numbers that land together do not cover each other", () => {
    const numbers = new DamageNumbers();
    numbers.hit({ amount: 44, rect: body, element: "water", heavy: true });
    numbers.hit({ amount: 61, rect: body, element: "fire", heavy: true });
    numbers.hit({ amount: 18, rect: body, reaction: "Overloaded" });
    const spots = numbers.list.map((n) => [n.x, n.y] as const);
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const [a, b] = [spots[i]!, spots[j]!];
        expect(Math.abs(a[0] - b[0]) > 8 || Math.abs(a[1] - b[1]) > 8).toBe(true);
      }
    }
  });

  it("a hit's number stays off the enemy, on the side away from the hero when there is room", () => {
    const numbers = new DamageNumbers();
    const n = numbers.hit({ amount: 39, rect: body, element: "fire", heavy: true });
    const box = numberBox(n);
    expect(n.x - box.half).toBeGreaterThanOrEqual(body.x + body.w);
    numbers.clear();
    // No room between it and the right edge of the screen: the other side.
    const edge = { ...body, x: CONFIG.grid.width - body.w - 4 };
    const m = numbers.hit({ amount: 39, rect: edge, element: "fire", heavy: true });
    expect(m.x + numberBox(m).half).toBeLessThanOrEqual(edge.x);
  });

  it("a reaction's name and number stand over the enemy, clear of its body", () => {
    const numbers = new DamageNumbers();
    const low = { ...body, y: 62 };
    const n = numbers.hit({ amount: 92, rect: low, reaction: "Overloaded" });
    expect(n.x).toBeCloseTo(low.x + low.w / 2, 5);
    expect(n.y + numberBox(n).down).toBeLessThanOrEqual(low.y);
  });

  it("fades away in the end", () => {
    const numbers = new DamageNumbers();
    numbers.hit({ amount: 5, rect: body, reaction: "Shatter" });
    for (let i = 0; i < 120; i++) numbers.step();
    expect(numbers.list).toHaveLength(0);
  });

  it("on a boss, hits and reactions stand in front of the body, on the hero's side", () => {
    for (const reaction of [undefined, "Melt"] as const) {
      const numbers = new DamageNumbers();
      const n = numbers.hit({ amount: 40, rect: body, heavy: true, front: true, reaction });
      expect(n.x + numberBox(n).half).toBeLessThan(body.x);
    }
  });
});
