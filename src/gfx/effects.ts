import { CONFIG } from "../config";
import { Rng } from "../core/rng";
import type { ReactionEvent } from "../core/simulation";
import type { Battle, BattleEvent, Aura } from "../game/battle";
import { drawText, textWidth } from "./font";
import { THEME, cssColor } from "./palette";

/** Colors come from the shared palette (see docs/effects.md). */
const COLOR = {
  fire: cssColor(THEME.pyro.main),
  fireHi: cssColor(THEME.pyro.hi),
  water: cssColor(THEME.hydro.main),
  waterHi: cssColor(THEME.hydro.hi),
  electro: cssColor(THEME.electro.main),
  electroHi: cssColor(THEME.electro.hi),
  stone: cssColor(THEME.geo.main),
  stoneHi: cssColor(THEME.geo.hi),
  steam: cssColor(THEME.steam),
  red: cssColor(THEME.rose),
  white: cssColor(THEME.white),
  gold: cssColor(THEME.ui.gold),
} as const;

const PALETTE: string[] = Object.values(COLOR);
const idx = (c: string): number => PALETTE.indexOf(c);

const AURA_COLOR: Record<Aura, string> = {
  fire: COLOR.fire,
  water: COLOR.water,
  electro: COLOR.electro,
};

interface FloatingText {
  text: string;
  x: number;
  y: number;
  age: number;
  life: number;
  color: string;
}

interface Ring {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
}

/**
 * Particles, floating numbers, rings, screen shake, flashes, and hit stops.
 * Step it once per simulation step; draw it after the grid. Pure data, no timers.
 */
export class Effects {
  /** Simulation steps the game should freeze. The game loop counts it down. */
  hitStop = 0;
  /** Screen shake in cells (decays by itself). */
  shake = 0;
  private flash = 0;
  private flashColor: string = COLOR.white;

  private readonly max = CONFIG.effects.maxParticles;
  private count = 0;
  private readonly x = new Float32Array(this.max);
  private readonly y = new Float32Array(this.max);
  private readonly vx = new Float32Array(this.max);
  private readonly vy = new Float32Array(this.max);
  private readonly gravity = new Float32Array(this.max);
  private readonly life = new Uint16Array(this.max);
  private readonly maxLife = new Uint16Array(this.max);
  private readonly color = new Uint8Array(this.max);
  private readonly size = new Uint8Array(this.max);

  private readonly texts: FloatingText[] = [];
  private readonly rings: Ring[] = [];
  private readonly rng = new Rng(CONFIG.sim.seed + 3);

  private pendingDamage = 0;
  private pendingColor: string = COLOR.white;
  private damageCooldown = 0;
  private readonly reduced: boolean;

  constructor() {
    this.reduced =
      CONFIG.effects.reducedMotion ||
      (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  get particleCount(): number {
    return this.count;
  }

  // Events -------------------------------------------------------------------------------------

  handleReaction(e: ReactionEvent): void {
    switch (e.kind) {
      case "steamBurst":
        this.burst(e.x, e.y, 14, [COLOR.steam, COLOR.waterHi, COLOR.fireHi], 0.6, 40, -0.02);
        this.addShake(1);
        break;
      case "chainShock":
        this.burst(e.x, e.y, 18, [COLOR.electro, COLOR.electroHi], 1.2, 22, 0);
        this.addShake(1);
        this.addFlash(COLOR.electroHi, 0.2);
        this.addHitStop(CONFIG.effects.hitStopSteps.chainShock);
        break;
      case "overblast":
        this.ring(e.x, e.y, e.size + 6, COLOR.fireHi);
        this.burst(e.x, e.y, 28, [COLOR.fire, COLOR.fireHi, COLOR.electroHi], 1.6, 28, 0);
        this.addShake(CONFIG.effects.maxShake);
        this.addFlash(COLOR.white, 0.4);
        this.addHitStop(CONFIG.effects.hitStopSteps.overblast);
        break;
    }
  }

  handleBattle(e: BattleEvent, battle: Battle): void {
    const enemy = battle.enemy.rect;
    switch (e.kind) {
      case "damage":
        this.pendingDamage += e.amount;
        this.pendingColor = e.aura ? AURA_COLOR[e.aura] : COLOR.white;
        if (e.reaction) this.addText(e.reaction.toUpperCase(), e.x, e.y - 13, COLOR.gold, 55);
        break;
      case "projectileFired":
        this.burst(e.x, e.y, 6, [COLOR.red, COLOR.white], 0.7, 14, 0);
        break;
      case "projectileBlocked":
        this.burst(
          e.x,
          e.y,
          10,
          e.on === "water"
            ? [COLOR.steam, COLOR.water, COLOR.waterHi]
            : [COLOR.stone, COLOR.stoneHi, COLOR.red],
          0.9,
          20,
          0.04,
        );
        this.addShake(0.8);
        break;
      case "shrineHit":
        this.burst(
          battle.shrine.x + 6,
          battle.shrine.y + 8,
          14,
          [COLOR.red, COLOR.white],
          1,
          24,
          0.03,
        );
        this.addShake(2);
        this.addFlash(COLOR.red, 0.25);
        this.addText(
          `-${Math.round(e.amount)}`,
          battle.shrine.x + 3,
          battle.shrine.y - 6,
          COLOR.red,
          50,
        );
        break;
      case "enemyDefeated":
        this.ring(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, 18, COLOR.white);
        this.burst(
          enemy.x + enemy.w / 2,
          enemy.y + enemy.h / 2,
          40,
          [COLOR.electro, COLOR.white, COLOR.fireHi],
          1.8,
          36,
          0.01,
        );
        this.addShake(2);
        this.addFlash(COLOR.white, 0.35);
        break;
      default:
        break;
    }
  }

  // Building blocks ----------------------------------------------------------------------------

  /** Sprays particles in all directions. Speed is the max cells per step. */
  burst(
    x: number,
    y: number,
    amount: number,
    colors: readonly string[],
    speed: number,
    life: number,
    gravity: number,
  ): void {
    for (let i = 0; i < amount; i++) {
      const angle = this.rng.next() * Math.PI * 2;
      const s = speed * (0.35 + this.rng.next() * 0.65);
      this.spawn(
        x,
        y,
        Math.cos(angle) * s,
        Math.sin(angle) * s,
        life * (0.6 + this.rng.next() * 0.4),
        colors[this.rng.int(colors.length)]!,
        gravity,
        this.rng.chance(0.25) ? 2 : 1,
      );
    }
  }

  /** A slow floating spark, used for ambience. */
  mote(x: number, y: number, color: string): void {
    this.spawn(
      x,
      y,
      (this.rng.next() - 0.5) * 0.08,
      -0.05 - this.rng.next() * 0.08,
      260,
      color,
      0,
      1,
    );
  }

  private spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    color: string,
    gravity: number,
    size: number,
  ): void {
    if (this.count >= this.max) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.gravity[i] = gravity;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.color[i] = idx(color);
    this.size[i] = size;
  }

  ring(x: number, y: number, maxRadius: number, color: string): void {
    this.rings.push({ x, y, radius: 1, maxRadius, color });
  }

  addText(text: string, x: number, y: number, color: string, life = 42): void {
    this.texts.push({ text, x, y, age: 0, life, color });
  }

  private addShake(amount: number): void {
    if (this.reduced) return;
    this.shake = Math.min(CONFIG.effects.maxShake, Math.max(this.shake, amount));
  }

  private addFlash(color: string, alpha: number): void {
    if (this.reduced) return;
    this.flash = Math.max(this.flash, alpha);
    this.flashColor = color;
  }

  private addHitStop(steps: number): void {
    if (!this.reduced) this.hitStop = Math.max(this.hitStop, steps);
  }

  // Update and draw ----------------------------------------------------------------------------

  /** One simulation step. */
  step(battle: Battle): void {
    // Particles: move, age, and remove by swapping with the last one.
    for (let i = this.count - 1; i >= 0; i--) {
      if (--this.life[i]! <= 0) {
        const last = --this.count;
        this.x[i] = this.x[last]!;
        this.y[i] = this.y[last]!;
        this.vx[i] = this.vx[last]!;
        this.vy[i] = this.vy[last]!;
        this.gravity[i] = this.gravity[last]!;
        this.life[i] = this.life[last]!;
        this.maxLife[i] = this.maxLife[last]!;
        this.color[i] = this.color[last]!;
        this.size[i] = this.size[last]!;
        continue;
      }
      this.vy[i] = this.vy[i]! + this.gravity[i]!;
      this.x[i] = this.x[i]! + this.vx[i]!;
      this.y[i] = this.y[i]! + this.vy[i]!;
    }

    for (const t of this.texts) {
      t.age++;
      t.y -= 0.18;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      if (this.texts[i]!.age >= this.texts[i]!.life) this.texts.splice(i, 1);
    }
    for (const r of this.rings) r.radius += (r.maxRadius - r.radius) * 0.18 + 0.2;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      if (this.rings[i]!.radius >= this.rings[i]!.maxRadius - 0.5) this.rings.splice(i, 1);
    }

    this.shake *= 0.9;
    if (this.shake < 0.05) this.shake = 0;
    this.flash *= 0.85;

    this.flushDamage(battle);
  }

  /** Damage arrives every step while the enemy is being hit. Show one number per short window. */
  private flushDamage(battle: Battle): void {
    if (this.damageCooldown > 0) this.damageCooldown--;
    if (this.pendingDamage <= 0 || this.damageCooldown > 0) return;
    const r = battle.enemy.rect;
    const shown = Math.max(1, Math.round(this.pendingDamage));
    this.addText(
      String(shown),
      r.x + r.w / 2 - 3 + this.rng.int(7) - 3,
      r.y - 2,
      this.pendingColor,
    );
    this.pendingDamage = 0;
    this.damageCooldown = CONFIG.effects.damageNumberEvery;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0.15, 1 - r.radius / r.maxRadius);
      ctx.fillStyle = r.color;
      const n = Math.max(12, Math.round(r.radius * 5));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        ctx.fillRect(
          Math.round(r.x + Math.cos(a) * r.radius),
          Math.round(r.y + Math.sin(a) * r.radius),
          1,
          1,
        );
      }
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < this.count; i++) {
      const fade = this.life[i]! / this.maxLife[i]!;
      ctx.globalAlpha = fade < 0.3 ? fade / 0.3 : 1;
      ctx.fillStyle = PALETTE[this.color[i]!]!;
      const s = this.size[i]!;
      ctx.fillRect(Math.round(this.x[i]!), Math.round(this.y[i]!), s, s);
    }
    ctx.globalAlpha = 1;

    for (const t of this.texts) {
      ctx.globalAlpha = t.age > t.life - 10 ? Math.max(0, (t.life - t.age) / 10) : 1;
      drawText(ctx, t.text, Math.round(t.x - textWidth(t.text) / 2), Math.round(t.y), t.color);
    }
    ctx.globalAlpha = 1;

    if (this.flash > 0.02) {
      ctx.globalAlpha = Math.min(0.5, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.globalAlpha = 1;
    }
  }
}
