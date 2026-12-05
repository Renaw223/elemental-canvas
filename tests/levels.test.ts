import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { BOSS_HP, Battle, GROUP_HP_SHARE } from "../src/game/battle/battle";
import { ENEMIES } from "../src/game/battle/enemies";
import { LEVELS, levelById, nextLevel, waveKinds } from "../src/game/campaign/levels";
import { NEW_PROGRESS, parseProgress, recordWin, starsFor } from "../src/game/campaign/progress";

/** Total enemy health to beat in a level, a rough measure of its length and difficulty. */
function totalHp(level: (typeof LEVELS)[number]): number {
  let sum = 0;
  for (let w = 0; w < level.waves; w++) {
    const boss = level.boss && w === level.waves - 1 ? level.boss : null;
    const kinds = boss ? [boss.kind] : waveKinds(level.roster[w % level.roster.length]!);
    for (const kind of kinds) {
      sum +=
        CONFIG.enemy.baseHp *
        level.hpScale *
        ENEMIES[kind].hpScale *
        CONFIG.enemy.hpGrowthPerWave ** w *
        (kinds.length > 1 ? GROUP_HP_SHARE : 1) *
        (boss ? BOSS_HP : 1);
    }
  }
  return sum;
}

describe("Levels", () => {
  it("are numbered in order and get longer and harder", () => {
    LEVELS.forEach((l, i) => expect(l.id).toBe(i + 1));
    for (let i = 1; i < LEVELS.length; i++) {
      expect(totalHp(LEVELS[i]!)).toBeGreaterThan(totalHp(LEVELS[i - 1]!));
      expect(LEVELS[i]!.attackScale).toBeLessThanOrEqual(LEVELS[i - 1]!.attackScale);
    }
  });

  it("use names the pixel font can draw", () => {
    for (const l of LEVELS) expect(l.name).toMatch(/^[A-Za-z0-9 ]+$/);
  });

  it("find the next level, and none after the last", () => {
    expect(nextLevel(1)?.id).toBe(2);
    expect(nextLevel(LEVELS.length)).toBeNull();
    expect(levelById(999).id).toBe(1);
  });

  it("set the battle's waves, enemy health, and volley size", () => {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 1, LEVELS[0]);
    expect(battle.waves).toBe(LEVELS[0]!.waves);
    expect(battle.enemy.maxHp).toBe(Math.round(CONFIG.enemy.baseHp * LEVELS[0]!.hpScale));
    const last = LEVELS[LEVELS.length - 1]!;
    battle.setLevel(last);
    battle.start();
    battle.wave = last.waves;
    expect(battle.volleySize).toBeLessThanOrEqual(last.maxVolley);
    expect(battle.waves).toBe(last.waves);
  });

  it("win after the level's own number of waves", () => {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height), 1, LEVELS[0]);
    battle.start();
    for (let w = 1; w <= LEVELS[0]!.waves; w++) {
      battle.enemy.hp = 0;
      battle.update([]);
      for (let i = 0; i < 1000 && battle.phase === "intermission"; i++) battle.update([]);
    }
    expect(battle.phase).toBe("won");
  });
});

describe("Progress", () => {
  it("gives stars by how much of the shrine is left", () => {
    expect(starsFor(100, 100)).toBe(3);
    expect(starsFor(80, 100)).toBe(3);
    expect(starsFor(60, 100)).toBe(2);
    expect(starsFor(10, 100)).toBe(1);
  });

  it("unlocks the next level and keeps the best stars", () => {
    let p = recordWin(NEW_PROGRESS, 1, 2);
    expect(p.unlocked).toBe(2);
    p = recordWin(p, 1, 1);
    expect(p.stars[1]).toBe(2);
    p = recordWin(p, 1, 3);
    expect(p.stars[1]).toBe(3);
    expect(recordWin(p, LEVELS.length, 3).unlocked).toBe(LEVELS.length);
  });

  it("reads saved data defensively", () => {
    expect(parseProgress(null)).toEqual({ unlocked: 1, stars: {} });
    expect(parseProgress({ unlocked: 99, stars: { 1: 3, 2: 9, 12: 2, x: 1 } })).toEqual({
      unlocked: LEVELS.length,
      stars: { 1: 3 },
    });
    expect(parseProgress({ unlocked: "3" }).unlocked).toBe(1);
  });
});
