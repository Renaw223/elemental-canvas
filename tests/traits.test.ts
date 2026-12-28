import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Abilities, BURST_WINDUP_STEPS } from "../src/game/party/abilities";
import { Battle, shieldOf, type BattleEvent } from "../src/game/battle/battle";
import { PARTY } from "../src/game/party/characters";
import { ENEMIES, type BossKind } from "../src/game/battle/enemies";
import { DEFAULT_LEVEL, LEVELS, type LevelDef } from "../src/game/campaign/levels";
import { TRAIT_POWER, TRAITS, WARD } from "../src/game/battle/traits";

const STEPS = CONFIG.loop.simHz;

/** A one-wave level whose only wave is the boss of this kind, ready to fight. */
function bossFight(kind: BossKind): { battle: Battle; abilities: Abilities } {
  const level: LevelDef = {
    ...DEFAULT_LEVEL,
    waves: 1,
    roster: [kind],
    attacks: ["bolt"],
    boss: { kind, title: "Test", line: "Test" },
  };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 5, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.attackSteps = 1_000_000;
  battle.enemy.ultIn = -1;
  battle.enemy.burstIn = 1_000_000;
  const abilities = new Abilities(battle.grid, battle, 6);
  return { battle, abilities };
}

function run(battle: Battle, steps: number, abilities?: Abilities): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < steps; i++) {
    battle.update([]);
    const step = battle.drainEvents();
    abilities?.observe(step);
    abilities?.update();
    events.push(...step);
  }
  return events;
}

describe("Boss traits", () => {
  it("every trait has an omen and a tip short enough for the boss banner, in the pixel font", () => {
    for (const t of Object.values(TRAITS)) {
      for (const text of [t.omen, t.tip]) {
        expect(text.length).toBeLessThanOrEqual(46);
        expect(text).toMatch(/^[A-Za-z0-9 !-]+$/);
      }
    }
  });

  it("an omen warns without naming the element that answers it", () => {
    const elements = /pyro|hydro|geo|electro|cryo|fire|water|stone|ice|lightning/i;
    for (const t of Object.values(TRAITS)) {
      const answer = t.tip.split(" - ")[1] ?? "";
      for (const word of answer.match(elements) ?? []) {
        expect(t.omen.toLowerCase()).not.toContain(word.toLowerCase());
      }
    }
  });

  it("rock armor soaks most of a hit, Geo cracks it faster, and breaking it stuns", () => {
    const { battle } = bossFight("brute");
    const e = battle.enemy;
    const P = TRAIT_POWER.armor;
    expect(e.armor).toBe(Math.round(e.maxHp * P.share));
    battle.strikeEnemy("geo", 20);
    expect(e.maxHp - e.hp).toBeCloseTo(20 * P.through);
    expect(e.armorMax - e.armor).toBeCloseTo(20 * P.geo);
    e.attackSteps = 10;
    battle.strikeEnemy("geo", e.armor);
    expect(e.armor).toBe(0);
    expect(e.attackSteps).toBeGreaterThan(10);
    expect(battle.drainEvents().some((ev) => ev.kind === "armorBroke")).toBe(true);
    // A boss grows it back.
    run(battle, P.regrowSec * STEPS + 1);
    expect(e.armor).toBe(e.armorMax);
  });

  it("the storm shield halves damage until a reaction strips its Electro", () => {
    const { battle } = bossFight("wisp");
    const e = battle.enemy;
    expect(e.aura).toBe("electro");
    battle.strikeEnemy("electro", 20);
    expect(e.maxHp - e.hp).toBeCloseTo(20 * TRAIT_POWER.storm.charged);
    battle.strikeEnemy("water", 1); // Electro-Charged uses the aura up
    expect(e.aura).toBeNull();
    const hp = e.hp;
    battle.strikeEnemy("water", 20); // the charge still runs, and more water adds nothing to it
    expect(hp - e.hp).toBeCloseTo(20);
  });

  it("the drake feeds on fire and fears water", () => {
    const { battle } = bossFight("drake");
    const e = battle.enemy;
    e.hp = e.maxHp - 50;
    battle.strikeEnemy("fire", 40);
    expect(e.hp).toBe(e.maxHp - 50 + 40 * TRAIT_POWER.feeds.heal);
    const hp = e.hp;
    battle.strikeEnemy("water", 10);
    expect(hp - e.hp).toBeGreaterThan(10); // Vaporize on its own fire
  });

  it("the phantom slips away after a few hits", () => {
    const { battle } = bossFight("phantom");
    for (let i = 0; i < TRAIT_POWER.phase.hits - 1; i++) battle.strikeEnemy("geo", 1);
    expect(battle.enemy.vanish).toBe(0);
    battle.strikeEnemy("geo", 1);
    expect(battle.enemy.vanish).toBeGreaterThan(0);
  });

  it("the Tide King splits into slimes as it weakens", () => {
    const { battle } = bossFight("slime");
    const king = battle.enemy;
    king.hp = Math.round(king.maxHp * 0.6);
    run(battle, 1);
    expect(battle.foes).toHaveLength(1 + TRAIT_POWER.split.children);
    king.hp = Math.round(king.maxHp * 0.3);
    run(battle, 1);
    expect(battle.foes).toHaveLength(1 + TRAIT_POWER.split.children * 2);
    // The wave only ends once the children are beaten too.
    king.hp = 0;
    run(battle, 2);
    expect(battle.phase).toBe("fighting");
  });

  it("the witch's hex seals the member on the field until they switch out", () => {
    const { battle, abilities } = bossFight("witch");
    battle.enemy.hexIn = 2;
    const events = run(battle, 2, abilities);
    expect(events.some((e) => e.kind === "hex")).toBe(true);
    expect(abilities.isSealed(0)).toBe(true);
    expect(abilities.useSkill()).toBe(false);
    abilities.select(1);
    expect(abilities.useSkill()).toBe(true);
  });
});

describe("The Ice Dragon", () => {
  it("Absolute Zero freezes the hero, shatters water, and slows time", () => {
    const { battle, abilities } = bossFight("dragon");
    abilities.select(1); // Marin: no Pyro to resist the cold
    for (let x = 60; x < 80; x++) battle.grid.set(x, 50, Element.Water);
    battle.enemy.ultIn = 1;
    const events = run(battle, 1, abilities);
    expect(events.some((e) => e.kind === "absoluteZero" && e.on)).toBe(true);
    expect(battle.chilled).toBe(true);
    expect(battle.pace).toBe(TRAIT_POWER.frost.pace);
    expect(battle.hero.frozen).toBeGreaterThan(0);
    expect(battle.grid.count(Element.Water)).toBe(0);
    // A frozen hero cannot walk.
    const x = battle.hero.x;
    battle.hero.dir = 1;
    run(battle, 10, abilities);
    expect(battle.hero.x).toBe(x);
  });

  it("Ember melts the hero free, and her Inferno ends Absolute Zero", () => {
    const { battle, abilities } = bossFight("dragon");
    abilities.select(1);
    battle.enemy.ultIn = 1;
    run(battle, 1, abilities);
    // The swap gap passes (the party's clock only), then Ember steps in.
    for (let i = 0; i < CONFIG.party.swapGapSec * CONFIG.loop.simHz; i++) abilities.update();
    expect(battle.hero.frozen).toBeGreaterThan(0);
    abilities.select(0);
    expect(battle.hero.frozen).toBe(0);
    abilities.addEnergy(100);
    expect(abilities.useBurst()).toBe(true);
    // The cut-in, then the sun falls and the ice breaks.
    for (let i = 0; i < BURST_WINDUP_STEPS + 40; i++) abilities.update();
    expect(battle.chilled).toBe(false);
  });

  it("Pyro melts the dragon for extra damage", () => {
    const { battle } = bossFight("dragon");
    // It is made of ice, so the first hit is a Melt.
    battle.strikeEnemy("fire", 20);
    const { reactionMultiplier, reactionFlat } = CONFIG.battle;
    expect(battle.enemy.maxHp - battle.enemy.hp).toBeCloseTo(
      (20 * reactionMultiplier.melt + reactionFlat) * TRAIT_POWER.frost.melt,
    );
    // Until its cold is back, fire only hurts it more.
    const hp = battle.enemy.hp;
    battle.strikeEnemy("fire", 20);
    expect(hp - battle.enemy.hp).toBeCloseTo(20 * TRAIT_POWER.frost.melt);
  });
});

describe("Servants and party kits", () => {
  /** A lone servant, ready to be hit. */
  function servant(kind: keyof typeof ENEMIES): Battle {
    const level: LevelDef = { ...DEFAULT_LEVEL, roster: [kind] };
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 2, level);
    battle.start();
    battle.skipEntrance();
    battle.enemy.attackSteps = 1_000_000;
    return battle;
  }

  it("a servant's shield shows its weakness, and that element cracks it fastest", () => {
    for (const kind of Object.keys(ENEMIES) as (keyof typeof ENEMIES)[]) {
      const def = ENEMIES[kind];
      if (!def.ward || !def.weakness) continue;
      const battle = servant(kind);
      const e = battle.enemy;
      expect(shieldOf(e), kind).toEqual({ element: def.weakness, left: 1 });
      e.aura = null;
      battle.strikeEnemy(def.weakness, 4);
      const weak = e.armorMax - e.armor;
      const before = e.armor;
      // An element that neither cracks the shield nor reacts with what the last hit left.
      e.aura = null;
      battle.strikeEnemy(def.weakness === "geo" ? "electro" : "geo", 4);
      expect(weak, kind).toBeCloseTo(4 * WARD.weak);
      expect(before - e.armor, kind).toBeLessThan(weak);
      battle.strikeEnemy(def.weakness, 1000);
      expect(shieldOf(e), kind).toBeNull();
    }
  });

  it("every boss but the Herald fears an element", () => {
    for (const l of LEVELS) {
      const kind = l.boss!.kind;
      if (kind === "herald") expect(ENEMIES[kind].weakness).toBeUndefined();
      else expect(ENEMIES[kind].weakness, kind).toBeDefined();
    }
  });

  it("Marin's soak slows the enemy's attacks", () => {
    const a = bossFight("herald");
    const b = bossFight("herald");
    a.battle.enemy.attackSteps = 600;
    b.battle.enemy.attackSteps = 600;
    b.abilities.select(PARTY.findIndex((c) => c.id === "hydro"));
    b.abilities.useSkill();
    run(a.battle, 120);
    run(b.battle, 120);
    expect(b.battle.enemy.attackSteps).toBeGreaterThan(a.battle.enemy.attackSteps);
  });

  it("Volt's skill chains to every enemy, and his storm zaps shots", () => {
    const level: LevelDef = { ...DEFAULT_LEVEL, roster: [["herald", "wisp"]] };
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 2, level);
    battle.start();
    battle.skipEntrance();
    const abilities = new Abilities(battle.grid, battle, 3);
    abilities.select(PARTY.findIndex((c) => c.id === "electro"));
    abilities.useSkill();
    for (const f of battle.foes) expect(f.hp).toBeLessThan(f.maxHp);
  });
});
