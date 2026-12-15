import { describe, expect, it } from "vitest";
import { fillRatios, recognizeShape, type Pt } from "../src/game/drawing/gesture";
import { drawByHand, type Drawn } from "./hand";

const SEEDS = 400;

/** How often each shape comes out when `kind` is drawn, as fractions. */
function tally(kind: Drawn, mess: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (let seed = 1; seed <= SEEDS; seed++) {
    const shape = recognizeShape(drawByHand(kind, seed, mess))?.shape ?? "none";
    out[shape] = (out[shape] ?? 0) + 1 / SEEDS;
  }
  return out;
}

const cells = (n: number, f: (t: number) => Pt): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const p = f(i / n);
    return { x: Math.round(p.x), y: Math.round(p.y) };
  });

describe("Shapes drawn by a real hand", () => {
  const all: Drawn[] = ["circle", "triangle", "square", "star", "sword", "chevron", "line"];

  it.each(all)("a quick %s is read right at least 95 times in 100", (kind) => {
    expect(tally(kind, 1)[kind]).toBeGreaterThanOrEqual(0.95);
  });

  it.each(["circle", "triangle", "square", "star", "sword", "chevron"] as const)(
    "a sloppy %s still works 9 times in 10",
    (kind) => {
      expect(tally(kind, 1.5)[kind]).toBeGreaterThanOrEqual(0.9);
    },
  );

  it.each(["circle", "triangle", "square"] as const)(
    "a quick %s is almost never taken for another shape",
    (kind) => {
      const got = tally(kind, 1);
      expect(1 - (got[kind] ?? 0) - (got["none"] ?? 0)).toBeLessThanOrEqual(0.02);
    },
  );

  it("keeps circle, square, and triangle apart by how much fits inside them", () => {
    for (let seed = 1; seed <= 100; seed++) {
      expect(fillRatios(drawByHand("circle", seed, 1)).four).toBeLessThan(0.745);
      expect(fillRatios(drawByHand("square", seed, 1)).three).toBeLessThan(0.61);
      expect(fillRatios(drawByHand("triangle", seed, 1)).three).toBeGreaterThan(0.61);
    }
  });

  it("a circle that stops early or runs on past its start still counts", () => {
    for (const laps of [0.86, 0.93, 1, 1.1, 1.2]) {
      const ring = cells(80, (t) => ({
        x: 80 + Math.cos(t * laps * Math.PI * 2) * 12,
        y: 50 + Math.sin(t * laps * Math.PI * 2) * 12,
      }));
      expect(recognizeShape(ring)?.shape, `${laps} laps`).toBe("circle");
    }
  });

  it("does not turn other strokes into shapes", () => {
    const eight = cells(80, (t) => ({
      x: 80 + Math.sin(t * Math.PI * 2) * 14,
      y: 50 + Math.sin(t * Math.PI * 4) * 9,
    }));
    const wave = cells(60, (t) => ({ x: 50 + t * 45, y: 50 + Math.sin(t * Math.PI * 4) * 7 }));
    const coil = cells(160, (t) => ({
      x: 80 + Math.cos(t * 3 * Math.PI * 2) * 16 * t,
      y: 50 + Math.sin(t * 3 * Math.PI * 2) * 16 * t,
    }));
    const backAndForth = cells(60, (t) => ({
      x: 60 + t * 2,
      y: 40 + 28 * (1 - Math.abs(2 * t - 1)),
    }));
    expect(recognizeShape(backAndForth)).toBeNull();
    expect(recognizeShape(eight)).toBeNull();
    expect(recognizeShape(wave)).toBeNull();
    expect(recognizeShape(coil)).toBeNull();
    for (const part of [0.35, 0.45, 0.55]) {
      const arc = cells(50, (t) => ({
        x: 80 + Math.cos(t * part * Math.PI * 2) * 14,
        y: 50 + Math.sin(t * part * Math.PI * 2) * 14,
      }));
      expect(recognizeShape(arc), `${part} of a circle`).toBeNull();
    }
  });
});
