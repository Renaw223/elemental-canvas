import type { ReactionKind } from "../../core/simulation";
import type { BodyAction } from "./actions";
import type { SolidElement, SolidKind } from "../drawing/solids";
import type { AttackKind, SignatureAttack } from "./attacks";
import type { EnemyKind } from "./enemies";
import type { Impact } from "./impact";
import type { Aura, ReactionName } from "./reactions";
import type { Weapon, WeaponElement } from "./weapons";

// The battle's data model: what an enemy, a shot, and an event are. The rules that change them
// live in battle.ts.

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
  /** Electro-Charged: steps the shocks last, steps until the next shock, and its damage. */
  charged: number;
  chargeNext: number;
  chargeDamage: number;
  /** Steps until the side effect of each reaction can happen again. */
  reactCool: Partial<Record<ReactionName, number>>;
  /**
   * Steps before a field reaction of each kind can hurt it again. Like an internal cooldown in an
   * action RPG: a pool of paint reacting every step still lands one hit per short window.
   */
  gridCool: Record<ReactionKind, number>;
  /** A boss: drawn bigger, with its own name, intro, and music. */
  boss: boolean;
  /** Steps until a boss's signature attack is its next one (-1 for other enemies). */
  signIn: number;
  /** Trait state (traits.ts): armor left (a servant's shield counts too) and its regrow timer,
   * hits toward a phase step, splits done so far, and steps to the next hex. */
  armor: number;
  armorMax: number;
  armorBack: number;
  hits: number;
  splits: number;
  hexIn: number;
  /** Steps left locked in ice (Freeze), and steps before Freeze can lock it again. */
  frozen: number;
  frozenCool: number;
  /** Steps left reeling from a parry or from rushing into a wall: it cannot move or attack. */
  stun: number;
  /** An attack made with its own body (a rush, a dive, a blink strike), while it lasts. */
  act: BodyAction | null;
  /** Steps left soaked by Marin, how much that slows its attacks (0 to 1), and the carry-over. */
  soaked: number;
  soakSlow: number;
  slowAcc: number;
  /** How much bigger than its sprite it is drawn (a boss is 1.5). */
  scale: number;
  /** Its place in a group wave (0 is the front one). */
  slot: number;
  /** An aura it is made of and that comes back after a reaction uses it (a slime is Hydro). */
  innate: Aura | null;
  /** Steps until the innate aura returns. */
  innateBack: number;
  /** Hop: height above the ground, vertical speed, and steps until the next hop. */
  lift: number;
  vy: number;
  hopWait: number;
  /** Steps of the flash as it is hit, of the knockback, and of the lunge after it fires (drawing). */
  flash: number;
  /** The element of the blow behind the flash, which lights it up in its tones; null for none. */
  struckBy: WeaponElement | null;
  /** That blow was a heavy one: the enemy stands dark against its burst instead of lit up. */
  struckHard: boolean;
  knock: number;
  recoil: number;
  /** Beaten: it falls apart for FALL_STEPS while the others fight on. */
  dead: boolean;
  fallen: number;
  /** Steps until its burst is charged, whether its next attack is the burst, and the shapes of a
   * burst still to come with the steps until the next one. */
  burstIn: number;
  bursting: boolean;
  queue: AttackKind[];
  queueGap: number;
  /** A boss: steps until its ultimate (-1 for other enemies), and the gap of the barrage. */
  ultIn: number;
  queueEvery: number;
  hp: number;
  maxHp: number;
  aura: Aura | null;
  auraSteps: number;
  attackSteps: number;
  attackInterval: number;
  /** Attacks left in its current combo; after the last one it opens up (see `opening`). */
  combo: number;
  /** Steps left of the opening after a combo: it holds its fire and takes extra damage. */
  opening: number;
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
  /** The enemy that threw it (a beam stays on its muzzle). */
  owner?: Enemy;
  /** Thrown by the Ice Dragon: it freezes the hero instead of knocking it back. */
  frost?: boolean;
  /** The kind of enemy that threw it: each kind's shots have their own colors and look. */
  look?: EnemyKind;
}

/** Something the hero's weapon sends flying: an arrow, an orb, a flame crescent, or a quake. */
export interface HeroShot {
  /** Arrow and orb from bows and orbs; crescent and quake from melee finishers. */
  style: "arrow" | "orb" | "crescent" | "quake" | "spike" | "deflect";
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
      reaction?: ReactionName;
      /** The element of the hit (a weapon, a skill, a solid), and whether the enemy fears it. */
      element?: WeaponElement;
      weak?: boolean;
      /** A skill, a burst, or a drawn solid: its number stands on its own. */
      heavy?: boolean;
      /** How hard the hit feels: flash, knockback, sparks, shake, and freeze (game/impact.ts). */
      impact: Impact;
      /** The body of the enemy that was hit, where the sparks fly from. */
      rect: Rect;
    }
  | { kind: "warning"; x: number; y: number; attack: AttackKind; rect: Rect }
  | { kind: "projectileFired"; x: number; y: number; attack: AttackKind }
  | { kind: "projectileBlocked"; x: number; y: number; on: "stone" | "water" }
  /** Painted Pyro burned a shot, a painted Electro spark at (fromX, fromY) zapped it, or Rime
   * froze it. */
  | {
      kind: "shotStopped";
      x: number;
      y: number;
      by: "fire" | "electro" | "ice";
      fromX: number;
      fromY: number;
    }
  /** The hero raised a parry. */
  | { kind: "parryStart"; x: number; y: number }
  /**
   * A parry landed: a shot sent back, or (guardBreak) an enemy's rush, dive, or strike stopped
   * cold, leaving it stunned.
   */
  | { kind: "parried"; x: number; y: number; guardBreak: boolean }
  /** An enemy finished its combo and is open: it holds its fire and takes extra damage. */
  | { kind: "opening"; x: number; y: number; rect: Rect }
  /** An enemy starts an attack with its own body (see actions.ts). */
  | { kind: "bodyAttack"; attack: AttackKind; x: number; y: number; rect: Rect }
  /** A rush or a dive slammed into a painted wall: the wall breaks and the enemy is stunned. */
  | { kind: "wallSplat"; x: number; y: number }
  /** A boss crosses the field faster than the eye: from one middle point to another. */
  | { kind: "flashStep"; enemy: EnemyKind; x0: number; y0: number; x1: number; y1: number }
  /** A signature attack lands (lightning, a fissure, a cut, the frost), for effects and sound. */
  | { kind: "signature"; attack: SignatureAttack; x: number; y: number; w: number }
  /** The player undid one: put out, frozen, worn down, or broken free of. */
  | { kind: "signatureBroken"; attack: SignatureAttack; x: number; y: number }
  /** A rune burst out of the ground in a pillar between x0 and x1. */
  | { kind: "runeErupt"; x0: number; x1: number; y: number }
  /** One of the hero's shots reached the enemy. */
  | { kind: "shotLanded"; x: number; y: number; style: HeroShot["style"]; element: WeaponElement }
  | { kind: "shrineHit"; amount: number }
  /** One enemy is beaten. `last` is true when it was the last one of the wave. */
  | {
      kind: "enemyDefeated";
      wave: number;
      x: number;
      y: number;
      w: number;
      h: number;
      boss: boolean;
      last: boolean;
    }
  /** A wave begins. `enemies` lists every kind in it; `boss` is set on a boss wave. */
  | {
      kind: "waveStarted";
      wave: number;
      enemy: EnemyKind;
      enemies: EnemyKind[];
      boss: boolean;
    }
  /** A boss unleashes its ultimate: a cut-in banner, then a long barrage. */
  | { kind: "bossUltimate"; name: string; enemy: EnemyKind; x: number; y: number }
  /** An enemy announces its burst: a named barrage is about to come. */
  | { kind: "enemyBurst"; name: string; x: number; y: number; rect: Rect; boss: boolean }
  /** One Electro-Charged shock on an enemy (x, y is its middle). */
  | { kind: "shock"; x: number; y: number; w: number; h: number; amount: number }
  /** A sphere burst at the end of its run: everything within `r` cells was hit. */
  | { kind: "blast"; x: number; y: number; r: number; element: SolidElement }
  | {
      kind: "heroAttack";
      weapon: Weapon;
      x: number;
      y: number;
      /** Which hit of the combo (0 first), and whether it is the finisher. */
      combo: number;
      finisher: boolean;
    }
  | { kind: "reaction"; name: ReactionName; x: number; y: number; w: number; h: number }
  | { kind: "heroHurt"; x: number; y: number }
  | { kind: "enemyBlink"; x: number; y: number; appear: boolean }
  | { kind: "solidMade"; solid: SolidKind; element: SolidElement; x: number; y: number }
  | { kind: "solidHit"; solid: SolidKind; x: number; y: number }
  | { kind: "solidBroke"; solid: SolidKind; x: number; y: number }
  /** Boss traits (traits.ts). */
  | { kind: "hexWarn"; x: number; y: number }
  | { kind: "hex"; steps: number; x: number; y: number }
  | { kind: "armorBroke"; x: number; y: number; w: number; h: number }
  | { kind: "healed"; x: number; y: number; amount: number }
  | { kind: "split"; x: number; y: number }
  | { kind: "heroFrozen"; x: number; y: number }
  | { kind: "heroThawed"; x: number; y: number }
  | { kind: "absoluteZero"; on: boolean }
  /** Absolute Zero froze and shattered painted water; a few of the cells, as x, y pairs. */
  | { kind: "waterFroze"; points: number[] }
  | { kind: "won" }
  | { kind: "lost" };
