import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle/battle";
import { WEAPONS } from "../src/game/battle/weapons";
import { DEFAULT_LEVEL } from "../src/game/campaign/levels";
import {
  boomerangDamage,
  dropDamage,
  shardDamage,
  slashDamage,
  solidDims,
  sphereBlastDamage,
  sphereDamage,
  spikeDamage,
  starDamage,
  swordDamage,
  type SolidKind,
} from "../src/game/drawing/solids";
import { Abilities, BURST_WINDUP_STEPS } from "../src/game/party/abilities";
import { PARTY } from "../src/game/party/characters";

// What each way to hurt an enemy is worth beside the others, without reactions: the weapon by
// itself is steady, a drawing is the heart of the game, a skill is one good drawing for one tap,
// and a burst is a few skills at once.

/** Damage of one drawing of normal size when all of it lands. */
function shape(kind: SolidKind): number {
  const size: Partial<Record<SolidKind, [number, number]>> = {
    boomerang: [12, 12],
    sword: [30, 5],
    pyramid: [18, 18],
    sphere: [14, 14],
  };
  const { hw, hh } = solidDims(kind, ...(size[kind] ?? [16, 16]));
  switch (kind) {
    case "cube":
      return dropDamage(hw, hh) * 1.6; // and its shock wave
    case "pyramid":
      return spikeDamage(hw) * 8; // three at once, then five in five seconds
    case "sphere":
      return sphereDamage(hw) * 2 + sphereBlastDamage(hw);
    case "boomerang":
      return boomerangDamage(hw) * 2;
    case "star":
      return starDamage(hw) + shardDamage(hw) * 2;
    case "sword":
      return swordDamage(hw);
    default:
      return slashDamage(20, true);
  }
}

/** Damage of one skill or burst on one enemy that carries nothing. */
function cast(index: number, burst: boolean): number {
  const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
  const battle = new Battle(grid, 4, { ...DEFAULT_LEVEL, roster: ["herald"], attacks: ["bolt"] });
  const abilities = new Abilities(grid, battle, 9);
  battle.start();
  battle.skipEntrance();
  const e = battle.enemy;
  e.hp = e.maxHp = 1_000_000;
  abilities.select(index);
  abilities.addEnergy(100, index);
  expect(burst ? abilities.useBurst() : abilities.useSkill()).toBe(true);
  for (let i = 0; i < BURST_WINDUP_STEPS + 9 * 60; i++) abilities.update();
  return e.maxHp - e.hp;
}

/** Damage a second of a weapon alone, over whole combos. */
function weaponRate(index: number): number {
  const w = WEAPONS[PARTY[index]!.id];
  const hits = w.combo.reduce((sum, c) => sum + c.power * w.damage, 0);
  const extra = w.finisherDamage * (w.melee ? 1 : 2);
  return (hits + extra) / w.combo.reduce((sum, c) => sum + c.recoverSec, 0);
}

const BIG: readonly SolidKind[] = ["cube", "pyramid", "sphere", "boomerang", "star", "sword"];

describe("the worth of weapon, drawing, skill, and burst", () => {
  it("standing in reach is paid: melee hurts about twice as much as shooting", () => {
    const rate = (melee: boolean): number[] =>
      PARTY.flatMap((c, i) => (WEAPONS[c.id].melee === melee ? [weaponRate(i)] : []));
    expect(Math.min(...rate(true)) / Math.max(...rate(false))).toBeGreaterThan(1.6);
    expect(Math.max(...rate(true)) / Math.min(...rate(false))).toBeLessThan(2.6);
  });

  it("the quick line is the smallest drawing, and none is worth four of another", () => {
    const worth = BIG.map(shape);
    expect(shape("slash")).toBeLessThan(Math.min(...worth) * 0.7);
    expect(Math.max(...worth) / Math.min(...worth)).toBeLessThan(2.5);
  });

  it("a star, the hardest to draw, is worth more than a V or a square", () => {
    expect(shape("star")).toBeGreaterThan(shape("boomerang"));
    expect(shape("star")).toBeGreaterThan(shape("cube"));
  });

  it("a skill that is made to hurt beats a quick line, and stays under the best drawing", () => {
    const best = Math.max(...BIG.map(shape));
    PARTY.forEach((c, i) => {
      const worth = cast(i, false);
      // Marin's is for soaking every enemy.
      if (c.id !== "hydro") expect(worth, c.name).toBeGreaterThan(shape("slash"));
      expect(worth, c.name).toBeLessThan(best);
    });
  });

  it("every burst is worth at least two skills of its hero and more than one normal drawing", () => {
    PARTY.forEach((c, i) => {
      const worth = cast(i, true);
      expect(worth, c.name).toBeGreaterThan(cast(i, false) * 2);
      expect(worth, c.name).toBeGreaterThan(shape("sphere"));
    });
  });
});
