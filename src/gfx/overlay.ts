import { CONFIG } from "../config";
import { enemyOffset } from "../game/motion";
import { ELEMENTS, Element } from "../core/elements";
import type { Aura, Battle } from "../game/battle";
import type { CharacterId } from "../game/characters";
import { heroSprite } from "./heroes";
import { cssColor, THEME } from "./palette";
import {
  CUBE_EDGES,
  CUBE_VERTICES,
  PYRAMID_EDGES,
  PYRAMID_VERTICES,
  fillPolygon,
  plotCircle,
  plotLine,
  plotPolyline,
  projectShape,
  rotate2d,
  translate2d,
} from "./shapes";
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
  /** Left edge in cells, and how high the character is hopping. */
  x: number;
  lift: number;
  /** Walking animation frame: 0 standing, 1 and 2 alternate legs. */
  walk: 0 | 1 | 2;
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  hero: HeroView,
): void {
  const sprite = heroSprite(hero.id, hero.casting, (tick >> 5) & 1 ? 1 : 0, hero.walk);
  // A soft shadow on the ground, shrinking as the hero hops.
  ctx.fillStyle = "rgba(8, 12, 24, 0.35)";
  const shrink = Math.min(4, Math.round(hero.lift));
  ctx.fillRect(Math.round(hero.x) + 2 + shrink, battle.groundY - 1, 10 - shrink * 2, 1);
  ctx.drawImage(sprite, Math.round(hero.x) - 1, battle.groundY - 22 - 1 - Math.round(hero.lift));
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
  const move = enemyOffset(tick, battle.warning, battle.enemyRecoil, battle.enemyFlash);
  // The boss floats, so a shadow on the ground shows how high it is.
  ctx.fillStyle = "rgba(8, 12, 24, 0.4)";
  const lift = Math.max(0, -move.dy);
  const shadowW = Math.max(8, 16 - lift);
  ctx.fillRect(enemy.rect.x + 8 - Math.round(shadowW / 2), battle.groundY - 1, shadowW, 1);
  ctx.drawImage(
    enemySprite(battle.wave, glow, bob, flash),
    enemy.rect.x - 1 + move.dx,
    enemy.rect.y - 1 + move.dy,
  );
}

/**
 * While the enemy charges an attack, its muzzle glows and the screen shows where the shape will go:
 * a dotted lane for bolts and triangles, a dotted arc for the cube, the rolling line for the wheel,
 * and a marked spot on the ground for shapes that fall from above.
 */
function drawWarning(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  if (!battle.warning) return;
  const m = battle.muzzle;
  const on = (tick >> 2) & 1;
  const kind = battle.enemy.nextAttack;
  ctx.fillStyle = ROSE;
  ctx.globalAlpha = on ? 0.9 : 0.5;
  ctx.fillRect(m.x - 2, m.y - 2, 5, 5);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(m.x, m.y, 1, 1);

  ctx.globalAlpha = on ? 0.45 : 0.2;
  const dots = (points: readonly (readonly [number, number])[]) => {
    ctx.fillStyle = ROSE;
    for (const [x, y] of points) ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  };
  const lane = (x0: number, y0: number, x1: number, y1: number) => {
    const n = 28;
    const pts: [number, number][] = [];
    for (let i = 1; i < n; i += 2) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
    dots(pts);
  };
  const tx = battle.shrine.x + battle.shrine.w / 2;
  const ty = battle.shrine.y + battle.shrine.h / 2;
  const floor = battle.groundY;
  const target = battle.enemy.nextTargetX;

  switch (kind) {
    case "bolt":
    case "triangle":
      lane(m.x, m.y, tx, ty);
      break;
    case "wheel":
      lane(m.x, floor - 6, battle.shrine.x + battle.shrine.w, floor - 6);
      break;
    case "cube": {
      const steps = 78;
      const g = 0.022;
      const vx = (tx - m.x) / steps;
      const vy = (ty - m.y) / steps - 0.5 * g * steps;
      const pts: [number, number][] = [];
      for (let t = 6; t < steps; t += 6) pts.push([m.x + vx * t, m.y + vy * t + 0.5 * g * t * t]);
      dots(pts);
      break;
    }
    case "square": {
      // A column of dots from the sky and a square outline on the spot where it will land.
      const col: [number, number][] = [];
      for (let y = 0; y < floor - 12; y += 4) col.push([target, y]);
      dots(col);
      ctx.globalAlpha = on ? 0.9 : 0.5;
      plotPolyline(
        ctx,
        [
          [target - 4, floor - 9],
          [target + 4, floor - 9],
          [target + 4, floor - 1],
          [target - 4, floor - 1],
        ],
        ROSE,
        true,
      );
      break;
    }
    case "pyramid": {
      for (const offset of [-12, 0, 12]) {
        const x = target + offset + 6;
        ctx.globalAlpha = on ? 0.9 : 0.5;
        plotPolyline(
          ctx,
          [
            [x - 3, floor - 1],
            [x + 3, floor - 1],
            [x, floor - 7],
          ],
          ROSE,
          true,
        );
        const col: [number, number][] = [];
        for (let y = 0; y < floor - 10; y += 5) col.push([x, y]);
        ctx.globalAlpha = on ? 0.35 : 0.15;
        dots(col);
      }
      break;
    }
  }
  ctx.globalAlpha = 1;
}

/** Each shape is drawn with the primitives from shapes.ts: lines, circles, polygons, 3D wireframes. */
function drawProjectiles(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const p of battle.projectiles) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    switch (p.kind) {
      case "triangle": {
        // A triangle rotated to point along its flight, filled by scanlines, then outlined.
        const s = p.size;
        const pts = (
          [
            [s * 1.3, 0],
            [-s, -s * 0.9],
            [-s, s * 0.9],
          ] as const
        ).map((v) => translate2d(rotate2d(v, p.angle), p.x, p.y));
        fillPolygon(ctx, pts, ROSE);
        plotPolyline(ctx, pts, "#ffffff", true);
        break;
      }
      case "square": {
        const s = p.size;
        const box: [number, number][] = [
          [p.x - s, p.y - s],
          [p.x + s, p.y - s],
          [p.x + s, p.y + s],
          [p.x - s, p.y + s],
        ];
        // A streak above it shows it is falling fast.
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = ROSE;
        ctx.fillRect(x - 1, y - s - 9, 3, 8);
        ctx.globalAlpha = 1;
        fillPolygon(ctx, box, ROSE_DEEP);
        const inner = box.map(
          ([bx, by]) => [p.x + (bx - p.x) * 0.55, p.y + (by - p.y) * 0.55] as const,
        );
        fillPolygon(ctx, inner, ROSE);
        plotPolyline(ctx, box, "#ffffff", true);
        break;
      }
      case "wheel": {
        // A circle by the midpoint algorithm with spokes rotated by the rolling angle.
        const r = p.size;
        plotCircle(ctx, x, y, r, "#ffffff");
        plotCircle(ctx, x, y, r - 1, ROSE);
        plotCircle(ctx, x, y, 2, ROSE_DEEP);
        for (let k = 0; k < 4; k++) {
          const end = translate2d(rotate2d([r - 1, 0], p.angle + (k * Math.PI) / 2), p.x, p.y);
          plotLine(ctx, x, y, end[0], end[1], ROSE);
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y, 1, 1);
        break;
      }
      case "cube": {
        const pts = projectShape(CUBE_VERTICES, p.size, p.rotX, p.rotY, 4).map((v) =>
          translate2d(v, p.x, p.y),
        );
        for (const [a, b] of CUBE_EDGES) {
          plotLine(
            ctx,
            pts[a]![0],
            pts[a]![1],
            pts[b]![0],
            pts[b]![1],
            (a + b) & 1 ? ROSE : "#ffffff",
          );
        }
        ctx.fillStyle = ROSE_DEEP;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        break;
      }
      case "pyramid": {
        const pts = projectShape(PYRAMID_VERTICES, p.size, 0.35, p.rotY, 4).map((v) =>
          translate2d(v, p.x, p.y),
        );
        for (const [a, b] of PYRAMID_EDGES) {
          plotLine(ctx, pts[a]![0], pts[a]![1], pts[b]![0], pts[b]![1], b === 4 ? "#ffffff" : ROSE);
        }
        break;
      }
      default: {
        // The plain bolt: a fading tail behind the shard.
        ctx.fillStyle = ROSE_DEEP;
        ctx.fillRect(Math.round(p.x - p.vx * 6), Math.round(p.y - p.vy * 6), 1, 1);
        ctx.fillStyle = ROSE;
        ctx.fillRect(Math.round(p.x - p.vx * 3), Math.round(p.y - p.vy * 3), 2, 2);
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.fillStyle = (tick >> 1) & 1 ? "#ffffff" : "#ffe6ee";
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}
