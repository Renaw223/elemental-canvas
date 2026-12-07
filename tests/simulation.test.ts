import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element, type ElementId } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Rng } from "../src/core/rng";
import { Simulation } from "../src/core/simulation";

function run(sim: Simulation, steps: number): void {
  for (let i = 0; i < steps; i++) sim.step();
}

function setup(width: number, height: number, seed = 1) {
  const grid = new Grid(width, height);
  return { grid, sim: new Simulation(grid, seed) };
}

describe("Grid", () => {
  it("treats outside cells as stone and refuses to write there", () => {
    const grid = new Grid(4, 4);
    expect(grid.get(-1, 0)).toBe(Element.Stone);
    expect(grid.get(4, 0)).toBe(Element.Stone);
    expect(grid.set(9, 9, Element.Fire)).toBe(false);
  });

  it("gives aging elements their lifetime when placed", () => {
    const grid = new Grid(4, 4);
    grid.set(1, 1, Element.Fire);
    expect(grid.life[grid.index(1, 1)]).toBe(CONFIG.sim.lifetime.fire);
  });
});

describe("A stroke being drawn", () => {
  it("holds still until the finger lifts, then falls and fades like any paint", () => {
    const { grid, sim } = setup(8, 12);
    grid.set(3, 2, Element.Water);
    grid.set(5, 2, Element.Fire);
    grid.held[grid.index(3, 2)] = 1;
    grid.held[grid.index(5, 2)] = 1;
    run(sim, CONFIG.sim.lifetime.fire + 20);
    expect(grid.get(3, 2)).toBe(Element.Water);
    expect(grid.get(5, 2)).toBe(Element.Fire);

    grid.held.fill(0);
    run(sim, CONFIG.sim.lifetime.fire + 20);
    expect(grid.get(3, 2)).toBe(Element.Empty);
    // The drop fell to the floor (it may roll sideways once it lands).
    const floor = Array.from({ length: 8 }, (_, x) => grid.get(x, 11));
    expect(floor).toContain(Element.Water);
    expect(grid.count(Element.Fire)).toBe(0);
  });

  it("does not react while held, so a drawing next to water keeps its shape", () => {
    const { grid, sim } = setup(8, 8);
    grid.set(3, 7, Element.Water);
    grid.set(3, 6, Element.Fire);
    grid.held[grid.index(3, 6)] = 1;
    run(sim, 5);
    expect(grid.get(3, 6)).toBe(Element.Fire);
    expect(grid.count(Element.Steam)).toBe(0);
  });

  it("a cell placed over a held one is not held", () => {
    const grid = new Grid(4, 4);
    grid.held[grid.index(1, 1)] = 1;
    grid.set(1, 1, Element.Water);
    expect(grid.held[grid.index(1, 1)]).toBe(0);
  });
});

describe("Rng", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next());
  });

  it("stays inside its ranges", () => {
    const rng = new Rng(5);
    for (let i = 0; i < 500; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(3);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(3);
    }
  });
});

describe("Water", () => {
  it("falls to the floor", () => {
    const { grid, sim } = setup(5, 10);
    grid.set(2, 0, Element.Water);
    run(sim, 20);
    let onFloor = 0;
    for (let x = 0; x < 5; x++) if (grid.get(x, 9) === Element.Water) onFloor++;
    expect(onFloor).toBe(1);
  });

  it("keeps its volume and settles on the bottom", () => {
    const { grid, sim } = setup(11, 12);
    for (let y = 0; y < 6; y++) grid.set(5, y, Element.Water);
    run(sim, 150);
    expect(grid.count(Element.Water)).toBe(6);
    let belowRow10 = 0;
    for (let x = 0; x < 11; x++) if (grid.get(x, 11) === Element.Water) belowRow10++;
    expect(belowRow10).toBe(6);
  });

  it("cannot pass through stone", () => {
    const { grid, sim } = setup(8, 12);
    for (let x = 0; x < 8; x++) grid.set(x, 5, Element.Stone);
    for (let x = 2; x < 6; x++) grid.set(x, 0, Element.Water);
    run(sim, 100);
    for (let y = 6; y < 12; y++)
      for (let x = 0; x < 8; x++) expect(grid.get(x, y)).toBe(Element.Empty);
    expect(grid.count(Element.Water)).toBe(4);
  });
});

describe("Aging", () => {
  it("fire burns out", () => {
    const { grid, sim } = setup(9, 9);
    grid.set(4, 4, Element.Fire);
    run(sim, CONFIG.sim.lifetime.fire + 5);
    expect(grid.count(Element.Fire)).toBe(0);
  });

  it("steam rises and fades", () => {
    const { grid, sim } = setup(9, 9);
    grid.set(4, 8, Element.Steam);
    run(sim, CONFIG.sim.lifetime.steam + 5);
    expect(grid.count(Element.Steam)).toBe(0);
  });
});

describe("Reactions", () => {
  it("Steam Burst: fire next to water makes steam", () => {
    // Water boxed in by stone so it cannot flow away before the fire reacts to it.
    const { grid, sim } = setup(3, 3);
    grid.set(0, 2, Element.Stone);
    grid.set(2, 2, Element.Stone);
    grid.set(1, 2, Element.Water);
    grid.set(1, 1, Element.Fire);
    sim.step();
    const events = sim.drainEvents();
    expect(events.map((e) => e.kind)).toEqual(["steamBurst"]);
    expect(grid.count(Element.Water)).toBe(0);
    expect(grid.count(Element.Fire)).toBe(0);
    expect(grid.count(Element.Steam)).toBeGreaterThanOrEqual(2);
  });

  it("Chain Shock: a spark charges the whole connected water body, then it calms down", () => {
    const { grid, sim } = setup(5, 10);
    for (let x = 0; x < 5; x++) grid.set(x, 9, Element.Water);
    grid.set(2, 8, Element.Electro);
    sim.step();
    const events = sim.drainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "chainShock", size: 5 });
    expect(grid.count(Element.Charged)).toBe(5);
    expect(grid.count(Element.Electro)).toBe(0);

    run(sim, CONFIG.sim.lifetime.charged + 2);
    expect(grid.count(Element.Charged)).toBe(0);
    expect(grid.count(Element.Water)).toBe(5);
  });

  it("Chain Shock stops at the configured limit", () => {
    const width = 40;
    const { grid, sim } = setup(width, 20);
    for (let y = 10; y < 20; y++) for (let x = 0; x < width; x++) grid.set(x, y, Element.Water);
    grid.set(20, 9, Element.Electro);
    sim.step();
    const [event] = sim.drainEvents();
    expect(event?.kind).toBe("chainShock");
    expect(event?.size).toBe(CONFIG.sim.chainShockLimit);
  });

  it("Overblast: fire meets electro and clears the area but not stone", () => {
    const { grid, sim } = setup(14, 12);
    grid.set(5, 5, Element.Fire);
    grid.set(6, 5, Element.Electro);
    grid.set(5, 7, Element.Water);
    grid.set(8, 5, Element.Stone);
    sim.step();
    const events = sim.drainEvents();
    expect(events.map((e) => e.kind)).toEqual(["overblast"]);
    expect(grid.count(Element.Fire)).toBe(0);
    expect(grid.count(Element.Electro)).toBe(0);
    expect(grid.count(Element.Water)).toBe(0);
    expect(grid.get(8, 5)).toBe(Element.Stone);
  });
});

describe("Determinism", () => {
  function randomWorld(seed: number): Simulation {
    const grid = new Grid(48, 27);
    const rng = new Rng(seed);
    const kinds: ElementId[] = [Element.Fire, Element.Water, Element.Electro, Element.Stone];
    for (let i = 0; i < 350; i++) {
      grid.set(rng.int(48), rng.int(27), kinds[rng.int(kinds.length)]!);
    }
    return new Simulation(grid, seed);
  }

  it("gives the same result for the same seed", () => {
    const a = randomWorld(7);
    const b = randomWorld(7);
    run(a, 120);
    run(b, 120);
    expect(Array.from(a.grid.cells)).toEqual(Array.from(b.grid.cells));
  });

  it("never moves or removes stone", () => {
    const sim = randomWorld(11);
    const before = sim.grid.count(Element.Stone);
    run(sim, 200);
    expect(sim.grid.count(Element.Stone)).toBe(before);
  });

  it("never leaves unknown element ids in the grid", () => {
    const sim = randomWorld(3);
    run(sim, 200);
    for (const id of sim.grid.cells) expect(id).toBeLessThanOrEqual(Element.Charged);
  });
});

describe("Water held by painted stone", () => {
  it("seeps through a thin painted wall instead of standing in a pool", () => {
    const { grid, sim } = setup(30, 30);
    sim.floorY = 26;
    for (let y = 26; y < 30; y++) for (let x = 0; x < 30; x++) grid.set(x, y, Element.Stone);
    // A cup of painted stone: a floor at row 20 and two walls, filled with water.
    for (let x = 8; x <= 20; x++) grid.set(x, 20, Element.Stone);
    for (let y = 12; y < 20; y++) {
      grid.set(8, y, Element.Stone);
      grid.set(20, y, Element.Stone);
    }
    for (let y = 14; y < 20; y++) for (let x = 9; x < 20; x++) grid.set(x, y, Element.Water);
    const inCup = (): number => {
      let n = 0;
      for (let y = 0; y < 20; y++)
        for (let x = 9; x < 20; x++) n += grid.get(x, y) === Element.Water ? 1 : 0;
      return n;
    };
    expect(inCup()).toBe(66);
    run(sim, 120);
    expect(inCup()).toBeLessThan(15);
  });

  it("never seeps into the floor", () => {
    const { grid, sim } = setup(12, 12);
    sim.floorY = 8;
    for (let y = 8; y < 12; y++) for (let x = 0; x < 12; x++) grid.set(x, y, Element.Stone);
    grid.set(5, 7, Element.Water);
    run(sim, 30);
    for (let y = 8; y < 12; y++)
      for (let x = 0; x < 12; x++) expect(grid.get(x, y)).toBe(Element.Stone);
  });
});
