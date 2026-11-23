import type { Battle } from "../game/battle";
import { THEME, cssColor } from "./palette";
import { fillPolygon, plot, plotCircle, plotLine, rotate2d, translate2d } from "./shapes";

/**
 * Draws the active hero's weapon in hand, its swing, and the arrows and orbs it shoots. Everything
 * uses the primitives from shapes.ts: Bresenham lines for blades and shafts, the midpoint circle
 * for orbs, 2D rotation for the swing, and scanline fill for the hammer head.
 */

type Palette = { main: string; hi: string; deep: string };

function palette(element: "fire" | "water" | "electro" | "geo"): Palette {
  const tone = { fire: THEME.pyro, water: THEME.hydro, electro: THEME.electro, geo: THEME.geo }[
    element
  ];
  return { main: cssColor(tone.main), hi: cssColor(tone.hi), deep: cssColor(tone.deep) };
}

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** The weapon in the hero's hand. While a melee swing is on, it sweeps through an arc. */
export function drawHeroWeapon(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  if (battle.phase !== "fighting" && battle.phase !== "intermission") return;
  const w = battle.weapon;
  const c = palette(w.element);
  const hand = battle.heroHand;
  const hx = Math.round(hand.x);
  const hy = Math.round(hand.y);
  const swinging = battle.swingLeft > 0;
  // 0 at the start of a swing, 1 at the end
  const t = swinging ? 1 - battle.swingLeft / battle.swingLen : 0;

  switch (w.style) {
    case "sword": {
      const rest = -1.0;
      const angle = swinging ? -2.1 + easeOut(t) * 2.9 : rest;
      const len = 11;
      const tip = translate2d(rotate2d([len, 0], angle), hx, hy);
      if (swinging) {
        // The slash: a fading arc of pixels along the path of the tip.
        for (let a = -2.1; a < angle; a += 0.09) {
          const p = translate2d(rotate2d([len + 2, 0], a), hx, hy);
          plot(ctx, [[Math.round(p[0]), Math.round(p[1])]], a > angle - 0.5 ? c.hi : c.main);
        }
      }
      plotLine(ctx, hx, hy, tip[0], tip[1], "#f4f7fb");
      const mid = translate2d(rotate2d([len * 0.5, 0], angle), hx, hy);
      plotLine(ctx, hx, hy, mid[0], mid[1], c.main);
      const guard = translate2d(rotate2d([2, 0], angle), hx, hy);
      plot(ctx, [[Math.round(guard[0]), Math.round(guard[1])]], "#c99a4a");
      break;
    }
    case "hammer": {
      const rest = -1.2;
      const angle = swinging ? -2.2 + easeOut(t) * 3.3 : rest;
      const shaft = 9;
      const end = translate2d(rotate2d([shaft, 0], angle), hx, hy);
      plotLine(ctx, hx, hy, end[0], end[1], "#8a6a3c");
      // The head is a small rectangle turned with the shaft, filled by scanlines.
      const head = (
        [
          [-1, -3],
          [4, -3],
          [4, 3],
          [-1, 3],
        ] as const
      ).map((v) => translate2d(rotate2d(v, angle), end[0], end[1]));
      fillPolygon(ctx, head, c.deep);
      fillPolygon(
        ctx,
        head.map(
          (v) => [end[0] + (v[0] - end[0]) * 0.55, end[1] + (v[1] - end[1]) * 0.55] as const,
        ),
        c.main,
      );
      if (swinging && t > 0.55) {
        // The slam: a shock ring on the ground in front of the hero.
        const k = (t - 0.55) / 0.45;
        const gx = Math.round(hx + 12 + k * 6);
        plotLine(
          ctx,
          gx - Math.round(k * 5),
          battle.groundY - 1,
          gx + Math.round(k * 5),
          battle.groundY - 1,
          c.hi,
        );
      }
      break;
    }
    case "bow": {
      // A "(" turned the other way: the limb, and a string that is drawn back right after a shot.
      const top: [number, number] = [hx + 2, hy - 7];
      const bottom: [number, number] = [hx + 2, hy + 7];
      plotLine(ctx, top[0], top[1], hx + 5, hy - 3, c.main);
      plotLine(ctx, hx + 5, hy - 3, hx + 5, hy + 3, c.main);
      plotLine(ctx, hx + 5, hy + 3, bottom[0], bottom[1], c.main);
      plotLine(ctx, top[0], top[1], hx + 1, hy, c.hi);
      plotLine(ctx, hx + 1, hy, bottom[0], bottom[1], c.hi);
      break;
    }
    case "orb": {
      // A small orb hovering over the hand, with a ring that turns.
      const bob = Math.round(Math.sin(tick * 0.15) * 1.5);
      const ox = hx + 3;
      const oy = hy - 8 + bob;
      plotCircle(ctx, ox, oy, 3, c.main);
      plotCircle(ctx, ox, oy, 2, c.hi);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ox, oy, 1, 1);
      const a = tick * 0.12;
      const sp = translate2d(rotate2d([5, 0], a), ox, oy);
      plot(ctx, [[Math.round(sp[0]), Math.round(sp[1])]], c.hi);
      break;
    }
  }
}

/** Arrows and orbs in flight. */
export function drawHeroShots(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const s of battle.shots) {
    const c = palette(s.element);
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    if (s.style === "arrow") {
      const len = Math.hypot(s.vx, s.vy) || 1;
      const tx = s.x - (s.vx / len) * 6;
      const ty = s.y - (s.vy / len) * 6;
      plotLine(ctx, tx, ty, s.x, s.y, c.main);
      plot(ctx, [[x, y]], "#ffffff");
      plot(ctx, [[Math.round(tx), Math.round(ty)]], c.deep);
    } else {
      plotCircle(ctx, x, y, 2, c.main);
      ctx.fillStyle = (tick >> 1) & 1 ? "#ffffff" : c.hi;
      ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = c.hi;
      ctx.fillRect(Math.round(s.x - s.vx * 3), Math.round(s.y - s.vy * 3), 1, 1);
      ctx.fillRect(Math.round(s.x - s.vx * 6), Math.round(s.y - s.vy * 6), 1, 1);
      ctx.globalAlpha = 1;
    }
  }
}
