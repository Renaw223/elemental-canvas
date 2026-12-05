import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Battle, type BattleEvent } from "../src/game/battle/battle";
import { DEFAULT_LEVEL, type LevelDef } from "../src/game/campaign/levels";
import { REACTIONS, resolveReaction } from "../src/game/battle/reactions";
import { WEAPONS } from "../src/game/battle/weapons";

const m = CONFIG.battle.reactionMultiplier;

function arena(): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, roster: ["herald"], attacks: ["bolt"] };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 4, level);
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

describe("Reaction table", () => {
  it("Vaporize: Hydro on a Pyro aura doubles, Pyro on Hydro is one and a half", () => {
    expect(resolveReaction("fire", "water")).toEqual({
      reaction: "Vaporize",
      multiplier: m.vaporize,
      aura: null,
    });
    expect(resolveReaction("water", "fire")).toEqual({
      reaction: "Vaporize",
      multiplier: m.vaporizeReverse,
      aura: null,
    });
    expect(m.vaporize).toBeGreaterThan(m.vaporizeReverse);
  });

  it("Overloaded and Electro-Charged work in either order", () => {
    expect(resolveReaction("fire", "electro").reaction).toBe("Overloaded");
    expect(resolveReaction("electro", "fire").reaction).toBe("Overloaded");
    expect(resolveReaction("water", "electro").reaction).toBe("Electro-Charged");
    expect(resolveReaction("electro", "water").reaction).toBe("Electro-Charged");
  });

  it("Crystallize needs an aura; plain Geo leaves none", () => {
    expect(resolveReaction("water", "geo")).toMatchObject({ reaction: "Crystallize", aura: null });
    expect(resolveReaction(null, "geo")).toEqual({ reaction: null, multiplier: 1, aura: null });
  });

  it("the same element, or a first element, just becomes the aura", () => {
    expect(resolveReaction(null, "fire")).toEqual({ reaction: null, multiplier: 1, aura: "fire" });
    expect(resolveReaction("water", "water")).toEqual({
      reaction: null,
      multiplier: 1,
      aura: "water",
    });
  });

  it("describes every reaction for the pause screen with the real element names", () => {
    for (const r of Object.values(REACTIONS)) {
      expect(r.elements).toMatch(/Pyro|Hydro|Electro|Geo/);
      expect(r.effect.length).toBeGreaterThan(5);
    }
  });
});

describe("Reaction effects in battle", () => {
  it("Overloaded staggers the enemy: its next attack comes later", () => {
    const battle = arena();
    battle.enemy.attackSteps = 100;
    battle.strikeEnemy("fire", 1);
    battle.strikeEnemy("electro", 1);
    const delay = Math.round(CONFIG.battle.overloadedStaggerSec * CONFIG.loop.simHz);
    expect(battle.enemy.attackSteps).toBe(100 + delay);
    expect(battle.enemyRecoil).toBeLessThan(0); // thrown back
    expect(battle.drainEvents().some((e) => e.kind === "reaction" && e.name === "Overloaded")).toBe(
      true,
    );
  });

  it("Electro-Charged keeps shocking the enemy for a few seconds", () => {
    const battle = arena();
    battle.strikeEnemy("water", 1);
    battle.strikeEnemy("electro", 1);
    const after = battle.enemy.hp;
    run(battle, Math.round(CONFIG.battle.electroCharged.forSec * CONFIG.loop.simHz) + 5);
    const ticks = Math.floor(
      CONFIG.battle.electroCharged.forSec / CONFIG.battle.electroCharged.everySec,
    );
    expect(after - battle.enemy.hp).toBeCloseTo(ticks * CONFIG.battle.electroCharged.tickDamage, 0);
    const later = battle.enemy.hp;
    run(battle, 120);
    expect(battle.enemy.hp).toBe(later); // the shocks have ended
  });

  it("Crystallize raises a crystal shard between the shrine and the enemy, and mends the shrine", () => {
    const battle = arena();
    battle.baseHp = 50;
    const stoneBefore = battle.grid.count(Element.Stone);
    battle.strikeEnemy("water", 1);
    battle.strikeEnemy("geo", 1);
    expect(battle.grid.count(Element.Stone)).toBeGreaterThan(stoneBefore + 10);
    expect(battle.baseHp).toBe(50 + CONFIG.battle.crystallize.heal);
  });

  it("reactions from painted cells every step do not repeat their side effects at once", () => {
    const battle = arena();
    battle.baseHp = 50;
    battle.strikeEnemy("water", 1);
    battle.strikeEnemy("geo", 1);
    battle.strikeEnemy("water", 1);
    battle.strikeEnemy("geo", 1); // reacts again, but the shard and the mending wait
    expect(battle.baseHp).toBe(50 + CONFIG.battle.crystallize.heal);
  });

  it("field reactions use the same names as reactions on the enemy", () => {
    const battle = arena();
    const r = battle.enemy.rect;
    battle.update([{ kind: "steamBurst", x: r.x, y: r.y, size: 4 }]);
    const events = battle.drainEvents();
    expect(events.some((e) => e.kind === "damage" && e.reaction === "Vaporize")).toBe(true);
    expect(events.some((e) => e.kind === "reaction" && e.name === "Vaporize")).toBe(true);
  });
});

describe("Weapon combos", () => {
  it("every weapon has a combo of three hits that ends in a named finisher", () => {
    for (const w of Object.values(WEAPONS)) {
      expect(w.combo).toHaveLength(3);
      expect(w.finisher).toMatch(/^[A-Za-z ]+$/);
      expect(w.combo[2]!.recoverSec).toBeGreaterThan(w.combo[0]!.recoverSec);
    }
  });

  it("the sword lands two slashes and then a finisher that throws a flame crescent", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.pyro);
    battle.hero.x = battle.enemy.rect.x - 22;
    const events = run(battle, 150);
    const attacks = events.filter((e) => e.kind === "heroAttack");
    expect(attacks.length).toBeGreaterThanOrEqual(3);
    expect(attacks.slice(0, 3).map((e) => (e.kind === "heroAttack" ? e.combo : -1))).toEqual([
      0, 1, 2,
    ]);
    expect(attacks[2]!.kind === "heroAttack" && attacks[2]!.finisher).toBe(true);
    let crescent = false;
    battle.setWeapon(WEAPONS.pyro);
    for (let i = 0; i < 200 && !crescent; i++) {
      battle.update([]);
      crescent = battle.shots.some((s) => s.style === "crescent");
    }
    expect(crescent).toBe(true);
  });

  it("the bow's finisher looses three arrows at once", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.hydro);
    let most = 0;
    for (let i = 0; i < 200; i++) {
      const before = battle.shots.length;
      battle.update([]);
      most = Math.max(most, battle.shots.length - before);
    }
    expect(most).toBe(3);
  });

  it("the maul's finisher sends a quake along the ground and raises a rock", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.geo);
    battle.hero.x = battle.enemy.rect.x - 22;
    const stone = battle.grid.count(Element.Stone);
    let quake = false;
    for (let i = 0; i < 400 && !quake; i++) {
      battle.update([]);
      quake = battle.shots.some((s) => s.style === "quake");
    }
    expect(quake).toBe(true);
    expect(battle.grid.count(Element.Stone)).toBeGreaterThan(stone);
  });

  it("the combo starts over after a pause, a swap, or a hit", () => {
    const battle = arena();
    battle.setWeapon(WEAPONS.hydro);
    run(battle, 60); // a hit or two
    expect(battle.comboShown).toBeGreaterThan(0);
    battle.setWeapon(WEAPONS.electro);
    expect(battle.comboShown).toBe(0);
    run(battle, 50);
    expect(battle.comboShown).toBeGreaterThan(0);
    battle.enemy.vanish = 500; // nothing to attack for a while
    run(battle, 120);
    expect(battle.comboShown).toBe(0);
  });

  it("finisher damage is worth more than a plain hit", () => {
    for (const w of Object.values(WEAPONS)) {
      const last = w.combo[w.combo.length - 1]!;
      const finisherTotal =
        w.damage * last.power +
        w.finisherDamage * (w.style === "sword" || w.style === "hammer" ? 1 : 2);
      expect(finisherTotal).toBeGreaterThan(w.damage * w.combo[0]!.power * 1.4);
    }
  });
});
