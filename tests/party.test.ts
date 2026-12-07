import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Rng } from "../src/core/rng";
import { Abilities, BURST_WINDUP_STEPS } from "../src/game/party/abilities";
import { Battle } from "../src/game/battle/battle";
import { impactOf } from "../src/game/battle/impact";
import { paintStroke } from "../src/game/drawing/brush";
import { PARTY } from "../src/game/party/characters";
import { Ink } from "../src/game/drawing/ink";
import { Tutorial } from "../src/game/campaign/tutorial";

function setup(start = true) {
  const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
  const battle = new Battle(grid, 3);
  if (start) battle.start();
  const abilities = new Abilities(grid, battle, 4);
  return { grid, battle, abilities };
}

function selectById(abilities: Abilities, id: string): void {
  abilities.select(PARTY.findIndex((c) => c.id === id));
}

function run(abilities: Abilities, steps: number): void {
  for (let i = 0; i < steps; i++) abilities.update();
}

describe("Party", () => {
  it("has one character per paintable element, in the palette order", () => {
    expect(PARTY.map((c) => c.id)).toEqual(["pyro", "hydro", "geo", "electro", "cryo"]);
    expect(PARTY.map((c) => c.element)).toEqual([
      Element.Fire,
      Element.Water,
      Element.Stone,
      Element.Electro,
      Element.Ice,
    ]);
  });

  it("switches the active character and ignores bad indexes", () => {
    const { abilities } = setup();
    abilities.select(2);
    expect(abilities.active.id).toBe("geo");
    abilities.select(9);
    expect(abilities.active.id).toBe("geo");
    expect(abilities.drainEvents().map((e) => e.kind)).toEqual(["switch"]);
  });
});

describe("Skills", () => {
  it("Pyro scorches the enemy, puts an aura on it, and goes on cooldown", () => {
    const { battle, abilities } = setup();
    expect(abilities.useSkill()).toBe(true);
    expect(battle.enemy.hp).toBeLessThan(battle.enemy.maxHp);
    expect(battle.enemy.aura).toBe("fire");
    expect(abilities.skillReady).toBe(false);
    expect(abilities.useSkill()).toBe(false);
    run(abilities, PARTY[0]!.skillCooldownSec * CONFIG.loop.simHz);
    expect(abilities.skillReady).toBe(true);
  });

  it("each character has its own cooldown", () => {
    const { abilities } = setup();
    abilities.useSkill();
    selectById(abilities, "hydro");
    expect(abilities.skillReady).toBe(true);
  });

  it("Geo bursts four stone spikes from the ground and hurts the enemy", () => {
    const { grid, battle, abilities } = setup();
    selectById(abilities, "geo");
    const floor = grid.count(Element.Stone);
    abilities.useSkill();
    expect(grid.count(Element.Stone)).toBeGreaterThan(floor + 60);
    expect(battle.enemy.hp).toBeLessThan(battle.enemy.maxHp);
    // Each spike is a triangle: wide at the base, a single cell at the top.
    const x0 = battle.shrine.x + battle.shrine.w + 12;
    expect(grid.get(x0, battle.groundY - 1)).toBe(Element.Stone);
    expect(grid.get(x0 + 3, battle.groundY - 1)).toBe(Element.Stone);
    expect(grid.get(x0 + 3, battle.groundY - 12)).toBe(Element.Empty);
    expect(grid.get(x0, battle.groundY - 13)).toBe(Element.Stone);
  });

  it("Geo crystallizes an enemy that carries an aura: more damage, and the aura is gone", () => {
    const plain = setup();
    selectById(plain.abilities, "geo");
    plain.abilities.useSkill();
    const plainDamage = plain.battle.enemy.maxHp - plain.battle.enemy.hp;
    expect(plain.battle.enemy.aura).toBeNull(); // Geo leaves no aura of its own

    const wet = setup();
    wet.battle.strikeEnemy("water", 0);
    selectById(wet.abilities, "geo");
    wet.abilities.useSkill();
    const wetDamage = wet.battle.enemy.maxHp - wet.battle.enemy.hp;
    // A reaction multiplies the hit and adds a flat bonus on top (see CONFIG.battle.reactionFlat).
    expect(wetDamage).toBeCloseTo(
      plainDamage * CONFIG.battle.crystallizeMultiplier + CONFIG.battle.reactionFlat,
    );
    expect(wet.battle.enemy.aura).toBeNull();
    expect(
      wet.battle.drainEvents().some((e) => e.kind === "damage" && e.reaction === "Crystallize"),
    ).toBe(true);
  });

  it("Hydro soaks the enemy, then Pyro reacts with it for extra damage", () => {
    const { battle, abilities } = setup();
    selectById(abilities, "hydro");
    abilities.useSkill();
    expect(battle.enemy.aura).toBe("water");
    const before = battle.enemy.hp;
    selectById(abilities, "pyro");
    abilities.useSkill();
    // Plain Pyro strike is 24; Vaporize multiplies it.
    expect(before - battle.enemy.hp).toBeGreaterThan(24 * 1.4);
    expect(battle.enemy.aura).toBeNull();
  });

  it("Electro calls a bolt that strikes the enemy", () => {
    const { grid, battle, abilities } = setup();
    selectById(abilities, "electro");
    abilities.useSkill();
    expect(grid.count(Element.Electro)).toBeGreaterThan(10);
    expect(battle.enemy.aura).toBe("electro");
  });

  it("cannot be used before the fight starts", () => {
    const { abilities } = setup(false);
    expect(abilities.useSkill()).toBe(false);
  });
});

describe("Energy and bursts", () => {
  it("gives each member a bar of their own: full energy on the field, a share off it", () => {
    const { abilities } = setup();
    const p = CONFIG.party;
    abilities.observe([{ kind: "reaction", name: "Overloaded", x: 0, y: 0 }]);
    expect(abilities.energy).toBe(p.energyPerReaction);
    // Marin charges from every reaction even off the field; Terra only gets the share.
    selectById(abilities, "hydro");
    expect(abilities.energy).toBeCloseTo(p.energyPerReaction * p.benchShare + p.specialty.reaction);
    selectById(abilities, "geo");
    expect(abilities.energy).toBeCloseTo(p.energyPerReaction * p.benchShare);
    // Ember charges twice as fast from hits.
    selectById(abilities, "pyro");
    abilities.observe([
      {
        kind: "damage",
        amount: 50,
        x: 0,
        y: 0,
        aura: null,
        impact: impactOf(50),
        rect: { x: 0, y: 0, w: 16, h: 24 },
      },
    ]);
    expect(abilities.energy).toBeCloseTo(
      p.energyPerReaction + 50 * p.energyPerDamage * p.specialty.hitScale,
    );
    abilities.addEnergy(1000);
    expect(abilities.energy).toBe(p.energyMax);
  });

  it("charges Terra from blocked shots and Volt from shocks, wherever they are", () => {
    const { abilities } = setup();
    const s = CONFIG.party.specialty;
    abilities.observe([
      { kind: "projectileBlocked", x: 0, y: 0, on: "stone" },
      { kind: "shock", x: 0, y: 0, w: 4, h: 4, amount: 3 },
    ]);
    selectById(abilities, "geo");
    expect(abilities.energy).toBe(s.block);
    selectById(abilities, "electro");
    expect(abilities.energy).toBe(s.shock);
  });

  it("has a cooldown and a burst cost of its own for each member", () => {
    expect(new Set(PARTY.map((c) => c.skillCooldownSec)).size).toBe(PARTY.length);
    expect(new Set(PARTY.map((c) => c.burstCost)).size).toBe(PARTY.length);
  });

  it("needs enough energy, spends it, and has a short lockout", () => {
    const { abilities } = setup();
    expect(abilities.useBurst()).toBe(false);
    abilities.addEnergy(CONFIG.party.energyMax);
    expect(abilities.burstReady).toBe(true);
    expect(abilities.useBurst()).toBe(true);
    expect(abilities.energy).toBe(CONFIG.party.energyMax - PARTY[0]!.burstCost);
    abilities.addEnergy(CONFIG.party.energyMax);
    expect(abilities.useBurst()).toBe(false);
    run(abilities, CONFIG.party.burstLockoutSec * CONFIG.loop.simHz);
    expect(abilities.useBurst()).toBe(true);
  });

  it("Pyro burst hits hard, throws the enemy back, and sets the sword ablaze", () => {
    const { battle, abilities } = setup();
    const before = battle.enemy.attackSteps;
    abilities.addEnergy(100);
    abilities.useBurst();
    // Nothing lands during the cut-in; the sword catches fire when it ends, the sun falls after.
    run(abilities, BURST_WINDUP_STEPS - 1);
    expect(battle.enemy.hp).toBe(battle.enemy.maxHp);
    run(abilities, 1);
    expect(battle.blazing).toBe(true);
    run(abilities, 40);
    expect(battle.enemy.maxHp - battle.enemy.hp).toBeGreaterThanOrEqual(160);
    expect(battle.enemy.attackSteps).toBeGreaterThan(before);
    expect(battle.blazing).toBe(true);
  });

  it("Geo burst builds a dome and mends the shrine without going above full health", () => {
    const { grid, battle, abilities } = setup();
    selectById(abilities, "geo");
    battle.baseHp = 50;
    const stone = grid.count(Element.Stone);
    abilities.addEnergy(100);
    abilities.useBurst();
    run(abilities, BURST_WINDUP_STEPS);
    expect(battle.baseHp).toBe(50 + CONFIG.party.domeHeal);
    expect(grid.count(Element.Stone)).toBeGreaterThan(stone + 30);
    battle.baseHp = CONFIG.base.hp - 5;
    battle.healShrine(40);
    expect(battle.baseHp).toBe(CONFIG.base.hp);
  });

  it("Geo burst also rains crystals on the enemy", () => {
    const { battle, abilities } = setup();
    selectById(abilities, "geo");
    abilities.addEnergy(100);
    abilities.useBurst();
    run(abilities, BURST_WINDUP_STEPS + 150);
    expect(battle.enemy.maxHp - battle.enemy.hp).toBeGreaterThanOrEqual(14 * 4);
    const strikes = abilities.drainEvents().filter((e) => e.kind === "strike");
    expect(strikes.length).toBeGreaterThanOrEqual(4);
  });

  it("Hydro burst rains over time and keeps soaking the enemy", () => {
    const { grid, abilities, battle } = setup();
    selectById(abilities, "hydro");
    abilities.addEnergy(100);
    abilities.useBurst();
    run(abilities, BURST_WINDUP_STEPS + 60);
    expect(grid.count(Element.Water)).toBeGreaterThan(50);
    expect(battle.enemy.aura).toBe("water");
  });

  it("Electro burst strikes several times, then stops", () => {
    const { battle, abilities } = setup();
    selectById(abilities, "electro");
    abilities.addEnergy(100);
    abilities.useBurst();
    run(abilities, BURST_WINDUP_STEPS + 8 * CONFIG.loop.simHz + 5);
    const total = battle.enemy.maxHp - battle.enemy.hp;
    expect(total).toBeGreaterThanOrEqual(12 * 10);
    const after = battle.enemy.hp;
    run(abilities, 200);
    expect(battle.enemy.hp).toBe(after);
  });

  it("starts over on reset", () => {
    const { abilities } = setup();
    abilities.useSkill();
    abilities.addEnergy(100);
    abilities.reset();
    expect(abilities.energy).toBe(0);
    expect(abilities.skillReady).toBe(true);
  });
});

describe("Brush perks", () => {
  it("Hydro's wider brush paints more per stroke", () => {
    const paint = (radius: number) => {
      const grid = new Grid(80, 40);
      return paintStroke(grid, new Rng(1), Element.Water, 5, 20, 60, 20, new Ink(1000, 0), {
        radius,
        inkScale: 1,
        lifeScale: 1,
      });
    };
    expect(paint(1)).toBeGreaterThan(paint(0));
  });

  it("Geo walls cost less ink", () => {
    const spend = (inkScale: number) => {
      const ink = new Ink(1000, 0);
      paintStroke(new Grid(80, 40), new Rng(1), Element.Stone, 5, 20, 60, 20, ink, {
        radius: 0,
        inkScale,
        lifeScale: 1,
      });
      return 1000 - ink.value;
    };
    expect(spend(0.7)).toBeLessThan(spend(1));
  });

  it("longer life keeps flames burning longer", () => {
    const grid = new Grid(40, 40);
    paintStroke(grid, new Rng(1), Element.Fire, 20, 20, 20, 20, new Ink(), {
      radius: 0,
      inkScale: 1,
      lifeScale: 1.3,
    });
    expect(grid.life[grid.index(20, 20)]).toBe(Math.round(CONFIG.sim.lifetime.fire * 1.3));
  });
});

describe("Tutorial", () => {
  it("walks through its lessons in order, one card then one try each", () => {
    const t = new Tutorial();
    // The goal is only a card: closing it moves straight to the next lesson.
    expect(t.card).toBe("goal");
    expect(t.hint).toBeNull();
    t.readCard();
    expect(t.card).toBe("move");
    expect(t.onMove()).toBe(false); // the card is still open: nothing counts yet
    t.readCard();
    expect(t.card).toBeNull();
    expect(t.hint).toMatchObject({ step: "move", highlight: null });
    t.onSkill(); // out of order: ignored
    expect(t.step).toBe("move");
    expect(t.onMove()).toBe(true);
    expect(t.card).toBe("wall");
    t.readCard();
    expect(t.hint).toMatchObject({ step: "wall", highlight: "geo" });
    expect(t.onPaint(Element.Fire, 100)).toBe(false);
    expect(t.onPaint(Element.Stone, 20)).toBe(false);
    expect(t.onPaint(Element.Stone, 25)).toBe(true);
    expect(t.step).toBe("shape");
    t.readCard();
    expect(t.onReaction()).toBe(false); // out of order: ignored
    expect(t.onShape()).toBe(true);
    expect(t.step).toBe("react");
    expect(t.onReaction()).toBe(false); // a reaction before its card was read does not count
    t.readCard();
    expect(t.onReaction()).toBe(true);
    t.readCard();
    expect(t.hint?.highlight).toBe("skill");
    expect(t.onSkill()).toBe(true);
    t.readCard();
    expect(t.hint?.highlight).toBe("burst");
    expect(t.onBurst()).toBe(true);
    expect(t.active).toBe(false);
    expect(t.card).toBeNull();
    expect(t.hint).toBeNull();
  });

  it("can start finished, be skipped, and be replayed from the start", () => {
    expect(new Tutorial(true).active).toBe(false);
    const t = new Tutorial();
    t.skip();
    expect(t.active).toBe(false);
    expect(t.card).toBeNull();
    expect(t.onReaction()).toBe(false);
    t.restart();
    expect(t.card).toBe("goal");
  });
});
