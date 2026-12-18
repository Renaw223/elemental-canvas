import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { ATTACKS, type AttackKind } from "../src/game/battle/attacks";
import { BEAM_STEPS, Battle, type BattleEvent } from "../src/game/battle/battle";
import { ENEMIES, attackPool, type EnemyKind } from "../src/game/battle/enemies";
import { DEFAULT_LEVEL, LEVELS, waveKinds, type LevelDef } from "../src/game/campaign/levels";
import { PARTY } from "../src/game/party/characters";
import { WEAPONS } from "../src/game/battle/weapons";

/** A started battle with one kind of enemy that never fires on its own. */
function arena(kind: EnemyKind = "herald", attacks: AttackKind[] = ["bolt"]): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, attacks, roster: [kind], maxVolley: 1 };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 5, level);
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

/** Puts the hero right in front of the enemy, where a sword or hammer can reach. */
function walkUpToEnemy(battle: Battle): void {
  // A herald backs away from a hero that comes close, so stand where it will end up.
  const e = battle.enemy;
  battle.hero.x = (e.kind === "herald" ? e.anchorX : e.rect.x) - 22;
}

describe("Weapons", () => {
  it("gives every party member a weapon that suits their element", () => {
    for (const c of PARTY) {
      expect(c.weapon.id).toBe(c.id);
      expect(WEAPONS[c.id]).toBe(c.weapon);
      expect(c.weapon.damage).toBeGreaterThan(0);
      expect(c.weapon.combo.length).toBeGreaterThanOrEqual(3);
    }
    expect(WEAPONS.pyro.melee).toBe(true);
    expect(WEAPONS.geo.melee).toBe(true);
    expect(WEAPONS.hydro.melee).toBe(false);
    expect(WEAPONS.electro.melee).toBe(false);
  });

  it("a melee weapon does nothing until the hero walks up to the enemy", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.pyro);
    const start = battle.enemy.hp;
    run(battle, 180);
    expect(battle.enemy.hp).toBe(start);
    walkUpToEnemy(battle);
    const events = run(battle, 180);
    expect(battle.enemy.hp).toBeLessThan(start);
    expect(events.some((e) => e.kind === "heroAttack")).toBe(true);
    expect(battle.enemy.aura).toBe("fire");
  });

  it("a ranged weapon shoots from where the hero stands, with no tapping", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.hydro);
    const start = battle.enemy.hp;
    let shotsSeen = 0;
    for (let i = 0; i < 240; i++) {
      battle.update([]);
      shotsSeen = Math.max(shotsSeen, battle.shots.length);
    }
    expect(shotsSeen).toBeGreaterThan(0);
    expect(battle.enemy.hp).toBeLessThan(start);
    expect(battle.enemy.aura).toBe("water");
  });

  it("the electro orb curves toward an enemy that moves", () => {
    const battle = arena("wisp");
    battle.setWeapon(WEAPONS.electro);
    const start = battle.enemy.hp;
    run(battle, 600);
    expect(battle.enemy.hp).toBeLessThan(start);
  });

  it("swapping weapons reacts: water then fire is a Vaporize", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.hydro);
    run(battle, 120);
    expect(battle.enemy.aura).toBe("water");
    battle.setWeapon(WEAPONS.pyro);
    walkUpToEnemy(battle);
    const events = run(battle, 150);
    const reacted = events.some((e) => e.kind === "damage" && e.reaction === "Vaporize");
    expect(reacted).toBe(true);
  });

  it("the maul crystallizes an enemy that carries an aura", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.hydro);
    run(battle, 120);
    battle.setWeapon(WEAPONS.geo);
    walkUpToEnemy(battle);
    const events = run(battle, 150);
    expect(events.some((e) => e.kind === "damage" && e.reaction === "Crystallize")).toBe(true);
  });

  it("a stunned hero does not attack", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.pyro);
    walkUpToEnemy(battle);
    battle.hero.stagger = 200;
    const start = battle.enemy.hp;
    run(battle, 150);
    expect(battle.enemy.hp).toBe(start);
  });

  it("melee heroes may walk up to the enemy, ranged ones keep their distance", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.pyro);
    const melee = battle.heroBounds.max;
    battle.setWeapon(WEAPONS.hydro);
    const ranged = battle.heroBounds.max;
    expect(melee).toBeGreaterThan(ranged);
    expect(battle.enemy.rect.x - melee).toBeLessThan(CONFIG.battle.heroReach);
    expect(battle.enemy.rect.x - ranged).toBeGreaterThanOrEqual(CONFIG.battle.heroReach);
    battle.hero.dir = 1;
    run(battle, 600);
    expect(battle.hero.x).toBeLessThanOrEqual(ranged);
  });

  it("a high enemy is out of reach of a sword until the hero jumps", () => {
    const battle = arena("herald");
    battle.setWeapon(WEAPONS.pyro);
    const r = battle.enemy.rect;
    r.y = battle.groundY - r.h - 34; // its feet are 34 cells above the ground
    battle.hero.x = r.x - 16;
    const start = battle.enemy.hp;
    run(battle, 120);
    expect(battle.enemy.hp).toBe(start);
    const events: BattleEvent[] = [];
    for (let i = 0; i < 20; i++) {
      battle.hero.lift = 9; // in the air
      battle.update([]);
      events.push(...battle.drainEvents());
    }
    expect(events.some((e) => e.kind === "heroAttack")).toBe(true);
  });
});

describe("Hero hits", () => {
  it("a shape that touches the hero knocks it back, and the hero is not a shield", () => {
    const battle = arena();
    battle.hero.x = 80;
    battle.enemy.nextAttack = "bolt";
    battle.enemy.attackSteps = 1;
    battle.update([]);
    expect(battle.projectiles).toHaveLength(1);
    battle.enemy.attackSteps = 1_000_000;
    // Put the bolt right at the hero.
    const p = battle.projectiles[0]!;
    p.x = battle.hero.x + 6;
    p.y = battle.groundY - 8;
    const before = battle.hero.x;
    const events = run(battle, 3);
    expect(events.some((e) => e.kind === "heroHurt")).toBe(true);
    expect(battle.hero.stagger).toBeGreaterThan(0);
    expect(battle.hero.x).toBeLessThan(before);
    expect(battle.projectiles).toHaveLength(1); // it flew on
  });

  it("jumping clears a rolling wheel", () => {
    const battle = arena("brute", ["wheel"]);
    battle.enemy.nextAttack = "wheel";
    battle.enemy.attackSteps = 1;
    battle.hero.x = 90;
    battle.update([]);
    battle.enemy.attackSteps = 1_000_000;
    const wheel = battle.projectiles[0]!;
    expect(wheel.kind).toBe("wheel");
    // The wheel reaches the hero; the hero is high in the air at that moment.
    wheel.x = battle.hero.x + 9;
    battle.hero.lift = 14;
    battle.hero.wantJump = false;
    let hurt = false;
    for (let i = 0; i < 4; i++) {
      battle.hero.lift = 14;
      battle.update([]);
      hurt ||= battle.drainEvents().some((e) => e.kind === "heroHurt");
    }
    expect(hurt).toBe(false);
  });
});

describe("Enemy kinds", () => {
  it("has eight bosses with a trait and a signature attack each, and seven servants", () => {
    const defs = Object.values(ENEMIES);
    const bosses = defs.filter((d) => d.trait);
    expect(bosses).toHaveLength(8);
    expect(defs).toHaveLength(15);
    expect(new Set(bosses.map((d) => d.trait)).size).toBe(8);
    expect(new Set(bosses.map((d) => d.signature)).size).toBe(8);
    expect(bosses.every((d) => d.signature)).toBe(true);
    expect(new Set(bosses.map((d) => d.move)).size).toBe(7);
    expect(new Set(defs.map((d) => `${d.w}x${d.h}`)).size).toBeGreaterThan(11);
    for (const d of defs) if (!d.trait) expect(d.serves).toBeDefined();
    for (const def of Object.values(ENEMIES)) {
      expect(def.name).toMatch(/^[A-Za-z ]+$/);
      expect(def.tagline).toMatch(/^[A-Za-z ]+$/);
    }
  });

  it("an enemy only throws what the level has unlocked, falling back to the level's list", () => {
    expect(attackPool(ENEMIES.brute, ["bolt", "slam", "wheel"])).toEqual(["slam", "wheel"]);
    expect(attackPool(ENEMIES.brute, ["triangle"])).toEqual(["triangle"]);
  });

  it("every enemy in every level has something to throw", () => {
    for (const level of LEVELS) {
      expect(level.roster.length).toBeGreaterThan(0);
      for (const kind of level.roster.flatMap(waveKinds)) {
        const pool = attackPool(ENEMIES[kind], level.attacks);
        expect(pool.length).toBeGreaterThan(0);
        for (const a of pool) expect(level.attacks).toContain(a);
      }
    }
  });

  it("shows every kind somewhere in the journey, and mixes them within a level", () => {
    const seen = new Set(
      LEVELS.flatMap((l) => [...l.roster.flatMap(waveKinds), ...(l.boss ? [l.boss.kind] : [])]),
    );
    expect(seen.size).toBe(Object.keys(ENEMIES).length);
    expect(
      LEVELS.filter((l) => new Set(l.roster.flatMap(waveKinds)).size >= 2).length,
    ).toBeGreaterThanOrEqual(5);
  });

  it("spawns the kind the level lists for each wave, with its own size and health", () => {
    const level: LevelDef = {
      ...DEFAULT_LEVEL,
      waves: 3,
      roster: ["wisp", "brute", "phantom"],
      attacks: ["bolt", "wheel", "star"],
    };
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 3, level);
    expect(battle.enemy.kind).toBe("wisp");
    expect(battle.enemy.rect.w).toBe(ENEMIES.wisp.w);
    const wispHp = battle.enemy.maxHp;
    battle.wave = 2;
    (battle as unknown as { spawnWave(): void }).spawnWave();
    expect(battle.enemy.kind).toBe("brute");
    expect(battle.enemy.rect.h).toBe(ENEMIES.brute.h);
    expect(battle.enemy.maxHp).toBeGreaterThan(wispHp);
  });

  it("the wisp flies a loop: it changes both height and position", () => {
    const battle = arena("wisp");
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (let i = 0; i < 600; i++) {
      battle.update([]);
      xs.add(battle.enemy.rect.x);
      ys.add(battle.enemy.rect.y);
    }
    expect(xs.size).toBeGreaterThan(20);
    expect(ys.size).toBeGreaterThan(8);
    expect(battle.enemy.rect.x).toBeLessThan(CONFIG.grid.width);
  });

  it("the brute marches toward the shrine and stops at a distance", () => {
    const battle = arena("brute");
    const start = battle.enemy.rect.x;
    run(battle, 600);
    expect(battle.enemy.rect.x).toBeLessThan(start - 10);
    run(battle, 6000);
    const stop = battle.shrine.x + battle.shrine.w + 50;
    expect(battle.enemy.rect.x).toBeGreaterThanOrEqual(stop - 1);
    expect(battle.enemy.rect.x).toBeLessThanOrEqual(stop + 1);
  });

  it("the brute stomps a hero who stands against it", () => {
    const battle = arena("brute");
    battle.setWeapon(WEAPONS.pyro);
    battle.hero.x = battle.enemy.rect.x - 12;
    const events = run(battle, 30);
    expect(events.some((e) => e.kind === "heroHurt")).toBe(true);
  });

  it("the phantom blinks away, cannot be hurt meanwhile, and returns somewhere else", () => {
    const battle = arena("phantom");
    const home = battle.enemy.rect.x;
    let gone = false;
    let moved = false;
    for (let i = 0; i < 2000 && !(gone && moved); i++) {
      battle.update([]);
      battle.drainEvents();
      battle.enemy.attackSteps = 1_000_000;
      if (battle.enemy.vanish > 0 && !gone) {
        gone = true;
        const hp = battle.enemy.hp;
        battle.strikeEnemy("fire", 500);
        expect(battle.enemy.hp).toBe(hp);
        expect(battle.targetable).toBe(false);
      }
      if (gone && battle.enemy.vanish === 0 && battle.enemy.rect.x !== home) moved = true;
    }
    expect(gone).toBe(true);
    expect(moved).toBe(true);
    expect(battle.targetable).toBe(true);
  });

  it("a vanished phantom holds its fire", () => {
    const battle = arena("phantom");
    battle.enemy.vanish = 20;
    battle.enemy.attackSteps = 1;
    run(battle, 10);
    expect(battle.projectiles).toHaveLength(0);
    run(battle, 20);
    expect(battle.projectiles.length).toBeGreaterThan(0);
  });
});

describe("Nova fan", () => {
  it("throws nine small bolts in a fan, one angle step apart", () => {
    const battle = arena("wisp", ["nova"]);
    battle.enemy.nextAttack = "nova";
    battle.enemy.attackSteps = 1;
    battle.update([]);
    const shots = battle.projectiles.filter((p) => p.kind === "nova");
    expect(shots).toHaveLength(9);
    const angles = shots.map((p) => p.angle).sort((a, b) => a - b);
    for (let i = 1; i < angles.length; i++) expect(angles[i]! - angles[i - 1]!).toBeCloseTo(0.05);
  });

  it("some of the fan reaches the shrine", () => {
    const battle = arena("wisp", ["nova"]);
    battle.enemy.nextAttack = "nova";
    battle.enemy.attackSteps = 1;
    run(battle, 1);
    battle.enemy.attackSteps = 1_000_000; // one fan only
    run(battle, 400);
    expect(battle.baseHp).toBeLessThan(CONFIG.base.hp);
    expect(battle.baseHp).toBeGreaterThan(CONFIG.base.hp - ATTACKS.nova.damage * 9);
  });
});

describe("Bouncing star", () => {
  it("bounces along the ground before it arrives", () => {
    const battle = arena("wisp", ["star"]);
    battle.enemy.nextAttack = "star";
    battle.enemy.attackSteps = 1;
    battle.update([]);
    const star = battle.projectiles.find((p) => p.kind === "star")!;
    let bounces = 0;
    let wasDown = true;
    for (let i = 0; i < 400 && battle.projectiles.includes(star); i++) {
      const before = star.vy;
      battle.update([]);
      if (before > 0 && star.vy < 0 && wasDown) bounces++;
      wasDown = star.vy > 0;
    }
    expect(bounces).toBeGreaterThanOrEqual(2);
  });

  it("bursts on a wall instead of flying through it", () => {
    const battle = arena("wisp", ["star"]);
    const x = battle.shrine.x + battle.shrine.w + 40;
    for (let y = 0; y < battle.groundY; y++) {
      for (let dx = 0; dx < 3; dx++) battle.grid.set(x + dx, y, Element.Stone);
    }
    battle.enemy.nextAttack = "star";
    battle.enemy.attackSteps = 1;
    run(battle, 2);
    battle.enemy.attackSteps = 1_000_000; // only this one star
    run(battle, 500);
    expect(battle.baseHp).toBe(CONFIG.base.hp);
    expect(battle.projectiles.filter((p) => p.kind === "star")).toHaveLength(0);
  });
});

describe("Sweeping beam", () => {
  it("sweeps down across the shrine for a fixed time, then ends", () => {
    const battle = arena("phantom", ["beam"]);
    battle.enemy.nextAttack = "beam";
    battle.enemy.attackSteps = 1;
    battle.update([]);
    const beam = battle.projectiles.find((p) => p.kind === "beam")!;
    const first = beam.angle;
    let steps = 0;
    while (battle.projectiles.includes(beam) && steps < 200) {
      battle.update([]);
      steps++;
    }
    expect(steps).toBeLessThanOrEqual(BEAM_STEPS);
    expect(Math.abs(beam.angle - first)).toBeGreaterThan(0.15); // it turned
    expect(battle.baseHp).toBeLessThan(CONFIG.base.hp);
  });

  it("burns a slit through a wall instead of being stopped for good", () => {
    const battle = arena("phantom", ["beam"]);
    const x = battle.shrine.x + battle.shrine.w + 30;
    for (let y = 0; y < battle.groundY; y++) {
      for (let dx = 0; dx < 4; dx++) battle.grid.set(x + dx, y, Element.Stone);
    }
    const countStone = () => {
      let n = 0;
      for (let y = 0; y < battle.groundY; y++) {
        for (let dx = 0; dx < 4; dx++) if (battle.grid.get(x + dx, y) === Element.Stone) n++;
      }
      return n;
    };
    const before = countStone();
    battle.enemy.nextAttack = "beam";
    battle.enemy.attackSteps = 1;
    run(battle, BEAM_STEPS + 5);
    expect(countStone()).toBeLessThan(before);
    expect(countStone()).toBeGreaterThan(0); // not the whole wall
  });

  it("hurts a hero caught in the beam", () => {
    const battle = arena("phantom", ["beam"]);
    battle.hero.x = battle.shrine.x + battle.shrine.w + 12;
    battle.enemy.nextAttack = "beam";
    battle.enemy.attackSteps = 1;
    const events = run(battle, BEAM_STEPS + 5);
    expect(events.some((e) => e.kind === "heroHurt")).toBe(true);
  });
});
