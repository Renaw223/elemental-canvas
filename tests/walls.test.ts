import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle/battle";
import { DEFAULT_LEVEL, type LevelDef } from "../src/game/campaign/levels";
import {
  CONJURE_COOLDOWN,
  MIRROR_HITS,
  MIRROR_MAX_LENGTH,
  solidDims,
} from "../src/game/drawing/solids";
import { PaintedStone } from "../src/game/drawing/walls";

function arena(): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, roster: ["herald"], attacks: ["bolt"] };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 9, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.attackSteps = 1_000_000;
  return battle;
}

/** Puts a row of stone on the grid and returns its cells as x, y pairs, like a stroke log. */
function row(grid: Grid, y: number, from: number, count: number): number[] {
  const cells: number[] = [];
  for (let x = from; x < from + count; x++) {
    grid.set(x, y, Element.Stone);
    cells.push(x, y);
  }
  return cells;
}

describe("Painted stone", () => {
  it("lets only so much stand: the oldest crumbles first", () => {
    const grid = new Grid(40, 20);
    const stone = new PaintedStone(25);
    expect(stone.add(grid, row(grid, 2, 0, 20))).toEqual([]);
    const crumbled = stone.add(grid, row(grid, 5, 0, 10));
    expect(crumbled).toHaveLength(5 * 2);
    expect(grid.get(0, 2)).toBe(Element.Empty);
    expect(grid.get(5, 2)).toBe(Element.Stone);
    expect(grid.get(9, 5)).toBe(Element.Stone);
    expect(grid.count(Element.Stone)).toBe(25);
  });

  it("does not count stone that was already knocked out", () => {
    const grid = new Grid(40, 20);
    const stone = new PaintedStone(25);
    stone.add(grid, row(grid, 2, 0, 20));
    for (let x = 0; x < 20; x++) grid.set(x, 2, Element.Empty);
    expect(stone.add(grid, row(grid, 5, 0, 25))).toEqual([]);
    expect(stone.count).toBe(25);
  });

  it("keeps a battle's walls within the limit, and never touches the floor", () => {
    const battle = arena();
    const floor = battle.grid.count(Element.Stone);
    for (let k = 0; k < 12; k++) battle.keepStone(row(battle.grid, 20 + k * 3, 60, 50));
    expect(battle.grid.count(Element.Stone) - floor).toBe(CONFIG.battle.maxPaintedStone);
    battle.clearField();
    expect(battle.grid.count(Element.Stone)).toBe(floor);
    expect(battle.keepStone(row(battle.grid, 30, 60, 50))).toEqual([]);
  });
});

describe("A tower the solids cannot bury", () => {
  it("is taller and wider than the biggest cube, and about as tall as the longest mirror", () => {
    const { shrine } = arena();
    const cube = solidDims("cube", 200, 200);
    expect(shrine.h).toBeGreaterThan(cube.hh * 2);
    expect(shrine.w).toBeGreaterThan(cube.hw * 2);
    expect(MIRROR_MAX_LENGTH).toBeLessThanOrEqual(shrine.h);
  });

  it("allows one mirror and one cube at a time", () => {
    const battle = arena();
    for (const shape of ["line", "line", "square", "square"] as const) {
      battle.conjure(shape, "water", 60, 40, 4, 30, Math.PI / 2);
      for (let i = 0; i <= CONJURE_COOLDOWN; i++) battle.update([]);
    }
    expect(battle.solids.filter((s) => s.kind === "mirror")).toHaveLength(1);
    expect(battle.solids.filter((s) => s.kind === "cube")).toHaveLength(1);
  });

  it("shatters a mirror after it turned back a few shots", () => {
    const battle = arena();
    const mirror = battle.conjure("line", "water", 60, 82, 1, 32, Math.PI / 2, [
      { x: 60, y: 99 },
      { x: 60, y: 67 },
    ])!;
    expect(mirror.kind).toBe("mirror");
    let broke = false;
    let turned = 0;
    // The shots come close together, all well within the mirror's few seconds.
    for (let step = 0; step < 260; step++) {
      if (step % 12 === 0 && step < 12 * (MIRROR_HITS + 2)) {
        battle.enemy.nextAttack = "bolt";
        battle.enemy.attackSteps = 1;
        battle.enemy.opening = 0; // no pause between combos here
        battle.enemy.combo = 99;
      }
      battle.update([]);
      if (battle.enemy.attackSteps < 1000) battle.enemy.attackSteps = 1_000_000;
      for (const e of battle.drainEvents()) {
        if (e.kind === "solidHit" && e.solid === "mirror") turned++;
        if (e.kind === "solidBroke" && e.solid === "mirror") broke = true;
      }
    }
    expect(turned).toBe(MIRROR_HITS);
    expect(broke).toBe(true);
    expect(battle.solids.some((s) => s.kind === "mirror")).toBe(false);
  });
});
