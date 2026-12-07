import { CONFIG } from "../src/config";
import { Element } from "../src/core/elements";
import { Grid } from "../src/core/grid";
import { Rng } from "../src/core/rng";
import { Simulation } from "../src/core/simulation";
import { Abilities } from "../src/game/party/abilities";
import { Battle } from "../src/game/battle/battle";
import { paintStroke } from "../src/game/drawing/brush";
import { PARTY, SOLID_ELEMENT } from "../src/game/party/characters";
import type { ShapeKind } from "../src/game/drawing/gesture";
import { Ink } from "../src/game/drawing/ink";
import { DEFAULT_LEVEL, type LevelDef } from "../src/game/campaign/levels";
import { SHAPE_INK_REWARD, SHAPE_TO_SOLID, solidInk } from "../src/game/drawing/solids";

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
 * - casual: paints a wall once, draws a shape now and then without aiming it well, and uses
 *   skills and bursts when they are ready, but never plans reactions. It walks a melee hero up to
 *   the enemy.
 * - good: the same, but alternates Hydro then Pyro for reactions, rebuilds walls, and draws its
 *   shapes with care: pyramids aimed at the enemy, cubes dropped on it, spheres of a good size.
 *   It also walks Pyro and Terra up to the enemy, jumps when it is high up, and calls Terra's
 *   dome when the shrine drops under half and her burst is ready.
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
  sim.floorY = battle.groundY;
  const abilities = new Abilities(grid, battle, seed + 2);
  const ink = new Ink();
  const rng = new Rng(seed + 3);
  battle.start();

  let steps = 0;
  const maxSteps = maxSeconds * CONFIG.loop.simHz;

  const rect = () => battle.enemy.rect;
  /** Draws a shape the way the game does: the solid costs ink, and the cooldown applies. */
  const draw = (shape: ShapeKind, x: number, y: number, w: number, h: number, tip = 0): void => {
    const cost = solidInk(SHAPE_TO_SOLID[shape], w, h);
    if (ink.value < cost) return;
    const element = SOLID_ELEMENT[abilities.active.id];
    if (battle.conjure(shape, element, x, y, w, h, tip)) {
      ink.spend(cost);
      ink.refill(SHAPE_INK_REWARD);
    }
  };
  const centre = () => {
    const r = rect();
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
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
      // A few actions per second at most, like a busy but human player.
      if (steps % 6 === 0) {
        if (skill === "casual") {
          // Rotate through the party without thinking about reactions.
          abilities.select(Math.floor(steps / 360) % PARTY.length);
        } else {
          // Hydro first, then Pyro or Electro on top for a reaction.
          const aura = battle.enemy.aura;
          const next = aura === "water" ? (steps % 12 === 0 ? "pyro" : "electro") : "hydro";
          abilities.select(indexOfCharacter(next));
        }
      }
      if (skill === "casual" && steps % 240 === 0) {
        // A shape every four seconds, roughly placed and not aimed: the tip points the way it
        // came out, a cube is dropped somewhere in the middle, a ball starts low.
        const shapes: ShapeKind[] = ["circle", "triangle", "square"];
        const shape = shapes[Math.floor(steps / 240) % 3]!;
        const c = centre();
        if (shape === "triangle") draw(shape, 70, 60, 16, 16, Math.atan2(c.y - 60, c.x - 70) + 0.5);
        else if (shape === "square") draw(shape, 70 + rng.int(60), 40, 16, 16);
        else draw(shape, 50, 70, 14, 14);
      }
      if (skill === "good" && steps % 100 === 0) {
        // Careful drawing: a pyramid aimed at the enemy, a cube dropped on it, a big ball.
        const shapes: ShapeKind[] = ["triangle", "square", "circle"];
        const shape = shapes[Math.floor(steps / 100) % 3]!;
        const c = centre();
        if (shape === "triangle") draw(shape, 70, 60, 18, 18, Math.atan2(c.y - 60, c.x - 70));
        else if (shape === "square") draw(shape, c.x, 20, 18, 18);
        else draw(shape, 50, 70, 18, 18);
      }
      if (steps % 30 === 0) {
        if (skill === "good") {
          // Pair Hydro's skill with Pyro's so the second one reacts.
          abilities.select(indexOfCharacter(battle.enemy.aura === "water" ? "pyro" : "hydro"));
        }
        abilities.useSkill();
      }
      if (
        skill === "good" &&
        steps % 30 === 15 &&
        battle.baseHp < CONFIG.base.hp / 2 &&
        abilities.energyFractionOf(indexOfCharacter("geo")) >= 1
      ) {
        abilities.select(indexOfCharacter("geo"));
      }
      if (steps % 30 === 15) abilities.useBurst();
      // Rebuild the wall when it is gone (good players only).
      if (skill === "good" && steps % 600 === 0) buildWall();
    }

    // As in the game, the world stands still while a burst's cut-in plays.
    const still = abilities.burstPending;
    if (!still) {
      sim.step();
      battle.update(sim.drainEvents());
    }
    abilities.observe(battle.drainEvents());
    abilities.update();
    ink.update(STEP_SECONDS * battle.pace);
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
