import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element, type ElementId } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle";

function newBattle(): Battle {
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 5);
  battle.start();
  return battle;
}

function fillEnemy(battle: Battle, id: ElementId, count: number): void {
  const { rect } = battle.enemy;
  let placed = 0;
  for (let y = rect.y; y < rect.y + rect.h && placed < count; y++) {
    for (let x = rect.x; x < rect.x + rect.w && placed < count; x++) {
      battle.grid.set(x, y, id);
      placed++;
    }
  }
}

function runUntil(battle: Battle, done: () => boolean, maxSteps = 5000): void {
  for (let i = 0; i < maxSteps && !done(); i++) battle.update([]);
}

describe("Battle setup", () => {
  it("starts ready with a stone floor and a full shrine", () => {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height));
    expect(battle.phase).toBe("ready");
    expect(battle.baseHp).toBe(CONFIG.base.hp);
    expect(battle.grid.get(50, battle.groundY)).toBe(Element.Stone);
    expect(battle.grid.get(50, battle.groundY - 1)).toBe(Element.Empty);
  });

  it("does nothing until it is started", () => {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height));
    for (let i = 0; i < 2000; i++) battle.update([]);
    expect(battle.projectiles).toHaveLength(0);
    expect(battle.baseHp).toBe(CONFIG.base.hp);
  });

  it("grows stronger every wave", () => {
    const battle = newBattle();
    const first = battle.enemy;
    battle.enemy.hp = 0;
    battle.update([]);
    expect(battle.phase).toBe("intermission");
    runUntil(battle, () => battle.phase === "fighting");
    expect(battle.wave).toBe(2);
    expect(battle.enemy.maxHp).toBeGreaterThan(first.maxHp);
    expect(battle.enemy.attackInterval).toBeLessThan(first.attackInterval);
  });
});

describe("Damage", () => {
  it("uses up painted cells that touch the enemy and hurts it", () => {
    const battle = newBattle();
    fillEnemy(battle, Element.Fire, 10);
    battle.update([]);
    expect(battle.enemy.hp).toBeCloseTo(battle.enemy.maxHp - 10 * CONFIG.battle.hitDamage.fire);
    expect(battle.grid.count(Element.Fire)).toBe(0);
    expect(battle.enemy.aura).toBe("fire");
  });

  it("ignores stone and steam", () => {
    const battle = newBattle();
    fillEnemy(battle, Element.Stone, 10);
    battle.update([]);
    expect(battle.enemy.hp).toBe(battle.enemy.maxHp);
  });

  it("rewards switching elements with a reaction", () => {
    const plain = newBattle();
    fillEnemy(plain, Element.Fire, 5);
    plain.update([]);
    const plainDamage = plain.enemy.maxHp - plain.enemy.hp;

    const reacted = newBattle();
    fillEnemy(reacted, Element.Water, 1);
    reacted.update([]);
    expect(reacted.enemy.aura).toBe("water");
    const before = reacted.enemy.hp;
    reacted.drainEvents();
    fillEnemy(reacted, Element.Fire, 5);
    reacted.update([]);
    const reactedDamage = before - reacted.enemy.hp;

    expect(reactedDamage).toBeGreaterThan(plainDamage);
    const damage = reacted.drainEvents().find((e) => e.kind === "damage");
    expect(damage).toMatchObject({ reaction: "Steam Surge" });
  });

  it("hurts the enemy with a grid reaction nearby but not far away", () => {
    const battle = newBattle();
    const r = battle.enemy.rect;
    battle.update([{ kind: "overblast", x: r.x + 2, y: r.y + 2, size: 4 }]);
    expect(battle.enemy.hp).toBe(battle.enemy.maxHp - CONFIG.battle.reactionBurst.overblast);

    const far = newBattle();
    far.update([{ kind: "overblast", x: 0, y: 0, size: 4 }]);
    expect(far.enemy.hp).toBe(far.enemy.maxHp);
  });

  it("forgets the aura after a while", () => {
    const battle = newBattle();
    fillEnemy(battle, Element.Water, 1);
    battle.update([]);
    expect(battle.enemy.aura).toBe("water");
    for (let i = 0; i < CONFIG.battle.auraSec * CONFIG.loop.simHz + 2; i++) battle.update([]);
    expect(battle.enemy.aura).toBeNull();
  });
});

describe("Projectiles and the shrine", () => {
  it("hurts the shrine when nothing is in the way", () => {
    const battle = newBattle();
    runUntil(battle, () => battle.baseHp < CONFIG.base.hp);
    expect(battle.baseHp).toBe(CONFIG.base.hp - CONFIG.battle.projectile.damage);
  });

  it("is stopped by a stone wall, which gets chipped", () => {
    const battle = newBattle();
    const wallX = 80;
    for (let y = 0; y < battle.groundY; y++) battle.grid.set(wallX, y, Element.Stone);
    runUntil(battle, () => battle.drainEvents().some((e) => e.kind === "projectileBlocked"));
    expect(battle.baseHp).toBe(CONFIG.base.hp);
    expect(battle.grid.count(Element.Stone)).toBeLessThan(
      battle.groundY + CONFIG.grid.width * CONFIG.battle.groundHeight,
    );
  });

  it("boils a water wall into steam instead of passing through", () => {
    const battle = newBattle();
    for (let y = 0; y < battle.groundY; y++) {
      for (let x = 78; x < 82; x++) battle.grid.set(x, y, Element.Water);
    }
    runUntil(battle, () => battle.grid.count(Element.Steam) > 0);
    expect(battle.grid.count(Element.Steam)).toBeGreaterThan(0);
    expect(battle.baseHp).toBe(CONFIG.base.hp);
  });

  it("never damages the floor", () => {
    const battle = newBattle();
    const floor = battle.grid.count(Element.Stone);
    for (let y = 0; y < battle.groundY; y++) battle.grid.set(80, y, Element.Stone);
    for (let i = 0; i < 3000; i++) battle.update([]);
    let floorCells = 0;
    for (let y = battle.groundY; y < battle.grid.height; y++) {
      for (let x = 0; x < battle.grid.width; x++) {
        if (battle.grid.get(x, y) === Element.Stone) floorCells++;
      }
    }
    expect(floorCells).toBe(floor);
  });
});

describe("Win and lose", () => {
  it("loses when the shrine runs out of health", () => {
    const battle = newBattle();
    runUntil(battle, () => battle.phase === "lost");
    expect(battle.phase).toBe("lost");
    expect(battle.baseHp).toBe(0);
    expect(battle.drainEvents().some((e) => e.kind === "lost")).toBe(true);
  });

  it("goes through the waves and wins after the last enemy", () => {
    const battle = newBattle();
    for (let wave = 1; wave <= CONFIG.battle.waves; wave++) {
      expect(battle.wave).toBe(wave);
      battle.enemy.hp = 0;
      battle.update([]);
      if (wave < CONFIG.battle.waves) {
        expect(battle.phase).toBe("intermission");
        runUntil(battle, () => battle.phase === "fighting");
      }
    }
    expect(battle.phase).toBe("won");
  });

  it("can be reset after a loss", () => {
    const battle = newBattle();
    runUntil(battle, () => battle.phase === "lost");
    battle.reset();
    expect(battle.phase).toBe("ready");
    expect(battle.baseHp).toBe(CONFIG.base.hp);
    expect(battle.wave).toBe(1);
  });
});
