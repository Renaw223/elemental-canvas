import { CONFIG } from "../config";
import { ELEMENTS, Element } from "../core/elements";
import type { Aura, Battle } from "../game/battle";

const AURA_ELEMENT = {
  fire: Element.Fire,
  water: Element.Water,
  electro: Element.Electro,
} as const;

function css(rgb: number): string {
  return `#${rgb.toString(16).padStart(6, "0")}`;
}

function auraColor(aura: Aura): string {
  return css(ELEMENTS[AURA_ELEMENT[aura]].color);
}

/**
 * Placeholder pixel art for the shrine, the enemy, and the shots, drawn on top of the grid.
 * Every shape is plain rectangles in grid pixels. Real sprites replace these later.
 */
export function drawBattle(ctx: CanvasRenderingContext2D, battle: Battle): void {
  drawShrine(ctx, battle);
  drawEnemy(ctx, battle);
  drawProjectiles(ctx, battle);
}

function rect(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function drawShrine(ctx: CanvasRenderingContext2D, battle: Battle): void {
  const { x, y, w, h } = battle.shrine;
  const hurt = battle.baseHp / CONFIG.base.hp;
  const wall = hurt > 0.5 ? "#e8e1d0" : hurt > 0.25 ? "#c9bfa6" : "#a89c86";
  // Roof
  rect(ctx, "#b23a48", x + 4, y, w - 8, 2);
  rect(ctx, "#b23a48", x + 2, y + 2, w - 4, 2);
  rect(ctx, "#8e2c3a", x, y + 4, w, 2);
  // Orb on top
  rect(ctx, "#ffd166", x + w / 2 - 1, y - 2, 2, 2);
  // Walls, pillars and door
  rect(ctx, wall, x + 1, y + 6, w - 2, h - 6);
  rect(ctx, "#b8ad96", x + 1, y + 6, 1, h - 6);
  rect(ctx, "#b8ad96", x + w - 2, y + 6, 1, h - 6);
  rect(ctx, "#3b2f2f", x + w / 2 - 2, y + h - 7, 4, 7);
  rect(ctx, "#ffd166", x + w / 2 - 1, y + 9, 2, 2);
}

function drawEnemy(ctx: CanvasRenderingContext2D, battle: Battle): void {
  if (battle.phase === "intermission" || battle.phase === "won") return;
  const { enemy } = battle;
  const { x, y, w, h } = enemy.rect;
  const glow = enemy.aura ? auraColor(enemy.aura) : null;

  if (glow) {
    ctx.globalAlpha = 0.55;
    rect(ctx, glow, x - 1, y - 1, w + 2, 1);
    rect(ctx, glow, x - 1, y + h, w + 2, 1);
    rect(ctx, glow, x - 1, y, 1, h);
    rect(ctx, glow, x + w, y, 1, h);
    ctx.globalAlpha = 1;
  }

  // Horns, head, body, legs
  rect(ctx, "#2b1f45", x + 3, y - 2, 2, 3);
  rect(ctx, "#2b1f45", x + w - 5, y - 2, 2, 3);
  rect(ctx, "#6b4c9a", x + 3, y, w - 6, 8);
  rect(ctx, "#3b2a5a", x + 1, y + 8, w - 2, h - 10);
  rect(ctx, "#52408a", x + 4, y + 10, w - 8, 6);
  rect(ctx, "#2b1f45", x + 3, y + h - 2, 4, 2);
  rect(ctx, "#2b1f45", x + w - 7, y + h - 2, 4, 2);
  // Eyes take the aura color
  const eye = glow ?? "#ff5252";
  rect(ctx, eye, x + 5, y + 3, 2, 2);
  rect(ctx, eye, x + w - 7, y + 3, 2, 2);
}

function drawProjectiles(ctx: CanvasRenderingContext2D, battle: Battle): void {
  for (const p of battle.projectiles) {
    rect(ctx, "#ff7043", p.x - 1, p.y - 1, 3, 3);
    rect(ctx, "#ffd54f", p.x, p.y, 1, 1);
  }
}
