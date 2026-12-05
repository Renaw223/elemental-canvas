// Draws the battle actors on top of the grid from the state in Battle: the shrine, the hero, the
// enemies with their aura marks, attack warnings, every shot in flight, and the Absolute Zero frost.

import { CONFIG } from "../config";
import { ENEMIES } from "../game/battle/enemies";
import { defeatPose, enemyOffset, enterPose } from "../game/battle/motion";
import { ELEMENTS, Element } from "../core/elements";
import {
  ENTER_STEPS,
  FALL_STEPS,
  beamAngles,
  type Aura,
  type Battle,
  type Enemy,
} from "../game/battle/battle";
import type { CharacterId } from "../game/party/characters";
import { heroSprite, type HeroPose } from "./heroes";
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
  scale2d,
  starPolygon,
  translate2d,
} from "./shapes";
import { drawSolids } from "./solidfx";
import { bossSprite, enemySprite, shrineSprite } from "./sprites";
import { drawComboPips, drawHeroShots, drawHeroWeapon } from "./weaponfx";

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
  drawEnemy(ctx, battle, tick);
  drawWarning(ctx, battle, tick);
  drawSolids(ctx, battle, tick);
  if (hero) {
    drawHero(ctx, battle, tick, hero);
    drawHeroWeapon(ctx, battle, tick);
    drawComboPips(ctx, battle);
  }
  drawHeroShots(ctx, battle, tick);
  drawProjectiles(ctx, battle, tick);
  drawFrostShots(ctx, battle, tick);
  drawAbsoluteZero(ctx, battle, tick);
}

const ICE = "#bfeeff";
const ICE_EDGE = "#f2fdff";

/** The Ice Dragon's shots glitter with frost, and its breath is an icy line. */
function drawFrostShots(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const p of battle.projectiles) {
    if (!p.frost) continue;
    ctx.globalAlpha = 0.85;
    if (p.kind === "beam") {
      plotLine(ctx, p.x, p.y, p.endX, p.endY, ICE);
    } else {
      const s = Math.max(2, Math.round(p.size)) + 1;
      ctx.strokeStyle = ICE;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(p.x) - s + 0.5, Math.round(p.y) - s + 0.5, s * 2, s * 2);
      ctx.fillStyle = ICE_EDGE;
      if ((tick >> 2) & 1) ctx.fillRect(Math.round(p.x), Math.round(p.y) - s - 1, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Absolute Zero: the field turns pale, frost creeps in from the edges, and snow falls. It fades
 * in its last moments.
 */
function drawAbsoluteZero(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  if (!battle.chilled) return;
  const w = battle.grid.width;
  const h = battle.grid.height;
  const fade = Math.min(1, battle.chill / 40);
  ctx.fillStyle = "#cfefff";
  ctx.globalAlpha = 0.18 * fade;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ICE_EDGE;
  for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = (0.34 - i * 0.055) * fade;
    ctx.fillRect(0, i, w, 1);
    ctx.fillRect(0, h - 1 - i, w, 1);
    ctx.fillRect(i, 0, 1, h);
    ctx.fillRect(w - 1 - i, 0, 1, h);
  }
  // Snowflakes: each falls at its own speed and sways on a sine wave.
  ctx.globalAlpha = 0.9 * fade;
  ctx.fillStyle = "#ffffff";
  for (let k = 0; k < 46; k++) {
    const y = (k * 29 + tick * (0.12 + (k % 3) * 0.07)) % battle.groundY;
    const x = (k * 47 + Math.sin(tick * 0.02 + k) * 3 + w) % w;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  ctx.globalAlpha = 1;
}

/** The active party member. Where it stands and how it moves come from `battle.hero`. */
export interface HeroView {
  id: CharacterId;
  /** Show the casting pose. */
  casting: boolean;
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  view: HeroView,
): void {
  const hero = battle.hero;
  // A stunned hero blinks.
  if (hero.stagger > 0 && (tick >> 1) & 1) return;
  // The pose tells the story: braced while an attack is coming, cheering after a wave is won,
  // kneeling when the shrine falls.
  const pose: HeroPose =
    battle.phase === "lost"
      ? "kneel"
      : battle.phase === "intermission" || battle.phase === "won"
        ? "cheer"
        : battle.warning && hero.grounded && !view.casting && battle.swingLeft === 0
          ? "guard"
          : "idle";
  const sprite = heroSprite(
    view.id,
    view.casting,
    (tick >> 5) & 1 ? 1 : 0,
    pose === "idle" ? hero.walkFrame : 0,
    pose,
  );
  // A soft shadow on the ground, shrinking as the hero jumps.
  ctx.fillStyle = "rgba(8, 12, 24, 0.35)";
  const shrink = Math.min(4, Math.round(hero.lift / 2));
  ctx.fillRect(Math.round(hero.x) + 2 + shrink, battle.groundY - 1, 10 - shrink * 2, 1);
  ctx.drawImage(sprite, Math.round(hero.x) - 1, battle.groundY - 22 - 1 - Math.round(hero.lift));
  if (battle.blazing) {
    // Blazing Blade: flames lick up from Ember's sword hand.
    const hand = battle.heroHand;
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k & 1 ? cssColor(THEME.pyro.hi) : cssColor(THEME.pyro.main);
      ctx.fillRect(
        Math.round(hand.x) + k * 2 - 2,
        Math.round(hand.y) - 2 - (((tick + k * 5) >> 2) % 4),
        1,
        2,
      );
    }
  }
  if (hero.frozen > 0) {
    // Frozen: a block of ice with bright edges and a crack, that blinks as it is about to break.
    if (hero.frozen < 30 && (tick >> 2) & 1) return;
    const x = Math.round(hero.x) - 2;
    const y = battle.groundY - 25 - Math.round(hero.lift);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = ICE;
    ctx.fillRect(x, y, 17, 25);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = ICE_EDGE;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, 16, 24);
    plotLine(ctx, x + 4, y + 3, x + 9, y + 11, ICE_EDGE);
    plotLine(ctx, x + 9, y + 11, x + 6, y + 18, ICE_EDGE);
    ctx.globalAlpha = 1;
  }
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
    ctx.fillRect(x + battle.shrine.w / 2 - 1, y - 2, 2, 2);
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  const bob = (tick >> 5) & 1 ? 1 : 0;
  // The one at the back first, so the front one stands over it.
  const order = [...battle.foes].sort((a, b) => b.slot - a.slot);
  for (const e of order) {
    if (e.dead) {
      if (e.fallen < FALL_STEPS) drawFallingEnemy(ctx, battle, e, bob);
    } else {
      drawFoe(ctx, battle, e, tick, bob);
    }
  }
}

/** A sprite drawn `scale` times bigger with its outline, its top-left corner at the hitbox. */
function drawScaled(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  scale: number,
): void {
  if (scale === 1) {
    ctx.drawImage(sprite, x - 1, y - 1);
    return;
  }
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    sprite,
    Math.round(x - scale),
    Math.round(y - scale),
    Math.round(sprite.width * scale),
    Math.round(sprite.height * scale),
  );
  ctx.imageSmoothingEnabled = smooth;
}

function drawFoe(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  enemy: Enemy,
  tick: number,
  bob: 0 | 1,
): void {
  const glow = enemy.aura ? auraColor(enemy.aura) : null;
  const def = ENEMIES[enemy.kind];
  const r = enemy.rect;
  // A hit turns it solid white for a few frames (see game/battle/impact.ts).
  const flash = enemy.flash > 0;
  const arriving =
    enemy.enter > 0 ? enterPose(enemy.kind, Math.min(1, enemy.enter / ENTER_STEPS)) : null;
  const move = enemyOffset(
    tick + enemy.slot * 37,
    battle.warningOf(enemy),
    // Knockback pushes it back the way a lunge pulls it forward.
    enemy.recoil - enemy.knock,
    enemy.flash,
    def.move !== "march" && def.move !== "hop",
  );
  // Floating enemies get a shadow on the ground; its size shows how high they are.
  const gone = enemy.vanish > 0;
  const height = battle.groundY - (r.y + r.h) - move.dy;
  ctx.fillStyle = "rgba(8, 12, 24, 0.4)";
  const shadowW = Math.max(6, Math.round(r.w * (1 - Math.min(0.5, height / 80))));
  // The shadow stays on the ground under the enemy, which shows where it is coming in.
  const shadowX = Math.round(r.x + r.w / 2 - shadowW / 2 + (arriving?.dx ?? 0));
  if (!gone && (!arriving || arriving.alpha > 0.4)) {
    ctx.fillRect(shadowX, battle.groundY - 1, shadowW, 1);
  }
  // A slime rises out of a puddle of water.
  if (enemy.kind === "slime" && arriving) {
    ctx.fillStyle = cssColor(THEME.hydro.main);
    ctx.fillRect(r.x - 2, battle.groundY - 1, r.w + 4, 1);
    ctx.fillStyle = cssColor(THEME.hydro.hi);
    ctx.fillRect(r.x + ((tick >> 2) % r.w), battle.groundY - 1, 2, 1);
  }
  // Winding up a burst: a red glow that pulses fast around it.
  if (battle.burstWarning(enemy) && !gone) {
    ctx.globalAlpha = 0.22 + ((tick >> 2) & 1) * 0.18;
    fillDisc(
      ctx,
      Math.round(r.x + r.w / 2 + move.dx),
      Math.round(r.y + r.h / 2 + move.dy),
      Math.round(Math.max(r.w, r.h) * 0.75),
      ROSE,
    );
    ctx.globalAlpha = 1;
  }
  // A boss stands in a glow that breathes slowly: dark red, or frost for the dragon.
  if (enemy.boss && !gone && !arriving) {
    ctx.globalAlpha = 0.14 + Math.sin(tick * 0.08) * 0.05;
    fillDisc(
      ctx,
      Math.round(r.x + r.w / 2 + move.dx),
      Math.round(r.y + r.h / 2 + move.dy),
      Math.round(r.w * 0.75),
      enemy.kind === "dragon" ? ICE : ROSE,
    );
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = gone ? 0.12 : (arriving?.alpha ?? 1);
  if (enemy.boss || enemy.mini) {
    // A boss has its own look: horns or a crown, spikes, and burning eyes (see bossSprite).
    const b = bossSprite(enemy.kind, bob, flash);
    drawScaled(
      ctx,
      b.canvas,
      r.x + move.dx + (arriving?.dx ?? 0) - b.ox * enemy.scale,
      r.y + move.dy + (arriving?.dy ?? 0) - b.oy * enemy.scale,
      enemy.scale,
    );
  } else {
    drawScaled(
      ctx,
      enemySprite(enemy.kind, battle.wave, glow, bob, flash),
      r.x + move.dx + (arriving?.dx ?? 0),
      r.y + move.dy + (arriving?.dy ?? 0),
      enemy.scale,
    );
  }
  ctx.globalAlpha = 1;
  if (enemy.armor > 0 && !gone && !arriving) {
    // Rock armor: a stone-colored bar over the foe that shrinks as it cracks.
    const bw = Math.max(8, r.w);
    const bx = Math.round(r.x + r.w / 2 - bw / 2 + move.dx);
    const by = Math.round(r.y - 11 + move.dy);
    ctx.fillStyle = "rgba(8, 12, 24, 0.7)";
    ctx.fillRect(bx - 1, by - 1, bw + 2, 3);
    ctx.fillStyle = "#d8cfb8";
    ctx.fillRect(bx, by, Math.max(1, Math.round((bw * enemy.armor) / enemy.armorMax)), 1);
  }
  if (enemy.aura && !gone && !arriving) {
    drawAuraMark(
      ctx,
      enemy.aura,
      // An innate aura never runs out, so its mark never blinks.
      enemy.aura === enemy.innate ? AURA_STEPS : enemy.auraSteps,
      r.x + r.w / 2 + move.dx,
      r.y - 7 + move.dy,
      tick,
    );
  }

  // Electro-Charged: little sparks jump around the enemy while the shocks last.
  if (enemy.charged > 0 && !gone) {
    const electro = cssColor(THEME.electro.hi);
    for (let k = 0; k < 3; k++) {
      const seed = (tick >> 2) * 7 + k * 13;
      const sx = r.x + ((seed * 37) % r.w);
      const sy = r.y + ((seed * 53) % r.h);
      plotLine(ctx, sx, sy, sx + (seed & 1 ? 2 : -2), sy + 2, k === 0 ? "#ffffff" : electro);
    }
  }
}

/** A filled disc, one row at a time: each row spans the circle equation x² + y² <= r². */
function fillDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}

/** Steps an aura lasts on the enemy, the same number battle.ts uses. */
const AURA_STEPS = Math.round(CONFIG.battle.auraSec * CONFIG.loop.simHz);

/**
 * The element now on the enemy, as a small mark over its head: a flame (a triangle) for Pyro, a
 * drop (a circle under a small triangle) for Hydro, and a turning diamond for Electro. The mark
 * pops in big (a scale about its middle), and blinks in its last second as a warning that the
 * aura is about to fade.
 */
function drawAuraMark(
  ctx: CanvasRenderingContext2D,
  aura: Aura,
  stepsLeft: number,
  x: number,
  y: number,
  tick: number,
): void {
  const age = AURA_STEPS - stepsLeft;
  const s = age < 6 ? 2 - age / 6 : 1;
  if (stepsLeft < 60 && (tick >> 3) & 1) return;
  const bob = (tick >> 4) & 1;
  const cx = Math.round(x);
  const cy = Math.round(y) - bob;
  const at = (pts: readonly (readonly [number, number])[]) =>
    pts.map((p) => translate2d(scale2d(p, s), cx, cy));
  // A dark backing disc keeps the mark readable on any backdrop.
  fillDisc(ctx, cx, cy, Math.round(4.5 * s), "#0b0f1a");
  const tone = aura === "fire" ? THEME.pyro : aura === "water" ? THEME.hydro : THEME.electro;
  const main = cssColor(tone.main);
  const hi = cssColor(tone.hi);
  if (aura === "fire") {
    fillPolygon(
      ctx,
      at([
        [0, -4],
        [3, 3],
        [-3, 3],
      ]),
      main,
    );
    fillPolygon(
      ctx,
      at([
        [0, -1],
        [1.5, 3],
        [-1.5, 3],
      ]),
      hi,
    );
  } else if (aura === "water") {
    fillPolygon(
      ctx,
      at([
        [0, -4],
        [2, -1],
        [-2, -1],
      ]),
      main,
    );
    fillDisc(ctx, cx, cy + Math.round(s), Math.round(2.5 * s), main);
    ctx.fillStyle = hi;
    ctx.fillRect(cx - 1, cy, 1, 1);
  } else {
    // The diamond turns: its width follows a cosine, like a square spinning in 3D.
    const w = 3 * Math.abs(Math.cos(tick * 0.12)) + 0.6;
    fillPolygon(
      ctx,
      at([
        [0, -4],
        [w, 0],
        [0, 4],
        [-w, 0],
      ]),
      main,
    );
    fillPolygon(
      ctx,
      at([
        [0, -2],
        [w * 0.5, 0],
        [0, 2],
        [-w * 0.5, 0],
      ]),
      hi,
    );
  }
}

/** A beaten enemy falls apart in its own way (see defeatPose) instead of blinking out. */
function drawFallingEnemy(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  enemy: Enemy,
  bob: 0 | 1,
): void {
  const t = enemy.fallen / FALL_STEPS;
  const gap = Math.max(0, battle.groundY - (enemy.rect.y + enemy.rect.h));
  const pose = defeatPose(enemy.kind, t, gap);
  const boss = enemy.boss || enemy.mini ? bossSprite(enemy.kind, bob, t < 0.12) : null;
  const sprite = boss?.canvas ?? enemySprite(enemy.kind, battle.wave, null, bob, t < 0.12);
  const w = sprite.width * enemy.scale;
  const h = sprite.height * enemy.scale;
  const cx = enemy.rect.x - enemy.scale * (1 + (boss?.ox ?? 0)) + pose.dx + w / 2;
  const cy = enemy.rect.y - enemy.scale * (1 + (boss?.oy ?? 0)) + pose.dy + h / 2;
  ctx.globalAlpha = Math.max(0, Math.min(1, pose.alpha));
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  if (pose.rot !== 0) ctx.rotate(pose.rot);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, -Math.round(w / 2), -Math.round(h / 2), Math.round(w), Math.round(h));
  ctx.restore();
  ctx.globalAlpha = 1;
}

/**
 * While the enemy charges an attack, its muzzle glows and the screen shows where the shape will go:
 * a dotted lane for bolts and triangles, a dotted arc for the cube, the rolling line for the wheel,
 * and a marked spot on the ground for shapes that fall from above.
 */
function drawWarning(ctx: CanvasRenderingContext2D, battle: Battle, tick: number): void {
  for (const e of battle.foes) if (battle.warningOf(e)) drawWarningOf(ctx, battle, e, tick);
}

function drawWarningOf(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  enemy: Enemy,
  tick: number,
): void {
  const m = battle.muzzleOf(enemy);
  const on = (tick >> 2) & 1;
  const kind = enemy.nextAttack;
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
  const target = enemy.nextTargetX;

  switch (kind) {
    case "bolt":
    case "triangle":
      lane(m.x, m.y, tx, ty);
      break;
    case "wheel":
      lane(m.x, floor - 6, battle.shrine.x + battle.shrine.w, floor - 6);
      break;
    case "star":
      // It hops along the ground: a lane just above the floor.
      lane(m.x, floor - 4, battle.shrine.x + battle.shrine.w, floor - 4);
      break;
    case "nova": {
      const aim = Math.atan2(ty - m.y, tx - m.x);
      for (const k of [-4, 0, 4]) {
        const a = aim + k * 0.05;
        lane(m.x, m.y, m.x + Math.cos(a) * 150, m.y + Math.sin(a) * 150);
      }
      break;
    }
    case "beam": {
      // The two edges of the sweep, and an arc joining them where the shrine stands.
      const { from, to } = beamAngles(m, battle.shrine, floor);
      const reach = Math.hypot(tx - m.x, ty - m.y) + 6;
      const arc: [number, number][] = [];
      for (let k = 0; k <= 8; k++) {
        const a = from + ((to - from) * k) / 8;
        arc.push([m.x + Math.cos(a) * reach, m.y + Math.sin(a) * reach]);
      }
      lane(m.x, m.y, arc[0]![0], arc[0]![1]);
      lane(m.x, m.y, arc[8]![0], arc[8]![1]);
      ctx.globalAlpha = on ? 0.9 : 0.5;
      plotPolyline(ctx, arc, ROSE);
      break;
    }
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
      case "nova": {
        // A small diamond.
        ctx.fillStyle = ROSE;
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y, 1, 1);
        break;
      }
      case "star": {
        // A five-point star turning as it bounces, filled by scanlines and outlined.
        const pts = starPolygon(p.x, p.y, p.size + 1.4, p.size * 0.5, 5, p.angle);
        fillPolygon(ctx, pts, ROSE);
        plotPolyline(ctx, pts, "#ffffff", true);
        break;
      }
      case "beam": {
        // A thick line from the muzzle to wherever it stopped, with a hot core and a flare.
        const flick = (tick >> 1) & 1;
        ctx.globalAlpha = 0.55;
        plotLine(ctx, p.x, p.y - 1, p.endX, p.endY - 1, ROSE_DEEP);
        plotLine(ctx, p.x, p.y + 1, p.endX, p.endY + 1, ROSE_DEEP);
        ctx.globalAlpha = 1;
        plotLine(ctx, p.x, p.y, p.endX, p.endY, ROSE);
        if (flick) plotLine(ctx, p.x, p.y, p.endX, p.endY, "#ffffff");
        plotCircle(ctx, p.endX, p.endY, flick ? 3 : 2, "#ffffff");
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
        // The shadow orb: a small sphere lit from the upper left (each pixel's brightness follows
        // how much it faces the light), with a short fading trail.
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = ROSE_DEEP;
        ctx.fillRect(Math.round(p.x - p.vx * 7), Math.round(p.y - p.vy * 7), 1, 1);
        ctx.fillRect(Math.round(p.x - p.vx * 4), Math.round(p.y - p.vy * 4), 2, 2);
        ctx.globalAlpha = 1;
        const r = 2;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy > r * r + 1) continue;
            const nz = Math.sqrt(Math.max(0, 1 - (dx * dx + dy * dy) / (r * r + 1)));
            const light = -0.45 * (dx / r) - 0.55 * (dy / r) + 0.7 * nz;
            ctx.fillStyle =
              light > 0.8 ? "#ffffff" : light > 0.4 ? "#ffd0dc" : light > 0.05 ? ROSE : ROSE_DEEP;
            ctx.fillRect(x + dx, y + dy, 1, 1);
          }
        }
      }
    }
  }
}
