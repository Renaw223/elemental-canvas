import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element, type ElementId } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle/battle";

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
  it("painting on the enemy does nothing: no damage and no aura", () => {
    for (const id of [Element.Fire, Element.Water, Element.Electro]) {
      const battle = newBattle();
      fillEnemy(battle, id, 40);
      for (let i = 0; i < 30; i++) battle.update([]);
      expect(battle.enemy.hp).toBe(battle.enemy.maxHp);
      expect(battle.enemy.aura).toBeNull();
    }
  });

  it("ignores stone and steam", () => {
    const battle = newBattle();
    fillEnemy(battle, Element.Stone, 10);
    battle.update([]);
    expect(battle.enemy.hp).toBe(battle.enemy.maxHp);
  });

  it("rewards switching elements with a reaction when the elements come from real hits", () => {
    const plain = newBattle();
    plain.strikeEnemy("fire", 10);
    const plainDamage = plain.enemy.maxHp - plain.enemy.hp;

    const reacted = newBattle();
    reacted.strikeEnemy("water", 1);
    expect(reacted.enemy.aura).toBe("water");
    const before = reacted.enemy.hp;
    reacted.drainEvents();
    reacted.strikeEnemy("fire", 10);
    const reactedDamage = before - reacted.enemy.hp;

    expect(reactedDamage).toBeGreaterThan(plainDamage);
    const damage = reacted.drainEvents().find((e) => e.kind === "damage");
    expect(damage).toMatchObject({ reaction: "Vaporize" });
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
    battle.strikeEnemy("water", 1);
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

  it("burns up in painted flames, which are used up with it", () => {
    const battle = newBattle();
    for (let y = 0; y < battle.groundY; y++) battle.grid.set(80, y, Element.Fire);
    const flames = battle.grid.count(Element.Fire);
    let stopped: { by: string } | undefined;
    runUntil(battle, () => {
      const e = battle.drainEvents().find((e) => e.kind === "shotStopped");
      if (e?.kind === "shotStopped") stopped = e;
      return stopped !== undefined;
    });
    expect(stopped?.by).toBe("fire");
    expect(battle.grid.count(Element.Fire)).toBeLessThan(flames);
    expect(battle.baseHp).toBe(CONFIG.base.hp);
  });

  it("is struck by lightning from a painted spark nearby, which is used up", () => {
    const battle = newBattle();
    // Sparks every few rows: none on the shot's path, but always one within reach.
    for (let y = 2; y < battle.groundY; y += CONFIG.battle.paint.zapRange) {
      battle.grid.set(80, y, Element.Electro);
    }
    const sparks = battle.grid.count(Element.Electro);
    let stopped: { by: string; fromX: number } | undefined;
    runUntil(battle, () => {
      const e = battle.drainEvents().find((e) => e.kind === "shotStopped");
      if (e?.kind === "shotStopped") stopped = e;
      return stopped !== undefined;
    });
    expect(stopped?.by).toBe("electro");
    expect(stopped?.fromX).toBe(80);
    expect(battle.grid.count(Element.Electro)).toBe(sparks - 1);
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
    // Enemies attack in combos with openings between them, so an undefended shrine takes a few
    // minutes to fall.
    runUntil(battle, () => battle.phase === "lost", 20000);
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
    runUntil(battle, () => battle.phase === "lost", 20000);
    expect(battle.phase).toBe("lost");
    battle.reset();
    expect(battle.phase).toBe("ready");
    expect(battle.baseHp).toBe(CONFIG.base.hp);
    expect(battle.wave).toBe(1);
  });
});

describe("Enemy combos and openings", () => {
  it("after a short combo the enemy stays open: it does not attack and takes extra damage", () => {
    const battle = newBattle();
    battle.skipEntrance();
    const e = battle.enemy;
    e.combo = 1; // the next attack ends the combo
    e.attackSteps = 1;
    const events: string[] = [];
    for (let i = 0; i < 600 && e.opening === 0; i++) {
      battle.update([]);
      events.push(...battle.drainEvents().map((ev) => ev.kind));
    }
    expect(events).toContain("opening");
    expect(e.opening).toBeGreaterThan(0);
    expect(e.combo).toBeGreaterThanOrEqual(CONFIG.enemy.comboMin);

    // While open, no new attack is announced.
    const open = e.opening;
    const during: string[] = [];
    for (let i = 0; i < open - 1; i++) {
      battle.update([]);
      during.push(...battle.drainEvents().map((ev) => ev.kind));
    }
    expect(during).not.toContain("warning");

    // A hit while open lands harder than the same hit on a guarded enemy.
    const plain = newBattle();
    plain.skipEntrance();
    plain.strikeEnemy("fire", 20);
    const guarded = plain.enemy.maxHp - plain.enemy.hp;
    const opened = newBattle();
    opened.skipEntrance();
    opened.enemy.opening = 60;
    opened.strikeEnemy("fire", 20);
    const struck = opened.enemy.maxHp - opened.enemy.hp;
    expect(struck).toBeGreaterThan(guarded * 1.3);
  });
});
