import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { Battle, type BattleEvent } from "../src/game/battle/battle";
import { DEFAULT_LEVEL } from "../src/game/campaign/levels";
import { IMPACT_THRESHOLDS, impactOf, impactTier, isHardBlow } from "../src/game/battle/impact";
import { enemyOffset } from "../src/game/battle/motion";

function arena(): Battle {
  const level = { ...DEFAULT_LEVEL, roster: ["herald" as const], maxVolley: 1 };
  const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 5, level);
  battle.start();
  battle.skipEntrance();
  battle.enemy.attackSteps = 1_000_000;
  battle.enemy.hp = 10_000;
  battle.enemy.maxHp = 10_000;
  return battle;
}

describe("Hit impact", () => {
  it("grows with the damage: flash, knockback, sparks, shake, and freeze never shrink", () => {
    const order = [1, IMPACT_THRESHOLDS.normal, IMPACT_THRESHOLDS.heavy, IMPACT_THRESHOLDS.huge];
    const tiers = order.map((d) => impactOf(d));
    expect(tiers.map((t) => t.tier)).toEqual(["light", "normal", "heavy", "huge"]);
    for (let i = 1; i < tiers.length; i++) {
      for (const k of ["flash", "knock", "sparks", "shake", "stop"] as const) {
        expect(tiers[i]![k]).toBeGreaterThanOrEqual(tiers[i - 1]![k]);
      }
    }
  });

  it("never freezes or shakes for small repeated ticks", () => {
    const light = impactOf(IMPACT_THRESHOLDS.normal - 1);
    expect(light.stop).toBe(0);
    expect(light.shake).toBe(0);
    expect(light.flash).toBeGreaterThan(0);
  });

  it("treats an elemental reaction as at least a heavy hit", () => {
    expect(impactTier(2, true)).toBe("heavy");
    expect(impactTier(IMPACT_THRESHOLDS.huge, true)).toBe("huge");
  });

  it("keeps every freeze to a few frames", () => {
    for (const d of [1, 10, 30, 100]) {
      expect(impactOf(d).stop * (1000 / CONFIG.loop.simHz)).toBeLessThanOrEqual(100);
    }
  });

  it("turns the enemy white and knocks it back on a hit, then lets it settle", () => {
    const battle = arena();
    const startX = battle.enemy.px;
    battle.strikeEnemy("geo", 30);
    const events: BattleEvent[] = battle.drainEvents();
    const hit = events.find((e) => e.kind === "damage");
    expect(hit?.kind === "damage" && hit.impact.tier).toBe("heavy");
    expect(battle.enemyFlash).toBeGreaterThan(0);
    expect(battle.enemyKnock).toBeGreaterThan(0);

    // Drawn pushed back, away from the hero on the left.
    const pushed = enemyOffset(0, false, -battle.enemyKnock, 0, false);
    expect(pushed.dx).toBeGreaterThan(0);

    for (let i = 0; i < 30; i++) battle.update([]);
    expect(battle.enemyFlash).toBe(0);
    expect(battle.enemyKnock).toBe(0);
    // The knockback is only drawn: the enemy itself did not move back.
    expect(battle.enemy.px).toBeLessThanOrEqual(startX);
  });
});

describe("hard blows", () => {
  it("are the heavy and huge hits, and a skill's own hit unless it is a tick", () => {
    expect(isHardBlow("heavy", false)).toBe(true);
    expect(isHardBlow("huge", false)).toBe(true);
    expect(isHardBlow("normal", true)).toBe(true);
    expect(isHardBlow("normal", false)).toBe(false);
    expect(isHardBlow("light", true)).toBe(false);
  });
});
