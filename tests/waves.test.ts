import { describe, expect, it } from "vitest";
import { BOSS_LOOP_STEPS, STEPS_PER_BAR, bossNotes } from "../src/audio/musicData";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import {
  BOSS_HP,
  BOSS_SCALE,
  Battle,
  GROUP_HP_SHARE,
  type BattleEvent,
} from "../src/game/battle/battle";
import { ENEMIES, type BossKind, type EnemyKind } from "../src/game/battle/enemies";
import { Ink } from "../src/game/drawing/ink";
import { DEFAULT_LEVEL, LEVELS, type LevelDef, type WaveEntry } from "../src/game/campaign/levels";
import {
  SHAPE_INK_REWARD,
  SOLIDS,
  blastRadius,
  missedShapeInk,
  solidInk,
  starPointsAt,
} from "../src/game/drawing/solids";
import { BOSS_INTRO } from "../src/ui/bossintro";
import { Element } from "../src/core/elements";
import { Simulation } from "../src/core/simulation";
import { PARTY } from "../src/game/party/characters";
import { missedShape } from "../src/game/drawing/gesture";

function fight(roster: WaveEntry[], extra: Partial<LevelDef> = {}): Battle {
  const level: LevelDef = {
    ...DEFAULT_LEVEL,
    roster,
    attacks: ["bolt"],
    waves: roster.length,
    maxVolley: 1,
    ...extra,
  };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 11, level);
  battle.start();
  battle.skipEntrance();
  for (const f of battle.foes) f.attackSteps = 1_000_000;
  battle.drainEvents();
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

const HZ = CONFIG.loop.simHz;

describe("Waves of two", () => {
  it("spawns both enemies of a group, each with a share of the health and its own place", () => {
    const solo = fight(["herald"]);
    const pair = fight([["herald", "slime"]]);
    expect(pair.foes.map((f) => f.kind)).toEqual(["herald", "slime"]);
    const herald = pair.foes[0]!;
    expect(herald.maxHp).toBe(Math.round(solo.enemy.maxHp * GROUP_HP_SHARE));
    // They stand apart, and they never fire at the same moment.
    expect(Math.abs(pair.foes[0]!.rect.x - pair.foes[1]!.rect.x)).toBeGreaterThan(10);
    const fresh = new Battle(new Grid(192, 108), 3, {
      ...DEFAULT_LEVEL,
      roster: [["brute", "wisp"]],
    });
    expect(fresh.foes[0]!.attackSteps).not.toBe(fresh.foes[1]!.attackSteps);
  });

  it("goes on until every enemy of the wave is beaten", () => {
    const battle = fight([["herald", "wisp"], "brute"]);
    const [a, b] = battle.foes;
    a!.hp = 0;
    let events = run(battle, 2);
    expect(events.some((e) => e.kind === "enemyDefeated" && !e.last)).toBe(true);
    expect(battle.phase).toBe("fighting");
    // The focus moves on to the one still standing.
    expect(battle.enemy).toBe(b);
    b!.hp = 0;
    events = run(battle, 2);
    expect(events.some((e) => e.kind === "enemyDefeated" && e.last)).toBe(true);
    expect(battle.phase).toBe("intermission");
  });

  it("has a group wave in most levels, and the slime in the journey", () => {
    const groups = LEVELS.filter((l) => l.roster.some((e) => typeof e !== "string"));
    expect(groups.length).toBeGreaterThanOrEqual(4);
    const kinds = new Set<EnemyKind>(
      LEVELS.flatMap((l) => l.roster.flatMap((e) => (typeof e === "string" ? [e] : [...e]))),
    );
    expect(kinds.has("slime")).toBe(true);
  });

  it("a slime is made of water: it always carries Hydro, which comes back after a reaction", () => {
    const battle = fight(["slime"]);
    const slime = battle.enemy;
    expect(slime.aura).toBe("water");
    battle.strikeEnemy("electro", 5);
    expect(battle.drainEvents().some((e) => e.kind === "reaction")).toBe(true);
    expect(slime.aura).toBeNull();
    run(battle, 4 * HZ);
    expect(slime.aura).toBe("water");
  });
});

describe("Bosses", () => {
  it("every level ends with a boss whose name the pixel font can draw", () => {
    for (const l of LEVELS) {
      expect(l.boss, l.name).toBeDefined();
      expect(l.boss!.title).toMatch(/^[A-Za-z0-9 !-]+$/);
      // The line is page text (the intro card), short enough for one or two rows on a phone.
      expect(l.boss!.line.length).toBeLessThanOrEqual(64);
    }
  });

  it("takes the last wave: bigger, tougher, and announced as a boss", () => {
    const boss = { kind: "brute" as BossKind, title: "Test Brute", line: "Big" };
    const battle = fight(["herald", "wisp"], { boss });
    expect(battle.isBossWave).toBe(false);
    for (const f of battle.foes) f.hp = 0;
    const events = run(battle, Math.round(CONFIG.battle.intermissionSec * HZ) + 5);
    expect(battle.isBossWave).toBe(true);
    const started = events.find((e) => e.kind === "waveStarted");
    expect(started?.kind === "waveStarted" && started.boss).toBe(true);
    const b = battle.enemy;
    expect(b.kind).toBe("brute");
    expect(b.boss).toBe(true);
    expect(b.rect.w).toBe(Math.round(ENEMIES.brute.w * BOSS_SCALE));
    const plain = new Battle(new Grid(192, 108), 1, { ...DEFAULT_LEVEL, roster: ["brute"] });
    const growth = CONFIG.enemy.hpGrowthPerWave;
    expect(b.maxHp).toBeCloseTo(plain.enemy.maxHp * growth * BOSS_HP, -1);
  });

  it("has its own theme: a loop of whole bars, with a tune and drums in every bar", () => {
    expect(BOSS_LOOP_STEPS % STEPS_PER_BAR).toBe(0);
    for (let bar = 0; bar < BOSS_LOOP_STEPS / STEPS_PER_BAR; bar++) {
      const steps = Array.from({ length: STEPS_PER_BAR }, (_, i) => bar * STEPS_PER_BAR + i);
      const tune = steps.flatMap((s) => bossNotes("mid", s)).filter((n) => n.voice === "violin");
      const drums = steps.flatMap((s) => bossNotes("calm", s)).filter((n) => n.voice === "timpani");
      expect(tune.length, `bar ${bar}`).toBeGreaterThan(0);
      expect(drums.length, `bar ${bar}`).toBeGreaterThan(0);
    }
  });

  it("plays its intro beats in order and lets the fight go on soon after", () => {
    const beats = [
      BOSS_INTRO.eyes,
      BOSS_INTRO.rise,
      BOSS_INTRO.light,
      BOSS_INTRO.name,
      BOSS_INTRO.out,
      BOSS_INTRO.end,
    ];
    for (let i = 1; i < beats.length; i++) expect(beats[i]!).toBeGreaterThan(beats[i - 1]!);
    expect(BOSS_INTRO.end).toBeLessThanOrEqual(6000);
    expect(BOSS_INTRO.reducedEnd).toBeLessThan(BOSS_INTRO.end);
  });
});

describe("Reactions take their time", () => {
  it("a pool of water shocked every step does not melt the enemy at once", () => {
    const battle = fight(["herald"]);
    battle.enemy.hp = battle.enemy.maxHp = 10_000;
    const r = battle.enemy.rect;
    const c = CONFIG.battle.electroCharged;
    // A whole second of sparks pouring into a big charged pool right next to the enemy.
    let hits = 0;
    for (let i = 0; i < HZ; i++) {
      battle.update([{ kind: "chainShock", x: r.x, y: r.y + 4, size: 400 }]);
      hits += battle.drainEvents().filter((e) => e.kind === "damage").length;
    }
    const lost = 10_000 - battle.enemy.hp;
    // One shock in the first second (after a short beat), never one per spark.
    expect(hits).toBe(1);
    expect(lost).toBeLessThanOrEqual(c.tickDamage + c.poolBonusMax);
    // The shocks keep coming, one a second, while the charge lasts.
    const events = run(battle, Math.round(c.forSec * HZ));
    const shocks = events.filter((e) => e.kind === "shock").length;
    expect(shocks).toBeGreaterThanOrEqual(2);
    expect(shocks).toBeLessThanOrEqual(Math.ceil(c.forSec / c.everySec));
  });

  it("the first shock waits a short beat, like in action RPGs", () => {
    const battle = fight(["herald"]);
    battle.strikeEnemy("water", 1);
    battle.strikeEnemy("electro", 1);
    battle.drainEvents();
    const first = Math.round(CONFIG.battle.electroCharged.firstSec * HZ);
    expect(run(battle, first - 1).some((e) => e.kind === "shock")).toBe(false);
    expect(run(battle, 2).some((e) => e.kind === "shock")).toBe(true);
  });

  it("other field reactions hurt an enemy at most once per short window", () => {
    const battle = fight(["herald"]);
    battle.enemy.hp = battle.enemy.maxHp = 10_000;
    const r = battle.enemy.rect;
    let hits = 0;
    for (let i = 0; i < HZ; i++) {
      battle.update([
        { kind: "steamBurst", x: r.x, y: r.y + 4, size: 2 },
        { kind: "steamBurst", x: r.x + 2, y: r.y + 6, size: 2 },
      ]);
      hits += battle.drainEvents().filter((e) => e.kind === "damage").length;
    }
    expect(hits).toBeLessThanOrEqual(Math.ceil(1 / CONFIG.battle.gridReactionGapSec.steamBurst));
  });
});

describe("New shapes", () => {
  it("a sphere explodes at the end, hurting every enemy close by", () => {
    const battle = fight([["herald", "slime"]]);
    for (const f of battle.foes) f.hp = f.maxHp = 10_000;
    const [a, b] = battle.foes;
    const mid = {
      x: (a!.rect.x + a!.rect.w / 2 + b!.rect.x + b!.rect.w / 2) / 2,
      y: battle.groundY - 12,
    };
    const ball = battle.conjure("circle", "fire", mid.x, mid.y, 18, 18)!;
    ball.life = 1; // its time is up
    const events = run(battle, 2);
    const blast = events.find((e) => e.kind === "blast");
    expect(blast).toBeDefined();
    expect(blast?.kind === "blast" && blast.r).toBe(blastRadius(ball.hw));
    expect(a!.hp).toBeLessThan(10_000);
    expect(b!.hp).toBeLessThan(10_000);
  });

  it("a sword grows, then flies along its blade and pierces two enemies in a row", () => {
    const battle = fight([["herald", "brute"]]);
    for (const f of battle.foes) f.hp = f.maxHp = 10_000;
    const y = battle.groundY - 8;
    const sword = battle.conjure("sword", "electro", 60, y, 30, 4, 0);
    expect(sword?.kind).toBe("sword");
    run(battle, 120);
    for (const f of battle.foes) expect(f.hp, f.kind).toBeLessThan(10_000);
  });

  it("a star bursts into five shards, one every 72 degrees", () => {
    const pts = starPointsAt(0, 0, 10, 0);
    expect(pts).toHaveLength(5);
    for (let k = 1; k < 5; k++) {
      expect(pts[k]!.a - pts[k - 1]!.a).toBeCloseTo((Math.PI * 2) / 5);
      expect(Math.hypot(pts[k]!.x, pts[k]!.y)).toBeCloseTo(10);
    }
    const battle = fight(["herald"]);
    battle.enemy.hp = battle.enemy.maxHp = 10_000;
    battle.conjure("star", "water", 80, 50, 16, 16);
    const events = run(battle, 200);
    expect(events.some((e) => e.kind === "solidBroke" && e.solid === "star")).toBe(true);
    expect(battle.enemy.hp).toBeLessThan(10_000);
  });
});

describe("Ink for clean drawings", () => {
  it("a recognized shape costs much less than its paint, and a small one about nothing", () => {
    for (const info of Object.values(SOLIDS)) {
      expect(solidInk(info.kind, 15, 15) - SHAPE_INK_REWARD).toBeLessThan(40);
    }
    expect(solidInk("slash", 12, 4) - SHAPE_INK_REWARD).toBeLessThanOrEqual(1);
  });

  it("gives ink back, never above the maximum", () => {
    const ink = new Ink(100, 0);
    ink.spend(30);
    ink.refill(SHAPE_INK_REWARD);
    expect(ink.value).toBe(70 + SHAPE_INK_REWARD);
    ink.refill(1000);
    expect(ink.value).toBe(100);
  });
});

describe("Enemy bursts", () => {
  it("every enemy has a named burst of a few shapes", () => {
    for (const def of Object.values(ENEMIES)) {
      expect(def.burst.name).toMatch(/^[A-Za-z ]+$/);
      expect(def.burst.attacks.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("charges up, is announced with a longer warning, then throws its shapes one after another", () => {
    const battle = fight(["brute"]);
    const e = battle.enemy;
    e.burstIn = 1;
    e.attackSteps = 2;
    // A rush has to come home before the next part of the burst, so this one takes a while.
    const events = run(battle, 700);
    const announced = events.findIndex((x) => x.kind === "enemyBurst");
    expect(announced).toBeGreaterThanOrEqual(0);
    const burst = events[announced];
    expect(burst?.kind === "enemyBurst" && burst.name).toBe(ENEMIES.brute.burst.name);
    // Shapes are fired; a rush or a slam starts as a body attack.
    const fired = events
      .slice(announced)
      .filter((x) => x.kind === "projectileFired" || x.kind === "bodyAttack")
      .map((x) => (x.kind === "projectileFired" || x.kind === "bodyAttack" ? x.attack : null));
    expect(fired.slice(0, 3)).toEqual([...ENEMIES.brute.burst.attacks]);
  });
});

describe("Missed shapes and drying water", () => {
  it("a closed stroke that is no shape is a miss, but walls and open strokes never are", () => {
    const blob: { x: number; y: number }[] = [];
    // A seven-pointed star: closed and drawn with care, but not one of the shapes.
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = i % 2 ? 7 : 16;
      blob.push({ x: 70 + Math.cos(a) * r, y: 50 + Math.sin(a) * r });
    }
    expect(missedShape(blob)).toBe(true);
    const wall: { x: number; y: number }[] = [];
    for (let y = 90; y >= 60; y--) wall.push({ x: 60, y });
    for (let y = 60; y <= 90; y++) wall.push({ x: 61, y });
    expect(missedShape(wall)).toBe(false);
    expect(
      missedShape([
        { x: 40, y: 80 },
        { x: 90, y: 80 },
      ]),
    ).toBe(false);
    expect(missedShapeInk(40)).toBe(10);
    expect(missedShapeInk(24)).toBe(6);
    expect(missedShapeInk(2)).toBe(3);
  });

  it("each hero paints and draws at its own price", () => {
    const stats = PARTY.map((c) => JSON.stringify(c.perk));
    expect(new Set(stats).size).toBe(PARTY.length);
    const best = PARTY.reduce((a, c) => (c.perk.shapeInkScale < a.perk.shapeInkScale ? c : a));
    expect(best.id).toBe("hydro");
  });

  it("water dries up instead of flooding the field for good", () => {
    const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
    const sim = new Simulation(grid, 3);
    for (let x = 0; x < grid.width; x++) grid.set(x, grid.height - 1, Element.Stone);
    for (let x = 40; x < 80; x++) for (let y = 60; y < 70; y++) grid.set(x, y, Element.Water);
    const before = grid.count(Element.Water);
    const life = CONFIG.sim.lifetime.water * CONFIG.sim.waterAgeEvery;
    for (let i = 0; i < life + 10; i++) sim.step();
    expect(before).toBe(400);
    expect(grid.count(Element.Water)).toBe(0);
  });
});

describe("Boss ultimates", () => {
  it("every boss has a named ultimate, longer than its burst", () => {
    for (const { boss } of LEVELS) {
      const def = ENEMIES[boss!.kind];
      expect(def.ultimate!.name).toMatch(/^[A-Za-z ]+$/);
      expect(def.ultimate!.attacks.length).toBeGreaterThan(def.burst.attacks.length);
    }
  });

  it("a boss unleashes its ultimate after the cut-in, and plain enemies never do", () => {
    const boss = { kind: "herald" as BossKind, title: "Test", line: "Big" };
    const battle = fight(["wisp", "herald"], { boss });
    expect(battle.enemy.ultIn).toBe(-1);
    for (const f of battle.foes) f.hp = 0;
    run(battle, Math.round(CONFIG.battle.intermissionSec * HZ) + 5);
    battle.skipEntrance();
    const b = battle.enemy;
    b.ultIn = 1;
    b.burstIn = 100_000;
    const events = run(battle, 240);
    const ult = events.findIndex((e) => e.kind === "bossUltimate");
    expect(ult).toBeGreaterThanOrEqual(0);
    const fired = events.slice(ult).filter((e) => e.kind === "projectileFired");
    expect(fired.length).toBeGreaterThanOrEqual(ENEMIES.herald.ultimate!.attacks.length);
  });
});
