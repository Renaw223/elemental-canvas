import { CONFIG } from "../config";
import { ELEMENTS, Element } from "../core/elements";
import type { Aura, Battle } from "../game/battle";
import type { CharacterId } from "../game/characters";
import { heroSprite } from "./heroes";
import { cssColor, THEME } from "./palette";
import { enemySprite, shrineSprite } from "./sprites";

const AURA_ELEMENT = {
  fire: Element.Fire,
  water: Element.Water,
  electro: Element.Electro,
} as const;

function auraColor(aura: Aura): number {
  return ELEMENTS[AURA_ELEMENT[aura]].color;
}

const ROSE = cssColor(THEME.rose);
const ROSE_DEEP = cssColor(THEME.roseDeep);
const GOLD = cssColor(THEME.ui.gold);

/** Draws the shrine, the enemy, and the shots on top of the grid. `tick` drives small idle motion. */
export function drawBattle(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  hero?: HeroView,
): void {
  drawShrine(ctx, battle, tick);
  if (hero) drawHero(ctx, battle, tick, hero);
  drawEnemy(ctx, battle, tick);
  drawWarning(ctx, battle, tick);
  drawProjectiles(ctx, battle, tick);
}

/** The active party member standing beside the shrine. */
export interface HeroView {
  id: CharacterId;
  /** Show the casting pose. */
  casting: boolean;
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  hero: HeroView,
): void {
  const sprite = heroSprite(hero.id, hero.casting, (tick >> 5) & 1 ? 1 : 0);
  const x = battle.shrine.x + battle.shrine.w + 4;
  ctx.drawImage(sprite, x - 1, battle.groundY - 22 - 1);
}

function drawShrine(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  const { x, y } = battle.shrine;
  const hp = battle.baseHp / CONFIG.base.hp;
  const damage = hp > 0.66 ? 0 : hp > 0.33 ? 1 : 2;
  const flash = battle.shrineFlash > 0 && (battle.shrineFlash & 2) !== 0;
  ctx.drawImage(shrineSprite(damage, flash), x - 1, y - 1);

  // The finial glows softly while the shrine still stands.
  if (battle.baseHp > 0) {
    ctx.fillStyle = (tick >> 5) & 1 ? "#fff8e0" : GOLD;
    ctx.fillRect(x + 5, y - 2, 2, 2);
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  if (battle.phase === "intermission" || battle.phase === "won") return;
  const { enemy } = battle;
  const glow = enemy.aura ? auraColor(enemy.aura) : null;
  const bob = (tick >> 5) & 1 ? 1 : 0;
  const flash = battle.enemyFlash > 0 && battle.enemyFlash % 3 !== 0;
  ctx.drawImage(enemySprite(battle.wave, glow, bob, flash), enemy.rect.x - 1, enemy.rect.y - 1);
}

/** While the enemy charges a shot, a red glow pulses at its muzzle and its eyes burn brighter. */
function drawWarning(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  if (!battle.warning) return;
  const m = battle.muzzle;
  const on = (tick >> 2) & 1;
  ctx.fillStyle = ROSE;
  ctx.globalAlpha = on ? 0.9 : 0.5;
  ctx.fillRect(m.x - 2, m.y - 2, 5, 5);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(m.x, m.y, 1, 1);
  // A thin dotted lane towards the shrine, so the incoming line is visible.
  ctx.globalAlpha = on ? 0.35 : 0.15;
  ctx.fillStyle = ROSE;
  const tx = battle.shrine.x + battle.shrine.w / 2;
  const ty = battle.shrine.y + battle.shrine.h / 2;
  const steps = 28;
  for (let i = 1; i < steps; i += 2) {
    ctx.fillRect(
      Math.round(m.x + ((tx - m.x) * i) / steps),
      Math.round(m.y + ((ty - m.y) * i) / steps),
      1,
      1,
    );
  }
  ctx.globalAlpha = 1;
}

function drawProjectiles(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const p of battle.projectiles) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    // A fading tail behind the shard
    ctx.fillStyle = ROSE_DEEP;
    ctx.fillRect(Math.round(p.x - p.vx * 6), Math.round(p.y - p.vy * 6), 1, 1);
    ctx.fillStyle = ROSE;
    ctx.fillRect(Math.round(p.x - p.vx * 3), Math.round(p.y - p.vy * 3), 2, 2);
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = (tick >> 1) & 1 ? "#ffffff" : "#ffe6ee";
    ctx.fillRect(x, y, 1, 1);
  }
}
