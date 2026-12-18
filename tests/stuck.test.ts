import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import type { AttackKind } from "../src/game/battle/attacks";
import { Battle } from "../src/game/battle/battle";
import { ENEMIES, type EnemyKind } from "../src/game/battle/enemies";
import { HERO_WIDTH } from "../src/game/battle/hero";
import { WEAPONS } from "../src/game/battle/weapons";
import { Abilities } from "../src/game/party/abilities";
import { PARTY } from "../src/game/party/characters";
import { DEFAULT_LEVEL, type LevelDef } from "../src/game/campaign/levels";

/** A fight with one enemy that has had time to walk up as close as it ever comes. */
function closeFight(kind: EnemyKind, attacks: AttackKind[] = ["bolt"]): Battle {
  const level: LevelDef = { ...DEFAULT_LEVEL, attacks, roster: [kind], maxVolley: 1 };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 5, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.attackSteps = 1_000_000;
  run(battle, 1500);
  battle.hero.reset();
  return battle;
}

function run(battle: Battle, steps: number): void {
  for (let i = 0; i < steps; i++) {
    battle.update([]);
    battle.drainEvents();
  }
}

const RANGED = [WEAPONS.hydro, WEAPONS.electro];

describe("The hero can always move", () => {
  it("whoever is on the field and however close the enemy stands", () => {
    for (const kind of Object.keys(ENEMIES) as EnemyKind[]) {
      for (const weapon of Object.values(WEAPONS)) {
        const battle = closeFight(kind);
        battle.setWeapon(weapon);
        const b = battle.heroBounds;
        expect(b.max - b.min, `${kind}, ${weapon.name}`).toBeGreaterThan(20);
      }
    }
  });

  it("a hero who fights from afar is not pinned at the shrine by a walking enemy", () => {
    for (const weapon of RANGED) {
      const battle = closeFight("brute");
      battle.setWeapon(weapon);
      const { hero } = battle;
      hero.x = battle.heroBounds.min;
      hero.dir = 1;
      run(battle, 40);
      expect(hero.x).toBeGreaterThan(battle.heroBounds.min + 15);
    }
  });

  it("swapping to a ranged hero next to the enemy steps back, without a jump or a lock", () => {
    const battle = closeFight("herald");
    const { hero } = battle;
    battle.setWeapon(WEAPONS.pyro);
    hero.x = battle.heroBounds.max;
    const from = hero.x;
    battle.setWeapon(WEAPONS.hydro);
    let last = from;
    for (let i = 0; i < 20; i++) {
      run(battle, 1);
      expect(Math.abs(hero.x - last)).toBeLessThanOrEqual(2);
      last = hero.x;
    }
    expect(hero.x).toBeLessThan(from);
    // Walking away works at once, even while it is still too close.
    hero.dir = -1;
    const before = hero.x;
    run(battle, 5);
    expect(hero.x).toBeLessThan(before - 2);
  });

  it("an enemy that rushes the shrine does not shove the hero aside before it hits", () => {
    const battle = closeFight("brute");
    battle.setWeapon(WEAPONS.hydro);
    const before = battle.heroBounds.max;
    const e = battle.enemy;
    e.act = {
      kind: "charge",
      t: 0,
      phase: "go",
      homeX: e.rect.x,
      homeY: e.rect.y,
      tx: 30,
      ty: e.rect.y,
      atShrine: true,
      hitHero: false,
    };
    e.rect.x = 34;
    expect(battle.heroBounds.max).toBe(before);
  });
});

describe("Stuns never chain into a lock", () => {
  it("a hero standing against a brute gets free time between stomps", () => {
    const battle = closeFight("brute");
    battle.setWeapon(WEAPONS.geo);
    let stunned = 0;
    for (let i = 0; i < 900; i++) {
      battle.hero.x = battle.enemy.rect.x - HERO_WIDTH - 3;
      run(battle, 1);
      if (battle.hero.stagger > 0) stunned++;
    }
    expect(stunned).toBeGreaterThan(0);
    expect(stunned / 900).toBeLessThan(0.4);
  });

  it("no freeze right after a stun, and pushing against the ice breaks it sooner", () => {
    const battle = closeFight("herald");
    battle.setWeapon(WEAPONS.hydro);
    const { hero } = battle;
    hero.hurt(0);
    battle.freezeHero(90);
    expect(hero.frozen).toBe(0);

    hero.reset();
    battle.freezeHero(90);
    expect(hero.frozen).toBe(90);
    let steps = 0;
    while (hero.frozen > 0) {
      hero.dir = (steps >> 2) & 1 ? 1 : -1;
      run(battle, 1);
      steps++;
    }
    expect(steps).toBeLessThan(45);
  });

  it("after any hero's skill, also when the skill builds something around them", () => {
    PARTY.forEach((c, i) => {
      for (const kind of Object.keys(ENEMIES) as EnemyKind[]) {
        const battle = closeFight(kind);
        const abilities = new Abilities(battle.grid, battle, 6);
        if (i > 0) abilities.select(i);
        const { hero } = battle;
        hero.x = (battle.heroBounds.min + battle.heroBounds.max) / 2;
        for (let k = 0; k < 60; k++) abilities.update();
        expect(abilities.useSkill(), c.name).toBe(true);
        for (const dir of [1, -1] as const) {
          const from = hero.x;
          hero.dir = dir;
          // Long enough to get over a stomp on the way.
          for (let k = 0; k < 60; k++) {
            battle.update([]);
            abilities.observe(battle.drainEvents());
            abilities.update();
          }
          expect((hero.x - from) * dir, `${c.name}, ${kind}, ${dir}`).toBeGreaterThan(4);
        }
      }
    });
  });
});
