import { CONFIG } from "../config";
import { Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import { Rng } from "../core/rng";
import type { ReactionEvent, ReactionKind } from "../core/simulation";
import { ATTACKS, chooseAttack, type AttackKind } from "./attacks";
import { ENEMIES, attackPool, type EnemyKind } from "./enemies";
import { HERO_HEIGHT, HERO_WIDTH, Hero } from "./hero";
import { DEFAULT_LEVEL, type LevelDef } from "./levels";
import { WEAPONS, type Weapon } from "./weapons";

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
  kind: EnemyKind;
  /** The attacks this enemy throws in this level. */
  pool: readonly AttackKind[];
  rect: Rect;
  /** Where its movement is centered, and a clock that drives the movement. */
  anchorX: number;
  anchorY: number;
  clock: number;
  /** Exact x while marching (the hitbox uses the rounded value). */
  px: number;
  /** Phantom: steps left while it is gone, and steps until it vanishes again. */
  vanish: number;
  blinkIn: number;
  /** Brute: steps until its next stomp can hurt the hero. */
  stompCool: number;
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
  /** Gravity pulling a thrown cube or star down, in cells per step squared. */
  gravity: number;
  /** Beam: turning speed and steps left, and where the beam ends this step. */
  spin: number;
  life: number;
  endX: number;
  endY: number;
  /** True once it has hurt the hero, so one shape hurts only once. */
  hitHero: boolean;
}

/** An arrow or orb shot by the hero's ranged weapon. */
export interface HeroShot {
  style: "arrow" | "orb";
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  element: Weapon["element"];
  age: number;
}

/** What happened in the battle. Effects, sound, and the HUD listen to these. */
export type BattleEvent =
  | { kind: "damage"; amount: number; x: number; y: number; aura: Aura | null; reaction?: string }
  | { kind: "warning"; x: number; y: number; attack: AttackKind }
  | { kind: "projectileFired"; x: number; y: number; attack: AttackKind }
  | { kind: "projectileBlocked"; x: number; y: number; on: "stone" | "water" }
  | { kind: "shrineHit"; amount: number }
  | { kind: "enemyDefeated"; wave: number }
  | { kind: "waveStarted"; wave: number; enemy: EnemyKind }
  | { kind: "heroAttack"; weapon: Weapon; x: number; y: number }
  | { kind: "heroHurt"; x: number; y: number }
  | { kind: "enemyBlink"; x: number; y: number; appear: boolean }
  | { kind: "won" }
  | { kind: "lost" };

const STEPS_PER_SECOND = CONFIG.loop.simHz;
/** How long a sweeping beam lasts, in steps. */
export const BEAM_STEPS = 50;

/**
 * The start and end angle of a beam sweep from the muzzle: from above the shrine down to the
 * ground in front of it. The end is written as a small turn from the start, so the beam never
 * swings the long way round when the angles sit on either side of straight left.
 */
export function beamAngles(
  m: { x: number; y: number },
  shrine: Rect,
  groundY: number,
): { from: number; to: number } {
  const from = Math.atan2(shrine.y - 16 - m.y, shrine.x + shrine.w / 2 - m.x);
  const target = Math.atan2(groundY - 1 - m.y, shrine.x + shrine.w + 8 - m.x);
  let turn = target - from;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  return { from, to: from + turn };
}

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
  /** The party member on the field. The player moves it; its weapon attacks by itself. */
  readonly hero: Hero;
  /** The weapon of the active party member (set by Abilities when the party changes). */
  weapon: Weapon = WEAPONS.pyro;
  readonly shots: HeroShot[] = [];
  /** Steps left of a melee swing and its length, for drawing. */
  swingLeft = 0;
  swingLen = 1;
  private swingHitAt = -1;
  private heroCooldown = 0;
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
    this.hero = new Hero(s.x + s.w + 4);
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
    this.shots.length = 0;
    this.swingLeft = 0;
    this.swingHitAt = -1;
    this.heroCooldown = 0;
    this.hero.reset();
    this.events = [];
    this.spawnEnemy();
  }

  start(): void {
    this.phase = "fighting";
    this.events.push({ kind: "waveStarted", wave: this.wave, enemy: this.enemy.kind });
  }

  /** The active party member changed: their weapon takes over after a short swap delay. */
  setWeapon(weapon: Weapon): void {
    if (weapon === this.weapon) return;
    this.weapon = weapon;
    this.heroCooldown = Math.max(this.heroCooldown, 12);
    this.swingLeft = 0;
    this.swingHitAt = -1;
  }

  /** How far left and right the hero may walk: melee heroes may walk right up to the enemy. */
  get heroBounds(): { min: number; max: number } {
    const min = this.shrine.x + this.shrine.w + 2;
    const gap = this.weapon.melee ? 3 : CONFIG.battle.heroReach;
    return { min, max: this.enemy.rect.x - HERO_WIDTH - gap };
  }

  /** Where the hero's hand is, for spawning shots and drawing the weapon. */
  get heroHand(): { x: number; y: number } {
    return { x: this.hero.x + HERO_WIDTH - 1, y: this.groundY - 9 - this.hero.lift };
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
    if (this.phase === "fighting" || this.phase === "intermission") {
      const b = this.heroBounds;
      this.hero.update(b.min, b.max);
    }
    if (this.phase === "intermission") {
      this.shots.length = 0;
      if (--this.intermissionSteps <= 0) this.nextWave();
      return;
    }
    if (this.phase !== "fighting") return;

    this.moveEnemy();
    this.applyContactDamage();
    for (const r of reactions) this.applyGridReaction(r);
    if (this.enemy.hp <= 0) {
      this.enemyDefeated();
      return;
    }

    if (this.enemy.aura && --this.enemy.auraSteps <= 0) this.enemy.aura = null;
    this.heroAttack();
    this.moveShots();
    if (this.enemy.vanish > 0) {
      // A phantom that is gone holds its fire until it is back.
    } else if (--this.enemy.attackSteps <= 0) {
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
    const kind = lv.roster[w % lv.roster.length] ?? "herald";
    const def = ENEMIES[kind];
    const maxHp = Math.round(
      CONFIG.enemy.baseHp * lv.hpScale * CONFIG.enemy.hpGrowthPerWave ** w * def.hpScale,
    );
    const interval = Math.round(
      CONFIG.enemy.attackIntervalSec *
        lv.attackScale *
        CONFIG.enemy.attackIntervalFactorPerWave ** w *
        def.intervalScale *
        STEPS_PER_SECOND,
    );
    // The wisp flies a wide loop, so its center sits further from the edge.
    const x = this.grid.width - e.rightMargin - def.w - (def.move === "fly" ? 8 : 0);
    const y = def.move === "fly" ? this.groundY - def.h - 24 : this.groundY - def.h;
    this.enemy = {
      kind,
      pool: attackPool(def, lv.attacks),
      rect: { x, y, w: def.w, h: def.h },
      anchorX: x,
      anchorY: y,
      clock: 0,
      px: x,
      vanish: 0,
      blinkIn: 240,
      stompCool: 0,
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

  /** Moves the enemy the way its kind moves (see ENEMIES). */
  private moveEnemy(): void {
    const e = this.enemy;
    const r = e.rect;
    e.clock++;
    if (e.stompCool > 0) e.stompCool--;
    switch (ENEMIES[e.kind].move) {
      case "fly":
        r.x = Math.round(e.anchorX + Math.sin(e.clock * 0.021) * 18);
        r.y = Math.round(e.anchorY + Math.sin(e.clock * 0.043) * 9);
        break;
      case "march": {
        const stopAt = this.shrine.x + this.shrine.w + 50;
        // It stops to stomp while it charges and fires, and walks otherwise.
        if (!this.warning && this.enemyRecoil === 0 && e.px > stopAt) e.px -= 0.05;
        r.x = Math.round(e.px);
        const hx = this.hero.x;
        // A hero standing right against the brute is stomped, unless it is in the air.
        const touching =
          hx + HERO_WIDTH + 6 >= r.x &&
          hx <= r.x + r.w &&
          this.hero.lift < 6 &&
          this.hero.stagger === 0;
        if (touching && e.stompCool === 0) {
          e.stompCool = 60;
          this.hurtHero();
        }
        break;
      }
      case "blink":
        if (e.vanish > 0) {
          if (--e.vanish === 0) {
            const lo = this.shrine.x + this.shrine.w + 64;
            const hi = this.grid.width - 6 - r.w;
            let nx = lo + Math.round(this.rng.next() * (hi - lo));
            if (Math.abs(nx - r.x) < 24) nx = nx > (lo + hi) / 2 ? nx - 40 : nx + 40;
            r.x = Math.max(lo, Math.min(hi, nx));
            e.blinkIn = 200 + this.rng.int(120);
            this.events.push({
              kind: "enemyBlink",
              x: r.x + r.w / 2,
              y: r.y + r.h / 2,
              appear: true,
            });
          }
        } else if (--e.blinkIn <= 0) {
          // Never vanish just before an attack: the warning would be missed.
          if (e.attackSteps > 100) {
            e.vanish = 30;
            this.events.push({
              kind: "enemyBlink",
              x: r.x + r.w / 2,
              y: r.y + r.h / 2,
              appear: false,
            });
          } else e.blinkIn = 20;
        }
        break;
      default:
        break;
    }
  }

  /** True while the enemy can be hit (a phantom between blinks cannot). */
  get targetable(): boolean {
    return this.enemy.vanish === 0;
  }

  /**
   * Chooses the attack for the next volley and, for shapes that fall from above, where they will
   * land. Choosing early is what lets the screen warn the player before it happens.
   */
  private pickNextAttack(first = false): void {
    const e = this.enemy;
    // The very first attack of a level is the plain bolt (when this enemy has it), so a new player
    // sees it first.
    e.nextAttack =
      first && this.wave === 1 && e.pool.includes("bolt")
        ? "bolt"
        : chooseAttack(e.pool, first ? null : e.nextAttack, this.rng);
    const from = this.shrine.x + 2;
    const to = this.shrine.x + this.shrine.w + 34;
    e.nextTargetX = Math.round(from + this.rng.next() * (to - from));
  }

  private nextWave(): void {
    this.wave++;
    this.projectiles.length = 0;
    this.spawnEnemy();
    this.phase = "fighting";
    this.events.push({ kind: "waveStarted", wave: this.wave, enemy: this.enemy.kind });
  }

  private enemyDefeated(): void {
    this.events.push({ kind: "enemyDefeated", wave: this.wave });
    this.projectiles.length = 0;
    this.shots.length = 0;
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
    if (!this.targetable) return;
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
    if (!this.targetable) return;
    const { rect } = this.enemy;
    const dx = r.x - (rect.x + rect.w / 2);
    const dy = r.y - (rect.y + rect.h / 2);
    if (Math.hypot(dx, dy) > CONFIG.battle.reactionRange) return;
    let damage: number = CONFIG.battle.reactionBurst[r.kind];
    if (r.kind === "chainShock") damage += r.size * 0.1;
    this.damageEnemy(damage, this.enemy.aura, GRID_REACTION_NAMES[r.kind]);
  }

  private damageEnemy(amount: number, aura: Aura | null, reaction?: string): void {
    if (!this.targetable) return;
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
    if (this.phase !== "fighting" || !this.targetable) return;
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
      spin: 0,
      life: 0,
      endX: x,
      endY: y,
      hitHero: false,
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
      case "nova": {
        // A dense fan of small bolts: polar coordinates, one angle step apart, around the aim.
        const aim = Math.atan2(sy - m.y, sx - m.x);
        for (let k = -4; k <= 4; k++) {
          const a = aim + k * 0.05;
          const vx = Math.cos(a) * speed * 0.85;
          const vy = Math.sin(a) * speed * 0.85;
          const p = this.make("nova", m.x, m.y, vx, vy);
          p.angle = a;
          p.size = 1;
          this.projectiles.push(p);
        }
        break;
      }
      case "star": {
        // A spinning star hopped out low: it bounces along the ground toward the shrine.
        const p = this.make("star", m.x, m.y, -0.7, -0.5);
        p.size = 3;
        p.gravity = 0.04;
        p.power = 6; // bounces left
        this.projectiles.push(p);
        break;
      }
      case "beam": {
        // A beam that sweeps down across the shrine: a line turned a little each step.
        const { from, to } = beamAngles(m, this.shrine, this.groundY);
        const p = this.make("beam", m.x, m.y, 0, 0);
        p.angle = from;
        p.life = BEAM_STEPS;
        p.spin = (to - from) / BEAM_STEPS;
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
      if (!p.hitHero && p.kind !== "beam" && this.touchesHero(p)) {
        p.hitHero = true;
        this.hurtHero();
      }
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
      case "star":
        return this.stepStar(p, cx, cy);
      case "beam":
        return this.stepBeam(p);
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

  /** The star bounces on the ground and bursts on the first wall or the shrine it meets. */
  private stepStar(p: Projectile, cx: number, cy: number): boolean {
    p.vy += p.gravity;
    p.angle += 0.35;
    if (p.y + p.size >= this.groundY) {
      p.y = this.groundY - p.size;
      p.vy = -Math.max(0.9, Math.abs(p.vy) * 0.85);
      if (--p.power <= 0) {
        this.impact(cx, this.groundY - 1, Element.Stone, 2);
        return true;
      }
      this.events.push({ kind: "projectileBlocked", x: cx, y: this.groundY - 1, on: "stone" });
    }
    const fx = cx - p.size;
    if (fx <= this.shrine.x + this.shrine.w) {
      this.hitShrine(p.damage);
      return true;
    }
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (!this.grid.inBounds(fx, y) || y >= this.groundY) continue;
      const c = this.grid.get(fx, y);
      if (c === Element.Stone || c === Element.Water || c === Element.Charged) {
        this.impact(fx, y, c, 2);
        return true;
      }
    }
    return false;
  }

  /**
   * A beam from the muzzle at the current angle: it stops at the first wall, water, the shrine, or
   * the ground. Walls are burned through a little each step, so a sweep cuts a slit.
   */
  private stepBeam(p: Projectile): boolean {
    const m = this.muzzle;
    p.x = m.x;
    p.y = m.y;
    p.angle += p.spin;
    const dx = Math.cos(p.angle);
    const dy = Math.sin(p.angle);
    let ex = p.x;
    let ey = p.y;
    for (let t = 2; t < 320; t++) {
      const x = Math.round(p.x + dx * t);
      const y = Math.round(p.y + dy * t);
      ex = x;
      ey = y;
      if (x < 0 || x >= this.grid.width || y >= this.groundY) break;
      if (y < 0) continue;
      if (!p.hitHero && this.pointHitsHero(x, y)) {
        p.hitHero = true;
        this.hurtHero();
      }
      if (this.inside(this.shrine, x, y)) {
        if (p.life % 5 === 0) this.hitShrine(p.damage);
        break;
      }
      const c = this.grid.get(x, y);
      if (c === Element.Stone || c === Element.Water || c === Element.Charged) {
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            const ny = y + oy;
            if (!this.grid.inBounds(nx, ny) || ny >= this.groundY) continue;
            const here = this.grid.get(nx, ny);
            if (here === Element.Stone) this.grid.set(nx, ny, Element.Empty);
            else if (here === Element.Water || here === Element.Charged) {
              this.grid.set(nx, ny, Element.Steam);
            }
          }
        }
        if (p.life % 6 === 0) this.events.push({ kind: "projectileBlocked", x, y, on: "stone" });
        break;
      }
    }
    p.endX = ex;
    p.endY = ey;
    return --p.life <= 0;
  }

  // The hero -----------------------------------------------------------------------------------

  /** The hero's weapon attacks by itself: a swing when the enemy is in reach, or a shot. */
  private heroAttack(): void {
    const h = this.hero;
    const w = this.weapon;
    if (this.swingLeft > 0) {
      this.swingLeft--;
      if (this.swingLeft === this.swingHitAt) this.meleeHit();
    }
    if (this.heroCooldown > 0) {
      this.heroCooldown--;
      return;
    }
    if (h.stagger > 0 || !this.targetable) return;
    const hand = this.heroHand;
    if (w.melee) {
      if (!this.inMeleeReach() || this.swingLeft > 0) return;
      this.swingLen = w.style === "hammer" ? 14 : 9;
      this.swingLeft = this.swingLen;
      this.swingHitAt = Math.floor(this.swingLen * (w.style === "hammer" ? 0.4 : 0.55));
    } else {
      const r = this.enemy.rect;
      const tx = r.x + r.w / 2;
      const ty = r.y + r.h / 2;
      const len = Math.hypot(tx - hand.x, ty - hand.y) || 1;
      this.shots.push({
        style: w.style === "bow" ? "arrow" : "orb",
        x: hand.x,
        y: hand.y,
        vx: ((tx - hand.x) / len) * w.speed,
        vy: ((ty - hand.y) / len) * w.speed,
        damage: w.damage,
        element: w.element,
        age: 0,
      });
    }
    this.heroCooldown = Math.round(w.intervalSec * STEPS_PER_SECOND);
    this.events.push({ kind: "heroAttack", weapon: w, x: hand.x, y: hand.y });
  }

  /** Is the enemy inside the weapon's reach, horizontally and (for flyers) vertically? */
  private inMeleeReach(): boolean {
    const r = this.enemy.rect;
    const h = this.hero;
    const front = h.x + HERO_WIDTH;
    const weaponTop = this.groundY - HERO_HEIGHT - h.lift - 6;
    return r.x <= front + this.weapon.reach && r.x + r.w >= h.x + 4 && r.y + r.h >= weaponTop;
  }

  private meleeHit(): void {
    if (!this.targetable || this.phase !== "fighting") return;
    if (this.inMeleeReach()) this.strikeEnemy(this.weapon.element, this.weapon.damage);
  }

  private moveShots(): void {
    const r = this.enemy.rect;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!;
      if (s.style === "orb") {
        // The orb turns toward the enemy a little each step.
        const tx = r.x + r.w / 2 - s.x;
        const ty = r.y + r.h / 2 - s.y;
        const len = Math.hypot(tx, ty) || 1;
        const speed = Math.hypot(s.vx, s.vy) || 1;
        s.vx += (tx / len) * speed * 0.12;
        s.vy += (ty / len) * speed * 0.12;
        const now = Math.hypot(s.vx, s.vy) || 1;
        s.vx = (s.vx / now) * speed;
        s.vy = (s.vy / now) * speed;
      }
      s.x += s.vx;
      s.y += s.vy;
      s.age++;
      const hit =
        this.targetable &&
        s.x >= r.x - 1 &&
        s.x <= r.x + r.w + 1 &&
        s.y >= r.y - 1 &&
        s.y <= r.y + r.h + 1;
      if (hit) this.strikeEnemy(s.element, s.damage);
      if (hit || s.age > 160 || s.x > this.grid.width + 4 || s.y < -6 || s.y > this.groundY) {
        this.shots.splice(i, 1);
      }
    }
  }

  private touchesHero(p: Projectile): boolean {
    const r = p.kind === "bolt" ? 1.5 : p.size;
    const h = this.hero;
    const bottom = this.groundY - h.lift;
    return (
      p.x + r >= h.x &&
      p.x - r <= h.x + HERO_WIDTH &&
      p.y + r >= bottom - HERO_HEIGHT &&
      p.y - r <= bottom
    );
  }

  private pointHitsHero(x: number, y: number): boolean {
    const h = this.hero;
    const bottom = this.groundY - h.lift;
    return x >= h.x && x <= h.x + HERO_WIDTH && y >= bottom - HERO_HEIGHT && y <= bottom;
  }

  /** Knocks the hero back and stuns it for a moment. It never costs the shrine anything. */
  private hurtHero(): void {
    if (this.hero.stagger > 0) return;
    this.hero.hurt(this.shrine.x + this.shrine.w + 2);
    this.swingLeft = 0;
    this.swingHitAt = -1;
    this.events.push({ kind: "heroHurt", x: this.hero.centerX, y: this.groundY - 12 });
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
    // Anyone standing in the blast is thrown back, unless they jumped clear of it.
    const h = this.hero;
    const near = Math.abs(h.centerX - x) <= blast + HERO_WIDTH / 2;
    if (near && h.lift < blast + 1 && y >= this.groundY - 12) this.hurtHero();
  }

  private inside(r: Rect, x: number, y: number): boolean {
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  }
}
