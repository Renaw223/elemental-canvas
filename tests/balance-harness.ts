import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Rng } from "../src/core/rng";
import { Simulation } from "../src/core/simulation";
import { Abilities } from "../src/game/abilities";
import { Battle } from "../src/game/battle";
import { paintStroke } from "../src/game/brush";
import { PARTY } from "../src/game/characters";
import { Ink } from "../src/game/ink";
import { DEFAULT_LEVEL, type LevelDef } from "../src/game/levels";

/** A headless game used to check balance: the same rules as the browser, driven by a simple bot. */
export interface Result {
  won: boolean;
  /** Wave reached (1 to waves). */
  wave: number;
  shrineHp: number;
  seconds: number;
}

export type Skill = "idle" | "casual" | "good";

const STEP_SECONDS = 1 / CONFIG.loop.simHz;

function indexOfCharacter(id: string): number {
  return PARTY.findIndex((c) => c.id === id);
}

/**
 * Plays one full game. Skill levels:
 * - idle: does nothing.
 * - casual: paints a wall once, then paints elements on the enemy, and uses skills and bursts
 *   when they are ready, but never plans reactions. It walks a melee hero up to the enemy.
 * - good: the same, but alternates Hydro then Pyro for reactions, rebuilds walls, and mixes
 *   in Electro. It also walks Pyro and Terra up to the enemy and jumps when it is high up.
 *
 * Weapons attack by themselves, so even the idle bot's active hero fires if it can reach.
 */
export function play(
  skill: Skill,
  seed: number,
  level: LevelDef = DEFAULT_LEVEL,
  maxSeconds = 600,
): Result {
  const grid = new Grid(CONFIG.grid.width, CONFIG.grid.height);
  const sim = new Simulation(grid, seed);
  const battle = new Battle(grid, seed + 1, level);
  const abilities = new Abilities(grid, battle, seed + 2);
  const ink = new Ink();
  const rng = new Rng(seed + 3);
  battle.start();

  let steps = 0;
  const maxSteps = maxSeconds * CONFIG.loop.simHz;

  const rect = () => battle.enemy.rect;
  const strokeAtEnemy = (): void => {
    const r = rect();
    const y = r.y + 6 + rng.int(12);
    paintStroke(
      grid,
      rng,
      abilities.active.element,
      r.x - 3,
      y,
      r.x + r.w + 3,
      y,
      ink,
      abilities.active.perk,
    );
  };
  const buildWall = (): void => {
    const x = battle.shrine.x + battle.shrine.w + 28;
    abilities.select(indexOfCharacter("geo"));
    paintStroke(
      grid,
      rng,
      Element.Stone,
      x,
      battle.groundY - 1,
      x,
      battle.groundY - 30,
      ink,
      abilities.active.perk,
    );
  };

  if (skill !== "idle") buildWall();

  while (battle.phase === "fighting" || battle.phase === "intermission") {
    if (steps++ > maxSteps) break;

    if (skill !== "idle") {
      // Walk toward a good spot: right next to the enemy for a sword or hammer, as far forward
      // as allowed for a bow or orb.
      const hero = battle.hero;
      const melee = abilities.active.weapon.melee;
      const goal = melee ? battle.enemy.rect.x - 26 : battle.heroBounds.max;
      hero.dir = Math.abs(hero.x - goal) < 1.5 ? 0 : hero.x < goal ? 1 : -1;
      if (
        skill === "good" &&
        melee &&
        battle.enemy.rect.y + battle.enemy.rect.h < battle.groundY - 28
      ) {
        hero.wantJump = true;
      }
    }
    if (skill !== "idle" && battle.phase === "fighting") {
      // Ten actions per second at most, like a busy but human player.
      if (steps % 6 === 0) {
        if (skill === "casual") {
          // Rotate through the party without thinking about reactions.
          abilities.select(Math.floor(steps / 360) % PARTY.length);
          if (abilities.active.id !== "geo") strokeAtEnemy();
        } else {
          // Hydro first, then Pyro or Electro on top for a reaction.
          const aura = battle.enemy.aura;
          const next = aura === "water" ? (steps % 12 === 0 ? "pyro" : "electro") : "hydro";
          abilities.select(indexOfCharacter(next));
          strokeAtEnemy();
        }
      }
      if (steps % 30 === 0) {
        if (skill === "good") {
          // Pair Hydro's skill with Pyro's so the second one reacts.
          abilities.select(indexOfCharacter(battle.enemy.aura === "water" ? "pyro" : "hydro"));
        }
        abilities.useSkill();
      }
      if (steps % 30 === 15) abilities.useBurst();
      // Rebuild the wall when it is gone (good players only).
      if (skill === "good" && steps % 600 === 0) buildWall();
    }

    sim.step();
    const reactions = sim.drainEvents();
    battle.update(reactions);
    abilities.observe(reactions, battle.drainEvents());
    abilities.update();
    ink.update(STEP_SECONDS);
  }

  return {
    won: battle.phase === "won",
    wave: battle.wave,
    shrineHp: battle.baseHp,
    seconds: Math.round(steps * STEP_SECONDS),
  };
}

export function summarize(
  skill: Skill,
  seeds: number[],
  level: LevelDef = DEFAULT_LEVEL,
): { winRate: number; avgWave: number; avgShrine: number; avgSeconds: number } {
  const results = seeds.map((s) => play(skill, s, level));
  const avg = (f: (r: Result) => number) => results.reduce((a, r) => a + f(r), 0) / results.length;
  return {
    winRate: avg((r) => (r.won ? 1 : 0)),
    avgWave: avg((r) => r.wave),
    avgShrine: avg((r) => r.shrineHp),
    avgSeconds: avg((r) => r.seconds),
  };
}
