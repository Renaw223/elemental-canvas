import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Rng } from "../src/core/rng";
import { ATTACKS, BODY_ATTACKS, chooseAttack, type AttackKind } from "../src/game/battle/attacks";
import { Battle, type Projectile } from "../src/game/battle/battle";
import { ENEMIES } from "../src/game/battle/enemies";
import { DEFAULT_LEVEL, LEVELS, type LevelDef } from "../src/game/campaign/levels";

const ALL: AttackKind[] = [
  "bolt",
  "triangle",
  "square",
  "wheel",
  "cube",
  "pyramid",
  "nova",
  "star",
  "beam",
];

/** The attacks the levels use: flat shapes and solids, and the body attacks (no lasers). */
const GEOMETRY: AttackKind[] = [
  ...ALL.filter((k) => k !== "nova" && k !== "beam"),
  ...BODY_ATTACKS,
];

/** A battle where the enemy only ever uses one attack. */
function battleWith(kind: AttackKind): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, attacks: [kind], maxVolley: 1 };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 7, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.nextAttack = kind;
  return battle;
}

/** Runs until the enemy fires, then returns the projectiles it threw. */
function fireOnce(battle: Battle): Projectile[] {
  battle.enemy.attackSteps = 1;
  battle.update([]);
  battle.enemy.attackSteps = 1_000_000; // only the one attack, nothing after it
  return [...battle.projectiles];
}

function runSteps(battle: Battle, steps: number): void {
  for (let i = 0; i < steps; i++) battle.update([]);
}

describe("Attack choice", () => {
  it("never repeats the previous attack when there is a choice, and uses only what the level allows", () => {
    const rng = new Rng(1);
    let previous: AttackKind | null = null;
    const seen = new Set<AttackKind>();
    for (let i = 0; i < 200; i++) {
      const next: AttackKind = chooseAttack(["bolt", "square", "cube"], previous, rng);
      expect(next).not.toBe(previous);
      expect(["bolt", "square", "cube"]).toContain(next);
      seen.add(next);
      previous = next;
    }
    expect(seen.size).toBe(3);
    expect(chooseAttack(["bolt"], "bolt", rng)).toBe("bolt");
  });

  it("introduces new shapes level by level, starting with only the orb", () => {
    expect(LEVELS[0]!.attacks).toEqual(["bolt"]);
    const kinds = new Set(LEVELS.flatMap((l) => l.attacks));
    expect([...kinds].sort()).toEqual([...GEOMETRY].sort());
    expect(LEVELS[LEVELS.length - 1]!.attacks.length).toBeGreaterThanOrEqual(5);
  });

  it("the levels play with solid geometry, not lasers: no beam and no nova fan", () => {
    for (const level of LEVELS) {
      expect(level.attacks).not.toContain("beam");
      expect(level.attacks).not.toContain("nova");
    }
    for (const def of Object.values(ENEMIES)) {
      expect(def.attacks).not.toContain("beam");
      expect(def.attacks).not.toContain("nova");
    }
  });

  it("the plain attack is a shaded sphere, not a line", () => {
    expect(ATTACKS.bolt.name).toBe("Shadow Orb");
    expect(ATTACKS.bolt.technique).not.toMatch(/line/i);
  });

  it("names every attack and the graphics technique behind it", () => {
    for (const kind of ALL) {
      expect(ATTACKS[kind].name).toMatch(/^[A-Za-z ]+$/);
      expect(ATTACKS[kind].technique).toMatch(/^[A-Za-z0-9 ]+$/);
      expect(ATTACKS[kind].damage).toBeGreaterThan(0);
    }
  });

  it("starts every wave with the plain bolt so a new player sees it first", () => {
    const level: LevelDef = { ...DEFAULT_LEVEL, attacks: ["wheel", "cube", "bolt"] };
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 2, level);
    expect(battle.enemy.nextAttack).toBe("bolt");
  });
});

describe("Triangle volley", () => {
  it("throws three triangles in a fan, each turned to face its flight", () => {
    const shots = fireOnce(battleWith("triangle"));
    expect(shots).toHaveLength(3);
    expect(new Set(shots.map((s) => s.vy.toFixed(3))).size).toBe(3);
    for (const s of shots) {
      expect(s.kind).toBe("triangle");
      // The triangle's angle matches its direction (angles one full turn apart are the same).
      expect(Math.cos(s.angle - Math.atan2(s.vy, s.vx))).toBeCloseTo(1);
    }
  });
});

describe("Square crush", () => {
  it("falls straight down onto the marked spot and lands on the floor", () => {
    const battle = battleWith("square");
    const target = battle.enemy.nextTargetX;
    const [p] = fireOnce(battle);
    expect(p!.kind).toBe("square");
    expect(p!.x).toBe(target);
    expect(p!.vx).toBe(0);
    runSteps(battle, 200);
    expect(battle.projectiles).toHaveLength(0);
  });

  it("crushes a stone wall under it and hurts the shrine when it lands on it", () => {
    const battle = battleWith("square");
    battle.enemy.nextTargetX = battle.shrine.x + 5;
    const hp = battle.baseHp;
    fireOnce(battle);
    runSteps(battle, 200);
    expect(battle.baseHp).toBe(hp - ATTACKS.square.damage);

    const wall = battleWith("square");
    wall.enemy.nextTargetX = 60;
    for (let y = wall.groundY - 20; y < wall.groundY; y++) {
      for (let x = 56; x <= 64; x++) wall.grid.set(x, y, Element.Stone);
    }
    const before = wall.grid.count(Element.Stone);
    fireOnce(wall);
    runSteps(wall, 200);
    expect(wall.grid.count(Element.Stone)).toBeLessThan(before);
    expect(wall.baseHp).toBe(CONFIG.base.hp);
  });
});

describe("Rolling wheel", () => {
  it("rolls along the ground, turning as it goes, and reaches an unprotected shrine", () => {
    const battle = battleWith("wheel");
    const [p] = fireOnce(battle);
    expect(p!.vy).toBe(0);
    expect(p!.vx).toBeLessThan(0);
    const angle = p!.angle;
    runSteps(battle, 10);
    expect(battle.projectiles[0]!.angle).toBeLessThan(angle);
    const hp = battle.baseHp;
    runSteps(battle, 600);
    expect(battle.baseHp).toBe(hp - ATTACKS.wheel.damage);
  });

  it("chews through a wall, using up its power, and a thick wall stops it", () => {
    const battle = battleWith("wheel");
    // A very thick wall: more stone than the wheel can chew.
    for (let x = 60; x < 100; x++) {
      for (let y = battle.groundY - 14; y < battle.groundY; y++)
        battle.grid.set(x, y, Element.Stone);
    }
    const before = battle.grid.count(Element.Stone);
    fireOnce(battle);
    runSteps(battle, 900);
    const chewed = before - battle.grid.count(Element.Stone);
    expect(chewed).toBeGreaterThanOrEqual(CONFIG.battle.attacks.wheelPower);
    expect(chewed).toBeLessThan(CONFIG.battle.attacks.wheelPower + 80);
    expect(battle.baseHp).toBe(CONFIG.base.hp);
    expect(battle.projectiles).toHaveLength(0);
  });

  it("never digs into the floor", () => {
    const battle = battleWith("wheel");
    const floor = battle.grid.count(Element.Stone);
    fireOnce(battle);
    runSteps(battle, 900);
    expect(battle.grid.count(Element.Stone)).toBe(floor);
  });
});

describe("Cube cannon", () => {
  it("flies in an arc, turning in 3D, and lands on the shrine", () => {
    const battle = battleWith("cube");
    const [p] = fireOnce(battle);
    expect(p!.kind).toBe("cube");
    const startY = p!.y;
    runSteps(battle, 20);
    const mid = battle.projectiles[0]!;
    expect(mid.rotX).toBeGreaterThan(0);
    expect(mid.rotY).toBeGreaterThan(0);
    // It rises first (the arc), so it is higher than where it started.
    expect(mid.y).toBeLessThan(startY);
    const hp = battle.baseHp;
    runSteps(battle, 200);
    expect(battle.baseHp).toBeLessThan(hp);
  });

  it("is stopped by a tall wall in its way", () => {
    const battle = battleWith("cube");
    // As wide as a brush stroke: a fast shot could hop over a wall one cell thin.
    for (let y = 0; y < battle.groundY; y++) {
      for (let x = 78; x <= 82; x++) battle.grid.set(x, y, Element.Stone);
    }
    fireOnce(battle);
    runSteps(battle, 250);
    expect(battle.baseHp).toBe(CONFIG.base.hp);
  });
});

describe("Pyramid rain", () => {
  it("drops three pyramids from the sky", () => {
    const shots = fireOnce(battleWith("pyramid"));
    expect(shots).toHaveLength(3);
    for (const s of shots) {
      expect(s.y).toBeLessThan(0);
      expect(s.vy).toBeGreaterThan(0);
    }
  });

  it("bursts on the ground and never damages the floor", () => {
    const battle = battleWith("pyramid");
    const floor = battle.grid.count(Element.Stone);
    fireOnce(battle);
    runSteps(battle, 400);
    expect(battle.projectiles).toHaveLength(0);
    expect(battle.grid.count(Element.Stone)).toBe(floor);
  });
});

describe("Warning", () => {
  it("announces the chosen attack before it is fired", () => {
    const battle = battleWith("cube");
    battle.enemy.attackSteps = Math.round(CONFIG.battle.warningSec * CONFIG.loop.simHz) + 2;
    battle.drainEvents();
    runSteps(battle, 3);
    const warning = battle.drainEvents().find((e) => e.kind === "warning");
    expect(warning).toMatchObject({ kind: "warning", attack: "cube" });
  });
});
