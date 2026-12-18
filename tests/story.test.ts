import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { ENTER_STEPS, FALL_STEPS, Battle, type BattleEvent } from "../src/game/battle/battle";
import { ENEMIES, type EnemyKind } from "../src/game/battle/enemies";
import { DEFAULT_LEVEL, LEVELS, type LevelDef } from "../src/game/campaign/levels";
import { defeatPose, enterPose } from "../src/game/battle/motion";

const KINDS: EnemyKind[] = ["herald", "wisp", "brute", "phantom"];

/** A started battle, with the entrance still to come. */
function fresh(kind: EnemyKind = "herald", waves = 2): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, roster: [kind], waves };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 3, level);
  battle.start();
  return battle;
}

function run(battle: Battle, steps: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < steps; i++) {
    battle.update([]);
    events.push(...battle.drainEvents());
  }
  return events;
}

describe("Entrance", () => {
  it("an enemy arrives first, and holds its fire until it has arrived", () => {
    const battle = fresh();
    const wait = battle.enemy.attackSteps;
    expect(battle.enemy.enter).toBe(ENTER_STEPS);
    run(battle, ENTER_STEPS - 1);
    expect(battle.enemy.attackSteps).toBe(wait); // the timer did not run while it arrived
    run(battle, 11);
    expect(battle.enemy.enter).toBe(0);
    expect(battle.enemy.attackSteps).toBe(wait - 11); // it counts down once it is here
  });

  it("every kind comes from off to the side or fades in, and ends in place", () => {
    for (const kind of KINDS) {
      const start = enterPose(kind, 1);
      const end = enterPose(kind, 0);
      expect(end).toEqual({ dx: 0, dy: 0, rot: 0, alpha: 1 });
      if (kind === "phantom") expect(start.alpha).toBe(0);
      else expect(start.dx).toBeGreaterThan(50);
    }
  });

  it("each kind arrives in its own way", () => {
    const half = KINDS.map((k) => JSON.stringify(enterPose(k, 0.5)));
    expect(new Set(half).size).toBe(KINDS.length);
    expect(enterPose("wisp", 1).dy).toBeLessThan(-20); // swoops down from above
  });

  it("a phantom appears in a ring of light", () => {
    const events = run(fresh("phantom"), 3);
    expect(events.some((e) => e.kind === "enemyBlink" && e.appear)).toBe(true);
  });

  it("the new wave starts a new entrance", () => {
    const battle = fresh();
    battle.skipEntrance();
    battle.enemy.hp = 0;
    run(battle, Math.round(CONFIG.battle.intermissionSec * CONFIG.loop.simHz) + 5);
    expect(battle.wave).toBe(2);
    expect(battle.enemy.enter).toBeGreaterThan(ENTER_STEPS - 8);
  });
});

describe("Falling apart", () => {
  it("a defeated enemy takes time to fall, then the next wave comes", () => {
    const battle = fresh();
    battle.skipEntrance();
    battle.enemy.hp = 0;
    run(battle, 1);
    expect(battle.phase).toBe("intermission");
    run(battle, 20);
    expect(battle.fallen).toBeGreaterThan(15);
    expect(battle.fallen).toBeLessThan(FALL_STEPS);
    run(battle, Math.round(CONFIG.battle.intermissionSec * CONFIG.loop.simHz));
    expect(battle.fallen).toBeLessThan(5); // reset for the new enemy
  });

  it("the fall is shorter than the pause between waves, so nothing is cut off", () => {
    expect(FALL_STEPS).toBeLessThanOrEqual(CONFIG.battle.intermissionSec * CONFIG.loop.simHz);
  });

  it("every kind ends up nearly gone, and each falls differently", () => {
    for (const kind of KINDS) {
      expect(defeatPose(kind, 0, 20).alpha).toBeGreaterThan(0.2);
      expect(defeatPose(kind, 1, 20).alpha).toBeLessThan(0.05);
    }
    const mid = KINDS.map((k) => JSON.stringify(defeatPose(k, 0.5, 20)));
    expect(new Set(mid).size).toBe(KINDS.length);
    expect(defeatPose("herald", 0.9, 20).dy).toBeGreaterThan(10); // drops to the ground
    expect(defeatPose("wisp", 0.5, 20).rot).toBeGreaterThan(1); // spirals
    expect(defeatPose("phantom", 0.9, 20).dy).toBeLessThan(0); // drifts up
  });

  it("the hero hops for joy when the enemy falls", () => {
    const battle = fresh();
    battle.skipEntrance();
    battle.enemy.hp = 0;
    run(battle, 6);
    expect(battle.hero.lift).toBeGreaterThan(0);
  });
});

describe("The herald keeps its distance", () => {
  it("backs away from a hero that comes close and steps forward again when it leaves", () => {
    const battle = fresh("herald", 1);
    battle.skipEntrance();
    battle.enemy.attackSteps = 1_000_000;
    const home = battle.enemy.anchorX;
    battle.hero.x = home - 22; // right up to it
    run(battle, 150);
    expect(battle.enemy.rect.x).toBe(home);
    battle.hero.x = battle.heroBounds.min; // far away
    run(battle, 150);
    expect(battle.enemy.rect.x).toBeLessThan(home);
    expect(battle.enemy.rect.x).toBeGreaterThanOrEqual(home - 6);
  });

  it("the other kinds do not back away", () => {
    for (const kind of ["wisp", "phantom"] as const) {
      const battle = fresh(kind, 1);
      battle.skipEntrance();
      battle.enemy.attackSteps = 1_000_000;
      const x = battle.enemy.anchorX;
      battle.hero.x = x - 30;
      run(battle, 60);
      expect(battle.enemy.rect.x).toBeLessThanOrEqual(x + 20);
    }
  });
});

describe("Level stories", () => {
  it("every level has a one line story that fits the banner and an ending", () => {
    for (const level of LEVELS) {
      expect(level.story).toMatch(/^[A-Za-z0-9 !-]+$/);
      expect(level.story.length).toBeLessThanOrEqual(46); // 3 by 5 font, 4 pixels a letter
      expect(level.ending.length).toBeGreaterThan(20);
    }
  });

  it("the stories follow each other and the ice dragon waits at the end", () => {
    expect(new Set(LEVELS.map((l) => l.story)).size).toBe(LEVELS.length);
    expect(LEVELS[LEVELS.length - 1]!.story.toLowerCase()).toContain("dragon");
  });

  it("every level has its own boss, and the last one is the Ice Dragon", () => {
    const bosses = LEVELS.map((l) => l.boss!.kind);
    expect(new Set(bosses).size).toBe(LEVELS.length);
    expect(bosses[bosses.length - 1]).toBe("dragon");
  });

  it("a boss is met once: waves are made of servants, and of slimes before their king", () => {
    const bosses = new Set<string>(LEVELS.map((l) => l.boss!.kind));
    for (const l of LEVELS) {
      for (const kind of l.roster.flat()) {
        if (kind !== "slime") expect(bosses.has(kind), `${l.name}: ${kind}`).toBe(false);
      }
    }
  });

  it("servants only come to a level of the boss they serve, or to a later one", () => {
    LEVELS.forEach((l, i) => {
      for (const kind of l.roster.flat()) {
        const master = ENEMIES[kind].serves;
        if (!master) continue;
        expect(LEVELS.findIndex((m) => m.boss!.kind === master)).toBeLessThanOrEqual(i);
      }
    });
  });

  it("no story or ending uses an em dash", () => {
    for (const level of LEVELS) {
      expect(level.story + level.ending).not.toContain("—");
    }
  });
});
