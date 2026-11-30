import { CONFIG } from "../config";
import { ELEMENTS, Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import { Rng } from "../core/rng";
import type { ReactionEvent, ReactionKind } from "../core/simulation";
import { ATTACKS, chooseAttack, type AttackKind } from "./attacks";
import { ENEMIES, attackPool, type EnemyKind } from "./enemies";
import type { ShapeKind } from "./gesture";
import {
  applyPoint,
  applyVector,
  clipSegment,
  distanceToSegment,
  reflectionAcross,
  segmentsCross,
  type Vec,
} from "./transform";
import { HERO_HEIGHT, HERO_WIDTH, Hero } from "./hero";
import { impactOf, type Impact } from "./impact";
import { DEFAULT_LEVEL, type LevelDef } from "./levels";
import { resolveReaction, type Aura, type ReactionName, type Resolved } from "./reactions";
import {
  BOOMERANG_HIT_GAP,
  BOOMERANG_REACH,
  CONJURE_COOLDOWN,
  MAX_SOLIDS,
  MIRROR_MAX_LENGTH,
  SLASH_CRIT_REACH,
  boomerangDamage,
  boomerangDistance,
  mirrorDamage,
  slashDamage,
  PYRAMID_EVERY,
  SHAPE_TO_SOLID,
  SOLID_LIFE,
  AIM_ASSIST,
  CUBE_GRAVITY,
  SPIKE_SPEED,
  cubeHp,
  dropDamage,
  solidDims,
  spikeDamage,
  sphereDamage,
  type Solid,
  type SolidElement,
  type SolidKind,
} from "./solids";
import { COMBO_RESET_STEPS, WEAPONS, type Weapon, type WeaponElement } from "./weapons";

export type Phase = "ready" | "fighting" | "intermission" | "won" | "lost";

/** Elements that can sit on the enemy as an aura. */
export type { Aura };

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
  /** Steps left of its entrance. It is drawn arriving and holds its fire until it ends. */
  enter: number;
  /** Electro-Charged: steps of shocks left. */
  charged: number;
  /** Steps until a reaction's side effect can happen again. */
  reactCool: number;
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

/** Something the hero's weapon sends flying: an arrow, an orb, a flame crescent, or a quake. */
export interface HeroShot {
  /** Arrow and orb from bows and orbs; crescent and quake from melee finishers. */
  style: "arrow" | "orb" | "crescent" | "quake" | "spike";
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
  | {
      kind: "damage";
      amount: number;
      x: number;
      y: number;
      aura: Aura | null;
      reaction?: string;
      /** How hard the hit feels: flash, knockback, sparks, shake, and freeze (game/impact.ts). */
      impact: Impact;
    }
  | { kind: "warning"; x: number; y: number; attack: AttackKind }
  | { kind: "projectileFired"; x: number; y: number; attack: AttackKind }
  | { kind: "projectileBlocked"; x: number; y: number; on: "stone" | "water" }
  /** Painted Pyro burned a shot, or a painted Electro spark at (fromX, fromY) zapped it. */
  | {
      kind: "shotStopped";
      x: number;
      y: number;
      by: "fire" | "electro";
      fromX: number;
      fromY: number;
    }
  /** One of the hero's shots reached the enemy. */
  | { kind: "shotLanded"; x: number; y: number; style: HeroShot["style"]; element: WeaponElement }
  | { kind: "shrineHit"; amount: number }
  | { kind: "enemyDefeated"; wave: number }
  | { kind: "waveStarted"; wave: number; enemy: EnemyKind }
  | {
      kind: "heroAttack";
      weapon: Weapon;
      x: number;
      y: number;
      /** Which hit of the combo (0 first), and whether it is the finisher. */
      combo: number;
      finisher: boolean;
    }
  | { kind: "reaction"; name: ReactionName; x: number; y: number }
  | { kind: "heroHurt"; x: number; y: number }
  | { kind: "enemyBlink"; x: number; y: number; appear: boolean }
  | { kind: "solidMade"; solid: SolidKind; element: SolidElement; x: number; y: number }
  | { kind: "solidHit"; solid: SolidKind; x: number; y: number }
  | { kind: "solidBroke"; solid: SolidKind; x: number; y: number }
  | { kind: "won" }
  | { kind: "lost" };

const STEPS_PER_SECOND = CONFIG.loop.simHz;
/** How long a sweeping beam lasts, in steps. */
export const BEAM_STEPS = 50;
/** How long an enemy takes to arrive at the start of a wave, in steps. */
export const ENTER_STEPS = 70;
/** How long a defeated enemy takes to fall apart before the next wave, in steps. */
export const FALL_STEPS = 64;
/** How many cells the herald backs away when the hero closes in. */
const HERALD_RETREAT = 6;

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

/** Reactions between painted cells on the field are the same four reactions as on the enemy. */
const GRID_REACTION_NAMES: Record<ReactionKind, ReactionName> = {
  steamBurst: "Vaporize",
  chainShock: "Electro-Charged",
  overblast: "Overloaded",
};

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
  /** The solids the player drew (cubes, pyramids, spheres). */
  readonly solids: Solid[] = [];
  private solidCool = 0;
  /** Steps left of a melee swing and its length, for drawing. */
  swingLeft = 0;
  swingLen = 1;
  /** Which combo hit the swing is (0 first), its power, and whether it is the finisher. */
  swingIndex = 0;
  swingFinisher = false;
  private swingPower = 1;
  private swingHitAt = -1;
  private heroCooldown = 0;
  /** The next hit of the combo, and steps since the last attack. */
  private comboStep = 0;
  private comboIdle = 0;
  /** Steps left of the white flash on the enemy and on the shrine after a hit (for drawing). */
  enemyFlash = 0;
  shrineFlash = 0;
  /** Steps left of the boss's lunge after it fires (for drawing). */
  enemyRecoil = 0;
  /** Knockback from the last hit, in recoil units, back to 0 one per step (drawing only). */
  enemyKnock = 0;
  /** Steps since the enemy was defeated, while it falls apart (for drawing). */
  fallen = 0;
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
    this.enemyKnock = 0;
    this.shrineFlash = 0;
    this.clearField();
    this.phase = "ready";
    this.wave = 1;
    this.baseHp = CONFIG.base.hp;
    this.projectiles.length = 0;
    this.shots.length = 0;
    this.solids.length = 0;
    this.solidCool = 0;
    this.swingLeft = 0;
    this.swingHitAt = -1;
    this.comboStep = 0;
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
    this.comboStep = 0;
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
    if (this.enemyRecoil !== 0) this.enemyRecoil -= Math.sign(this.enemyRecoil);
    if (this.enemyKnock > 0) this.enemyKnock--;
    if (this.shrineFlash > 0) this.shrineFlash--;
    if (this.phase === "fighting" || this.phase === "intermission") {
      const b = this.heroBounds;
      this.hero.update(b.min, b.max);
    }
    if (this.phase === "intermission" || this.phase === "won") this.fallen++;
    if (this.phase === "intermission") {
      this.shots.length = 0;
      if (--this.intermissionSteps <= 0) this.nextWave();
      return;
    }
    if (this.phase !== "fighting") return;

    this.moveEnemy();
    for (const r of reactions) this.applyGridReaction(r);
    if (this.enemy.hp <= 0) {
      this.enemyDefeated();
      return;
    }

    if (this.enemy.aura && --this.enemy.auraSteps <= 0) this.enemy.aura = null;
    this.tickCharged();
    this.heroAttack();
    this.moveSolids();
    this.moveShots();
    if (this.enemy.vanish > 0 || this.enemy.enter > 0) {
      // A phantom that is gone, or an enemy still arriving, holds its fire.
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
    this.fallen = 0;
    // The herald waits a few cells closer than its limit and backs away when the hero comes near.
    const startX = def.move === "hover" ? x - HERALD_RETREAT : x;
    this.enemy = {
      kind,
      pool: attackPool(def, lv.attacks),
      rect: { x: startX, y, w: def.w, h: def.h },
      anchorX: x,
      anchorY: y,
      clock: 0,
      px: startX,
      vanish: 0,
      blinkIn: 240,
      stompCool: 0,
      enter: ENTER_STEPS,
      charged: 0,
      reactCool: 0,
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
    if (e.enter > 0) {
      // A phantom appears in a ring of light as it arrives.
      if (e.enter === ENTER_STEPS && e.kind === "phantom") {
        this.events.push({
          kind: "enemyBlink",
          x: r.x + r.w / 2,
          y: r.y + r.h / 2,
          appear: true,
        });
      }
      e.enter--;
    }
    switch (ENEMIES[e.kind].move) {
      case "hover": {
        // Keeps its distance: it backs away when the hero gets close, and returns when it leaves.
        const gap = r.x - (this.hero.x + HERO_WIDTH);
        const target = gap < 26 ? e.anchorX : e.anchorX - HERALD_RETREAT;
        e.px += (target - e.px) * 0.05;
        r.x = Math.round(e.px);
        break;
      }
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

  /** Ends the entrance at once and puts the enemy in its fighting spot (for tests and the bots). */
  skipEntrance(): void {
    const e = this.enemy;
    e.enter = 0;
    if (ENEMIES[e.kind].move === "hover") {
      e.px = e.anchorX;
      e.rect.x = e.anchorX;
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
    this.fallen = 0;
    this.hero.hop(); // a little jump of joy
    this.events.push({ kind: "enemyDefeated", wave: this.wave });
    this.projectiles.length = 0;
    this.shots.length = 0;
    this.solids.length = 0;
    if (this.wave >= this.levelDef.waves) {
      this.phase = "won";
      this.events.push({ kind: "won" });
    } else {
      this.phase = "intermission";
      this.intermissionSteps = Math.round(CONFIG.battle.intermissionSec * STEPS_PER_SECOND);
    }
  }

  /**
   * Painting on the enemy does nothing: damage comes from the weapon, skills, bursts, the solids
   * the player draws, and reactions between painted cells that happen close to the enemy. This one
   * hurts it, and has the same side effect as the reaction on the enemy itself.
   */
  private applyGridReaction(r: ReactionEvent): void {
    if (!this.targetable) return;
    const { rect } = this.enemy;
    const dx = r.x - (rect.x + rect.w / 2);
    const dy = r.y - (rect.y + rect.h / 2);
    if (Math.hypot(dx, dy) > CONFIG.battle.reactionRange) return;
    let damage: number = CONFIG.battle.reactionBurst[r.kind];
    if (r.kind === "chainShock") damage += r.size * 0.1;
    const name = GRID_REACTION_NAMES[r.kind];
    this.damageEnemy(damage, this.enemy.aura, name);
    this.afterReaction(name);
  }

  /** Applies one element to the enemy: it reacts with the aura, or becomes the new aura. */
  private applyAura(element: Aura | "geo"): Resolved {
    const r = resolveReaction(this.enemy.aura, element);
    this.enemy.aura = r.aura;
    if (r.aura && !r.reaction) {
      this.enemy.auraSteps = Math.round(CONFIG.battle.auraSec * STEPS_PER_SECOND);
    }
    return r;
  }

  /**
   * What each reaction does besides damage. Painted cells can react every step, so the side
   * effects wait a moment before they can happen again.
   */
  private afterReaction(name: ReactionName): void {
    const e = this.enemy;
    if (e.reactCool > 0) return;
    e.reactCool = Math.round(CONFIG.battle.reactionCooldownSec * STEPS_PER_SECOND);
    const r = e.rect;
    switch (name) {
      case "Overloaded": {
        // The blast staggers it: its next attack comes later, and it is knocked back.
        const delay = Math.round(CONFIG.battle.overloadedStaggerSec * STEPS_PER_SECOND);
        e.attackSteps = Math.min(e.attackInterval, e.attackSteps + delay);
        this.enemyRecoil = -10; // negative: thrown backward instead of lunging
        break;
      }
      case "Electro-Charged": {
        const c = CONFIG.battle.electroCharged;
        e.charged = Math.round(c.forSec * STEPS_PER_SECOND);
        break;
      }
      case "Crystallize": {
        const c = CONFIG.battle.crystallize;
        this.healShrine(c.heal);
        // A crystal shard rises between the shrine and the enemy, a small wall that blocks shots.
        const lo = this.shrine.x + this.shrine.w + 10;
        const hi = Math.max(lo, Math.min(r.x - 16, lo + 36));
        const x = Math.round(lo + this.rng.next() * (hi - lo));
        this.raiseSpike(x, c.shardHeight, c.shardHalfWidth);
        break;
      }
      default:
        break;
    }
    this.events.push({ kind: "reaction", name, x: r.x + r.w / 2, y: r.y + r.h / 2 });
  }

  /** A stone triangle standing on the ground, made only of empty cells (never over the hero). */
  private raiseSpike(x: number, height: number, halfWidth: number): void {
    const h = this.hero;
    for (let row = 0; row < height; row++) {
      const half = Math.round(halfWidth * (1 - row / height));
      for (let dx = -half; dx <= half; dx++) {
        const cx = x + dx;
        const cy = this.groundY - 1 - row;
        if (cx >= h.x - 1 && cx <= h.x + HERO_WIDTH + 1) continue;
        if (this.grid.inBounds(cx, cy) && this.grid.get(cx, cy) === Element.Empty) {
          this.grid.set(cx, cy, Element.Stone);
        }
      }
    }
  }

  /** Electro-Charged keeps shocking the enemy for a while. */
  private tickCharged(): void {
    const e = this.enemy;
    if (e.reactCool > 0) e.reactCool--;
    if (e.charged <= 0) return;
    e.charged--;
    const every = Math.round(CONFIG.battle.electroCharged.everySec * STEPS_PER_SECOND);
    if (e.charged % every === 0) this.damageEnemy(CONFIG.battle.electroCharged.tickDamage, null);
  }

  private damageEnemy(amount: number, aura: Aura | null, reaction?: string): void {
    if (!this.targetable) return;
    this.enemy.hp = Math.max(0, this.enemy.hp - amount);
    const impact = impactOf(amount, reaction !== undefined);
    // Turn it white for a few frames and knock it back. The knockback is only drawn, so hits
    // never slow the enemy's march (that is what the Overloaded stagger is for).
    this.enemyFlash = Math.max(this.enemyFlash, impact.flash);
    this.enemyKnock = Math.max(this.enemyKnock, impact.knock);
    const { rect } = this.enemy;
    this.events.push({
      kind: "damage",
      amount,
      x: rect.x + rect.w / 2,
      y: rect.y,
      aura,
      reaction,
      impact,
    });
  }

  /**
   * A direct hit from a skill or burst. It reacts with the enemy's aura exactly like painted cells
   * do: a different element in a pair multiplies the damage and uses up the aura.
   */
  strikeEnemy(element: Aura | "geo", amount: number): void {
    if (this.phase !== "fighting" || !this.targetable) return;
    const r = this.applyAura(element);
    this.damageEnemy(
      amount * r.multiplier,
      element === "geo" ? null : element,
      r.reaction ?? undefined,
    );
    if (r.reaction) this.afterReaction(r.reaction);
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
      let gone = this.step(p);
      if (!gone && p.kind !== "beam" && p.kind !== "wheel" && this.mirrorReflects(p)) gone = true;
      if (!gone && p.kind !== "beam" && this.cubeBlocks(p)) gone = true;
      if (!gone && p.kind !== "beam" && this.paintStops(p)) gone = true;
      if (!p.hitHero && p.kind !== "beam" && this.touchesHero(p)) {
        p.hitHero = true;
        this.hurtHero();
      }
      if (gone) this.projectiles.splice(i, 1);
    }
  }

  /**
   * Painted Pyro and Electro guard the field: a shot that flies into flames burns up (the flames
   * are used up with it), and a shot that comes near a spark is struck by lightning from it (the
   * spark is used up). Big shapes (the wheel, the square) are checked over their whole size.
   */
  private paintStops(p: Projectile): boolean {
    const cx = Math.round(p.x);
    const cy = Math.round(p.y);
    const { burnFlames, zapRange } = CONFIG.battle.paint;
    const reach = p.kind === "wheel" || p.kind === "square" ? p.size + 1 : 1;
    const flames: number[] = [];
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (this.grid.get(cx + dx, cy + dy) === Element.Fire) flames.push(cx + dx, cy + dy);
      }
    }
    if (flames.length / 2 >= burnFlames) {
      for (let k = 0; k < flames.length; k += 2) {
        this.grid.set(flames[k]!, flames[k + 1]!, Element.Empty);
      }
      this.events.push({ kind: "shotStopped", x: cx, y: cy, by: "fire", fromX: cx, fromY: cy });
      return true;
    }
    // The nearest spark in a disc around the shot (x² + y² <= r², the circle equation).
    const r = zapRange + (reach - 1);
    let best = Infinity;
    let sx = 0;
    let sy = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = dx * dx + dy * dy;
        if (d > r * r || d >= best) continue;
        if (this.grid.get(cx + dx, cy + dy) !== Element.Electro) continue;
        best = d;
        sx = cx + dx;
        sy = cy + dy;
      }
    }
    if (best === Infinity) return false;
    this.grid.set(sx, sy, Element.Empty);
    this.events.push({ kind: "shotStopped", x: cx, y: cy, by: "electro", fromX: sx, fromY: sy });
    return true;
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

  /**
   * The hero's weapon attacks by itself: a swing when the enemy is in reach, or a shot. Hits come
   * as a combo (see weapons.ts); the last hit is a finisher with its own move.
   */
  private heroAttack(): void {
    const h = this.hero;
    const w = this.weapon;
    if (this.swingLeft > 0) {
      this.swingLeft--;
      if (this.swingLeft === this.swingHitAt) this.meleeHit();
    }
    if (++this.comboIdle > COMBO_RESET_STEPS) this.comboStep = 0;
    if (this.heroCooldown > 0) {
      this.heroCooldown--;
      return;
    }
    if (h.stagger > 0 || !this.targetable) return;
    const index = Math.min(this.comboStep, w.combo.length - 1);
    const step = w.combo[index]!;
    const finisher = index === w.combo.length - 1;
    const hand = this.heroHand;
    if (w.melee) {
      if (!this.inMeleeReach() || this.swingLeft > 0) return;
      const base = w.style === "hammer" ? 14 : 9;
      this.swingLen = finisher ? base + 5 : base;
      this.swingLeft = this.swingLen;
      this.swingHitAt = Math.floor(this.swingLen * (w.style === "hammer" ? 0.4 : 0.55));
      this.swingIndex = index;
      this.swingPower = step.power;
      this.swingFinisher = finisher;
    } else {
      const style = w.style === "bow" ? "arrow" : "orb";
      this.shoot(style, hand.x, hand.y, w.damage * step.power, w.speed, 0);
      if (finisher) {
        // Triple Shot: two more arrows in a narrow fan. Orb Burst: two more orbs thrown wide,
        // which then curve back toward the enemy.
        const spread = style === "arrow" ? 0.12 : 0.9;
        for (const side of [-1, 1]) {
          this.shoot(style, hand.x, hand.y, w.finisherDamage, w.speed, side * spread);
        }
      }
    }
    this.heroCooldown = Math.round(step.recoverSec * STEPS_PER_SECOND);
    this.comboIdle = 0;
    this.comboStep = finisher ? 0 : index + 1;
    this.events.push({
      kind: "heroAttack",
      weapon: w,
      x: hand.x,
      y: hand.y,
      combo: index,
      finisher,
    });
  }

  /** How many hits of the current combo have landed (for the pips over the hero). */
  get comboShown(): number {
    return this.comboIdle > COMBO_RESET_STEPS ? 0 : this.comboStep;
  }

  /** Fires a hero shot at the enemy's center, turned by `turn` radians. */
  private shoot(
    style: HeroShot["style"],
    x: number,
    y: number,
    damage: number,
    speed: number,
    turn: number,
  ): void {
    const r = this.enemy.rect;
    const aim = Math.atan2(r.y + r.h / 2 - y, r.x + r.w / 2 - x) + turn;
    this.shots.push({
      style,
      x,
      y,
      vx: Math.cos(aim) * speed,
      vy: Math.sin(aim) * speed,
      damage,
      element: this.weapon.element,
      age: 0,
    });
  }

  /** Is the enemy inside the weapon's reach, horizontally and (for flyers) vertically? */
  private inMeleeReach(): boolean {
    const r = this.enemy.rect;
    const h = this.hero;
    const front = h.x + HERO_WIDTH;
    const weaponTop = this.groundY - HERO_HEIGHT - h.lift - 6;
    return r.x <= front + this.weapon.reach && r.x + r.w >= h.x + 4 && r.y + r.h >= weaponTop;
  }

  /** The moment a swing connects. A finisher also throws its special move. */
  private meleeHit(): void {
    if (!this.targetable || this.phase !== "fighting") return;
    const w = this.weapon;
    if (this.inMeleeReach()) this.strikeEnemy(w.element, w.damage * this.swingPower);
    if (!this.swingFinisher) return;
    const hand = this.heroHand;
    if (w.style === "sword") {
      // Flame Crescent: a slash that flies on, so it also finds a high or retreating enemy.
      this.shoot("crescent", hand.x, hand.y, w.finisherDamage, 2.2, 0);
    } else {
      // Quake Slam: a shock wave runs along the ground, and a rock spike rises behind the hero,
      // a little wall between the enemy and the shrine.
      this.shots.push({
        style: "quake",
        x: hand.x + 2,
        y: this.groundY - 2,
        vx: 1.5,
        vy: 0,
        damage: w.finisherDamage,
        element: w.element,
        age: 0,
      });
      const rockX = Math.round(this.hero.x - 6);
      if (rockX > this.shrine.x + this.shrine.w + 4) this.raiseSpike(rockX, 7, 2);
    }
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
      const pad = s.style === "crescent" ? 3 : 1;
      // The quake runs along the ground, so it only reaches an enemy that stands low.
      const hit =
        this.targetable &&
        s.x >= r.x - pad &&
        s.x <= r.x + r.w + pad &&
        (s.style === "quake"
          ? r.y + r.h >= this.groundY - 6
          : s.y >= r.y - pad && s.y <= r.y + r.h + pad);
      if (hit) {
        this.strikeEnemy(s.element, s.damage);
        this.events.push({
          kind: "shotLanded",
          x: Math.round(s.x),
          y: Math.round(s.y),
          style: s.style,
          element: s.element,
        });
      }
      const life = s.style === "quake" ? 70 : 160;
      if (
        hit ||
        s.age > life ||
        s.x > this.grid.width + 4 ||
        s.x < -6 ||
        s.y < -6 ||
        s.y > this.groundY
      ) {
        this.shots.splice(i, 1);
      }
    }
  }

  // Solids -------------------------------------------------------------------------------------

  /**
   * Turns a drawn shape into a solid of the given element. (cx, cy) is where it was drawn and
   * (w, h) how big, so the solid appears there at that size. `tip` is the way a triangle points.
   * Returns null while a fight is not on, or when the last drawing was too recent.
   */
  conjure(
    shape: ShapeKind,
    element: SolidElement,
    cx: number,
    cy: number,
    w: number,
    h: number,
    tip = 0,
    ends?: readonly [Vec, Vec],
  ): Solid | null {
    if (this.phase !== "fighting" || this.solidCool > 0) return null;
    let kind = SHAPE_TO_SOLID[shape];
    const e = this.enemy.rect;

    // A drawn line is the two ends of the stroke. It is a slash when it cuts the enemy's window,
    // and a mirror when it does not.
    let line: Solid["line"];
    if (kind === "mirror") {
      let a: Vec;
      let b: Vec;
      if (ends) {
        a = { x: ends[0].x, y: ends[0].y };
        b = { x: ends[1].x, y: ends[1].y };
      } else {
        const half = Math.hypot(w, h) / 2;
        a = { x: cx - Math.cos(tip) * half, y: cy - Math.sin(tip) * half };
        b = { x: cx + Math.cos(tip) * half, y: cy + Math.sin(tip) * half };
      }
      const cut = this.clipToEnemy(a, b);
      if (cut) {
        kind = "slash";
        const middle = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
        const crit = distanceToSegment(middle, cut.a, cut.b) <= SLASH_CRIT_REACH;
        line = { a, b, cut, crit };
      } else {
        // A mirror stays in the field, and is not longer than the field can hold.
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length > MIRROR_MAX_LENGTH) {
          const k = MIRROR_MAX_LENGTH / length;
          b = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        }
        const left = this.shrine.x + this.shrine.w + 1;
        for (const p of [a, b]) {
          p.x = Math.min(this.grid.width - 1, Math.max(left, p.x));
          p.y = Math.min(this.groundY - 1, Math.max(1, p.y));
        }
        line = { a, b };
      }
    }

    const { hw, hh } = solidDims(kind, w, h);
    // It stays in the field: right of the shrine, left of the edge, between the sky and the ground.
    let x = Math.min(this.grid.width - hw - 1, Math.max(this.shrine.x + this.shrine.w + hw, cx));
    let y = Math.min(this.groundY - hh, Math.max(hh + 1, cy));
    if (line) {
      x = (line.a.x + line.b.x) / 2;
      y = (line.a.y + line.b.y) / 2;
    }
    let aim = kind === "pyramid" || kind === "boomerang" ? tip : 0;
    let reach: number | undefined;
    if (kind === "boomerang") {
      // A boomerang pointed nearly at the enemy turns to fly right at it, and reaches just past it.
      const toEnemy = Math.atan2(e.y + e.h / 2 - y, e.x + e.w / 2 - x);
      let diff = toEnemy - aim;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= AIM_ASSIST + 0.12) {
        aim = toEnemy;
        const away = Math.hypot(e.x + e.w / 2 - x, e.y + e.h / 2 - y);
        reach = Math.min(BOOMERANG_REACH.max, Math.max(BOOMERANG_REACH.min, away + 8));
      } else {
        reach = BOOMERANG_REACH.unaimed;
      }
    }
    const solid: Solid = {
      kind,
      element,
      x,
      y,
      hw,
      hh,
      size: Math.max(hw, hh),
      aim,
      hp: cubeHp(element, hw, hh),
      life: SOLID_LIFE[kind],
      clock: 0,
      // A sphere sets off toward the enemy, faster when it is smaller.
      vx: kind === "sphere" ? (e.x + e.w / 2 >= x ? 1 : -1) * (1.15 - hw * 0.03) : 0,
      vy: 0,
      settled: false,
      hitCool: 0,
      hits: 0,
      ox: x,
      oy: y,
      ...(line ? { line } : {}),
      ...(reach !== undefined ? { reach } : {}),
    };
    // Two of a kind at most, and four in all: the oldest gives way. A slash is over in a blink
    // and takes no room.
    if (kind !== "slash") {
      const same = this.solids.filter((o) => o.kind === kind);
      if (same.length >= 2) this.removeSolid(same[0]!);
      const staying = this.solids.filter((o) => o.kind !== "slash");
      if (staying.length >= MAX_SOLIDS) this.removeSolid(staying[0]!);
    }
    this.solids.push(solid);
    this.solidCool = CONJURE_COOLDOWN;
    this.events.push({ kind: "solidMade", solid: kind, element, x: solid.x, y: solid.y });
    // The drawing is an attack from the first moment: a pyramid looses a fan of spikes as it forms,
    // and a slash cuts at once.
    if (kind === "pyramid") for (const turn of [-0.2, 0, 0.2]) this.fireSpike(solid, turn);
    if (kind === "slash" && line?.cut) {
      const { a, b } = line.cut;
      const damage = slashDamage(Math.hypot(b.x - a.x, b.y - a.y), line.crit === true);
      this.strikeEnemy(element, damage);
      this.events.push({
        kind: "solidHit",
        solid: "slash",
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      });
    }
    return solid;
  }

  /** The window around the enemy that a slash is clipped to, a little roomier than its body. */
  clipToEnemy(a: Vec, b: Vec): { a: Vec; b: Vec } | null {
    if (!this.targetable) return null;
    const e = this.enemy.rect;
    const cut = clipSegment(a, b, {
      left: e.x - 2,
      top: e.y - 2,
      right: e.x + e.w + 2,
      bottom: e.y + e.h + 2,
    });
    if (!cut) return null;
    return Math.hypot(cut.b.x - cut.a.x, cut.b.y - cut.a.y) >= 3 ? cut : null;
  }

  private removeSolid(solid: Solid): void {
    const i = this.solids.indexOf(solid);
    if (i >= 0) this.solids.splice(i, 1);
  }

  /** Cells of the grid that a solid's element leaves behind when it lands a hit. */
  private cellOf(element: SolidElement): ElementId {
    switch (element) {
      case "fire":
        return Element.Fire;
      case "water":
        return Element.Water;
      case "electro":
        return Element.Electro;
      default:
        return Element.Stone;
    }
  }

  /**
   * Writes a filled disc of the element into the grid, one row at a time (a scanline fill with
   * the circle equation). Only empty cells change, so it never erases a wall.
   */
  private stampDisc(cx: number, cy: number, r: number, element: SolidElement): void {
    const id = this.cellOf(element);
    const life = ELEMENTS[id].lifetime;
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      for (let dx = -half; dx <= half; dx++) {
        const x = Math.round(cx) + dx;
        const y = Math.round(cy) + dy;
        if (!this.grid.inBounds(x, y) || y >= this.groundY) continue;
        if (this.grid.get(x, y) === Element.Empty) this.grid.set(x, y, id, life);
      }
    }
  }

  /** A broken cube falls into a pile of rubble as wide and as high as the cube was. */
  private stampRubble(cx: number, hw: number, hh: number): void {
    const rows = Math.max(3, Math.round(hh * 0.8));
    for (let row = 0; row < rows; row++) {
      const half = Math.max(1, hw - Math.floor((row * hw) / (rows + 2)));
      const y = this.groundY - 1 - row;
      for (let x = Math.round(cx) - half; x < Math.round(cx) + half; x++) {
        if (this.grid.inBounds(x, y) && this.grid.get(x, y) === Element.Empty) {
          this.grid.set(x, y, Element.Stone);
        }
      }
    }
  }

  private moveSolids(): void {
    if (this.solidCool > 0) this.solidCool--;
    for (let i = this.solids.length - 1; i >= 0; i--) {
      const s = this.solids[i]!;
      s.clock++;
      if (--s.life <= 0) {
        if (s.kind !== "slash")
          this.events.push({ kind: "solidBroke", solid: s.kind, x: s.x, y: s.y });
        this.solids.splice(i, 1);
        continue;
      }
      if (s.kind === "cube") this.moveCube(s);
      else if (s.kind === "pyramid") this.movePyramid(s);
      else if (s.kind === "sphere") this.moveSphere(s, i);
      else if (s.kind === "boomerang") this.moveBoomerang(s);
    }
  }

  /** Is the enemy overlapping this box (half sizes hw and hh around x, y)? */
  private overlapsEnemy(x: number, y: number, hw: number, hh: number): boolean {
    const e = this.enemy.rect;
    return (
      this.targetable &&
      Math.abs(x - (e.x + e.w / 2)) <= hw + e.w / 2 &&
      Math.abs(y - (e.y + e.h / 2)) <= hh + e.h / 2
    );
  }

  /**
   * A cube falls from where it was drawn and lands on the ground. If it comes down on the enemy
   * it hits it with its weight, once. Then it stands as a wall.
   */
  private moveCube(s: Solid): void {
    if (s.settled) return;
    s.vy += CUBE_GRAVITY;
    s.y += s.vy;
    const landed = s.y + s.hh >= this.groundY;
    if (landed) s.y = this.groundY - s.hh;
    if (s.hits === 0 && this.overlapsEnemy(s.x, s.y, s.hw, s.hh)) {
      s.hits = 1;
      this.strikeEnemy(s.element, dropDamage(s.hw, s.hh));
      this.events.push({ kind: "solidHit", solid: "cube", x: s.x, y: s.y + s.hh });
    }
    if (landed) {
      s.settled = true;
      s.vy = 0;
      this.events.push({ kind: "solidHit", solid: "cube", x: s.x, y: this.groundY - 1 });
      // The impact runs along the ground toward the enemy as a shock wave, like the maul's quake.
      const e = this.enemy.rect;
      this.shots.push({
        style: "quake",
        x: s.x,
        y: this.groundY - 2,
        vx: e.x + e.w / 2 >= s.x ? 1.5 : -1.5,
        vy: 0,
        damage: Math.round(dropDamage(s.hw, s.hh) * 0.6),
        element: s.element,
        age: 0,
      });
    }
  }

  /**
   * A pyramid hangs where it was drawn and fires a spike at a steady beat in the direction its tip
   * points. If the tip points nearly at the enemy it turns the last bit to aim right at it, so a
   * rough drawing still hits.
   */
  private movePyramid(s: Solid): void {
    if (s.clock % PYRAMID_EVERY === 20) this.fireSpike(s, 0);
  }

  /** One spike from the tip of a pyramid, turned a little by `turn` radians. */
  private fireSpike(s: Solid, turn: number): void {
    const e = this.enemy.rect;
    let aim = s.aim;
    const toEnemy = Math.atan2(e.y + e.h / 2 - s.y, e.x + e.w / 2 - s.x);
    let diff = toEnemy - aim;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= AIM_ASSIST) aim = toEnemy;
    aim += turn;
    this.shots.push({
      style: "spike",
      x: s.x + Math.cos(aim) * s.hw * 1.2,
      y: s.y + Math.sin(aim) * s.hh * 1.2,
      vx: Math.cos(aim) * SPIKE_SPEED,
      vy: Math.sin(aim) * SPIKE_SPEED,
      damage: spikeDamage(s.hw),
      element: s.element,
      age: 0,
    });
  }

  /**
   * The sphere falls and bounces on the ground (a reflection: the vertical speed flips). Each
   * bounce is as high as the enemy so it can reach it. On the enemy it hits, leaves a disc of its
   * element in the grid, and bounces back the other way, off the shrine, and so on.
   */
  private moveSphere(s: Solid, index: number): void {
    const g = 0.06;
    const r = s.hw;
    s.vy += g;
    s.x += s.vx;
    s.y += s.vy;
    if (s.hitCool > 0) s.hitCool--;
    if (s.y + r >= this.groundY) {
      s.y = this.groundY - r;
      const e = this.enemy.rect;
      const wanted = Math.min(70, Math.max(10, this.groundY - (e.y + e.h / 2)));
      s.vy = -Math.sqrt(2 * g * wanted);
    }
    if (s.y - r <= 0) {
      s.y = r;
      s.vy = Math.abs(s.vy);
    }
    const left = this.shrine.x + this.shrine.w + r;
    if (s.x <= left && s.vx < 0) s.vx = -s.vx;
    if (s.x >= this.grid.width - r && s.vx > 0) s.vx = -s.vx;

    if (this.overlapsEnemy(s.x, s.y, r, r) && s.hitCool === 0) {
      const e = this.enemy.rect;
      this.strikeEnemy(s.element, sphereDamage(r));
      this.stampDisc(
        Math.max(e.x, Math.min(e.x + e.w, s.x)),
        s.y,
        Math.max(2, Math.round(r / 2)),
        s.element,
      );
      this.events.push({ kind: "solidHit", solid: "sphere", x: s.x, y: s.y });
      s.vx = -Math.abs(s.vx); // reflected: it heads back the other way
      s.hitCool = 24;
      if (++s.hits >= 3) {
        this.events.push({ kind: "solidBroke", solid: "sphere", x: s.x, y: s.y });
        this.solids.splice(index, 1);
      }
    }
  }

  /**
   * The boomerang follows a path out and back: its distance from where it started is a parabola in
   * time, zero at the start, farthest halfway, zero again at the end. Each step it is moved to
   * that spot (a translation along the way it points) while it spins (a rotation, in the drawing).
   */
  private moveBoomerang(s: Solid): void {
    const away = boomerangDistance(s.reach ?? BOOMERANG_REACH.unaimed, s.clock);
    s.x = Math.min(this.grid.width - 1, Math.max(0, s.ox + Math.cos(s.aim) * away));
    s.y = Math.min(this.groundY - s.hh, Math.max(s.hh, s.oy + Math.sin(s.aim) * away));
    if (s.hitCool > 0) s.hitCool--;
    if (s.hits < 2 && s.hitCool === 0 && this.overlapsEnemy(s.x, s.y, s.hw, s.hh)) {
      this.strikeEnemy(s.element, boomerangDamage(s.hw));
      this.events.push({ kind: "solidHit", solid: "boomerang", x: s.x, y: s.y });
      s.hits++;
      s.hitCool = BOOMERANG_HIT_GAP;
    }
  }

  /**
   * A shot that touches a mirror is reflected across the line the player drew. The reflection is
   * one matrix: move the line to the origin, turn it flat, flip it, turn back, move back. The
   * same matrix carries the shot's position and (without the move) its velocity, so it leaves at
   * the angle it came in. The shot is then the hero's own, and a shot that leaves nearly toward
   * the enemy is nudged to fly right at it.
   */
  private mirrorReflects(p: Projectile): boolean {
    for (const s of this.solids) {
      if (s.kind !== "mirror" || !s.line) continue;
      const { a, b } = s.line;
      const now = { x: p.x, y: p.y };
      const before = { x: p.x - p.vx, y: p.y - p.vy };
      if (!segmentsCross(before, now, a, b) && distanceToSegment(now, a, b) > 1) continue;
      const m = reflectionAcross(a, Math.atan2(b.y - a.y, b.x - a.x));
      const at = applyPoint(m, now);
      const v = applyVector(m, { x: p.vx, y: p.vy });
      const speed = Math.max(1.4, Math.hypot(v.x, v.y) * 1.8);
      let heading = Math.atan2(v.y, v.x);
      const e = this.enemy.rect;
      const toEnemy = Math.atan2(e.y + e.h / 2 - at.y, e.x + e.w / 2 - at.x);
      let diff = toEnemy - heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= AIM_ASSIST) heading = toEnemy;
      this.shots.push({
        style: "spike",
        x: at.x,
        y: at.y,
        vx: Math.cos(heading) * speed,
        vy: Math.sin(heading) * speed,
        damage: mirrorDamage(p.damage),
        element: s.element,
        age: 0,
      });
      this.events.push({ kind: "solidHit", solid: "mirror", x: now.x, y: now.y });
      return true;
    }
    return false;
  }

  /** A cube takes the shape that touches it, and breaks into rubble when it has taken enough. */
  private cubeBlocks(p: Projectile): boolean {
    const reach = p.kind === "bolt" ? 1.5 : p.size;
    for (const s of this.solids) {
      if (s.kind !== "cube") continue;
      if (Math.abs(p.x - s.x) > s.hw + reach || Math.abs(p.y - s.y) > s.hh + reach) continue;
      s.hp -= p.damage;
      this.events.push({ kind: "solidHit", solid: "cube", x: p.x, y: p.y });
      if (s.hp <= 0) {
        this.stampRubble(s.x, s.hw, s.hh);
        this.events.push({ kind: "solidBroke", solid: "cube", x: s.x, y: s.y });
        this.removeSolid(s);
      }
      return true;
    }
    return false;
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
    this.comboStep = 0;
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
