import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { CELL_OF, Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Simulation, type ReactionKind } from "../src/core/simulation";
import { Battle, GRID_REACTION_NAMES, type BattleEvent } from "../src/game/battle/battle";
import type { EnemyKind } from "../src/game/battle/enemies";
import type { Aura, ReactionName } from "../src/game/battle/reactions";
import type { WeaponElement } from "../src/game/battle/weapons";
import { DEFAULT_LEVEL, LEVELS, type LevelDef } from "../src/game/campaign/levels";
import { Effects } from "../src/gfx/effects";

// Wherever two elements meet, on an enemy or on the field, their reaction happens and is seen.

const PAIRS: readonly [Aura, Aura, ReactionName][] = [
  ["fire", "water", "Vaporize"],
  ["fire", "electro", "Overloaded"],
  ["fire", "ice", "Melt"],
  ["water", "electro", "Electro-Charged"],
  ["water", "ice", "Freeze"],
  ["electro", "ice", "Shatter"],
];

function arena(level: LevelDef = { ...DEFAULT_LEVEL, roster: ["herald"], attacks: ["bolt"] }) {
  const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
  const battle = new Battle(grid, 4, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.attackSteps = 1_000_000;
  battle.enemy.hp = battle.enemy.maxHp = 100_000;
  battle.drainEvents();
  return battle;
}

const named = (events: readonly BattleEvent[]): string[] =>
  events.flatMap((e) => (e.kind === "reaction" ? [e.name] : []));

function hit(
  battle: Battle,
  element: WeaponElement,
  amount = 10,
): { names: string[]; hurt: number } {
  const before = battle.enemy.hp;
  battle.strikeEnemy(element, amount);
  return { names: named(battle.drainEvents()), hurt: before - battle.enemy.hp };
}

describe("two elements on an enemy", () => {
  for (const [a, b, name] of PAIRS) {
    for (const [first, second] of [
      [a, b],
      [b, a],
    ] as const) {
      it(`${second} on ${first} is ${name}`, () => {
        const battle = arena();
        hit(battle, first);
        const { names, hurt } = hit(battle, second);
        expect(names).toEqual([name]);
        expect(hurt).toBeGreaterThan(10 + CONFIG.battle.reactionFlat);
      });
    }
  }

  it("Geo crystallizes every element", () => {
    for (const aura of ["fire", "water", "electro", "ice"] as const) {
      const battle = arena();
      hit(battle, aura);
      expect(hit(battle, "geo").names).toEqual(["Crystallize"]);
    }
  });
});

describe("an enemy locked in ice is ice", () => {
  const frozen = (): Battle => {
    const battle = arena();
    hit(battle, "water");
    expect(hit(battle, "ice").names).toEqual(["Freeze"]);
    expect(battle.enemy.frozen).toBeGreaterThan(0);
    return battle;
  };

  it("Pyro melts it out at once, and it stays dazed as long as the ice would have held it", () => {
    const battle = frozen();
    const left = battle.enemy.frozen;
    const { names, hurt } = hit(battle, "fire");
    expect(names).toEqual(["Melt"]);
    expect(hurt).toBeCloseTo(
      10 * CONFIG.battle.reactionMultiplier.melt + CONFIG.battle.reactionFlat,
      0,
    );
    expect(battle.enemy.frozen).toBe(0);
    expect(battle.enemy.stun).toBe(left);
  });

  it("Electro shatters the ice and Geo crystallizes it", () => {
    for (const [element, name] of [
      ["electro", "Shatter"],
      ["geo", "Crystallize"],
    ] as const) {
      const battle = frozen();
      expect(hit(battle, element).names).toEqual([name]);
      expect(battle.enemy.frozen).toBe(0);
    }
  });

  it("the ice is used up: the next Pyro hit does not melt it again", () => {
    const battle = frozen();
    hit(battle, "fire");
    expect(hit(battle, "fire").names).toEqual([]);
  });

  it("more cold or water leaves it frozen", () => {
    for (const element of ["ice", "water"] as const) {
      const battle = frozen();
      hit(battle, element);
      expect(battle.enemy.frozen).toBeGreaterThan(0);
    }
  });
});

describe("an enemy that shocks still run through is charged", () => {
  it("reacts with Pyro and Cryo, which use the charge up", () => {
    for (const [element, name] of [
      ["fire", "Overloaded"],
      ["ice", "Shatter"],
    ] as const) {
      const battle = arena();
      hit(battle, "water");
      hit(battle, "electro");
      expect(battle.enemy.charged).toBeGreaterThan(0);
      expect(battle.enemy.aura).toBeNull();
      expect(hit(battle, element).names).toEqual([name]);
      expect(battle.enemy.charged).toBe(0);
    }
  });
});

describe("the Ice Dragon", () => {
  const dragon = (): Battle => {
    const level = LEVELS.find((l) => l.boss?.kind === ("dragon" as EnemyKind))!;
    const battle = arena({ ...level, waves: 1, roster: ["dragon"] });
    expect(battle.enemy.kind).toBe("dragon");
    return battle;
  };

  it("is ice: Pyro melts it and Electro shatters it", () => {
    expect(hit(dragon(), "fire").names).toEqual(["Melt"]);
    expect(hit(dragon(), "electro").names).toEqual(["Shatter"]);
  });

  it("cannot be frozen, so water never says it was", () => {
    const battle = dragon();
    expect(hit(battle, "water").names).toEqual([]);
    expect(battle.enemy.frozen).toBe(0);
    expect(battle.enemy.aura).toBe("ice");
  });
});

/** A block of one element beside a block of another, under a lid so that nothing drifts away. */
function field(left: Aura, right: Aura): { sim: Simulation; grid: Grid } {
  const grid = new Grid(40, 30);
  for (let x = 0; x < 40; x++) for (const y of [4, 25]) grid.set(x, y, Element.Stone);
  for (let y = 5; y < 25; y++) {
    for (let x = 8; x < 20; x++) grid.set(x, y, CELL_OF[left]);
    for (let x = 20; x < 32; x++) grid.set(x, y, CELL_OF[right]);
  }
  return { sim: new Simulation(grid, 3), grid };
}

describe("two elements on the field", () => {
  for (const [a, b, name] of PAIRS) {
    it(`painted ${a} beside painted ${b} is ${name}`, () => {
      const { sim } = field(a, b);
      const seen = new Set<ReactionKind>();
      for (let i = 0; i < 90; i++) {
        sim.step();
        for (const e of sim.drainEvents()) seen.add(e.kind);
      }
      expect([...seen].map((k) => GRID_REACTION_NAMES[k])).toContain(name);
    });

    it(`${name} on the field has a name and a blast of its own`, () => {
      const kind = (Object.keys(GRID_REACTION_NAMES) as ReactionKind[]).find(
        (k) => GRID_REACTION_NAMES[k] === name,
      )!;
      const effects = new Effects();
      const battle = arena();
      effects.handleReaction({ kind, x: 70, y: 50, size: 3 });
      effects.step(battle);
      expect(effects.numbers.list.map((n) => n.reaction)).toEqual([name]);
      // The same one a moment later is not said again.
      effects.handleReaction({ kind, x: 72, y: 50, size: 3 });
      effects.step(battle);
      expect(effects.numbers.list).toHaveLength(1);
    });
  }

  it("a stroke of fire melts through a wall of ice, and Melt is all that happens", () => {
    const grid = new Grid(40, 40);
    for (let x = 0; x < 40; x++) grid.set(x, 38, Element.Stone);
    for (let y = 18; y < 38; y++) for (let x = 20; x < 25; x++) grid.set(x, y, Element.Ice);
    for (let y = 18; y < 38; y++) for (let x = 14; x < 20; x++) grid.set(x, y, Element.Fire);
    const sim = new Simulation(grid, 3);
    const kinds: ReactionKind[] = [];
    for (let i = 0; i < 60; i++) {
      sim.step();
      kinds.push(...sim.drainEvents().map((e) => e.kind));
    }
    expect(new Set(kinds)).toEqual(new Set(["melt"]));
    expect(grid.count(Element.Ice)).toBeLessThan(50); // of 100
  });
});

describe("a drawn shape and the paint it passes through", () => {
  const through = (
    element: WeaponElement,
    paint: Aura,
  ): { kinds: Set<ReactionKind>; left: number; painted: number } => {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const battle = new Battle(grid, 4, { ...DEFAULT_LEVEL, roster: ["herald"], attacks: ["bolt"] });
    const sim = new Simulation(grid, 9);
    sim.floorY = battle.groundY;
    battle.start();
    battle.skipEntrance();
    battle.enemy.attackSteps = 1_000_000;
    let painted = 0;
    for (let y = battle.groundY - 45; y < battle.groundY; y++) {
      for (let x = 95; x < 101; x++, painted++) grid.set(x, y, CELL_OF[paint]);
    }
    battle.conjure("circle", element, 60, battle.groundY - 25, 14, 14);
    const kinds = new Set<ReactionKind>();
    for (let i = 0; i < 70; i++) {
      sim.step();
      const events = sim.drainEvents();
      for (const e of events) kinds.add(e.kind);
      battle.update(events);
    }
    return { kinds, left: grid.count(CELL_OF[paint]), painted };
  };

  it("a ball of fire melts its way through a wall of ice", () => {
    const { kinds, left, painted } = through("fire", "ice");
    expect(kinds).toContain("melt");
    expect(left).toBeLessThan(painted * 0.75);
  });

  it("a ball of sparks shatters ice, and one of ice leaves the wall alone", () => {
    expect(through("electro", "ice").kinds).toContain("shatter");
    const same = through("ice", "ice");
    expect(same.kinds.size).toBe(0);
    expect(same.left).toBe(same.painted);
  });

  it("a ball of stone passes without a reaction", () => {
    expect(through("geo", "ice").kinds.size).toBe(0);
  });
});
