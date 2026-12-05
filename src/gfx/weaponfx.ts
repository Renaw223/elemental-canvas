import type { Battle } from "../game/battle/battle";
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
  // Between waves the hero cheers with empty hands, so the weapon is only drawn in a fight.
  if (battle.phase !== "fighting") return;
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
      // Hit 1 slashes down, hit 2 slashes back up, the finisher is a wide overhead arc.
      const fin = battle.swingFinisher;
      const [from, to] = fin ? [-2.6, 1.2] : battle.swingIndex === 1 ? [0.9, -2.0] : [-2.1, 0.8];
      const rest = -1.0;
      const angle = swinging ? from + easeOut(t) * (to - from) : rest;
      const len = fin ? 13 : 11;
      const tip = translate2d(rotate2d([len, 0], angle), hx, hy);
      if (swinging) {
        // The slash: a fading arc of pixels along the path of the tip (two rings for a finisher).
        const lo = Math.min(from, angle);
        const hi = Math.max(from, angle);
        for (let a = lo; a < hi; a += 0.08) {
          const near = Math.abs(a - angle) < 0.5;
          for (const extra of fin ? [2, 4] : [2]) {
            const p = translate2d(rotate2d([len + extra, 0], a), hx, hy);
            plot(ctx, [[Math.round(p[0]), Math.round(p[1])]], near ? c.hi : c.main);
          }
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
        // The slam: a shock line on the ground in front of the hero, wider for the finisher.
        const k = (t - 0.55) / 0.45;
        const size = battle.swingFinisher ? 10 : 5;
        const gx = Math.round(hx + 12 + k * 6);
        const y = battle.groundY - 1;
        plotLine(ctx, gx - Math.round(k * size), y, gx + Math.round(k * size), y, c.hi);
        if (battle.swingFinisher) {
          plotLine(
            ctx,
            gx - Math.round(k * size * 0.6),
            y - 1,
            gx + Math.round(k * size * 0.6),
            y - 1,
            c.main,
          );
        }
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

/**
 * Pips over the hero's head: how many hits of the combo have landed. The last pip lights up for
 * the finisher.
 */
export function drawComboPips(ctx: CanvasRenderingContext2D, battle: Battle): void {
  const done = battle.comboShown;
  if (done === 0 || battle.phase !== "fighting") return;
  const n = battle.weapon.combo.length;
  const c = palette(battle.weapon.element);
  const x0 = Math.round(battle.hero.x + 7 - (n * 3 - 1) / 2);
  const y = Math.round(battle.groundY - 22 - battle.hero.lift - 4);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i < done ? c.hi : "rgba(255, 255, 255, 0.25)";
    ctx.fillRect(x0 + i * 3, y, 2, 1);
  }
}

/** Arrows, orbs, flame crescents, and quakes in flight. */
export function drawHeroShots(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const s of battle.shots) {
    const c = palette(s.element);
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    if (s.style === "crescent") {
      // A crescent: points on two circles around the flight direction (polar coordinates).
      const dir = Math.atan2(s.vy, s.vx);
      for (let a = -1.2; a <= 1.2; a += 0.15) {
        for (const [r, col] of [
          [5, c.hi],
          [4, c.main],
        ] as const) {
          const p = translate2d(rotate2d([r - 3, 0], dir + a), s.x, s.y);
          plot(ctx, [[Math.round(p[0]), Math.round(p[1])]], col);
        }
      }
      plot(ctx, [[x, y]], "#ffffff");
    } else if (s.style === "quake") {
      // A rock wave: a small triangle that pulses as it runs along the ground.
      const h = 3 + ((s.age >> 2) & 1);
      const g = battle.groundY;
      fillPolygon(
        ctx,
        [
          [x - 3, g - 1],
          [x, g - 1 - h],
          [x + 3, g - 1],
        ],
        c.main,
      );
      plot(ctx, [[x, g - 1 - h]], c.hi);
    } else if (s.style === "spike") {
      // A pyramid's spike: a small triangle turned to face where it flies (a 2D rotation).
      const dir = Math.atan2(s.vy, s.vx);
      const tri = (
        [
          [3.5, 0],
          [-2.5, -2],
          [-2.5, 2],
        ] as [number, number][]
      ).map((p) => translate2d(rotate2d(p, dir), s.x, s.y));
      fillPolygon(ctx, tri, c.main);
      plot(ctx, [[Math.round(tri[0]![0]), Math.round(tri[0]![1])]], "#ffffff");
    } else if (s.style === "arrow") {
      // Tide Bow: a shaft (Bresenham), an arrowhead turned to the flight direction (a 2D
      // rotation of a small triangle, scanline filled), and a wave trail behind it: points along
      // a sine curve in the arrow's own frame, rotated and moved to where it flies.
      const dir = Math.atan2(s.vy, s.vx);
      const at = (lx: number, ly: number): [number, number] =>
        translate2d(rotate2d([lx, ly], dir), s.x, s.y) as [number, number];
      const tail = at(-6, 0);
      plotLine(ctx, tail[0], tail[1], s.x, s.y, c.main);
      fillPolygon(ctx, [at(2.5, 0), at(-1, -2), at(-1, 2)], c.hi);
      plot(ctx, [[x, y]], "#ffffff");
      for (let k = 0; k < 10; k++) {
        const lx = -7 - k;
        const ly = Math.sin(k * 0.9 - s.age * 0.6) * 1.6;
        const p = at(lx, ly);
        ctx.globalAlpha = 1 - k / 11;
        plot(
          ctx,
          [[Math.round(p[0]), Math.round(p[1])]],
          k % 3 === 0 ? "#ffffff" : k % 2 ? c.main : c.hi,
        );
      }
      ctx.globalAlpha = 1;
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
