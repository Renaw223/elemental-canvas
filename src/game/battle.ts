import { CONFIG } from "../config";
import { Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import { Rng } from "../core/rng";
import type { ReactionEvent, ReactionKind } from "../core/simulation";
import { DEFAULT_LEVEL, type LevelDef } from "./levels";

export type Phase = "ready" | "fighting" | "intermission" | "won" | "lost";

/** Elements that can sit on the enemy as an aura. */
export type Aura = "fire" | "water" | "electro";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Enemy {
  rect: Rect;
  hp: number;
  maxHp: number;
  aura: Aura | null;
  auraSteps: number;
  attackSteps: number;
  attackInterval: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** What happened in the battle. Effects, sound, and the HUD listen to these. */
export type BattleEvent =
  | { kind: "damage"; amount: number; x: number; y: number; aura: Aura | null; reaction?: string }
  | { kind: "warning"; x: number; y: number }
  | { kind: "projectileFired"; x: number; y: number }
  | { kind: "projectileBlocked"; x: number; y: number; on: "stone" | "water" }
  | { kind: "shrineHit"; amount: number }
  | { kind: "enemyDefeated"; wave: number }
  | { kind: "waveStarted"; wave: number }
  | { kind: "won" }
  | { kind: "lost" };

const STEPS_PER_SECOND = CONFIG.loop.simHz;

const REACTION_NAMES: Record<string, string> = {
  fireWater: "Steam Surge",
  fireElectro: "Overload",
  waterElectro: "Shock Wave",
};

const GRID_REACTION_NAMES: Record<ReactionKind, string> = {
  steamBurst: "Steam Burst",
  chainShock: "Chain Shock",
  overblast: "Overblast",
};

/** Maps a grid cell to the element it applies to the enemy, or null if it does nothing. */
function auraOf(id: number): Aura | null {
  switch (id) {
    case Element.Fire:
      return "fire";
    case Element.Water:
      return "water";
    case Element.Electro:
    case Element.Charged:
      return "electro";
    default:
      return null;
  }
}

function pairKey(a: Aura, b: Aura): keyof typeof CONFIG.battle.reactionMultiplier | null {
  const set = [a, b].sort().join("+");
  if (set === "fire+water") return "fireWater";
  if (set === "electro+fire") return "fireElectro";
  if (set === "electro+water") return "waterElectro";
  return null;
}

/**
 * The rules of one fight: an enemy with an aura, its projectiles, the shrine, and the waves.
 * It reads the grid but never draws. Call update() once per simulation step.
 */
export class Battle {
  phase: Phase = "ready";
  wave = 1;
  baseHp: number = CONFIG.base.hp;
  readonly shrine: Rect;
  readonly groundY: number;
  enemy!: Enemy;
  readonly projectiles: Projectile[] = [];
  /** Steps left of the white flash on the enemy and on the shrine after a hit (for drawing). */
  enemyFlash = 0;
  shrineFlash = 0;
  private events: BattleEvent[] = [];
  private intermissionSteps = 0;
  private readonly rng: Rng;

  constructor(
    readonly grid: Grid,
    seed: number = CONFIG.sim.seed + 2,
    private levelDef: LevelDef = DEFAULT_LEVEL,
  ) {
    this.rng = new Rng(seed);
    this.groundY = grid.height - CONFIG.battle.groundHeight;
    const s = CONFIG.battle.shrine;
    this.shrine = { x: s.x, y: this.groundY - s.h, w: s.w, h: s.h };
    this.reset();
  }

  /** True in the last moments before the enemy fires, so the screen can warn the player. */
  get warning(): boolean {
    return (
      this.phase === "fighting" &&
      this.enemy.attackSteps > 0 &&
      this.enemy.attackSteps <= CONFIG.battle.warningSec * STEPS_PER_SECOND
    );
  }

  get level(): LevelDef {
    return this.levelDef;
  }

  /** Number of waves in the current level. */
  get waves(): number {
    return this.levelDef.waves;
  }

  /** Switches to another level and resets the fight. */
  setLevel(level: LevelDef): void {
    this.levelDef = level;
    this.reset();
  }

  /** Back to the start screen: empty field, full shrine, wave 1. */
  reset(): void {
    this.enemyFlash = 0;
    this.shrineFlash = 0;
    this.clearField();
    this.phase = "ready";
    this.wave = 1;
    this.baseHp = CONFIG.base.hp;
    this.projectiles.length = 0;
    this.events = [];
    this.spawnEnemy();
  }

  start(): void {
    this.phase = "fighting";
    this.events.push({ kind: "waveStarted", wave: this.wave });
  }

  /** Removes every element and rebuilds the floor. */
  clearField(): void {
    this.grid.clear();
    for (let y = this.groundY; y < this.grid.height; y++) {
      for (let x = 0; x < this.grid.width; x++) this.grid.set(x, y, Element.Stone);
    }
  }

  drainEvents(): BattleEvent[] {
    return this.events.splice(0);
  }

  /** Where the enemy shoots from. */
  get muzzle(): { x: number; y: number } {
    const r = this.enemy.rect;
    return { x: r.x - 1, y: r.y + Math.floor(r.h * 0.35) };
  }

  update(reactions: readonly ReactionEvent[]): void {
    if (this.enemyFlash > 0) this.enemyFlash--;
    if (this.shrineFlash > 0) this.shrineFlash--;
    if (this.phase === "intermission") {
      if (--this.intermissionSteps <= 0) this.nextWave();
      return;
    }
    if (this.phase !== "fighting") return;

    this.applyContactDamage();
    for (const r of reactions) this.applyGridReaction(r);
    if (this.enemy.hp <= 0) {
      this.enemyDefeated();
      return;
    }

    if (this.enemy.aura && --this.enemy.auraSteps <= 0) this.enemy.aura = null;
    if (--this.enemy.attackSteps <= 0) {
      this.fire();
      this.enemy.attackSteps = this.enemy.attackInterval;
    } else if (this.enemy.attackSteps === Math.round(CONFIG.battle.warningSec * STEPS_PER_SECOND)) {
      this.events.push({ kind: "warning", x: this.muzzle.x, y: this.muzzle.y });
    }
    this.moveProjectiles();

    if (this.baseHp <= 0) {
      this.baseHp = 0;
      this.phase = "lost";
      this.projectiles.length = 0;
      this.events.push({ kind: "lost" });
    }
  }

  // Enemy --------------------------------------------------------------------------------------

  private spawnEnemy(): void {
    const e = CONFIG.battle.enemy;
    const w = this.wave - 1;
    const lv = this.levelDef;
    const maxHp = Math.round(CONFIG.enemy.baseHp * lv.hpScale * CONFIG.enemy.hpGrowthPerWave ** w);
    const interval = Math.round(
      CONFIG.enemy.attackIntervalSec *
        lv.attackScale *
        CONFIG.enemy.attackIntervalFactorPerWave ** w *
        STEPS_PER_SECOND,
    );
    this.enemy = {
      rect: {
        x: this.grid.width - e.rightMargin - e.w,
        y: this.groundY - e.h,
        w: e.w,
        h: e.h,
      },
      hp: maxHp,
      maxHp,
      aura: null,
      auraSteps: 0,
      attackSteps: interval,
      attackInterval: interval,
    };
  }

  private nextWave(): void {
    this.wave++;
    this.projectiles.length = 0;
    this.spawnEnemy();
    this.phase = "fighting";
    this.events.push({ kind: "waveStarted", wave: this.wave });
  }

  private enemyDefeated(): void {
    this.events.push({ kind: "enemyDefeated", wave: this.wave });
    this.projectiles.length = 0;
    if (this.wave >= this.levelDef.waves) {
      this.phase = "won";
      this.events.push({ kind: "won" });
    } else {
      this.phase = "intermission";
      this.intermissionSteps = Math.round(CONFIG.battle.intermissionSec * STEPS_PER_SECOND);
    }
  }

  /** Every painted cell touching the enemy is used up and hurts it. */
  private applyContactDamage(): void {
    const { rect } = this.enemy;
    let total = 0;
    let reaction: string | undefined;
    let lastAura: Aura | null = null;

    for (let y = rect.y - 1; y <= rect.y + rect.h; y++) {
      for (let x = rect.x - 1; x <= rect.x + rect.w; x++) {
        if (!this.grid.inBounds(x, y)) continue;
        const aura = auraOf(this.grid.get(x, y));
        if (!aura) continue;
        this.grid.set(x, y, Element.Empty);

        let damage = CONFIG.battle.hitDamage[aura];
        const current = this.enemy.aura;
        const key = current && current !== aura ? pairKey(current, aura) : null;
        if (key) {
          damage *= CONFIG.battle.reactionMultiplier[key];
          reaction = REACTION_NAMES[key];
          this.enemy.aura = null; // The reaction uses up the aura.
        } else {
          this.enemy.aura = aura;
          this.enemy.auraSteps = Math.round(CONFIG.battle.auraSec * STEPS_PER_SECOND);
        }
        total += damage;
        lastAura = aura;
      }
    }

    if (total > 0) this.damageEnemy(total, lastAura, reaction);
  }

  private applyGridReaction(r: ReactionEvent): void {
    const { rect } = this.enemy;
    const dx = r.x - (rect.x + rect.w / 2);
    const dy = r.y - (rect.y + rect.h / 2);
    if (Math.hypot(dx, dy) > CONFIG.battle.reactionRange) return;
    let damage: number = CONFIG.battle.reactionBurst[r.kind];
    if (r.kind === "chainShock") damage += r.size * 0.1;
    this.damageEnemy(damage, this.enemy.aura, GRID_REACTION_NAMES[r.kind]);
  }

  private damageEnemy(amount: number, aura: Aura | null, reaction?: string): void {
    this.enemy.hp = Math.max(0, this.enemy.hp - amount);
    this.enemyFlash = reaction ? 6 : 3;
    const { rect } = this.enemy;
    this.events.push({
      kind: "damage",
      amount,
      x: rect.x + rect.w / 2,
      y: rect.y,
      aura,
      reaction,
    });
  }

  /**
   * A direct hit from a skill or burst. It reacts with the enemy's aura exactly like painted cells
   * do: a different element in a pair multiplies the damage and uses up the aura.
   */
  strikeEnemy(aura: Aura, amount: number): void {
    if (this.phase !== "fighting") return;
    let damage = amount;
    let reaction: string | undefined;
    const current = this.enemy.aura;
    const key = current && current !== aura ? pairKey(current, aura) : null;
    if (key) {
      damage *= CONFIG.battle.reactionMultiplier[key];
      reaction = REACTION_NAMES[key];
      this.enemy.aura = null;
    } else {
      this.enemy.aura = aura;
      this.enemy.auraSteps = Math.round(CONFIG.battle.auraSec * STEPS_PER_SECOND);
    }
    this.damageEnemy(damage, aura, reaction);
  }

  /** Mends the shrine, never above full health. */
  healShrine(amount: number): void {
    if (this.phase === "lost") return;
    this.baseHp = Math.min(CONFIG.base.hp, this.baseHp + amount);
  }

  // Projectiles --------------------------------------------------------------------------------

  /** Shots per volley: later waves fire more at once, spread across the shrine. */
  get volleySize(): number {
    const p = CONFIG.battle.projectile;
    return Math.min(this.levelDef.maxVolley, 1 + Math.floor((this.wave - 1) / p.wavesPerExtraShot));
  }

  private fire(): void {
    const m = this.muzzle;
    const targetX = this.shrine.x + this.shrine.w / 2;
    const speed = CONFIG.battle.projectile.speedCellsPerSec / STEPS_PER_SECOND;
    const count = this.volleySize;
    for (let k = 0; k < count; k++) {
      // Spread the shots over the height of the shrine, in a random order.
      const slot = count === 1 ? this.rng.next() : (k + this.rng.next()) / count;
      const targetY = this.shrine.y + slot * this.shrine.h;
      const dx = targetX - m.x;
      const dy = targetY - m.y;
      const length = Math.hypot(dx, dy);
      this.projectiles.push({
        x: m.x,
        y: m.y,
        vx: (dx / length) * speed,
        vy: (dy / length) * speed,
      });
    }
    this.events.push({ kind: "projectileFired", x: m.x, y: m.y });
  }

  private moveProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      p.x += p.vx;
      p.y += p.vy;
      const cx = Math.round(p.x);
      const cy = Math.round(p.y);

      if (!this.grid.inBounds(cx, cy) || this.inside(this.shrine, cx, cy)) {
        if (this.inside(this.shrine, cx, cy)) this.hitShrine();
        this.projectiles.splice(i, 1);
        continue;
      }

      const cell = this.grid.get(cx, cy);
      if (cell === Element.Stone || cell === Element.Water || cell === Element.Charged) {
        this.impact(cx, cy, cell);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private hitShrine(): void {
    const amount = CONFIG.battle.projectile.damage;
    this.baseHp -= amount;
    this.shrineFlash = 8;
    this.events.push({ kind: "shrineHit", amount });
  }

  /** Stone is chipped away, water boils into steam. Either way the projectile is gone. */
  private impact(x: number, y: number, cell: ElementId): void {
    const onWater = cell !== Element.Stone;
    const r = CONFIG.battle.projectile.blastRadius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + 1) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.grid.inBounds(nx, ny) || ny >= this.groundY) continue;
        const here = this.grid.get(nx, ny);
        if (onWater && (here === Element.Water || here === Element.Charged)) {
          this.grid.set(nx, ny, Element.Steam);
        } else if (!onWater && here === Element.Stone) {
          this.grid.set(nx, ny, Element.Empty);
        }
      }
    }
    this.events.push({ kind: "projectileBlocked", x, y, on: onWater ? "water" : "stone" });
  }

  private inside(r: Rect, x: number, y: number): boolean {
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  }
}
