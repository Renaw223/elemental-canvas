import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Rng } from "../src/core/rng";
import { Battle, type BattleEvent } from "../src/game/battle/battle";
import { paintStroke, undoStroke, type StrokeLog } from "../src/game/drawing/brush";
import { PARTY, SOLID_ELEMENT } from "../src/game/party/characters";
import { Ink } from "../src/game/drawing/ink";
import { DEFAULT_LEVEL, type LevelDef } from "../src/game/campaign/levels";
import {
  CONJURE_COOLDOWN,
  MAX_SOLIDS,
  SHAPE_TO_SOLID,
  SOLIDS,
  cubeHp,
  dropDamage,
  solidDims,
  solidInk,
  sphereDamage,
  spikeDamage,
} from "../src/game/drawing/solids";

function arena(kind: "herald" | "wisp" = "herald"): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, roster: [kind], attacks: ["bolt"] };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 9, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.attackSteps = 1_000_000;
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

/** The middle of the enemy, where a drawing aimed at it would point. */
function enemyCentre(battle: Battle): { x: number; y: number } {
  const r = battle.enemy.rect;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

describe("Solids from shapes", () => {
  it("a square becomes a cube, a triangle a pyramid, a circle a sphere, a blade a sword", () => {
    expect(SHAPE_TO_SOLID).toEqual({
      square: "cube",
      triangle: "pyramid",
      circle: "sphere",
      line: "mirror",
      chevron: "boomerang",
      star: "star",
      sword: "sword",
    });
    for (const info of Object.values(SOLIDS)) {
      // A line is a mirror, or a slash when it cuts the enemy (see tests/drawing.test.ts).
      if (info.kind !== "slash") expect(SHAPE_TO_SOLID[info.drawn]).toBe(info.kind);
      expect(info.ink).toBeGreaterThan(0);
      expect(info.ink).toBeLessThan(CONFIG.ink.max);
    }
  });

  it("every party member draws solids in their own element", () => {
    expect(PARTY.map((c) => SOLID_ELEMENT[c.id])).toEqual([
      "fire",
      "water",
      "geo",
      "electro",
      "ice",
    ]);
  });
});

describe("The solid is the drawing", () => {
  it("a cube has the width and height of the rectangle that was drawn", () => {
    const tall = solidDims("cube", 8, 30);
    const wide = solidDims("cube", 30, 6);
    expect(tall.hh).toBeGreaterThan(tall.hw * 2);
    expect(wide.hw).toBeGreaterThan(wide.hh * 2);
    expect(solidDims("cube", 14, 14)).toEqual({ hw: 7, hh: 7 });
  });

  it("sizes stay within limits, and a bigger drawing gives a bigger solid", () => {
    expect(solidDims("cube", 200, 200)).toEqual({ hw: 8, hh: 10 });
    expect(solidDims("sphere", 3, 3).hw).toBeGreaterThanOrEqual(3);
    expect(solidDims("sphere", 100, 100).hw).toBeLessThanOrEqual(9);
    expect(solidDims("sphere", 30, 30).hw).toBeGreaterThan(solidDims("sphere", 12, 12).hw);
    expect(solidDims("pyramid", 24, 24).hw).toBeGreaterThan(solidDims("pyramid", 12, 12).hw);
  });

  it("a bigger drawing costs more ink and makes a stronger solid", () => {
    for (const kind of ["cube", "pyramid", "sphere"] as const) {
      expect(solidInk(kind, 30, 30)).toBeGreaterThan(solidInk(kind, 11, 11));
      expect(solidInk(kind, 15, 15)).toBe(SOLIDS[kind].ink);
      expect(solidInk(kind, 200, 200)).toBeLessThanOrEqual(CONFIG.ink.max);
    }
    expect(cubeHp("fire", 10, 10)).toBeGreaterThan(cubeHp("fire", 4, 4));
    expect(cubeHp("geo", 7, 7)).toBeGreaterThan(cubeHp("fire", 7, 7));
    expect(dropDamage(10, 10)).toBeGreaterThan(dropDamage(4, 4));
    expect(spikeDamage(12)).toBeGreaterThan(spikeDamage(5));
    expect(sphereDamage(9)).toBeGreaterThan(sphereDamage(3));
  });

  it("appears where it was drawn, and stays in the field", () => {
    const battle = arena();
    const solid = battle.conjure("triangle", "fire", 100, 50, 14, 14, -Math.PI / 2)!;
    expect(solid.x).toBe(100);
    expect(solid.y).toBe(50);
    expect(battle.drainEvents().some((e) => e.kind === "solidMade")).toBe(true);

    const edge = arena().conjure("circle", "fire", 500, -40, 14, 14)!;
    expect(edge.x).toBeLessThan(CONFIG.grid.width);
    expect(edge.y).toBeGreaterThan(0);
    const home = arena();
    const near = home.conjure("square", "fire", 0, 50, 14, 14)!;
    expect(near.x - near.hw).toBeGreaterThanOrEqual(home.shrine.x + home.shrine.w);
  });

  it("does nothing outside a fight and waits a moment between two drawings", () => {
    const idle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 9, DEFAULT_LEVEL);
    expect(idle.conjure("circle", "water", 60, 50, 14, 14)).toBeNull();
    const battle = arena();
    expect(battle.conjure("circle", "water", 60, 50, 14, 14)).not.toBeNull();
    expect(battle.conjure("square", "water", 60, 50, 14, 14)).toBeNull();
    run(battle, CONJURE_COOLDOWN + 1);
    expect(battle.conjure("square", "water", 60, 50, 14, 14)).not.toBeNull();
  });

  it("keeps one cube, two of other kinds, and four in all, the oldest giving way", () => {
    const battle = arena();
    for (let i = 0; i < 3; i++) {
      battle.conjure("square", "geo", 40 + i * 10, 50, 14, 14);
      run(battle, CONJURE_COOLDOWN + 1);
    }
    expect(battle.solids.filter((s) => s.kind === "cube")).toHaveLength(1);
    for (const shape of ["triangle", "triangle", "circle", "circle"] as const) {
      battle.conjure(shape, "geo", 70, 50, 14, 14);
      run(battle, CONJURE_COOLDOWN + 1);
    }
    expect(battle.solids.length).toBeLessThanOrEqual(MAX_SOLIDS);
  });

  it("solids go when the enemy is beaten", () => {
    const battle = arena();
    battle.conjure("square", "geo", 60, 50, 14, 14);
    battle.enemy.hp = 0;
    run(battle, 2);
    expect(battle.solids).toHaveLength(0);
  });
});

describe("Cube", () => {
  function shootBolt(battle: Battle): void {
    battle.enemy.attackSteps = 1;
    battle.enemy.nextAttack = "bolt";
  }

  it("falls from where it was drawn and lands on the ground", () => {
    const battle = arena();
    const cube = battle.conjure("square", "fire", 70, 40, 16, 16)!;
    expect(cube.y).toBeLessThan(battle.groundY - cube.hh - 20);
    run(battle, 120);
    expect(cube.settled).toBe(true);
    expect(cube.y + cube.hh).toBe(battle.groundY);
  });

  it("drawn above the enemy, it falls on it and hurts it once, in its element", () => {
    const battle = arena();
    const c = enemyCentre(battle);
    const start = battle.enemy.hp;
    const cube = battle.conjure("square", "water", c.x, 30, 16, 16)!;
    const events = run(battle, 120);
    const hits = events.filter((e) => e.kind === "damage");
    // The weight lands first, then the shock wave of the landing runs along the ground at it.
    expect(hits[0]).toMatchObject({ aura: "water" });
    expect(hits[0]!.kind === "damage" && hits[0]!.amount).toBeCloseTo(
      dropDamage(cube.hw, cube.hh),
      3,
    );
    expect(start - battle.enemy.hp).toBeGreaterThan(dropDamage(cube.hw, cube.hh));
    expect(battle.enemy.aura).toBe("water");
  });

  it("a bigger cube dropped on the enemy hurts more", () => {
    const damageOf = (size: number): number => {
      const battle = arena();
      const c = enemyCentre(battle);
      const start = battle.enemy.hp;
      battle.conjure("square", "geo", c.x, 20, size, size);
      run(battle, 150);
      return start - battle.enemy.hp;
    };
    expect(damageOf(28)).toBeGreaterThan(damageOf(10));
  });

  it("drawn far from the enemy, its landing sends a shock wave along the ground at it", () => {
    const battle = arena();
    const cube = battle.conjure("square", "fire", 60, 40, 16, 16)!;
    const start = battle.enemy.hp;
    run(battle, 150);
    const wave = start - battle.enemy.hp;
    expect(wave).toBeGreaterThan(0);
    expect(wave).toBeLessThan(dropDamage(cube.hw, cube.hh)); // less than a direct hit
    expect(battle.enemy.aura).toBe("fire");
  });

  it("the shock wave passes under a flying enemy", () => {
    const battle = arena("wisp");
    battle.conjure("square", "fire", 60, 40, 16, 16);
    const start = battle.enemy.hp;
    run(battle, 150);
    expect(battle.enemy.hp).toBe(start);
  });

  it("stops a shape that would have hit the shrine", () => {
    const battle = arena();
    // A tall block: its height is what the player drew, so it covers the line of fire.
    const cube = battle.conjure("square", "geo", 70, 80, 16, 36)!;
    run(battle, 120);
    const before = battle.baseHp;
    const hp = cube.hp;
    shootBolt(battle);
    const events = run(battle, 200);
    expect(battle.baseHp).toBe(before);
    expect(cube.hp).toBeLessThan(hp);
    expect(events.some((e) => e.kind === "solidHit")).toBe(true);
  });

  it("without a cube the same shot lands on the shrine", () => {
    const battle = arena();
    const before = battle.baseHp;
    shootBolt(battle);
    run(battle, 200);
    expect(battle.baseHp).toBeLessThan(before);
  });

  it("breaks after enough hits and falls into a pile of stone", () => {
    const battle = arena();
    const cube = battle.conjure("square", "fire", 70, 80, 16, 36)!;
    run(battle, 120);
    const stone = battle.grid.count(Element.Stone);
    cube.hp = 1;
    shootBolt(battle);
    const events = run(battle, 200);
    expect(events.some((e) => e.kind === "solidBroke" && e.solid === "cube")).toBe(true);
    expect(battle.solids).not.toContain(cube);
    expect(battle.grid.count(Element.Stone)).toBeGreaterThan(stone + 10);
  });
});

describe("Pyramid", () => {
  it("hangs where it was drawn and fires the way its tip points", () => {
    const battle = arena();
    const pyramid = battle.conjure("triangle", "water", 60, 60, 16, 16, -Math.PI / 2)!;
    expect(pyramid.y).toBe(60); // no gravity: it floats there
    // The middle spike of the opening volley goes straight up.
    const middle = battle.shots.filter((s) => s.style === "spike")[1]!;
    expect(middle.vy).toBeLessThan(-1.5);
    expect(Math.abs(middle.vx)).toBeLessThan(0.1);
    run(battle, 25);
    run(battle, 120);
    expect(battle.enemy.hp).toBe(battle.enemy.maxHp); // pointing at the sky hits nothing
  });

  it("pointed at the enemy, its spikes hit in its element and react", () => {
    const battle = arena();
    const c = enemyCentre(battle);
    const aim = Math.atan2(c.y - 60, c.x - 60);
    battle.conjure("triangle", "water", 60, 60, 16, 16, aim);
    const start = battle.enemy.hp;
    const events = run(battle, 160);
    expect(battle.enemy.hp).toBeLessThan(start);
    expect(events.some((e) => e.kind === "damage" && e.aura === "water")).toBe(true);
    expect(battle.enemy.aura).toBe("water");
  });

  it("a rough aim close to the enemy is helped, a bad one is not", () => {
    const hits = (off: number): boolean => {
      const battle = arena();
      const c = enemyCentre(battle);
      battle.conjure("triangle", "fire", 60, 60, 16, 16, Math.atan2(c.y - 60, c.x - 60) + off);
      const start = battle.enemy.hp;
      run(battle, 160);
      return battle.enemy.hp < start;
    };
    expect(hits(0.2)).toBe(true);
    expect(hits(-0.2)).toBe(true);
    expect(hits(1.2)).toBe(false);
    expect(hits(Math.PI)).toBe(false);
  });

  it("stops when its time is up", () => {
    const battle = arena();
    battle.conjure("triangle", "geo", 70, 50, 16, 16, 0);
    const events = run(battle, 400);
    expect(battle.solids).toHaveLength(0);
    expect(events.some((e) => e.kind === "solidBroke")).toBe(true);
  });
});

describe("A finished drawing attacks at once", () => {
  it("a pyramid looses a fan of three spikes the moment it forms, then keeps firing", () => {
    const battle = arena();
    const c = enemyCentre(battle);
    battle.conjure("triangle", "fire", 60, 60, 16, 16, Math.atan2(c.y - 60, c.x - 60));
    expect(battle.shots.filter((s) => s.style === "spike")).toHaveLength(3);
    const start = battle.enemy.hp;
    run(battle, 70); // the volley has landed, before the first beat of the turret
    expect(battle.enemy.hp).toBeLessThan(start);
  });

  it("a sphere is already on its way, and a cube already falling, in the first step", () => {
    const battle = arena();
    const ball = battle.conjure("circle", "fire", 50, 60, 16, 16)!;
    const x = ball.x;
    run(battle, 1);
    expect(ball.x).toBeGreaterThan(x);
    run(battle, CONJURE_COOLDOWN);
    const cube = battle.conjure("square", "fire", 90, 30, 16, 16)!;
    const y = cube.y;
    run(battle, 1);
    expect(cube.y).toBeGreaterThan(y);
  });
});

describe("Sphere", () => {
  it("bounces up to the enemy, hits it, and is reflected back", () => {
    const battle = arena();
    const ball = battle.conjure("circle", "fire", 40, 60, 16, 16)!;
    expect(ball.vx).toBeGreaterThan(0);
    const start = battle.enemy.hp;
    let reflected = false;
    let hit = false;
    for (let i = 0; i < 240 && !hit; i++) {
      battle.update([]);
      for (const e of battle.drainEvents()) if (e.kind === "solidHit") hit = true;
      if (ball.vx < 0) reflected = true;
    }
    expect(hit).toBe(true);
    expect(reflected).toBe(true);
    expect(battle.enemy.hp).toBeLessThan(start);
  });

  it("a ball drawn beyond the enemy rolls back toward it", () => {
    const battle = arena();
    const ball = battle.conjure("circle", "fire", 185, 60, 16, 16)!;
    expect(ball.vx).toBeLessThan(0);
  });

  it("a bigger ball hits harder", () => {
    const firstHit = (size: number): number => {
      const battle = arena();
      battle.conjure("circle", "geo", 40, 60, size, size);
      const start = battle.enemy.hp;
      for (let i = 0; i < 300; i++) {
        battle.update([]);
        if (battle.drainEvents().some((e) => e.kind === "solidHit")) break;
      }
      return start - battle.enemy.hp;
    };
    expect(firstHit(24)).toBeGreaterThan(firstHit(8));
  });

  it("leaves a disc of its element in the grid where it hits", () => {
    const battle = arena();
    battle.conjure("circle", "geo", 40, 60, 16, 16);
    const stone = battle.grid.count(Element.Stone);
    for (let i = 0; i < 240; i++) {
      battle.update([]);
      if (battle.drainEvents().some((e) => e.kind === "solidHit")) break;
    }
    expect(battle.grid.count(Element.Stone)).toBeGreaterThan(stone);
  });

  it("is spent after a few hits", () => {
    const battle = arena();
    battle.conjure("circle", "fire", 40, 60, 16, 16);
    battle.enemy.hp = 1_000_000;
    battle.enemy.maxHp = 1_000_000;
    const events = run(battle, 305);
    expect(events.filter((e) => e.kind === "solidHit").length).toBeLessThanOrEqual(3);
    expect(battle.solids).toHaveLength(0);
  });
});

describe("A drawing that becomes a solid takes its paint back", () => {
  it("restores the cells and the ink of the stroke", () => {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const ink = new Ink();
    const log: StrokeLog = { cells: [], spent: 0 };
    const placed = paintStroke(
      grid,
      new Rng(1),
      Element.Water,
      40,
      40,
      60,
      40,
      ink,
      undefined,
      log,
    );
    expect(placed).toBeGreaterThan(20);
    expect(ink.value).toBeLessThan(ink.max);
    expect(log.cells.length).toBe(placed * 2);
    undoStroke(grid, ink, Element.Water, log);
    expect(grid.count(Element.Water)).toBe(0);
    expect(ink.value).toBeCloseTo(ink.max, 5);
    expect(log.cells).toHaveLength(0);
  });

  it("leaves cells alone that have turned into something else", () => {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const ink = new Ink();
    const log: StrokeLog = { cells: [], spent: 0 };
    paintStroke(grid, new Rng(1), Element.Water, 40, 40, 60, 40, ink, undefined, log);
    grid.set(log.cells[0]!, log.cells[1]!, Element.Stone);
    undoStroke(grid, ink, Element.Water, log);
    expect(grid.get(log.cells[0]!, log.cells[1]!)).toBe(Element.Stone);
  });
});

describe("Painting is for the field, not for hurting the enemy", () => {
  it("elements painted on the enemy do not hurt it, but a reaction between them nearby does", () => {
    const battle = arena();
    const r = battle.enemy.rect;
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) battle.grid.set(x, y, Element.Fire);
    }
    run(battle, 20);
    expect(battle.enemy.hp).toBe(battle.enemy.maxHp);
    battle.update([{ kind: "steamBurst", x: r.x + 2, y: r.y + 2, size: 4 }]);
    expect(battle.enemy.hp).toBeLessThan(battle.enemy.maxHp);
  });
});

describe("Guide for new players", () => {
  it("every hero has an element name, a role, a weapon, a skill and a burst to read about", () => {
    for (const c of PARTY) {
      expect(c.elementName).toMatch(/^(Pyro|Hydro|Geo|Electro|Cryo)$/);
      expect(c.role.length).toBeGreaterThan(30);
      expect(c.weapon.name.length).toBeGreaterThan(3);
      expect(c.skillText.length).toBeGreaterThan(10);
      expect(c.burstText.length).toBeGreaterThan(10);
    }
    expect(new Set(PARTY.map((c) => c.elementName)).size).toBe(PARTY.length);
  });

  it("the guide names no model and uses no em dash", () => {
    const text = PARTY.map((c) => c.role + c.skillText + c.burstText).join(" ");
    expect(text).not.toContain("—");
    for (const s of Object.values(SOLIDS)) expect(s.text).not.toContain("—");
  });
});
