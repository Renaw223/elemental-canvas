import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Element, type ElementId } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Battle, type BattleEvent } from "../src/game/battle/battle";
import { ATTACKS, SIGNATURES, type SignatureAttack } from "../src/game/battle/attacks";
import { ENEMIES, type BossKind } from "../src/game/battle/enemies";
import { SIGNATURE, stepHazard } from "../src/game/battle/signatures";
import { HERO_WIDTH } from "../src/game/battle/hero";
import { WEAPONS } from "../src/game/battle/weapons";
import { DEFAULT_LEVEL, LEVELS, type LevelDef } from "../src/game/campaign/levels";

const BOSSES = LEVELS.map((l) => l.boss!.kind);

/** A boss that has just begun its signature attack, with Volt on the field in the middle of it. */
function facing(kind: BossKind): Battle {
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
  const e = battle.enemy;
  e.ultIn = -1;
  e.burstIn = 1e6;
  e.hexIn = 1e6;
  battle.setWeapon(WEAPONS.electro);
  battle.hero.x = 60;
  // The boss has waited its time: its next attack is the signature.
  e.signIn = 0;
  e.attackSteps = 1;
  for (let i = 0; i < 400 && battle.hazards.length === 0; i++) {
    battle.update([]);
    battle.hero.x = 60;
  }
  e.attackSteps = 1e6;
  // Only the signature itself: no shot from before may land in the middle of it.
  battle.projectiles.length = 0;
  battle.drainEvents();
  expect(battle.hazards[0]?.kind).toBe(ENEMIES[kind].signature);
  return battle;
}

function run(battle: Battle, steps: number, each?: (b: Battle) => void): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < steps && battle.hazards.length > 0; i++) {
    each?.(battle);
    battle.update([]);
    events.push(...battle.drainEvents());
  }
  return events;
}

function paint(b: Battle, el: ElementId, x0: number, x1: number, y0: number, y1: number): void {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) b.grid.set(x, y, el);
}

const broken = (events: BattleEvent[], attack: SignatureAttack): boolean =>
  events.some((e) => e.kind === "signatureBroken" && e.attack === attack);
const hurt = (events: BattleEvent[]): boolean =>
  events.some((e) => e.kind === "heroHurt" || e.kind === "heroFrozen");

describe("Signature attacks", () => {
  it("belong to one boss each and are named with their technique", () => {
    expect(new Set(BOSSES.map((k) => ENEMIES[k].signature)).size).toBe(SIGNATURES.length);
    for (const s of SIGNATURES) {
      expect(ATTACKS[s].name).toMatch(/^[A-Za-z0-9 -]+$/);
      expect(ATTACKS[s].technique.length).toBeGreaterThan(3);
    }
  });

  it("all end, leave the boss where it stood, and never beat the shrine alone", () => {
    for (const kind of BOSSES) {
      const battle = facing(kind);
      const { homeX } = battle.hazards[0]!;
      const hp = battle.baseHp;
      run(battle, 700);
      expect(battle.hazards, kind).toHaveLength(0);
      expect(Math.abs(battle.enemy.rect.x - homeX), kind).toBeLessThan(40);
      expect(hp - battle.baseHp, kind).toBeLessThan(CONFIG.base.hp * 0.3);
    }
  });

  it("punish a hero who does nothing at all", () => {
    for (const kind of BOSSES) {
      const battle = facing(kind);
      const events = run(battle, 700, (b) => {
        b.hero.x = 60;
        b.hero.grace = 0;
      });
      const shrine = events.some((e) => e.kind === "shrineHit");
      expect(hurt(events) || shrine, kind).toBe(true);
    }
  });

  it("give a warning of at least half a second before anything lands", () => {
    for (const kind of BOSSES) {
      const battle = facing(kind);
      const h = battle.hazards[0]!;
      let steps = 0;
      for (; steps < 400; steps++) {
        battle.update([]);
        const events = battle.drainEvents();
        if (hurt(events) || events.some((e) => e.kind === "shrineHit")) break;
      }
      expect(steps, `${kind} ${h.kind}`).toBeGreaterThanOrEqual(CONFIG.loop.simHz / 2);
    }
  });

  it("paint on the field drinks up the Herald's stroke", () => {
    const battle = facing("herald");
    const { groundY } = battle;
    const events = run(battle, 300, (b) => {
      if (b.hazards[0]!.t === 2) paint(b, Element.Stone, 90, 104, groundY - 10, groundY);
    });
    expect(broken(events, "erase")).toBe(true);
    expect(events.some((e) => e.kind === "shrineHit")).toBe(false);
  });

  it("jumping clears the Herald's stroke", () => {
    const battle = facing("herald");
    const events = run(battle, 300, (b) => {
      const h = b.hazards[0]!;
      if (h.x - b.hero.x < 24 && h.x > b.hero.x) b.hero.wantJump = true;
    });
    expect(hurt(events)).toBe(false);
  });

  it("Terra stands firm on breaking ground", () => {
    const battle = facing("brute");
    battle.setWeapon(WEAPONS.geo);
    expect(hurt(run(battle, 300))).toBe(false);
  });

  it("Ember burns the witch's thread, and walking away snaps it", () => {
    const burned = facing("witch");
    burned.setWeapon(WEAPONS.pyro);
    expect(broken(run(burned, 10), "thread")).toBe(true);
    const walked = facing("witch");
    walked.hero.dir = -1;
    const events = run(walked, SIGNATURE.thread.hold);
    expect(broken(events, "thread")).toBe(true);
    expect(hurt(events)).toBe(false);
  });

  it("water puts out the drake's burning field", () => {
    const battle = facing("drake");
    const { groundY } = battle;
    const marks = battle.hazards[0]!.marks;
    const events = run(battle, 500, () => {
      for (const m of marks) paint(battle, Element.Water, m.x - 3, m.x + 3, groundY - 2, groundY);
    });
    expect(broken(events, "scorch")).toBe(true);
    expect(events.some((e) => e.kind === "shrineHit")).toBe(false);
  });

  it("ice and stone in its way stop the rising tide", () => {
    const battle = facing("slime");
    const { groundY } = battle;
    const events = run(battle, 500, (b) => {
      if (b.hazards[0]!.t === 5) paint(b, Element.Ice, 88, 96, groundY - 12, groundY);
    });
    expect(broken(events, "tide")).toBe(true);
  });

  it("a parry catches the Phantom in the middle of her flash step", () => {
    const battle = facing("phantom");
    const events = run(battle, 300, (b) => {
      const h = b.hazards[0]!;
      if (h.t === SIGNATURE.flash.strike - 3) b.parry();
    });
    expect(events.filter((e) => e.kind === "flashStep").length).toBeGreaterThan(0);
    expect(broken(events, "flash")).toBe(true);
  });

  it("the Phantom can be seen and hit while she cuts", () => {
    const battle = facing("phantom");
    run(battle, SIGNATURE.flash.arrive + 4);
    expect(battle.enemy.vanish).toBe(0);
  });

  it("stepping out of the ring escapes the dragon's Cold Snap", () => {
    const battle = facing("dragon");
    const events = run(battle, 300, (b) => {
      // To the nearest spot outside every ring that has not closed yet.
      const { hero, heroBounds } = b;
      const rings = b.hazards[0]!.marks.filter((m) => !m.landed && !m.shrine);
      let goal = hero.x;
      let best = Infinity;
      for (let x = heroBounds.min; x <= heroBounds.max; x++) {
        // Clear of the frozen ground (the inner part of the ring), with a cell to spare.
        const safe = rings.every((m) => x + HERO_WIDTH < m.x - m.half + 2 || x > m.x + m.half - 2);
        if (safe && Math.abs(x - hero.x) < best) {
          best = Math.abs(x - hero.x);
          goal = x;
        }
      }
      hero.dir = Math.abs(goal - hero.x) < 1 ? 0 : goal > hero.x ? 1 : -1;
    });
    expect(events.some((e) => e.kind === "heroFrozen")).toBe(false);
  });

  it("stop when their owner is beaten", () => {
    const battle = facing("dragon");
    const h = battle.hazards[0]!;
    battle.enemy.dead = true;
    expect(stepHazard(h, {} as never)).toBe(true);
  });
});
