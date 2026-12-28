// The rules of the fight: waves, how enemies move and attack, boss traits, damage, reactions on
// the enemy, solids, and the shrine. Pure logic: it reads the grid but never draws, so the tests
// and balance bots run it headless.

import { CONFIG } from "../../config";
import { CELL_OF, ELEMENTS, Element, isSolidCell, type ElementId } from "../../core/elements";
import type { Grid } from "../../core/grid";
import { Rng } from "../../core/rng";
import type { ReactionEvent, ReactionKind } from "../../core/simulation";
import {
  ATTACKS,
  chooseAttack,
  isBodyAttack,
  isSignature,
  type AttackKind,
  type BodyAttack,
  type SignatureAttack,
} from "./attacks";
import { bezier, smooth, swoopControl } from "./actions";
import { ENEMIES, attackPool, type EnemyKind } from "./enemies";
import type { ShapeKind } from "../drawing/gesture";
import {
  applyPoint,
  applyVector,
  clipSegment,
  distanceToSegment,
  reflectionAcross,
  segmentsCross,
  type Vec,
} from "../drawing/transform";
import { HERO_HEIGHT, HERO_WIDTH, Hero } from "./hero";
import { impactOf, isHardBlow } from "./impact";
import { DEFAULT_LEVEL, waveKinds, type LevelDef } from "../campaign/levels";
import { resolveReaction, type Aura, type ReactionName, type Resolved } from "./reactions";
import {
  BOOMERANG_HIT_GAP,
  BOOMERANG_REACH,
  CONJURE_COOLDOWN,
  MAX_SOLIDS,
  MIRROR_HITS,
  maxOfKind,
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
  STAR_SPEED,
  STAR_SPIN_UP,
  SWORD_GROW,
  SWORD_SPEED,
  blastRadius,
  shardDamage,
  sphereBlastDamage,
  starDamage,
  starPointsAt,
  swordDamage,
  CUBE_GRAVITY,
  SPIKE_SPEED,
  cubeHp,
  dropDamage,
  solidDims,
  spikeDamage,
  sphereDamage,
  type Solid,
  type SolidElement,
} from "../drawing/solids";
import {
  SIGNATURE,
  freezeTide,
  startHazard,
  stepHazard,
  type Hazard,
  type HazardWorld,
} from "./signatures";
import { TRAIT_POWER, WARD } from "./traits";
import { PaintedStone } from "../drawing/walls";
import { COMBO_RESET_STEPS, WEAPONS, type Weapon, type WeaponElement } from "./weapons";
import type { BattleEvent, Enemy, HeroShot, Phase, Projectile, Rect } from "./types";

export * from "./types";

const STEPS_PER_SECOND = CONFIG.loop.simHz;
/** How long a sweeping beam lasts, in steps. */
export const BEAM_STEPS = 50;
/** How long an enemy takes to arrive at the start of a wave, in steps. */
export const ENTER_STEPS = 70;
/** Steps the second enemy of a group waits before it starts its entrance. */
export const ENTER_GAP = 34;
/** How long a defeated enemy takes to fall apart before the next wave, in steps. */
export const FALL_STEPS = 64;
/** How many cells the herald backs away when the hero closes in. */
const HERALD_RETREAT = 6;
/**
 * A wave of two shares out the strength of one: each enemy has this much of the health a lone
 * enemy would have, and waits this much longer between attacks. Together they are a little
 * tougher than one, and they come from two places at once.
 */
export const GROUP_HP_SHARE = 0.62;
export const GROUP_INTERVAL = 1.55;
/** Cells between two enemies of a group. */
const GROUP_GAP = 26;
/** A boss is drawn this much bigger, has this much more health, and attacks this much faster. */
export const BOSS_SCALE = 1.5;
export const BOSS_HP = 1.15;
export const BOSS_INTERVAL = 1;
/** Ember's Blazing Blade after her burst: sword damage up, and swings come faster. */
const BLAZE = { damage: 1.6, haste: 0.65 };

const sec = (s: number): number => Math.round(s * CONFIG.loop.simHz);

/** The rule this foe adds to the fight. Only a boss has one. */
function traitOf(e: Enemy) {
  return e.boss ? ENEMIES[e.kind].trait : undefined;
}

/** A shape on its way through the field: a falling cube, or one that flies. */
function isMoving(s: Solid): boolean {
  return s.kind === "cube"
    ? !s.settled
    : s.kind === "sphere" || s.kind === "boomerang" || s.kind === "star";
}

/** A foe's shield, for drawing: the element that cracks it, and how much of it is left (0 to 1). */
export function shieldOf(e: Enemy): { element: WeaponElement; left: number } | null {
  const element = ENEMIES[e.kind].weakness;
  if (!element || e.dead) return null;
  if (e.armor > 0) return { element, left: e.armor / e.armorMax };
  if (traitOf(e) === "storm" && e.aura === "electro") return { element, left: 1 };
  return null;
}
/**
 * The painted cells an element reacts with when a shape or a heavy shot of it passes through them.
 * Geo passes without a reaction.
 */
const MEETS: Record<Aura, readonly ElementId[]> = {
  fire: [Element.Ice, Element.Water, Element.Charged, Element.Electro],
  water: [Element.Fire, Element.Electro],
  electro: [Element.Ice, Element.Water, Element.Fire],
  ice: [Element.Water, Element.Fire, Element.Electro],
};
/** Places looked at inside a shape each step, and the most cells it can set off in one step. */
const TOUCH_LOOKS = 24;
const TOUCH_MOST = 3;
/** Steps before a slime's Hydro aura comes back after a reaction used it. */
const INNATE_BACK_STEPS = 150;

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
export const GRID_REACTION_NAMES: Record<ReactionKind, ReactionName> = {
  steamBurst: "Vaporize",
  chainShock: "Electro-Charged",
  overblast: "Overloaded",
  melt: "Melt",
  freeze: "Freeze",
  shatter: "Shatter",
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
  /** Every enemy of this wave, beaten ones included while they fall apart. */
  foes: Enemy[] = [];
  /**
   * The enemy in focus: the one nearest the shrine that is still standing. The hero's weapon,
   * skills, and the health bar follow it. Once all are beaten it stays the last one.
   */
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
  /** The signature attacks under way (see signatures.ts). */
  readonly hazards: Hazard[] = [];
  private readonly world: HazardWorld;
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
  private readonly paintedStone = new PaintedStone(CONFIG.battle.maxPaintedStone);
  /** Steps left of the white flash on the shrine after a hit (for drawing). */
  shrineFlash = 0;
  /** Steps left of Ember's Blazing Blade. */
  blaze = 0;
  /** Steps left of Absolute Zero (the Ice Dragon's ultimate). */
  chill = 0;
  /** Parry: steps left of the window, steps before another can start, and shots sent back by
   * this one. */
  parryLeft = 0;
  parryCool = 0;
  private parryCount = 0;
  /** Steps before any enemy may announce its next attack: the enemies take turns. */
  private turnWait = 0;
  private chillTick = 0;
  private events: BattleEvent[] = [];
  private intermissionSteps = 0;
  private readonly rng: Rng;
  /** Its own stream for combo lengths, so they do not shift every other random choice. */
  private readonly comboRng: Rng;

  constructor(
    readonly grid: Grid,
    seed: number = CONFIG.sim.seed + 2,
    private levelDef: LevelDef = DEFAULT_LEVEL,
  ) {
    this.rng = new Rng(seed);
    this.comboRng = new Rng(seed + 7919);
    this.groundY = grid.height - CONFIG.battle.groundHeight;
    const s = CONFIG.battle.shrine;
    this.shrine = { x: s.x, y: this.groundY - s.h, w: s.w, h: s.h };
    this.hero = new Hero(s.x + s.w + 4);
    this.world = {
      grid,
      hero: this.hero,
      shrine: this.shrine,
      groundY: this.groundY,
      element: () => this.weapon.element,
      parrying: () => this.parryLeft > 0,
      parry: (x, y) => {
        if (this.parryLeft <= 0) return false;
        this.parrySucceeded(x, y, false);
        return true;
      },
      guardBreak: (e) => this.guardBreak(e),
      hurtHero: () => this.hurtHero(),
      freezeHero: (steps) => this.freezeHero(steps),
      hitShrine: (amount) => this.hitShrine(amount),
      emit: (e) => this.events.push(e),
    };
    this.reset();
  }

  /** True in the last moments before this enemy fires, so the screen can warn the player. */
  warningOf(e: Enemy): boolean {
    return (
      this.phase === "fighting" &&
      !e.dead &&
      e.enter === 0 &&
      e.vanish === 0 &&
      e.attackSteps > 0 &&
      e.attackSteps <=
        (e.bursting ? CONFIG.enemy.burst.warnSec : CONFIG.battle.warningSec) * STEPS_PER_SECOND
    );
  }

  /** True while this enemy winds up its burst (for drawing). */
  burstWarning(e: Enemy): boolean {
    return e.bursting && this.warningOf(e);
  }

  /** True while any enemy is about to fire. */
  get warning(): boolean {
    return this.foes.some((e) => this.warningOf(e));
  }

  /** The enemies still standing. */
  get alive(): Enemy[] {
    return this.foes.filter((e) => !e.dead);
  }

  /** True on the boss wave: the last wave of a level that has a boss. */
  get isBossWave(): boolean {
    return this.levelDef.boss !== undefined && this.wave >= this.levelDef.waves;
  }

  // The focus enemy's drawing state, kept as battle fields for the renderer and older callers.
  get enemyFlash(): number {
    return this.enemy.flash;
  }
  set enemyFlash(v: number) {
    this.enemy.flash = v;
  }
  get enemyKnock(): number {
    return this.enemy.knock;
  }
  set enemyKnock(v: number) {
    this.enemy.knock = v;
  }
  get enemyRecoil(): number {
    return this.enemy.recoil;
  }
  set enemyRecoil(v: number) {
    this.enemy.recoil = v;
  }
  /** Steps since the focus enemy was beaten, while it falls apart. */
  get fallen(): number {
    return this.enemy.fallen;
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
    this.parryLeft = 0;
    this.parryCool = 0;
    this.shrineFlash = 0;
    this.blaze = 0;
    this.chill = 0;
    this.clearField();
    this.phase = "ready";
    this.wave = 1;
    this.baseHp = CONFIG.base.hp;
    this.projectiles.length = 0;
    this.shots.length = 0;
    this.solids.length = 0;
    this.hazards.length = 0;
    this.solidCool = 0;
    this.swingLeft = 0;
    this.swingHitAt = -1;
    this.comboStep = 0;
    this.heroCooldown = 0;
    this.hero.reset();
    this.events = [];
    this.turnWait = 0;
    this.spawnWave();
  }

  start(): void {
    this.phase = "fighting";
    this.announceWave();
  }

  private announceWave(): void {
    this.events.push({
      kind: "waveStarted",
      wave: this.wave,
      enemy: this.enemy.kind,
      enemies: this.foes.map((e) => e.kind),
      boss: this.isBossWave,
    });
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

  /**
   * How far left and right the hero may walk: from the shrine right up to the nearest enemy, the
   * same for every member, so a swap never takes ground away from the player. An enemy that rushes
   * or dives counts where it started from, and one that has vanished where it belongs, so a rush
   * never squeezes the hero against the shrine.
   */
  get heroBounds(): { min: number; max: number } {
    const min = this.shrine.x + this.shrine.w + 2;
    const place = (e: Enemy) =>
      e.act ? Math.max(e.act.homeX, e.rect.x) : e.vanish > 0 ? e.anchorX : e.rect.x;
    let front = Infinity;
    for (const e of this.foes) if (!e.dead) front = Math.min(front, place(e));
    if (front === Infinity) front = place(this.enemy);
    return { min, max: front - HERO_WIDTH - 3 };
  }

  /** Where the hero's hand is, for spawning shots and drawing the weapon. */
  get heroHand(): { x: number; y: number } {
    return { x: this.hero.x + HERO_WIDTH - 1, y: this.groundY - 9 - this.hero.lift };
  }

  /**
   * A stroke of stone stayed on the field as a wall. Only so much painted stone can stand, so the
   * oldest may crumble (see walls.ts). Returns the crumbled cells as x, y pairs.
   */
  keepStone(painted: readonly number[]): number[] {
    return this.paintedStone.add(this.grid, painted);
  }

  /** Removes every element and rebuilds the floor. */
  clearField(): void {
    this.paintedStone.clear();
    this.grid.clear();
    for (let y = this.groundY; y < this.grid.height; y++) {
      for (let x = 0; x < this.grid.width; x++) this.grid.set(x, y, Element.Stone);
    }
  }

  drainEvents(): BattleEvent[] {
    return this.events.splice(0);
  }

  /** Where the focus enemy shoots from. */
  get muzzle(): { x: number; y: number } {
    return this.muzzleOf(this.enemy);
  }

  /** Where an enemy shoots from. */
  muzzleOf(e: Enemy): { x: number; y: number } {
    const r = e.rect;
    return { x: r.x - 1, y: r.y + Math.floor(r.h * 0.35) };
  }

  /** Focus on the standing enemy nearest the shrine. */
  private refocus(): void {
    let best: Enemy | null = null;
    for (const e of this.foes) {
      if (e.dead) continue;
      // A phantom that is gone is skipped while another enemy can be hit.
      const score = e.rect.x + (e.vanish > 0 ? 400 : 0);
      if (!best || score < best.rect.x + (best.vanish > 0 ? 400 : 0)) best = e;
    }
    if (best) this.enemy = best;
  }

  update(reactions: readonly ReactionEvent[]): void {
    for (const e of this.foes) {
      if (e.flash > 0) e.flash--;
      if (e.recoil !== 0) e.recoil -= Math.sign(e.recoil);
      if (e.knock > 0) e.knock--;
      if (e.dead) e.fallen++;
    }
    if (this.shrineFlash > 0) this.shrineFlash--;
    if (this.phase === "fighting" || this.phase === "intermission") {
      const b = this.heroBounds;
      this.hero.update(b.min, b.max, this.pace);
    }
    if (this.phase === "intermission") {
      this.shots.length = 0;
      if (--this.intermissionSteps <= 0) this.nextWave();
      return;
    }
    if (this.phase !== "fighting") return;

    for (const e of this.foes) if (!e.dead) this.moveEnemy(e);
    for (const r of reactions) this.applyGridReaction(r);
    for (const e of this.foes) if (!e.dead) this.tickStatus(e);
    for (const e of [...this.foes]) if (!e.dead) this.tickTrait(e);
    if (this.blaze > 0) this.blaze--;
    if (this.parryLeft > 0) this.parryLeft--;
    if (this.parryCool > 0) this.parryCool--;
    if (this.chill > 0) this.tickChill();
    this.chillTick++;
    for (const e of this.foes) if (!e.dead && e.hp <= 0) this.foeDefeated(e);
    if (this.foes.every((e) => e.dead)) {
      this.waveCleared();
      return;
    }
    this.refocus();

    this.heroAttack();
    this.moveSolids();
    this.moveShots();
    const warnAt = Math.round(CONFIG.battle.warningSec * STEPS_PER_SECOND);
    const b = CONFIG.enemy.burst;
    const burstWarnAt = Math.round(b.warnSec * STEPS_PER_SECOND);
    if (this.turnWait > 0) this.turnWait--;
    for (const e of this.foes) {
      if (e.opening > 0 && !e.dead) e.opening--;
    }
    for (const e of this.foes) {
      if (e.act && !e.dead) {
        // In the middle of a rush or a dive it holds its fire, but its next attack keeps
        // winding up, so a body attack is not a rest.
        if (e.queue.length === 0 && e.attackSteps > warnAt + 1) e.attackSteps--;
        continue;
      }
      if (e.dead || e.vanish > 0 || e.enter > 0 || this.held(e)) {
        // A phantom that is gone, an enemy still arriving, or one that is frozen or reeling holds
        // its fire.
        continue;
      }
      if (e.queue.length > 0) {
        // The rest of a burst: one shape after another.
        if (--e.queueGap <= 0) {
          this.pickTarget(e);
          this.fire(e, e.queue.shift()!);
          e.queueGap = e.queueEvery;
        }
        continue;
      }
      // Open after a combo: it holds its fire (and takes extra damage, see damageEnemy).
      if (e.opening > 0) continue;
      // Soaked by Marin: some steps its attack timer stands still.
      if (this.soakHolds(e)) continue;
      // Taking turns: an attack about to be announced (or an ultimate about to start) waits until
      // the attack before it, of any enemy, has had its room.
      const announceAt = e.bursting ? burstWarnAt : warnAt;
      if (this.turnWait > 0 && (e.attackSteps === announceAt + 1 || e.ultIn === 1)) continue;
      const ultimate = ENEMIES[e.kind].ultimate;
      if (ultimate && e.ultIn > 0 && --e.ultIn === 0 && !e.bursting) {
        // A boss's ultimate: the cut-in plays, then the barrage comes shape after shape.
        const u = CONFIG.enemy.ultimate;
        const r = e.rect;
        this.events.push({
          kind: "bossUltimate",
          name: ultimate.name,
          enemy: e.kind,
          x: r.x + r.w / 2,
          y: r.y + r.h / 2,
        });
        e.queue = [...ultimate.attacks];
        e.queueGap = Math.round(u.cutInSec * STEPS_PER_SECOND);
        e.queueEvery = Math.round(u.gapSec * STEPS_PER_SECOND);
        // The whole barrage is its turn.
        this.turnWait = e.queueGap + e.queue.length * e.queueEvery + sec(CONFIG.enemy.burstTurnSec);
        for (const k of e.queue) if (isSignature(k)) this.turnWait += SIGNATURE.turn[k];
        e.ultIn = Math.round(u.everySec * STEPS_PER_SECOND);
        e.attackSteps = Math.max(e.attackSteps, e.attackInterval);
        if (traitOf(e) === "frost") this.absoluteZero();
        continue;
      }
      if (e.ultIn === 0) e.ultIn = 1; // waits for the burst to finish first
      if (e.burstIn > 0) e.burstIn--;
      if (e.signIn > 0) e.signIn--;
      if (--e.attackSteps <= 0) {
        if (e.bursting) {
          // The burst lets go: its first shape now, the others right after.
          const [first, ...rest] = ENEMIES[e.kind].burst.attacks;
          this.pickTarget(e);
          this.fire(e, first!);
          e.queue = [...rest];
          e.queueGap = Math.round(b.gapSec * STEPS_PER_SECOND);
          e.queueEvery = e.queueGap;
          e.bursting = false;
          e.burstIn = Math.round((e.boss ? b.bossEverySec : b.everySec) * STEPS_PER_SECOND);
        } else {
          this.fire(e);
          if (--e.combo <= 0) this.openUp(e);
        }
        e.attackSteps = e.attackInterval;
        this.pickNextAttack(e);
        if (e.burstIn <= 0 && !e.bursting) {
          // Charged: the next attack is the burst, with a longer warning.
          e.bursting = true;
          e.attackSteps = Math.max(e.attackSteps, burstWarnAt + 20);
        }
      } else if (e.bursting && e.attackSteps === burstWarnAt) {
        const r = e.rect;
        // The burst's turn lasts until its last shape is out, and a little after.
        const shapes = ENEMIES[e.kind].burst.attacks.length;
        this.turnWait =
          burstWarnAt +
          (shapes - 1) * Math.round(b.gapSec * STEPS_PER_SECOND) +
          sec(CONFIG.enemy.burstTurnSec);
        this.events.push({
          kind: "enemyBurst",
          name: ENEMIES[e.kind].burst.name,
          x: r.x + r.w / 2,
          y: r.y + r.h / 2,
          rect: { ...r },
          boss: e.boss,
        });
      } else if (!e.bursting && e.attackSteps === warnAt) {
        // A signature attack keeps the turn until it is over.
        this.turnWait =
          warnAt + this.turnGap + (isSignature(e.nextAttack) ? SIGNATURE.turn[e.nextAttack] : 0);
        const m = this.muzzleOf(e);
        this.events.push({
          kind: "warning",
          x: m.x,
          y: m.y,
          attack: e.nextAttack,
          rect: { ...e.rect },
        });
      }
    }
    this.moveProjectiles();
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      if (stepHazard(this.hazards[i]!, this.world)) this.hazards.splice(i, 1);
    }

    if (this.baseHp <= 0) {
      this.baseHp = 0;
      this.phase = "lost";
      this.projectiles.length = 0;
      this.events.push({ kind: "lost" });
    }
  }

  // Enemy --------------------------------------------------------------------------------------

  /**
   * The enemies of the current wave: one or two from the level's roster, or the level's boss on
   * its last wave.
   */
  private spawnWave(): void {
    const lv = this.levelDef;
    const w = this.wave - 1;
    const boss = this.isBossWave;
    this.turnWait = 0;
    const entry = boss && lv.boss ? lv.boss.kind : (lv.roster[w % lv.roster.length] ?? "herald");
    const kinds = waveKinds(entry);
    this.foes = kinds.map((kind, slot) => this.makeFoe(kind, slot, kinds.length, boss));
    this.enemy = this.foes[0]!;
    this.refocus();
  }

  private makeFoe(kind: EnemyKind, slot: number, count: number, boss: boolean): Enemy {
    const e = CONFIG.battle.enemy;
    const w = this.wave - 1;
    const lv = this.levelDef;
    const def = ENEMIES[kind];
    const group = count > 1;
    const scale = boss ? BOSS_SCALE : 1;
    const bw = Math.round(def.w * scale);
    const bh = Math.round(def.h * scale);
    const maxHp = Math.round(
      CONFIG.enemy.baseHp *
        lv.hpScale *
        CONFIG.enemy.hpGrowthPerWave ** w *
        def.hpScale *
        (group ? GROUP_HP_SHARE : 1) *
        (boss ? BOSS_HP : 1),
    );
    const interval = Math.round(
      CONFIG.enemy.attackIntervalSec *
        lv.attackScale *
        CONFIG.enemy.attackIntervalFactorPerWave ** w *
        def.intervalScale *
        (group ? GROUP_INTERVAL : 1) *
        (boss ? BOSS_INTERVAL : 1) *
        STEPS_PER_SECOND,
    );
    // The wisp flies a wide loop, so its center sits further from the edge. In a group the front
    // enemy (slot 0) stands a few steps nearer the shrine, and a second flyer flies higher.
    const fly = def.move === "fly" || def.move === "soar";
    const forward = group ? (count - 1 - slot) * GROUP_GAP : 0;
    const x = this.grid.width - e.rightMargin - bw - (fly ? 8 : 0) - forward;
    const y =
      def.move === "soar"
        ? this.groundY - bh - 30
        : def.move === "fly"
          ? this.groundY - bh - 24 - slot * 12
          : def.move === "drift"
            ? this.groundY - bh - 14
            : this.groundY - bh;
    // The herald waits a few cells closer than its limit and backs away when the hero comes near.
    // A soaring dragon loops around a point well inside the field.
    const startX = def.move === "hover" ? x - HERALD_RETREAT : def.move === "soar" ? x - 26 : x;
    const innate = def.innate ?? (boss && def.trait === "storm" ? "electro" : null);
    const share = boss && def.trait === "armor" ? TRAIT_POWER.armor.share : (def.ward ?? 0);
    const armor = Math.round(maxHp * share);
    const sign = CONFIG.enemy.signature;
    const foe: Enemy = {
      kind,
      pool: attackPool(def, lv.attacks),
      rect: { x: startX, y, w: bw, h: bh },
      anchorX: def.move === "soar" ? startX : x,
      anchorY: y,
      clock: slot * 140,
      px: startX,
      vanish: 0,
      blinkIn: 240 + slot * 90,
      stompCool: 0,
      // A second enemy arrives a moment after the first.
      enter: ENTER_STEPS + slot * ENTER_GAP,
      charged: 0,
      chargeNext: 0,
      chargeDamage: 0,
      reactCool: {},
      gridCool: { steamBurst: 0, chainShock: 0, overblast: 0, melt: 0, freeze: 0, shatter: 0 },
      frozen: 0,
      frozenCool: 0,
      stun: 0,
      act: null,
      boss,
      signIn: boss && def.signature ? sec(sign.firstSec) : -1,
      armor,
      armorMax: armor,
      armorBack: 0,
      hits: 0,
      splits: 0,
      hexIn: sec(TRAIT_POWER.hex.everySec * 0.6),
      soaked: 0,
      soakSlow: 0,
      slowAcc: 0,
      scale,
      slot,
      innate,
      innateBack: 0,
      lift: 0,
      vy: 0,
      hopWait: 50 + slot * 25,
      flash: 0,
      struckBy: null,
      struckHard: false,
      knock: 0,
      recoil: 0,
      dead: false,
      fallen: 0,
      burstIn: Math.round(CONFIG.enemy.burst.firstSec * STEPS_PER_SECOND) + slot * 200,
      bursting: false,
      queue: [],
      queueGap: 0,
      ultIn: boss ? Math.round(CONFIG.enemy.ultimate.firstSec * STEPS_PER_SECOND) : -1,
      queueEvery: 0,
      hp: maxHp,
      maxHp,
      aura: innate,
      auraSteps: innate ? Math.round(CONFIG.battle.auraSec * STEPS_PER_SECOND) : 0,
      // Two enemies never fire together: the second waits half a beat longer.
      attackSteps: interval + slot * Math.round(interval * 0.5),
      attackInterval: interval,
      combo: this.newCombo(),
      opening: 0,
      nextAttack: "bolt",
      nextTargetX: 0,
    };
    this.pickNextAttack(foe, slot === 0);
    return foe;
  }

  /** Moves an enemy the way its kind moves (see ENEMIES). */
  private moveEnemy(e: Enemy): void {
    const r = e.rect;
    if (this.held(e)) return;
    if (e.act) {
      this.moveAction(e);
      return;
    }
    e.clock++;
    if (e.stompCool > 0) e.stompCool--;
    if (e.enter > 0) {
      // A phantom appears in a ring of light as it arrives.
      if (e.enter === ENTER_STEPS && ENEMIES[e.kind].move === "blink") {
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
      case "soar":
        // A wide figure eight: x and y follow sine waves, y twice as fast.
        r.x = Math.round(e.anchorX + Math.sin(e.clock * 0.011) * 26);
        r.y = Math.round(e.anchorY + Math.sin(e.clock * 0.022) * 9);
        break;
      case "drift":
        r.y = Math.round(e.anchorY + Math.sin(e.clock * 0.02) * 8);
        break;
      case "march": {
        const stopAt = this.shrine.x + this.shrine.w + 50 + e.slot * 18;
        // It stops to stomp while it charges and fires, and walks otherwise.
        if (!this.warningOf(e) && e.recoil === 0 && e.px > stopAt) e.px -= 0.05;
        r.x = Math.round(e.px);
        if (this.touchesHeroOnGround(r) && e.stompCool === 0) {
          // A hero standing right against the brute is stomped, unless it is in the air.
          e.stompCool = 60;
          this.hurtHero();
        }
        break;
      }
      case "hop": {
        // A slime hops toward the shrine in small arcs (a parabola: gravity pulls its upward speed
        // down each step), then keeps hopping in place.
        const stopAt = this.shrine.x + this.shrine.w + 46 + e.slot * 16;
        if (e.lift > 0 || e.vy < 0) {
          e.vy += 0.11;
          e.lift = Math.max(0, e.lift - e.vy);
          if (e.px > stopAt && e.enter === 0) e.px -= 0.42;
          if (e.lift === 0 && e.vy > 0) {
            e.vy = 0;
            e.hopWait = 34 + this.rng.int(30);
            // Landing on the hero bowls it over.
            if (this.touchesHeroOnGround(r) && e.stompCool === 0) {
              e.stompCool = 60;
              this.hurtHero();
            }
          }
        } else if (e.enter === 0 && --e.hopWait <= 0 && !this.warningOf(e)) {
          e.vy = -1.5;
          e.lift = 0.01;
        }
        r.x = Math.round(e.px);
        r.y = Math.round(e.anchorY - e.lift);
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

  /** Is the hero standing right against this body, on the ground (not jumping over it)? */
  private touchesHeroOnGround(r: Rect): boolean {
    const hx = this.hero.x;
    return (
      hx + HERO_WIDTH + 6 >= r.x && hx <= r.x + r.w && this.hero.lift < 6 && this.hero.stagger === 0
    );
  }

  /** Ends the entrances at once and puts the enemies in their fighting spots (tests and bots). */
  skipEntrance(): void {
    for (const e of this.foes) {
      e.enter = 0;
      if (ENEMIES[e.kind].move === "hover") {
        e.px = e.anchorX;
        e.rect.x = e.anchorX;
      }
    }
  }

  /** True while the focus enemy can be hit (a phantom between blinks cannot). */
  get targetable(): boolean {
    return this.canHit(this.enemy);
  }

  /** True while this enemy can be hit: standing, and not vanished. */
  canHit(e: Enemy): boolean {
    return !e.dead && e.vanish === 0;
  }

  /**
   * Chooses the attack for the next volley and, for shapes that fall from above, where they will
   * land. Choosing early is what lets the screen warn the player before it happens.
   */
  private pickNextAttack(e: Enemy, first = false): void {
    // A boss's signature attack comes round on its own clock.
    const signature = ENEMIES[e.kind].signature;
    if (signature && e.signIn === 0) {
      e.signIn = sec(CONFIG.enemy.signature.everySec);
      e.nextAttack = signature;
      return;
    }
    // The very first attack of a level is the plain bolt (when this enemy has it), so a new player
    // sees it first.
    e.nextAttack =
      first && this.wave === 1 && e.pool.includes("bolt")
        ? "bolt"
        : chooseAttack(e.pool, first ? null : e.nextAttack, this.rng);
    this.pickTarget(e);
  }

  /** Where the next shape that falls from above will land. */
  private pickTarget(e: Enemy): void {
    const from = this.shrine.x + 2;
    const to = this.shrine.x + this.shrine.w + 34;
    e.nextTargetX = Math.round(from + this.rng.next() * (to - from));
  }

  private nextWave(): void {
    this.wave++;
    this.projectiles.length = 0;
    this.spawnWave();
    this.phase = "fighting";
    this.announceWave();
  }

  /** One enemy is beaten. The wave goes on while another still stands. */
  private foeDefeated(e: Enemy): void {
    e.dead = true;
    e.hp = 0;
    e.fallen = 0;
    e.charged = 0;
    e.aura = null;
    this.hero.hop(); // a little jump of joy
    const last = this.foes.every((f) => f.dead);
    const r = e.rect;
    this.events.push({
      kind: "enemyDefeated",
      wave: this.wave,
      x: r.x,
      y: r.y,
      w: r.w,
      h: r.h,
      boss: e.boss,
      last,
    });
    if (!last) this.refocus();
  }

  /** Every enemy of the wave is beaten: on to the next wave, or the level is won. */
  private waveCleared(): void {
    this.projectiles.length = 0;
    this.shots.length = 0;
    this.solids.length = 0;
    this.hazards.length = 0;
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
   * the player drew, and reactions between painted cells that happen close to an enemy. Such a
   * reaction hurts it and has the same side effect as the reaction on the enemy itself, but each
   * kind lands at most one hit per short window (CONFIG.battle.gridReactionGapSec), however many
   * cells react. Electro-Charged from the field does not hit at once: it charges the enemy, which
   * then takes a shock every second.
   */
  private applyGridReaction(r: ReactionEvent): void {
    const name = GRID_REACTION_NAMES[r.kind];
    const c = CONFIG.battle.electroCharged;
    for (const e of this.foes) {
      if (!this.canHit(e) || e.gridCool[r.kind] > 0) continue;
      const { rect } = e;
      const dx = r.x - (rect.x + rect.w / 2);
      const dy = r.y - (rect.y + rect.h / 2);
      if (Math.hypot(dx, dy) > CONFIG.battle.reactionRange + (rect.w - 16) / 2) continue;
      e.gridCool[r.kind] = Math.round(CONFIG.battle.gridReactionGapSec[r.kind] * STEPS_PER_SECOND);
      if (r.kind === "chainShock") {
        // A bigger pool of charged water makes stronger shocks, up to a limit.
        this.afterReaction(e, name, c.tickDamage + Math.min(c.poolBonusMax, r.size * c.poolBonus));
        continue;
      }
      this.damageEnemy(e, CONFIG.battle.reactionBurst[r.kind], e.aura, name, e.aura ?? undefined);
      // Flames or sparks at the foot of the ice that holds an enemy break it too.
      if (e.frozen > 0 && (name === "Melt" || name === "Shatter")) this.breakTomb(e);
      this.afterReaction(e, name);
    }
  }

  /**
   * What the next element meets on an enemy: what the player sees on it. An enemy locked in ice is
   * ice, and one that shocks still run through is charged, also when the reaction that did it has
   * used the aura up.
   */
  private carried(e: Enemy, element: Aura | "geo"): Aura | null {
    if (e.frozen > 0 && element !== "ice" && element !== "water") return "ice";
    if (e.aura) return e.aura;
    return e.charged > 0 && element !== "water" && element !== "electro" ? "electro" : null;
  }

  /**
   * The ice around an enemy is gone before its time. The enemy stays dazed for as long as the ice
   * would have held it, so melting it out never helps it.
   */
  private breakTomb(e: Enemy): void {
    e.stun = Math.max(e.stun, e.frozen);
    e.frozen = 0;
  }

  /** Applies one element to an enemy: it reacts with what it carries, or becomes the new aura. */
  private applyAura(e: Enemy, element: Aura | "geo"): Resolved {
    const met = this.carried(e, element);
    let r = resolveReaction(met, element);
    // Winter itself cannot be frozen: the water only turns to more ice on it.
    if (r.reaction === "Freeze" && traitOf(e) === "frost") {
      r = { reaction: null, multiplier: 1, aura: "ice" };
    }
    if (r.reaction) {
      if (e.frozen > 0 && met === "ice") this.breakTomb(e);
      // The charge itself was used up.
      if (!e.aura && met === "electro") e.charged = 0;
    }
    e.aura = r.aura;
    if (r.aura && !r.reaction) {
      e.auraSteps = Math.round(CONFIG.battle.auraSec * STEPS_PER_SECOND);
    }
    return r;
  }

  /**
   * What each reaction does besides damage. Painted cells can react every step, so the side
   * effects of a reaction wait a moment before the same one can happen again; a different reaction
   * is always seen. Electro-Charged always (re)charges the
   * enemy; `power` is the damage of each shock.
   */
  private afterReaction(
    e: Enemy,
    name: ReactionName,
    power: number = CONFIG.battle.electroCharged.tickDamage,
  ): void {
    if (name === "Electro-Charged") this.charge(e, power);
    if (e.reactCool[name]) return;
    e.reactCool[name] = Math.round(CONFIG.battle.reactionCooldownSec * STEPS_PER_SECOND);
    const r = e.rect;
    switch (name) {
      case "Overloaded": {
        // The blast staggers it: its next attack comes later, and it is knocked back.
        this.stagger(e, CONFIG.battle.overloadedStaggerSec);
        e.recoil = -10; // negative: thrown backward instead of lunging
        break;
      }
      case "Freeze":
        this.freezeFoe(e, sec(CONFIG.battle.freezeSec));
        break;
      case "Shatter":
        // The ice bursts: rock armor breaks at once, and a frozen enemy is knocked free.
        if (e.armor > 0) {
          e.armor = 0;
          this.breakArmor(e);
        }
        e.recoil = -10;
        break;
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
    this.events.push({
      kind: "reaction",
      name,
      x: r.x + r.w / 2,
      y: r.y + r.h / 2,
      w: r.w,
      h: r.h,
    });
  }

  /**
   * Electro-Charged works like the reaction in action RPGs it is named after: the enemy is not hurt
   * all at once, it takes a shock after a short beat and then one every second while the charge
   * lasts. Charging it again keeps it going longer, but never makes the shocks come faster or
   * stack up, so a big pool of water and sparks cannot melt an enemy in an instant.
   */
  private charge(e: Enemy, power: number): void {
    const c = CONFIG.battle.electroCharged;
    if (e.charged <= 0) {
      e.chargeNext = Math.round(c.firstSec * STEPS_PER_SECOND);
      e.chargeDamage = power;
    } else {
      e.chargeDamage = Math.max(e.chargeDamage, power);
    }
    e.charged = Math.max(e.charged, Math.round(c.forSec * STEPS_PER_SECOND));
  }

  /** Timers on one enemy: cooldowns, its aura fading (or coming back), and Electro-Charged shocks. */
  private tickStatus(e: Enemy): void {
    for (const k in e.reactCool) {
      const name = k as ReactionName;
      if (e.reactCool[name]) e.reactCool[name]!--;
    }
    const g = e.gridCool;
    for (const k in g) {
      const kind = k as ReactionKind;
      if (g[kind] > 0) g[kind]--;
    }
    if (e.frozen > 0) e.frozen--;
    if (e.frozenCool > 0) e.frozenCool--;
    if (e.stun > 0) e.stun--;
    // An innate aura (a slime's Hydro) never fades; a reaction uses it and it comes back later.
    if (e.aura && e.aura !== e.innate && --e.auraSteps <= 0) e.aura = null;
    if (e.innate && !e.aura) {
      if (++e.innateBack >= INNATE_BACK_STEPS) {
        e.aura = e.innate;
        e.auraSteps = Math.round(CONFIG.battle.auraSec * STEPS_PER_SECOND);
        e.innateBack = 0;
      }
    } else {
      e.innateBack = 0;
    }
    if (e.charged > 0) {
      e.charged--;
      if (--e.chargeNext <= 0) {
        e.chargeNext = Math.round(CONFIG.battle.electroCharged.everySec * STEPS_PER_SECOND);
        const amount = Math.round(e.chargeDamage);
        this.damageEnemy(e, amount, null, "Electro-Charged");
        const r = e.rect;
        this.events.push({
          kind: "shock",
          x: r.x + r.w / 2,
          y: r.y + r.h / 2,
          w: r.w,
          h: r.h,
          amount,
        });
      }
    }
  }

  private damageEnemy(
    e: Enemy,
    amount: number,
    aura: Aura | null,
    reaction?: ReactionName,
    element?: WeaponElement,
    heavy = false,
  ): void {
    if (!this.canHit(e)) return;
    // Open after a combo: every hit lands harder.
    if (e.opening > 0) amount = Math.round(amount * CONFIG.enemy.openingDamage);
    amount = this.traitDamage(e, amount, element, reaction);
    e.hp = Math.max(0, e.hp - amount);
    const impact = impactOf(amount, reaction !== undefined);
    // Light it up for a few frames and knock it back. The knockback is only drawn, so hits
    // never slow the enemy's march (that is what the Overloaded stagger is for). A boss is heavy
    // and is knocked back only half as far.
    const hard = isHardBlow(impact.tier, heavy);
    // The small hits that come with a heavy blow never paint over it.
    if (hard || e.flash === 0 || !e.struckHard) {
      e.struckBy = element ?? aura;
      e.struckHard = hard;
    }
    e.flash = Math.max(e.flash, impact.flash);
    e.knock = Math.max(e.knock, e.boss ? Math.ceil(impact.knock / 2) : impact.knock);
    const { rect } = e;
    this.events.push({
      kind: "damage",
      amount,
      x: rect.x + rect.w / 2,
      y: rect.y,
      aura,
      reaction,
      element,
      weak: element !== undefined && element === ENEMIES[e.kind].weakness,
      heavy,
      impact,
      rect: { ...rect },
    });
    this.countPhaseHit(e, element);
  }

  /**
   * A direct hit from a skill, a burst, the weapon, or a solid. It reacts with the enemy's aura
   * exactly like painted cells do: a different element in a pair multiplies the damage and uses up
   * the aura. Without `foe` it hits the enemy in focus. `heavy` is false for plain weapon hits.
   */
  strikeEnemy(element: WeaponElement, amount: number, foe: Enemy = this.enemy, heavy = true): void {
    if (this.phase !== "fighting" || !this.canHit(foe)) return;
    const r = this.applyAura(foe, element);
    if (element === "fire" && !r.reaction && this.feedsOnFire(foe, amount)) return;
    // Hydro grounds the storm: the shield stays off longer.
    if (r.reaction && element === "water" && traitOf(foe) === "storm") {
      foe.innateBack = -sec(TRAIT_POWER.storm.groundedSec);
    }
    const bonus = r.reaction ? CONFIG.battle.reactionFlat : 0;
    this.damageEnemy(
      foe,
      amount * r.multiplier + bonus,
      element === "geo" ? null : element,
      r.reaction ?? undefined,
      element,
      heavy,
    );
    if (r.reaction) this.afterReaction(foe, r.reaction);
  }

  /** The same hit on every enemy that can be hit (bursts that fill the whole field). */
  strikeAll(element: Aura | "geo", amount: number): void {
    for (const e of this.foes) this.strikeEnemy(element, amount, e);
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

  /** Starts a boss's signature attack. Flash steps and thunder carry the boss itself along. */
  private startSignature(e: Enemy, kind: SignatureAttack): void {
    const h = startHazard(kind, e, this.world);
    this.hazards.push(h);
    if (kind === "flash" || kind === "thunder") {
      e.vanish = 0;
      e.act = {
        kind,
        t: 0,
        phase: "go",
        homeX: h.homeX,
        homeY: h.homeY,
        tx: h.homeX,
        ty: h.homeY,
        atShrine: false,
        hitHero: false,
      };
    } else e.recoil = 12;
  }

  /** Throws the attack the enemy has been charging. */
  private fire(e: Enemy, kind: AttackKind = e.nextAttack): void {
    if (isSignature(kind)) {
      this.startSignature(e, kind);
      return;
    }
    if (isBodyAttack(kind)) {
      this.startBody(e, kind);
      return;
    }
    const first = this.projectiles.length;
    const m = this.muzzleOf(e);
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
        const p = this.make("square", e.nextTargetX, -8, 0, 1.0);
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
        p.owner = e;
        this.projectiles.push(p);
        break;
      }
      case "pyramid": {
        // Three pyramids fall from the sky, spaced out and leaning a little toward the shrine.
        const base = e.nextTargetX;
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
    for (let i = first; i < this.projectiles.length; i++) {
      const p = this.projectiles[i]!;
      p.look = e.kind;
      p.owner ??= e;
      if (traitOf(e) === "frost") p.frost = true;
    }
    e.recoil = 12;
    this.events.push({ kind: "projectileFired", x: m.x, y: m.y, attack: kind });
  }

  private moveProjectiles(): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      if (p.kind === "rune") {
        if (this.stepRune(p)) this.projectiles.splice(i, 1);
        continue;
      }
      if (p.kind !== "beam" && this.parryCatches(p)) {
        this.projectiles.splice(i, 1);
        continue;
      }
      let gone = this.step(p);
      const flying = p.kind !== "beam" && p.kind !== "slam";
      if (!gone && flying && p.kind !== "wheel" && this.mirrorReflects(p)) gone = true;
      if (!gone && flying && this.cubeBlocks(p)) gone = true;
      if (!gone && flying && this.paintStops(p)) gone = true;
      if (!p.hitHero && p.kind !== "beam" && this.touchesHero(p)) {
        p.hitHero = true;
        if (p.frost) this.freezeHero(sec(TRAIT_POWER.frost.shotSec));
        else this.hurtHero();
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
      case "slam":
        return this.stepSlam(p);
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
    if (isSolidCell(cell) || cell === Element.Water || cell === Element.Charged) {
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
      if (bottom + 1 >= 0 && (isSolidCell(c) || c === Element.Water || c === Element.Charged)) {
        landed = true;
      }
    }
    if (!landed) return false;
    const y = Math.min(bottom, this.groundY - 1);
    this.impact(cx, y, Element.Stone, CONFIG.battle.attacks.squareBlast);
    // Landing on the shrine, or right beside it, hurts it. A roof painted over the shrine catches
    // the square above it, and the shrine is spared.
    const s = this.shrine;
    const caught = bottom < s.y - 1;
    if (!caught && cx + p.size >= s.x - 2 && cx - p.size <= s.x + s.w + 2) this.hitShrine(p.damage);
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
        if (isSolidCell(c)) {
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
      if (isSolidCell(c) || c === Element.Water || c === Element.Charged) {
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
    const owner = p.owner ?? this.enemy;
    // The beam ends with the enemy that casts it.
    if (owner.dead) return true;
    const m = this.muzzleOf(owner);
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
        if (this.parryLeft > 0) {
          // A parried beam is cut off at the hero's guard.
          this.parrySucceeded(x, y, false);
          p.life = 1;
          ex = x;
          ey = y;
          break;
        }
        if (p.frost) this.freezeHero(sec(TRAIT_POWER.frost.breathSec));
        else this.hurtHero();
      }
      if (this.inside(this.shrine, x, y)) {
        if (p.life % 5 === 0) this.hitShrine(p.damage);
        break;
      }
      const c = this.grid.get(x, y);
      if (isSolidCell(c) || c === Element.Water || c === Element.Charged) {
        // A wall holds the beam: it burns away one cell every few steps, so a thick wall lasts
        // the whole sweep and a thin one only part of it.
        if (p.life % CONFIG.battle.body.beamBurnEvery === 0) {
          this.grid.set(x, y, isSolidCell(c) ? Element.Empty : Element.Steam);
        }
        if (p.life % 6 === 0) this.events.push({ kind: "projectileBlocked", x, y, on: "stone" });
        break;
      }
    }
    p.endX = ex;
    p.endY = ey;
    return --p.life <= 0;
  }

  // Body attacks (actions.ts) -----------------------------------------------------------------

  /** Steps between one enemy attack and the next one being announced (see CONFIG.enemy). */
  private get turnGap(): number {
    const c = CONFIG.enemy;
    return sec(Math.max(c.turnGapMinSec, c.turnGapSec * this.levelDef.attackScale));
  }

  private newCombo(): number {
    const c = CONFIG.enemy;
    return c.comboMin + this.comboRng.int(c.comboMax - c.comboMin + 1);
  }

  /** The combo is done: the enemy opens up for a moment, then starts a new combo. */
  private openUp(e: Enemy): void {
    e.opening = sec(e.boss ? CONFIG.enemy.bossOpeningSec : CONFIG.enemy.openingSec);
    e.combo = this.newCombo();
    const r = e.rect;
    this.events.push({ kind: "opening", x: r.x + r.w / 2, y: r.y, rect: { ...r } });
  }

  /** True while the enemy is frozen or reeling: it neither moves nor attacks. */
  private held(e: Enemy): boolean {
    return e.frozen > 0 || e.stun > 0;
  }

  /** Starts an attack made with the body, or sends out a shockwave or a rune. */
  private startBody(e: Enemy, kind: BodyAttack): void {
    const r = e.rect;
    const b = CONFIG.battle.body;
    this.events.push({
      kind: "bodyAttack",
      attack: kind,
      x: r.x + r.w / 2,
      y: r.y,
      rect: { ...r },
    });
    const act = {
      kind,
      t: 0,
      phase: "go" as const,
      homeX: e.px,
      homeY: r.y,
      tx: 0,
      ty: 0,
      atShrine: false,
      hitHero: false,
    };
    switch (kind) {
      case "charge":
        e.act = act;
        break;
      case "swoop":
        // Aim the middle of the body just inside the shrine's top half.
        act.homeX = r.x;
        act.tx = this.shrine.x + this.shrine.w - 2 + r.w / 2;
        act.ty = this.shrine.y + this.shrine.h * 0.4;
        e.act = act;
        break;
      case "slash": {
        // At the hero when they stand guard near the shrine, at the shrine when they do not.
        const h = this.hero;
        act.homeX = r.x;
        act.atShrine = h.x > this.shrine.x + this.shrine.w + 30;
        act.tx = act.atShrine ? this.shrine.x + this.shrine.w + 3 : h.x + HERO_WIDTH + 3;
        if (act.atShrine) {
          // It cannot blink through a wall: it lands on the far side of one that guards the door.
          const edge = this.shrine.x + this.shrine.w;
          const wall = this.guardWall(edge + 1, edge + 40);
          if (wall !== null) act.tx = wall + 3;
        }
        act.ty = this.groundY - r.h;
        e.act = act;
        e.vanish = 1;
        this.events.push({ kind: "enemyBlink", x: r.x + r.w / 2, y: r.y + r.h / 2, appear: false });
        break;
      }
      case "slam": {
        const p = this.make("slam", r.x - 1, this.groundY - 3, -b.slamSpeed, 0);
        p.size = 3;
        p.power = b.slamPower;
        p.look = e.kind;
        p.owner = e;
        this.projectiles.push(p);
        e.recoil = 12;
        break;
      }
      case "rune": {
        // Under the hero when they stand guard near the shrine; on the shrine's doorstep when
        // they are away, so it cuts into the shrine too.
        const half = Math.floor(b.runeWidth / 2);
        const door = this.shrine.x + this.shrine.w + 1;
        const nearShrine = this.hero.centerX - door < 36;
        const x = nearShrine
          ? Math.max(door, Math.min(this.grid.width - half - 2, this.hero.centerX))
          : door;
        const p = this.make("rune", x, this.groundY - 1, 0, 0);
        p.size = half;
        p.life = sec(b.runeSec);
        p.look = e.kind;
        p.owner = e;
        this.projectiles.push(p);
        e.recoil = 12;
        break;
      }
    }
  }

  /** One step of a rush, a dive, or a blink strike. */
  private moveAction(e: Enemy): void {
    const a = e.act!;
    const r = e.rect;
    const b = CONFIG.battle.body;
    a.t++;
    switch (a.kind) {
      case "charge":
        if (a.phase === "go") {
          e.px -= b.chargeSpeed;
          r.x = Math.round(e.px);
          if (this.bodyHitsWall(e)) return;
          if (!a.hitHero && this.bodyMeetsHero(r)) {
            if (this.parryLeft > 0) return this.guardBreak(e);
            a.hitHero = true;
            this.hurtHero();
          }
          if (r.x <= this.shrine.x + this.shrine.w) {
            this.hitShrine(ATTACKS.charge.damage);
            r.x = this.shrine.x + this.shrine.w + 1;
            e.px = r.x;
            e.recoil = -8;
            a.phase = "back";
          }
        } else {
          e.px = Math.min(a.homeX, e.px + 1.4);
          r.x = Math.round(e.px);
          if (e.px >= a.homeX) e.act = null;
        }
        break;
      case "swoop": {
        const from = { x: a.homeX + r.w / 2, y: a.homeY + r.h / 2 };
        const to = { x: a.tx, y: a.ty };
        const ctrl = swoopControl(from, to, this.hero.centerX, this.groundY - r.h / 2);
        const t =
          a.phase === "go" ? smooth(a.t / b.swoopSteps) : 1 - smooth(a.t / b.swoopBackSteps);
        const pt = bezier(from, ctrl, to, t);
        r.x = Math.round(pt.x - r.w / 2);
        r.y = Math.round(Math.min(this.groundY - r.h, pt.y - r.h / 2));
        if (a.phase === "go") {
          if (this.bodyHitsWall(e)) return;
          if (!a.hitHero && this.bodyMeetsHero(r)) {
            if (this.parryLeft > 0) return this.guardBreak(e);
            a.hitHero = true;
            this.hurtHero();
          }
          if (a.t >= b.swoopSteps) {
            this.hitShrine(ATTACKS.swoop.damage);
            a.phase = "back";
            a.t = 0;
          }
        } else if (a.t >= b.swoopBackSteps) {
          r.x = a.homeX;
          r.y = a.homeY;
          e.act = null;
        }
        break;
      }
      case "slash": {
        const gone = 14;
        const windup = sec(b.slashWindupSec);
        if (a.phase === "go" && a.t === gone) {
          // It appears where it will strike, facing the shrine, and winds up.
          r.x = Math.round(a.tx);
          r.y = Math.round(a.ty);
          e.vanish = 0;
          this.events.push({
            kind: "enemyBlink",
            x: r.x + r.w / 2,
            y: r.y + r.h / 2,
            appear: true,
          });
        } else if (a.phase === "go" && a.t === gone + windup) {
          a.phase = "strike";
          this.slashStrike(e);
        } else if (a.phase === "strike" && a.t >= gone + windup + 10) {
          a.phase = "back";
          a.t = 0;
          e.vanish = 1;
          this.events.push({
            kind: "enemyBlink",
            x: r.x + r.w / 2,
            y: r.y + r.h / 2,
            appear: false,
          });
        } else if (a.phase === "back" && a.t >= gone) {
          r.x = a.homeX;
          r.y = a.homeY;
          e.px = a.homeX;
          e.vanish = 0;
          e.act = null;
          this.events.push({
            kind: "enemyBlink",
            x: r.x + r.w / 2,
            y: r.y + r.h / 2,
            appear: true,
          });
        }
        break;
      }
      case "flash":
      case "thunder":
        break; // the hazard moves it (signatures.ts)
      default:
        e.act = null;
    }
  }

  /** The cut of a blink strike: whoever stands in its reach, the hero first, then the shrine. */
  private slashStrike(e: Enemy): void {
    const r = e.rect;
    const reach = CONFIG.battle.body.slashReach;
    const h = this.hero;
    const lo = r.x - reach;
    const hi = r.x + 4;
    if (h.x + HERO_WIDTH >= lo && h.x <= hi && h.lift < 16) {
      if (this.parryLeft > 0) return this.guardBreak(e);
      this.hurtHero();
      return;
    }
    if (!e.act?.atShrine) return;
    // A wall between it and the shrine takes the cut, and the enemy reels from it.
    const edge = this.shrine.x + this.shrine.w;
    if (
      this.solidIn(edge + 1, r.x, this.groundY - 24, this.groundY) >=
      CONFIG.battle.body.slashWallCells
    ) {
      const y = this.groundY - 8;
      this.breakSolid(r.x - 3, y, 5);
      e.stun = sec(CONFIG.battle.body.wallStunSec);
      e.recoil = -10;
      e.flash = Math.max(e.flash, 6);
      this.events.push({ kind: "wallSplat", x: r.x - 2, y });
      this.events.push({ kind: "projectileBlocked", x: r.x - 2, y, on: "stone" });
      return;
    }
    if (edge >= lo) this.hitShrine(ATTACKS.slash.damage);
  }

  /** Painted stone and ice cells in a box (x and y ranges are inclusive and exclusive). */
  private solidIn(x0: number, x1: number, y0: number, y1: number): number {
    let n = 0;
    for (let x = Math.max(0, x0); x <= Math.min(this.grid.width - 1, x1); x++) {
      for (let y = Math.max(0, y0); y < Math.min(this.groundY, y1); y++) {
        if (isSolidCell(this.grid.get(x, y))) n++;
      }
    }
    return n;
  }

  /**
   * The wall nearest the enemy between two columns that is thick enough to stop a blink strike:
   * the right edge of it, or null when there is none.
   */
  private guardWall(lo: number, hi: number): number | null {
    const need = CONFIG.battle.body.slashWallCells;
    for (let x = Math.min(hi, this.grid.width - 1); x >= lo; x--) {
      if (this.solidIn(x, x, this.groundY - 24, this.groundY) < 2) continue;
      if (this.solidIn(Math.max(lo, x - 6), x, this.groundY - 24, this.groundY) >= need) return x;
    }
    return null;
  }

  /** Does the hero's body overlap this one, low enough that it was not jumped? */
  private bodyMeetsHero(r: Rect): boolean {
    const h = this.hero;
    const top = this.groundY - h.lift - HERO_HEIGHT;
    const bottom = this.groundY - h.lift;
    return r.x <= h.x + HERO_WIDTH && r.x + r.w >= h.x && r.y <= bottom && r.y + r.h >= top + 4;
  }

  /**
   * A rush or a dive that runs into a painted wall (stone or ice) breaks a hole in it and reels.
   * Returns true when that happened.
   */
  private bodyHitsWall(e: Enemy): boolean {
    const r = e.rect;
    const x = r.x - 1;
    let hitY = -1;
    for (let y = r.y; y < Math.min(r.y + r.h, this.groundY); y++) {
      if (isSolidCell(this.grid.get(x, y)) || isSolidCell(this.grid.get(x + 1, y))) {
        hitY = y;
        break;
      }
    }
    if (hitY < 0) return false;
    const cy = Math.min(this.groundY - 3, hitY + 3);
    const broken = this.breakSolid(x - 1, cy, 4);
    if (broken < CONFIG.battle.body.wallStopCells) {
      // A thin wall: it smashes through and keeps coming. Only a parry or a thick wall stops it.
      this.events.push({ kind: "projectileBlocked", x, y: cy, on: "stone" });
      return false;
    }
    e.stun = sec(CONFIG.battle.body.wallStunSec);
    e.recoil = -10;
    e.flash = Math.max(e.flash, 6);
    if (e.act) {
      e.act.phase = "back";
      e.act.t = 0;
    }
    this.events.push({ kind: "wallSplat", x, y: cy });
    this.events.push({ kind: "projectileBlocked", x, y: cy, on: "stone" });
    return true;
  }

  /**
   * Clears the stone and ice in a disc (the floor below the ground line is never touched).
   * Returns how many cells broke.
   */
  private breakSolid(cx: number, cy: number, r: number): number {
    let n = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (y >= this.groundY || !this.grid.inBounds(x, y)) continue;
        if (isSolidCell(this.grid.get(x, y))) {
          this.grid.set(x, y, Element.Empty);
          n++;
        }
      }
    }
    return n;
  }

  /** A shockwave runs along the ground: it breaks walls in its way and hurts what it reaches. */
  private stepSlam(p: Projectile): boolean {
    p.angle += 0.35;
    const cx = Math.round(p.x);
    let chewed = 0;
    for (let x = cx - p.size; x <= cx; x++) {
      for (let y = this.groundY - 6; y < this.groundY; y++) {
        if (this.grid.inBounds(x, y) && isSolidCell(this.grid.get(x, y))) {
          this.grid.set(x, y, Element.Empty);
          chewed++;
        }
      }
    }
    p.power -= chewed;
    if (chewed > 0 && (cx & 3) === 0) {
      this.events.push({ kind: "projectileBlocked", x: cx, y: this.groundY - 3, on: "stone" });
    }
    if (p.power <= 0) {
      this.events.push({ kind: "projectileBlocked", x: cx, y: this.groundY - 3, on: "stone" });
      return true;
    }
    if (p.x - p.size <= this.shrine.x + this.shrine.w) {
      this.hitShrine(p.damage);
      return true;
    }
    return false;
  }

  /**
   * A rune glows on the ground, then erupts in a pillar: it throws back the hero if they stand in
   * it (unless they parry) and clears every painted cell in its column. Then it fades.
   */
  private stepRune(p: Projectile): boolean {
    if (p.owner?.dead && p.life > 0) return true;
    p.angle += 0.08;
    if (--p.life === 0) {
      const x0 = Math.round(p.x - p.size);
      const x1 = Math.round(p.x + p.size);
      const h = this.hero;
      if (h.x + HERO_WIDTH >= x0 && h.x <= x1) {
        if (this.parryLeft > 0) this.parrySucceeded(p.x, this.groundY - 10, false);
        else this.hurtHero();
      }
      // The pillar clears its column. Enough stone or ice in the way takes the whole blow.
      let walled = 0;
      for (let x = x0; x <= x1; x++) {
        for (let y = 0; y < this.groundY; y++) {
          if (!this.grid.inBounds(x, y)) continue;
          const here = this.grid.get(x, y);
          if (here === Element.Empty) continue;
          if (isSolidCell(here)) walled++;
          this.grid.set(x, y, Element.Empty);
        }
      }
      if (x0 <= this.shrine.x + this.shrine.w) {
        if (walled >= CONFIG.battle.body.runeWallCells) {
          this.events.push({
            kind: "projectileBlocked",
            x: Math.round(p.x),
            y: this.groundY - 6,
            on: "stone",
          });
        } else {
          this.hitShrine(p.damage);
        }
      }
      this.events.push({ kind: "runeErupt", x0, x1, y: this.groundY });
    }
    return p.life <= -16;
  }

  // Parry --------------------------------------------------------------------------------------

  /**
   * Raises a parry for a moment. A shot that reaches the hero's guard in that window flies back at
   * whoever threw it; a rush, a dive, or a strike is stopped cold. A miss leaves a short cooldown,
   * a success clears it. Returns false when a parry cannot start now.
   */
  parry(): boolean {
    const h = this.hero;
    if (this.phase !== "fighting" || this.parryCool > 0 || h.frozen > 0 || h.stagger > 0) {
      return false;
    }
    const p = CONFIG.battle.parry;
    this.parryLeft = sec(p.windowSec);
    this.parryCool = this.parryLeft + sec(p.missCooldownSec);
    this.parryCount = 0;
    this.events.push({ kind: "parryStart", x: h.centerX, y: this.groundY - h.lift - 12 });
    return true;
  }

  /** True while the parry window is open. */
  get parrying(): boolean {
    return this.parryLeft > 0;
  }

  /** The space the guard covers: the hero's body and a little in front of it. */
  private inGuard(p: Projectile): boolean {
    const h = this.hero;
    const reach = CONFIG.battle.parry.reach;
    const r = p.kind === "bolt" || p.kind === "nova" ? 1.5 : p.size;
    const bottom = this.groundY - h.lift;
    return (
      p.x + r >= h.x - 3 &&
      p.x - r <= h.x + HERO_WIDTH + reach &&
      p.y + r >= bottom - HERO_HEIGHT - 6 &&
      p.y - r <= bottom + 2
    );
  }

  /** A shot caught by the parry: a shockwave is stopped, anything else is sent back. */
  private parryCatches(p: Projectile): boolean {
    if (this.parryLeft <= 0 || this.parryCount >= 6 || !this.inGuard(p)) return false;
    if (p.kind !== "slam") {
      const target = p.owner && this.canHit(p.owner) ? p.owner : this.enemy;
      const t = target.rect;
      const aim = Math.atan2(t.y + t.h / 2 - p.y, t.x + t.w / 2 - p.x);
      const speed = 2.6;
      this.shots.push({
        style: "deflect",
        x: p.x,
        y: p.y,
        vx: Math.cos(aim) * speed,
        vy: Math.sin(aim) * speed,
        damage: p.damage * CONFIG.battle.parry.power,
        element: this.weapon.element,
        age: 0,
      });
    }
    this.parrySucceeded(p.x, p.y, false);
    return true;
  }

  private parrySucceeded(x: number, y: number, guardBreak: boolean): void {
    this.parryCount++;
    this.parryCool = Math.min(this.parryCool, this.parryLeft);
    this.events.push({ kind: "parried", x: Math.round(x), y: Math.round(y), guardBreak });
  }

  /** A parried rush, dive, or strike: the enemy reels, takes a counter, and goes home. */
  private guardBreak(e: Enemy): void {
    const p = CONFIG.battle.parry;
    const r = e.rect;
    e.stun = sec(p.stunSec * (e.boss ? 0.6 : 1));
    e.recoil = -14;
    if (e.act) {
      e.act.phase = "back";
      e.act.t = 0;
      if (e.act.kind === "slash") e.act.phase = "strike";
    }
    this.parrySucceeded(r.x + r.w / 2, r.y + r.h / 2, true);
    this.strikeEnemy(this.weapon.element, p.counterDamage, e);
  }

  // Helpers for skills and bursts (abilities.ts) ----------------------------------------------

  /**
   * Locks an enemy in ice. The Ice Dragon cannot be frozen, a boss only by Permafrost, and Freeze
   * needs a long pause between.
   */
  private freezeFoe(e: Enemy, steps: number, force = false): void {
    if (traitOf(e) === "frost") return;
    // A boss shrugs off the Freeze reaction; only Permafrost holds it.
    if (!force && e.boss) return;
    if (e.frozenCool > 0 && !force) return;
    const n = e.boss ? Math.round(steps / 2) : steps;
    e.frozen = Math.max(e.frozen, n);
    e.frozenCool = e.frozen + sec(6);
  }

  /** Rime's Permafrost: every enemy freezes (a boss for half as long). */
  freezeAll(steps: number): void {
    for (const e of this.alive) this.freezeFoe(e, steps, true);
  }

  /** Pushes the next attack of a foe back by this many seconds, at most to a full wait. */
  stagger(e: Enemy, seconds: number): void {
    const delay = Math.round(seconds * STEPS_PER_SECOND);
    e.attackSteps = Math.min(e.attackInterval, e.attackSteps + delay);
  }

  /**
   * Rime's Frost Spire on one enemy: a spike of ice bursts up from the ground under it and locks it
   * in place (a boss for half as long; the Ice Dragon is winter itself and only takes the hit).
   * Returns whether it froze.
   */
  spireUnder(e: Enemy, steps: number): boolean {
    const r = e.rect;
    const cx = Math.round(r.x + r.w / 2);
    const top = Math.min(this.groundY - 4, r.y + r.h - 2);
    const height = this.groundY - top;
    for (let row = 0; row < height; row++) {
      const half = Math.max(0, Math.round(4 * (1 - row / height)));
      for (let dx = -half; dx <= half; dx++) {
        const x = cx + dx;
        const y = this.groundY - 1 - row;
        if (this.grid.inBounds(x, y) && this.grid.get(x, y) === Element.Empty) {
          this.grid.set(x, y, Element.Ice);
        }
      }
    }
    if (e.dead || traitOf(e) === "frost") return false;
    this.freezeFoe(e, steps, true);
    return e.frozen > 0;
  }

  /** Rime's Frost Spire: enemy shots within `radius` cells of (x, y) freeze and drop. */
  freezeShotsNear(x: number, y: number, radius: number): void {
    this.freezeSea(x, radius);
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      if (p.kind === "beam" || p.kind === "rune" || Math.hypot(p.x - x, p.y - y) > radius) continue;
      this.projectiles.splice(i, 1);
      this.events.push({ kind: "shotStopped", x: p.x, y: p.y, by: "ice", fromX: x, fromY: y });
    }
  }

  /** Cryo stops the Tide King's wave if it is within `radius` cells of x. */
  private freezeSea(x: number, radius: number): void {
    const i = this.hazards.findIndex((h) => freezeTide(h, this.world, x, radius));
    if (i >= 0) this.hazards.splice(i, 1);
  }

  /** An ice wall standing on the ground at x, with a jagged top (never over the hero). */
  raiseIceWall(x: number, height: number, halfWidth: number): void {
    const h = this.hero;
    for (let dx = -halfWidth; dx <= halfWidth; dx++) {
      const cx = x + dx;
      if (cx >= h.x - 1 && cx <= h.x + HERO_WIDTH + 1) continue;
      const top = height - ((dx + halfWidth) % 2) * 2 - (Math.abs(dx) === halfWidth ? 3 : 0);
      for (let row = 0; row < top; row++) {
        const cy = this.groundY - 1 - row;
        if (this.grid.inBounds(cx, cy) && this.grid.get(cx, cy) === Element.Empty) {
          this.grid.set(cx, cy, Element.Ice);
        }
      }
    }
  }

  /** Permafrost: all water on the field turns to ice. Returns how many cells froze. */
  freezeField(): number {
    this.freezeSea(this.grid.width / 2, this.grid.width);
    let n = 0;
    const g = this.grid;
    for (let y = 0; y < this.groundY; y++) {
      for (let x = 0; x < g.width; x++) {
        const c = g.get(x, y);
        if (c === Element.Water || c === Element.Charged) {
          g.set(x, y, Element.Ice);
          n++;
        }
      }
    }
    return n;
  }

  /** Ember's Flame Arc: enemy shots within `radius` cells of (x, y) burn up. */
  burnShotsNear(x: number, y: number, radius: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      if (p.kind === "beam" || Math.hypot(p.x - x, p.y - y) > radius) continue;
      this.projectiles.splice(i, 1);
      this.events.push({ kind: "shotStopped", x: p.x, y: p.y, by: "fire", fromX: x, fromY: y });
    }
  }

  /** Volt's storm: lightning strikes the enemy shot nearest the shrine. */
  zapShot(): void {
    const sx = this.shrine.x + this.shrine.w / 2;
    let best = -1;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i]!;
      if (p.kind === "beam") continue;
      if (best < 0 || Math.abs(p.x - sx) < Math.abs(this.projectiles[best]!.x - sx)) best = i;
    }
    if (best < 0) return;
    const p = this.projectiles.splice(best, 1)[0]!;
    this.events.push({ kind: "shotStopped", x: p.x, y: p.y, by: "electro", fromX: p.x, fromY: 0 });
  }

  /** Ember's Inferno: every enemy is thrown back and its next attack comes later. */
  staggerAll(steps: number): void {
    for (const e of this.alive) {
      e.attackSteps = Math.min(e.attackInterval + steps, e.attackSteps + steps);
      e.recoil = -14;
    }
  }

  /** Marin: every enemy is soaked; `slow` is the share of its attack timer that stands still. */
  soakAll(steps: number, slow: number): void {
    for (const e of this.alive) {
      e.soaked = Math.max(e.soaked, steps);
      e.soakSlow = Math.max(e.soaked > steps ? e.soakSlow : 0, slow);
    }
  }

  /** Ember's Blazing Blade: stronger, faster sword swings for a while. */
  blazeBlade(steps: number): void {
    this.blaze = Math.max(this.blaze, steps);
  }

  /** True while Ember's sword is ablaze. */
  get blazing(): boolean {
    return this.blaze > 0 && this.weapon.style === "sword";
  }

  /** True during Absolute Zero. */
  get chilled(): boolean {
    return this.chill > 0;
  }

  /** How fast the hero, weapons, cooldowns, and ink run: slower in Absolute Zero. */
  get pace(): number {
    return this.chilled ? TRAIT_POWER.frost.pace : 1;
  }

  /** Locks the hero in ice. Ember on the field shrugs most of it off. */
  freezeHero(steps: number): void {
    if (this.phase !== "fighting") return;
    const F = TRAIT_POWER.frost;
    const n = Math.round(steps * (this.weapon === WEAPONS.pyro ? F.pyroResist : 1));
    const was = this.hero.frozen > 0;
    if (n <= this.hero.frozen || (!was && this.hero.grace > 0)) return;
    this.hero.freeze(n);
    this.swingLeft = 0;
    this.swingHitAt = -1;
    this.comboStep = 0;
    if (!was) this.events.push({ kind: "heroFrozen", x: this.hero.centerX, y: this.groundY - 12 });
  }

  /** Pyro melts the hero free. */
  thawHero(): void {
    if (this.hero.frozen <= 0) return;
    this.hero.frozen = 0;
    this.events.push({ kind: "heroThawed", x: this.hero.centerX, y: this.groundY - 12 });
  }

  /** Ember's Inferno ends Absolute Zero at once. */
  thaw(): void {
    if (this.chill <= 0) return;
    this.chill = 0;
    this.events.push({ kind: "absoluteZero", on: false });
  }

  // Boss traits (traits.ts) ------------------------------------------------------------------

  /** A trait changes how much a hit hurts: the storm shield, rock armor, and melting ice. */
  private traitDamage(
    e: Enemy,
    amount: number,
    element: Aura | "geo" | undefined,
    reaction?: string,
  ): number {
    const P = TRAIT_POWER;
    if (!e.boss) {
      // A servant's shield: its weakness cracks it fast, the rest only wears it down.
      if (e.armor <= 0) return amount;
      const weak = element !== undefined && element === ENEMIES[e.kind].weakness;
      e.armor = Math.max(0, e.armor - amount * (weak ? WARD.weak : 1));
      if (e.armor === 0) this.breakArmor(e);
      return amount * (weak ? 1 : WARD.through);
    }
    switch (traitOf(e)) {
      case "storm":
        return e.aura === "electro" ? amount * P.storm.charged : amount;
      case "split":
        return element === "ice" ? amount * P.split.cryo : amount;
      case "hex":
        return element === "fire" ? amount * P.hex.pyro : amount;
      case "frost":
        return element === "fire"
          ? amount * P.frost.melt
          : element === "ice"
            ? amount * P.frost.cryoResist
            : amount;
      case "armor": {
        if (e.armor <= 0) return amount;
        const wear =
          element === "geo" ? P.armor.geo : reaction === "Overloaded" ? P.armor.overloaded : 1;
        e.armor = Math.max(0, e.armor - amount * wear);
        if (e.armor === 0) this.breakArmor(e);
        return amount * P.armor.through;
      }
      default:
        return amount;
    }
  }

  /** The armor shatters: the foe reels, and a boss grows it back later. */
  private breakArmor(e: Enemy): void {
    const P = TRAIT_POWER.armor;
    const stun = sec(e.boss ? P.stunSec : WARD.stunSec);
    e.attackSteps = Math.min(e.attackInterval + stun, e.attackSteps + stun);
    e.recoil = -14;
    e.armorBack = e.boss ? sec(P.regrowSec) : 0;
    const r = e.rect;
    this.events.push({ kind: "armorBroke", x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h });
  }

  /** The drake feeds on fire: a Pyro hit heals it. */
  private feedsOnFire(e: Enemy, amount: number): boolean {
    if (traitOf(e) !== "feeds") return false;
    const heal = Math.round(amount * TRAIT_POWER.feeds.heal);
    e.hp = Math.min(e.maxHp, e.hp + heal);
    const r = e.rect;
    this.events.push({ kind: "healed", x: r.x + r.w / 2, y: r.y, amount: heal });
    return true;
  }

  /** The phantom slips away after a few hits, unless light (Electro) keeps finding her. */
  private countPhaseHit(e: Enemy, element?: WeaponElement): void {
    if (traitOf(e) !== "phase" || e.vanish > 0 || e.dead || e.act || element === "electro") return;
    if (++e.hits < TRAIT_POWER.phase.hits) return;
    e.hits = 0;
    e.vanish = 30;
    const r = e.rect;
    this.events.push({ kind: "enemyBlink", x: r.x + r.w / 2, y: r.y + r.h / 2, appear: false });
  }

  /** Per-step trait timers: soak, armor regrowth, splitting, and the hex. */
  private tickTrait(e: Enemy): void {
    if (e.soaked > 0) e.soaked--;
    const P = TRAIT_POWER;
    switch (traitOf(e)) {
      case "armor":
        if (e.armor === 0 && e.armorBack > 0 && --e.armorBack === 0) e.armor = e.armorMax;
        break;
      case "split": {
        const at = P.split.at;
        while (e.splits < at.length && e.hp > 0 && e.hp / e.maxHp <= at[e.splits]!) {
          e.splits++;
          this.split(e, P.split.children);
        }
        break;
      }
      case "hex": {
        if (e.enter > 0) break;
        const h = this.hero;
        if (--e.hexIn === sec(P.hex.warnSec)) {
          this.events.push({ kind: "hexWarn", x: h.centerX, y: this.groundY - 12 });
        }
        if (e.hexIn <= 0) {
          e.hexIn = sec(P.hex.everySec);
          const steps = sec(P.hex.sec);
          this.events.push({ kind: "hex", steps, x: h.centerX, y: this.groundY - 12 });
        }
        break;
      }
      default:
        break;
    }
  }

  /** The Tide King sheds small slimes in front of it. */
  private split(parent: Enemy, count: number): void {
    const r = parent.rect;
    const lo = this.shrine.x + this.shrine.w + 40;
    for (let k = 0; k < count; k++) {
      const child = this.makeFoe("slime", this.foes.length, 2, false);
      child.maxHp = child.hp = Math.max(1, Math.round(parent.maxHp * TRAIT_POWER.split.share));
      child.enter = 0;
      const x = Math.max(lo, Math.round(r.x - 6 - k * 16));
      child.rect.x = child.px = child.anchorX = x;
      child.vy = -1.3;
      child.lift = 0.01;
      this.foes.push(child);
    }
    this.events.push({ kind: "split", x: r.x + r.w / 2, y: r.y + r.h / 2 });
  }

  /** Soaked: some steps the attack timer stands still (an accumulator spreads them evenly). */
  private soakHolds(e: Enemy): boolean {
    if (e.soaked <= 0) return false;
    e.slowAcc += e.soakSlow;
    if (e.slowAcc < 1) return false;
    e.slowAcc -= 1;
    return true;
  }

  /** The Ice Dragon's ultimate: the hero freezes, water shatters, and time slows. */
  private absoluteZero(): void {
    const F = TRAIT_POWER.frost;
    this.chill = sec(F.chillSec);
    this.freezeHero(sec(F.zeroSec));
    this.freezeWater();
    this.events.push({ kind: "absoluteZero", on: true });
  }

  private tickChill(): void {
    if (--this.chill === 0) this.events.push({ kind: "absoluteZero", on: false });
    else if (this.chill % 20 === 0) this.freezeWater();
  }

  /** In Absolute Zero painted water freezes and shatters, so Hydro walls cannot stand. */
  private freezeWater(): void {
    const points: number[] = [];
    const g = this.grid;
    for (let y = 0; y < this.groundY; y++) {
      for (let x = 0; x < g.width; x++) {
        const c = g.get(x, y);
        if (c !== Element.Water && c !== Element.Charged) continue;
        g.set(x, y, Element.Empty);
        if (points.length < 120 && (x + y) % 3 === 0) points.push(x, y);
      }
    }
    if (points.length > 0) this.events.push({ kind: "waterFroze", points });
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
      if (!this.chilled || (this.chillTick & 1) === 0) this.heroCooldown--;
      return;
    }
    if (h.stagger > 0 || h.frozen > 0 || !this.targetable) return;
    const index = Math.min(this.comboStep, w.combo.length - 1);
    const step = w.combo[index]!;
    const finisher = index === w.combo.length - 1;
    const hand = this.heroHand;
    if (w.melee) {
      if (!this.anyInMeleeReach() || this.swingLeft > 0) return;
      const base = w.style === "hammer" ? 14 : 9;
      this.swingLen = finisher ? base + 5 : base;
      this.swingLeft = this.swingLen;
      this.swingHitAt = Math.floor(this.swingLen * (w.style === "hammer" ? 0.4 : 0.55));
      this.swingIndex = index;
      this.swingPower = step.power * (this.blazing ? BLAZE.damage : 1);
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
    this.heroCooldown = Math.round(
      step.recoverSec * STEPS_PER_SECOND * (this.blazing ? BLAZE.haste : 1),
    );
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

  /** Is any enemy inside the weapon's reach? */
  private anyInMeleeReach(): boolean {
    return this.foes.some((e) => this.canHit(e) && this.inMeleeReach(e));
  }

  /** Is the enemy inside the weapon's reach, horizontally and (for flyers) vertically? */
  private inMeleeReach(e: Enemy): boolean {
    const r = e.rect;
    const h = this.hero;
    const front = h.x + HERO_WIDTH;
    const weaponTop = this.groundY - HERO_HEIGHT - h.lift - 6;
    return r.x <= front + this.weapon.reach && r.x + r.w >= h.x + 4 && r.y + r.h >= weaponTop;
  }

  /** The moment a swing connects. A finisher also throws its special move. */
  private meleeHit(): void {
    if (!this.targetable || this.phase !== "fighting") return;
    const w = this.weapon;
    // A swing cuts every enemy in its reach, so two enemies side by side are both hit.
    for (const e of this.foes) {
      if (this.canHit(e) && this.inMeleeReach(e)) {
        this.strikeEnemy(w.element, w.damage * this.swingPower, e, false);
      }
    }
    if (!this.swingFinisher) return;
    const hand = this.heroHand;
    if (w.style === "sword") {
      // Flame Crescent: a slash that flies on, so it also finds a high or retreating enemy.
      this.shoot("crescent", hand.x, hand.y, w.finisherDamage, 2.2, 0);
    } else if (w.style === "spear") {
      // Glacier Line: frost runs along the ground to the enemy.
      this.shots.push({
        style: "quake",
        x: hand.x + 2,
        y: this.groundY - 2,
        vx: 1.8,
        vy: 0,
        damage: w.finisherDamage,
        element: w.element,
        age: 0,
      });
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
      // The plain shots of a bow or a staff fly over paint; everything heavier goes through it.
      if (s.style !== "arrow" && s.style !== "orb") {
        this.touchField(s.x, s.y, 2.5, 2.5, s.element, s.age);
      }
      const pad = s.style === "crescent" || s.style === "deflect" ? 3 : 1;
      // The shot hits the first enemy it touches, the one in focus or another in the way. The
      // quake runs along the ground, so it only reaches an enemy that stands low.
      const target = this.foes.find((e) => {
        const b = e.rect;
        return (
          this.canHit(e) &&
          s.x >= b.x - pad &&
          s.x <= b.x + b.w + pad &&
          (s.style === "quake"
            ? b.y + b.h >= this.groundY - 6
            : s.y >= b.y - pad && s.y <= b.y + b.h + pad)
        );
      });
      const hit = target !== undefined;
      if (target) {
        const plain = s.style === "arrow" || s.style === "orb";
        this.strikeEnemy(s.element, s.damage, target, !plain);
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
    let cuts: { foe: Enemy; cut: { a: Vec; b: Vec }; crit: boolean }[] = [];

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
      cuts = this.slashCuts(a, b);
      const first = cuts[0];
      if (first) {
        kind = "slash";
        line = { a, b, cut: first.cut, crit: first.crit };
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
    // A sword lies at an angle, so only its middle is kept in the field.
    const keepX = kind === "sword" ? 2 : hw;
    const keepY = kind === "sword" ? 2 : hh;
    let x = Math.min(
      this.grid.width - keepX - 1,
      Math.max(this.shrine.x + this.shrine.w + keepX, cx),
    );
    let y = Math.min(this.groundY - keepY, Math.max(keepY + 1, cy));
    if (line) {
      x = (line.a.x + line.b.x) / 2;
      y = (line.a.y + line.b.y) / 2;
    }
    let aim = kind === "pyramid" || kind === "boomerang" ? tip : 0;
    if (kind === "sword") {
      // A sword flies at the enemy: of its two ends the one facing the enemy leads, and a blade
      // that points nearly at it turns the last bit to aim right at it.
      const toEnemy = Math.atan2(e.y + e.h / 2 - y, e.x + e.w / 2 - x);
      let a = tip;
      if (Math.cos(a - toEnemy) < 0) a += Math.PI;
      let diff = toEnemy - a;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= AIM_ASSIST * 2) a = toEnemy;
      aim = a;
    }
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
    // A limit for each kind (see maxOfKind), and four in all: the oldest gives way. A slash is
    // over in a blink and takes no room.
    if (kind !== "slash") {
      const same = this.solids.filter((o) => o.kind === kind);
      if (same.length >= maxOfKind(kind)) this.removeSolid(same[0]!);
      const staying = this.solids.filter((o) => o.kind !== "slash");
      if (staying.length >= MAX_SOLIDS) this.removeSolid(staying[0]!);
    }
    this.solids.push(solid);
    this.solidCool = CONJURE_COOLDOWN;
    this.events.push({ kind: "solidMade", solid: kind, element, x: solid.x, y: solid.y });
    // The drawing is an attack from the first moment: a pyramid looses a fan of spikes as it forms,
    // and a slash cuts at once.
    if (kind === "pyramid") for (const turn of [-0.2, 0, 0.2]) this.fireSpike(solid, turn);
    if (kind === "slash") {
      if (line) this.touchLine(line.a, line.b, element, 0);
      // One line can cut through two enemies standing in a row.
      for (const { foe, cut, crit } of cuts) {
        const { a, b } = cut;
        this.strikeEnemy(element, slashDamage(Math.hypot(b.x - a.x, b.y - a.y), crit), foe);
        this.events.push({
          kind: "solidHit",
          solid: "slash",
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
        });
      }
    }
    return solid;
  }

  /** Where a line cuts the first enemy's window it crosses, or null when it misses them all. */
  clipToEnemy(a: Vec, b: Vec): { a: Vec; b: Vec } | null {
    return this.slashCuts(a, b)[0]?.cut ?? null;
  }

  /**
   * Every enemy a line cuts, with the part of the line inside its window (a little roomier than
   * its body) and whether the cut passes through its middle (a critical hit).
   */
  private slashCuts(a: Vec, b: Vec): { foe: Enemy; cut: { a: Vec; b: Vec }; crit: boolean }[] {
    const out: { foe: Enemy; cut: { a: Vec; b: Vec }; crit: boolean }[] = [];
    for (const foe of this.foes) {
      if (!this.canHit(foe)) continue;
      const e = foe.rect;
      const cut = clipSegment(a, b, {
        left: e.x - 2,
        top: e.y - 2,
        right: e.x + e.w + 2,
        bottom: e.y + e.h + 2,
      });
      if (!cut || Math.hypot(cut.b.x - cut.a.x, cut.b.y - cut.a.y) < 3) continue;
      const middle = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
      const crit = distanceToSegment(middle, cut.a, cut.b) <= SLASH_CRIT_REACH * foe.scale;
      out.push({ foe, cut, crit });
    }
    // The enemy nearest where the line starts comes first.
    out.sort(
      (p, q) =>
        Math.hypot(p.cut.a.x - a.x, p.cut.a.y - a.y) - Math.hypot(q.cut.a.x - a.x, q.cut.a.y - a.y),
    );
    return out;
  }

  private removeSolid(solid: Solid): void {
    const i = this.solids.indexOf(solid);
    if (i >= 0) this.solids.splice(i, 1);
  }

  /** Cells of the grid that a solid's element leaves behind when it lands a hit. */
  private cellOf(element: SolidElement): ElementId {
    return CELL_OF[element];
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

  /**
   * A shape or a heavy shot passes through painted cells: the few it touches take its element, and
   * the field does the rest (see Simulation). So a ball of fire melts its way through a wall of ice,
   * and a sword of sparks charges the pool it flies through. The places lie on a spiral that turns
   * every step, which covers the whole of the shape within a few steps.
   */
  private touchField(
    x: number,
    y: number,
    rx: number,
    ry: number,
    el: SolidElement,
    t: number,
  ): void {
    if (el === "geo") return;
    const meets = MEETS[el];
    const id = this.cellOf(el);
    let left = TOUCH_MOST;
    for (let k = 0; k < TOUCH_LOOKS && left > 0; k++) {
      const a = (t * TOUCH_LOOKS + k) * 2.4;
      const d = Math.sqrt((k + 0.5) / TOUCH_LOOKS);
      const cx = Math.round(x + Math.cos(a) * d * rx);
      const cy = Math.round(y + Math.sin(a) * d * ry);
      if (!this.grid.inBounds(cx, cy) || cy >= this.groundY) continue;
      if (!meets.includes(this.grid.get(cx, cy) as ElementId)) continue;
      this.grid.set(cx, cy, id, ELEMENTS[id].lifetime);
      left--;
    }
  }

  /** The same along a line: a slash, or the blade of a sword. */
  private touchLine(a: Vec, b: Vec, el: SolidElement, t: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6));
    for (let k = 0; k <= n; k++) {
      this.touchField(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n, 3, 3, el, t + k);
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
        // A sphere whose time is up explodes, and a star bursts into its shards.
        if (s.kind === "sphere") this.explodeSphere(s);
        else if (s.kind === "star") this.burstStar(s);
        else if (s.kind !== "slash")
          this.events.push({ kind: "solidBroke", solid: s.kind, x: s.x, y: s.y });
        this.solids.splice(i, 1);
        continue;
      }
      if (s.kind === "cube") this.moveCube(s);
      else if (s.kind === "pyramid") this.movePyramid(s);
      else if (s.kind === "sphere") this.moveSphere(s, i);
      else if (s.kind === "boomerang") this.moveBoomerang(s);
      else if (s.kind === "star") this.moveStar(s, i);
      else if (s.kind === "sword") this.moveSword(s);
      if (s.kind === "sword" ? !s.settled : isMoving(s)) {
        if (s.kind === "sword") {
          const [ux, uy] = [Math.cos(s.aim) * s.hw, Math.sin(s.aim) * s.hw];
          this.touchLine(
            { x: s.x - ux, y: s.y - uy },
            { x: s.x + ux, y: s.y + uy },
            s.element,
            s.clock,
          );
        } else this.touchField(s.x, s.y, s.hw, s.hh, s.element, s.clock);
      }
    }
  }

  /** The first enemy overlapping this box (half sizes hw and hh around x, y), or null. */
  private overlapsEnemy(x: number, y: number, hw: number, hh: number): Enemy | null {
    for (const foe of this.foes) {
      const e = foe.rect;
      if (
        this.canHit(foe) &&
        Math.abs(x - (e.x + e.w / 2)) <= hw + e.w / 2 &&
        Math.abs(y - (e.y + e.h / 2)) <= hh + e.h / 2
      ) {
        return foe;
      }
    }
    return null;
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
    const under = s.hits === 0 ? this.overlapsEnemy(s.x, s.y, s.hw, s.hh) : null;
    if (under) {
      s.hits = 1;
      this.strikeEnemy(s.element, dropDamage(s.hw, s.hh), under);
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

    const hitFoe = s.hitCool === 0 ? this.overlapsEnemy(s.x, s.y, r, r) : null;
    if (hitFoe) {
      const e = hitFoe.rect;
      this.strikeEnemy(s.element, sphereDamage(r), hitFoe);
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
        this.explodeSphere(s);
        this.solids.splice(index, 1);
      }
    }
  }

  /**
   * A sphere explodes at the end of its run: every enemy whose body lies within the blast (the
   * distance to the nearest point of its box) is hit, and its element splashes into the field,
   * where it can set off a reaction of its own.
   */
  private explodeSphere(s: Solid): void {
    const reach = blastRadius(s.hw);
    for (const foe of this.foes) {
      if (!this.canHit(foe)) continue;
      const r = foe.rect;
      const nx = Math.max(r.x, Math.min(r.x + r.w, s.x));
      const ny = Math.max(r.y, Math.min(r.y + r.h, s.y));
      if (Math.hypot(s.x - nx, s.y - ny) <= reach) {
        this.strikeEnemy(s.element, sphereBlastDamage(s.hw), foe);
      }
    }
    this.stampDisc(s.x, s.y, Math.max(2, Math.round(s.hw * 0.8)), s.element);
    this.events.push({ kind: "blast", x: s.x, y: s.y, r: reach, element: s.element });
  }

  /**
   * A star spins up where it was drawn, then flies at the enemy in focus, turning toward it a
   * little each step. When it strikes an enemy (or the ground) it bursts into five shards.
   */
  private moveStar(s: Solid, index: number): void {
    s.aim += 0.22; // the spin, for drawing and for where the shards come from
    if (s.clock < STAR_SPIN_UP) {
      s.y = Math.max(s.hh + 1, s.y - 0.12);
      return;
    }
    const foe = this.enemy;
    if (this.canHit(foe)) {
      const r = foe.rect;
      const tx = r.x + r.w / 2 - s.x;
      const ty = r.y + r.h / 2 - s.y;
      const len = Math.hypot(tx, ty) || 1;
      s.vx += (tx / len) * 0.3;
      s.vy += (ty / len) * 0.3;
    }
    if (s.vx === 0 && s.vy === 0) s.vx = STAR_SPEED;
    const speed = Math.hypot(s.vx, s.vy) || 1;
    s.vx = (s.vx / speed) * STAR_SPEED;
    s.vy = (s.vy / speed) * STAR_SPEED;
    s.x += s.vx;
    s.y += s.vy;
    const hit = this.overlapsEnemy(s.x, s.y, s.hw * 0.7, s.hh * 0.7);
    const out = s.y + s.hh * 0.5 >= this.groundY || s.x < 0 || s.x > this.grid.width;
    if (hit) {
      this.strikeEnemy(s.element, starDamage(s.hw), hit);
      this.events.push({ kind: "solidHit", solid: "star", x: s.x, y: s.y });
    }
    if (hit || out) {
      this.burstStar(s);
      this.solids.splice(index, 1);
    }
  }

  /** Five shards fly out from the points of the star (polar coordinates, 72 degrees apart). */
  private burstStar(s: Solid): void {
    for (const p of starPointsAt(s.x, s.y, s.hw, s.aim)) {
      this.shots.push({
        style: "spike",
        x: p.x,
        y: p.y,
        vx: Math.cos(p.a) * SPIKE_SPEED,
        vy: Math.sin(p.a) * SPIKE_SPEED,
        damage: shardDamage(s.hw),
        element: s.element,
        age: 0,
      });
    }
    this.events.push({ kind: "solidBroke", solid: "star", x: s.x, y: s.y });
  }

  /**
   * A sword grows to full size where it was drawn (a scaling about its middle, see solidfx.ts),
   * then flies along its blade. The blade is a segment as long as the sword; each enemy it crosses
   * (Cohen-Sutherland clipping against the enemy's box) is pierced once. It sticks in the ground or
   * leaves the field.
   */
  private moveSword(s: Solid): void {
    if (s.clock <= SWORD_GROW || s.settled) return;
    const ux = Math.cos(s.aim);
    const uy = Math.sin(s.aim);
    s.x += ux * SWORD_SPEED;
    s.y += uy * SWORD_SPEED;
    const a = { x: s.x - ux * s.hw, y: s.y - uy * s.hw };
    const b = { x: s.x + ux * s.hw, y: s.y + uy * s.hw };
    for (const foe of this.foes) {
      if (!this.canHit(foe) || s.struck?.includes(foe.slot)) continue;
      const r = foe.rect;
      const cut = clipSegment(a, b, {
        left: r.x - 1,
        top: r.y - 1,
        right: r.x + r.w + 1,
        bottom: r.y + r.h + 1,
      });
      if (!cut) continue;
      s.struck = [...(s.struck ?? []), foe.slot];
      this.strikeEnemy(s.element, swordDamage(s.hw), foe);
      this.events.push({
        kind: "solidHit",
        solid: "sword",
        x: (cut.a.x + cut.b.x) / 2,
        y: (cut.a.y + cut.b.y) / 2,
      });
    }
    if (b.y >= this.groundY - 1) {
      // The point sinks into the ground: the sword stays a moment, then fades.
      s.settled = true;
      s.life = Math.min(s.life, 30);
      this.events.push({ kind: "solidHit", solid: "sword", x: b.x, y: this.groundY - 1 });
    } else if (a.x > this.grid.width + 4 || b.x < -4 || b.y < -30) {
      s.life = Math.min(s.life, 1);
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
    const struck = s.hits < 2 && s.hitCool === 0 ? this.overlapsEnemy(s.x, s.y, s.hw, s.hh) : null;
    if (struck) {
      this.strikeEnemy(s.element, boomerangDamage(s.hw), struck);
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
      // Each shot cracks it; after a few it shatters.
      if (++s.hits >= MIRROR_HITS) {
        this.events.push({ kind: "solidBroke", solid: "mirror", x: s.x, y: s.y });
        this.removeSolid(s);
      }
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
    const onWater = !isSolidCell(cell);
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
        } else if (!onWater && isSolidCell(here)) {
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
