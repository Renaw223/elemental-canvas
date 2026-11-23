import { CONFIG } from "../config";
import { Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import { Rng } from "../core/rng";
import type { ReactionEvent, ReactionKind } from "../core/simulation";
import { ATTACKS, chooseAttack, type AttackKind } from "./attacks";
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
  /** The attack it is charging now, so the screen can announce it before it lands. */
  nextAttack: AttackKind;
  /** Where a falling shape will land (x), for the warning marker. */
  nextTargetX: number;
}

/** Something the enemy threw. Each kind moves and hits differently (see moveProjectiles). */
export interface Projectile {
  kind: AttackKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Half the width of the shape, or the radius of a wheel, in cells. */
  size: number;
  /** 2D spin angle in radians (the triangle points along its flight, the wheel rolls). */
  angle: number;
  /** 3D rotation about the x and y axes, for the cube and the pyramid. */
  rotX: number;
  rotY: number;
  /** Damage to the shrine if it connects. */
  damage: number;
  /** How many more cells a rolling wheel can chew through before it shatters. */
  power: number;
  /** Gravity pulling a thrown cube down, in cells per step squared. */
  gravity: number;
}

/** What happened in the battle. Effects, sound, and the HUD listen to these. */
export type BattleEvent =
  | { kind: "damage"; amount: number; x: number; y: number; aura: Aura | null; reaction?: string }
  | { kind: "warning"; x: number; y: number; attack: AttackKind }
  | { kind: "projectileFired"; x: number; y: number; attack: AttackKind }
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
  /** Steps left of the boss's lunge after it fires (for drawing). */
  enemyRecoil = 0;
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
    if (this.enemyRecoil > 0) this.enemyRecoil--;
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
      this.pickNextAttack();
    } else if (this.enemy.attackSteps === Math.round(CONFIG.battle.warningSec * STEPS_PER_SECOND)) {
      this.events.push({
        kind: "warning",
        x: this.muzzle.x,
        y: this.muzzle.y,
        attack: this.enemy.nextAttack,
      });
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
      nextAttack: "bolt",
      nextTargetX: 0,
    };
    this.pickNextAttack(true);
  }

  /**
   * Chooses the attack for the next volley and, for shapes that fall from above, where they will
   * land. Choosing early is what lets the screen warn the player before it happens.
   */
  private pickNextAttack(first = false): void {
    const e = this.enemy;
    // The very first attack of a level is always the plain bolt, so a new player sees it first.
    e.nextAttack = first ? "bolt" : chooseAttack(this.levelDef.attacks, e.nextAttack, this.rng);
    const from = this.shrine.x + 2;
    const to = this.shrine.x + this.shrine.w + 34;
    e.nextTargetX = Math.round(from + this.rng.next() * (to - from));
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
  strikeEnemy(element: Aura | "geo", amount: number): void {
    if (this.phase !== "fighting") return;
    let damage = amount;
    let reaction: string | undefined;
    const current = this.enemy.aura;

    if (element === "geo") {
      // Geo leaves no aura. Against an enemy that carries one, it crystallizes: more damage and
      // the aura is used up.
      if (current) {
        damage *= CONFIG.battle.crystallizeMultiplier;
        reaction = "Crystallize";
        this.enemy.aura = null;
      }
      this.damageEnemy(damage, null, reaction);
      return;
    }

    const aura = element;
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

  private make(kind: AttackKind, x: number, y: number, vx: number, vy: number): Projectile {
    return {
      kind,
      x,
      y,
      vx,
      vy,
      size: 2,
      angle: 0,
      rotX: 0,
      rotY: 0,
      damage: ATTACKS[kind].damage,
      power: 0,
      gravity: 0,
    };
  }

  /** Throws the attack the enemy has been charging. */
  private fire(): void {
    const m = this.muzzle;
    const kind = this.enemy.nextAttack;
    const speed = CONFIG.battle.projectile.speedCellsPerSec / STEPS_PER_SECOND;
    const sx = this.shrine.x + this.shrine.w / 2;
    const sy = this.shrine.y + this.shrine.h / 2;

    switch (kind) {
      case "bolt": {
        const count = this.volleySize;
        for (let k = 0; k < count; k++) {
          // Spread the shots over the height of the shrine, in a random order.
          const slot = count === 1 ? this.rng.next() : (k + this.rng.next()) / count;
          const ty = this.shrine.y + slot * this.shrine.h;
          const len = Math.hypot(sx - m.x, ty - m.y);
          this.projectiles.push(
            this.make("bolt", m.x, m.y, ((sx - m.x) / len) * speed, ((ty - m.y) / len) * speed),
          );
        }
        break;
      }
      case "triangle": {
        // Three triangles in a fan: the aim, and a little to each side (a 2D rotation of the aim).
        const aim = Math.atan2(sy - m.y, sx - m.x);
        for (const turn of [-0.2, 0, 0.2]) {
          const a = aim + turn;
          const p = this.make(
            "triangle",
            m.x,
            m.y,
            Math.cos(a) * speed * 0.9,
            Math.sin(a) * speed * 0.9,
          );
          p.angle = a;
          p.size = 3;
          this.projectiles.push(p);
        }
        break;
      }
      case "square": {
        // A heavy square drops straight down onto the marked spot.
        const p = this.make("square", this.enemy.nextTargetX, -8, 0, 1.0);
        p.size = 4;
        this.projectiles.push(p);
        break;
      }
      case "wheel": {
        // A wheel rolls along the ground toward the shrine, chewing through whatever stands there.
        const r = 5;
        const p = this.make("wheel", m.x, this.groundY - r - 1, -0.55, 0);
        p.size = r;
        p.power = CONFIG.battle.attacks.wheelPower;
        this.projectiles.push(p);
        break;
      }
      case "cube": {
        // A cube lobbed in an arc: a parabola from the muzzle to the shrine, spinning in 3D.
        const steps = 78;
        const g = 0.022;
        const p = this.make(
          "cube",
          m.x,
          m.y,
          (sx - m.x) / steps,
          (sy - m.y) / steps - 0.5 * g * steps,
        );
        p.size = 4;
        p.gravity = g;
        this.projectiles.push(p);
        break;
      }
      case "pyramid": {
        // Three pyramids fall from the sky, spaced out and leaning a little toward the shrine.
        const base = this.enemy.nextTargetX;
        for (const offset of [-12, 0, 12]) {
          const p = this.make(
            "pyramid",
            base + offset + 6,
            -8 - Math.abs(offset) * 0.4,
            -0.12,
            0.85,
          );
          p.size = 3;
          this.projectiles.push(p);
        }
        break;
      }
    }
    this.enemyRecoil = 12;
    this.events.push({ kind: "projectileFired", x: m.x, y: m.y, attack: kind });
  }

  private moveProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      const gone = this.step(p);
      if (gone) this.projectiles.splice(i, 1);
    }
  }

  /** Moves one projectile by one step. Returns true when it is used up and should be removed. */
  private step(p: Projectile): boolean {
    p.x += p.vx;
    p.y += p.vy;
    const cx = Math.round(p.x);
    const cy = Math.round(p.y);

    switch (p.kind) {
      case "square":
        return this.stepSquare(p, cx, cy);
      case "wheel":
        return this.stepWheel(p);
      case "cube":
        p.vy += p.gravity;
        p.rotX += 0.11;
        p.rotY += 0.17;
        return this.stepCell(p, cx, cy, CONFIG.battle.attacks.cubeBlast);
      case "pyramid":
        p.rotY += 0.14;
        return this.stepCell(p, cx, cy, CONFIG.battle.attacks.pyramidBlast);
      default:
        return this.stepCell(p, cx, cy, CONFIG.battle.projectile.blastRadius);
    }
  }

  /** Bolts, triangles, cubes, and pyramids stop at the first wall, water, or ground they touch. */
  private stepCell(p: Projectile, cx: number, cy: number, blast: number): boolean {
    if (!this.grid.inBounds(cx, cy) && cy < this.grid.height)
      return cx < 0 || cx >= this.grid.width;
    if (cy < 0) return false; // still above the top edge
    if (cx < 0 || cx >= this.grid.width || cy >= this.grid.height) return true;
    if (this.inside(this.shrine, cx, cy)) {
      this.hitShrine(p.damage);
      return true;
    }
    // Shapes that fall or arc also burst when they reach the ground.
    if (cy >= this.groundY - 1 && (p.kind === "cube" || p.kind === "pyramid")) {
      this.impact(cx, this.groundY - 1, Element.Stone, blast);
      return true;
    }
    const cell = this.grid.get(cx, cy);
    if (cell === Element.Stone || cell === Element.Water || cell === Element.Charged) {
      this.impact(cx, cy, cell, blast);
      return true;
    }
    return false;
  }

  /** The square lands when something is under it, then crushes what is around the landing spot. */
  private stepSquare(p: Projectile, cx: number, cy: number): boolean {
    const bottom = cy + p.size;
    let landed = bottom >= this.groundY;
    for (let x = cx - p.size; x <= cx + p.size && !landed; x++) {
      const c = this.grid.get(x, bottom + 1);
      if (
        bottom + 1 >= 0 &&
        (c === Element.Stone || c === Element.Water || c === Element.Charged)
      ) {
        landed = true;
      }
    }
    if (!landed) return false;
    const y = Math.min(bottom, this.groundY - 1);
    this.impact(cx, y, Element.Stone, CONFIG.battle.attacks.squareBlast);
    // Landing on the shrine, or right beside it, hurts it.
    const s = this.shrine;
    if (cx + p.size >= s.x - 2 && cx - p.size <= s.x + s.w + 2) this.hitShrine(p.damage);
    return true;
  }

  /** The wheel digs a circle out of the field as it rolls, and shatters when it runs out of power. */
  private stepWheel(p: Projectile): boolean {
    p.angle += p.vx / p.size;
    const r = p.size;
    const cx = Math.round(p.x);
    const cy = Math.round(p.y);
    let chewed = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!this.grid.inBounds(x, y) || y >= this.groundY) continue;
        const c = this.grid.get(x, y);
        if (c === Element.Stone) {
          this.grid.set(x, y, Element.Empty);
          chewed++;
        } else if (c === Element.Water || c === Element.Charged) {
          this.grid.set(x, y, Element.Steam);
          chewed++;
        }
      }
    }
    p.power -= chewed;
    if (chewed > 0 && p.power > 0 && (Math.round(p.x) & 3) === 0) {
      this.events.push({ kind: "projectileBlocked", x: cx - r, y: cy, on: "stone" });
    }
    if (p.power <= 0) {
      this.events.push({ kind: "projectileBlocked", x: cx, y: cy, on: "stone" });
      return true;
    }
    if (p.x - r <= this.shrine.x + this.shrine.w) {
      this.hitShrine(p.damage);
      return true;
    }
    return false;
  }

  private hitShrine(amount: number): void {
    this.baseHp -= amount;
    this.shrineFlash = 8;
    this.events.push({ kind: "shrineHit", amount });
  }

  /** Stone is eaten away, water boils into steam. `blast` is the radius in cells. */
  private impact(x: number, y: number, cell: ElementId, blast: number): void {
    const onWater = cell !== Element.Stone;
    const r = blast;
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
