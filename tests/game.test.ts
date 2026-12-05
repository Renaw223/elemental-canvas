import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Rng } from "../src/core/rng";
import { paintStroke } from "../src/game/drawing/brush";
import { Ink } from "../src/game/drawing/ink";
import { bresenham } from "../src/game/drawing/line";
import { FixedStepper } from "../src/core/stepper";

function line(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const cells: [number, number][] = [];
  bresenham(x0, y0, x1, y1, (x, y) => cells.push([x, y]));
  return cells;
}

describe("bresenham", () => {
  it("visits a single cell when start and end are the same", () => {
    expect(line(3, 4, 3, 4)).toEqual([[3, 4]]);
  });

  it("snaps fractional ends to whole cells instead of looping forever", () => {
    expect(line(1.3, 2.2, 3.6, 2.4)).toEqual([
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
    ]);
  });

  it("walks a horizontal line in order, ends included", () => {
    expect(line(1, 2, 4, 2)).toEqual([
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
    ]);
  });

  it("works backwards and diagonally without gaps", () => {
    const cells = line(5, 5, 0, 0);
    expect(cells).toHaveLength(6);
    for (let i = 1; i < cells.length; i++) {
      expect(Math.abs(cells[i]![0] - cells[i - 1]![0])).toBeLessThanOrEqual(1);
      expect(Math.abs(cells[i]![1] - cells[i - 1]![1])).toBeLessThanOrEqual(1);
    }
  });

  it("leaves no gap on a steep line", () => {
    const cells = line(0, 0, 3, 12);
    expect(cells).toHaveLength(13);
  });
});

describe("Ink", () => {
  it("starts full, spends, and refuses when empty", () => {
    const ink = new Ink(10, 5);
    expect(ink.fraction).toBe(1);
    expect(ink.spend(4)).toBe(true);
    expect(ink.value).toBe(6);
    expect(ink.spend(7)).toBe(false);
    expect(ink.value).toBe(6);
  });

  it("refills over time but never above the maximum", () => {
    const ink = new Ink(10, 5);
    ink.spend(10);
    ink.update(1);
    expect(ink.value).toBe(5);
    ink.update(10);
    expect(ink.value).toBe(10);
  });
});

describe("paintStroke", () => {
  it("paints cells of the chosen element and spends ink", () => {
    const grid = new Grid(40, 30);
    const ink = new Ink();
    const placed = paintStroke(grid, new Rng(1), Element.Water, 5, 5, 25, 5, ink);
    expect(placed).toBeGreaterThan(20);
    expect(grid.count(Element.Water)).toBe(placed);
    expect(ink.value).toBeCloseTo(ink.max - placed * CONFIG.ink.cost.water, 5);
  });

  it("never overwrites existing cells", () => {
    const grid = new Grid(20, 20);
    for (let x = 0; x < 20; x++) grid.set(x, 10, Element.Stone);
    paintStroke(grid, new Rng(1), Element.Fire, 0, 10, 19, 10, new Ink());
    for (let x = 0; x < 20; x++) expect(grid.get(x, 10)).toBe(Element.Stone);
  });

  it("stops when the ink runs out", () => {
    const grid = new Grid(60, 30);
    const ink = new Ink(5, 0);
    const placed = paintStroke(grid, new Rng(1), Element.Electro, 2, 10, 55, 10, ink);
    expect(placed).toBe(Math.floor(5 / CONFIG.ink.cost.electro));
    expect(ink.value).toBeLessThan(CONFIG.ink.cost.electro);
  });

  it("clips at the edge of the grid", () => {
    const grid = new Grid(10, 10);
    expect(() =>
      paintStroke(grid, new Rng(1), Element.Stone, -5, -5, 3, 3, new Ink()),
    ).not.toThrow();
    expect(grid.count(Element.Stone)).toBeGreaterThan(0);
  });
});

describe("FixedStepper", () => {
  it("runs one step per 1/60 s regardless of frame rate", () => {
    const stepper = new FixedStepper(60, 4);
    let steps = 0;
    for (let i = 0; i < 120; i++) steps += stepper.advance(1000 / 120); // 1 s at 120 fps
    expect(steps).toBe(60);
  });

  it("catches up after a slow frame, within the limit", () => {
    const stepper = new FixedStepper(60, 4);
    expect(stepper.advance(50)).toBe(3);
  });

  it("drops the backlog after a very long frame", () => {
    const stepper = new FixedStepper(60, 4);
    expect(stepper.advance(5000)).toBe(4);
    expect(stepper.advance(0)).toBe(0);
  });
});
