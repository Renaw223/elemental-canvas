import { CONFIG } from "../../config";
import { Element, type ElementId } from "../../core/elements";
import type { Grid } from "../../core/grid";
import { Rng } from "../../core/rng";
import type { Battle, BattleEvent } from "../battle/battle";
import type { Aura } from "../battle/reactions";
import type { Enemy } from "../battle/types";
import { PARTY, type Character, type CharacterId } from "./characters";

/** Life of a rain drop from Marin's burst (water ages every few steps): about 4 seconds. */
const RAIN_LIFE = 60;
/** Steps between two energy gains from blocked shots, so one wall cannot flood Terra's bar. */
const BLOCK_ENERGY_GAP = 20;
/**
 * Steps between pressing burst and the burst landing: the length of the cut-in, during which the
 * world stands still (see main.ts). The burst's effects then play on an open field.
 */
export const BURST_WINDUP_STEPS = 48;
/** Steps between Ember's sun appearing and it falling on the enemies. */
const SUN_FALL_STEPS = 34;

/** Something the effects and sound should react to. */
export interface AbilityEvent {
  /**
   * "burst" is the press (the cut-in starts), "burstLand" the moment the burst takes effect after
   * the cut-in, and "strike" one hit of a burst that hits several times or later.
   */
  kind: "skill" | "burst" | "burstLand" | "switch" | "strike";
  character: Character;
  /** Where the main effect happens, in grid cells. */
  x: number;
  y: number;
}

interface Timed {
  stepsLeft: number;
  every: number;
  act: () => void;
}

interface Later {
  stepsLeft: number;
  act: () => void;
}

const STEPS = CONFIG.loop.simHz;
const sec = (s: number): number => Math.round(s * STEPS);

/**
 * The party: who is on the field, and each member's own skill cooldown, burst energy, and seal.
 * Skills change the grid and hit enemies through Battle, so they trigger the same reactions as
 * painted cells. Call observe() with the battle events and update() once per simulation step.
 */
export class Abilities {
  activeIndex = 0;
  private energies: number[] = PARTY.map(() => 0);
  private cooldown: number[] = PARTY.map(() => 0);
  /** Steps left of a boss hex that locks a member's skill and burst. */
  private sealed: number[] = PARTY.map(() => 0);
  private burstLock = 0;
  /** Steps before each member can burst again after their own burst. */
  private burstCool: number[] = PARTY.map(() => 0);
  /** Steps before reactions can charge the bars again (the field can react every step). */
  private reactionGap = 0;
  /**
   * Steps before another member can step in, and before any skill can be used again. Together they
   * stop a whole party's skills from going off in one second: a swap and a skill are choices.
   */
  private swapGap = 0;
  private skillGap = 0;
  /** Steps while a burst's own hits are landing: they do not charge the bars (no burst chains). */
  private burstHits = 0;
  private blockGap = 0;
  private tick = 0;
  private timed: Timed[] = [];
  private later: Later[] = [];
  /** A burst between its press and its landing: whose, and steps left. */
  private pending: { index: number; stepsLeft: number } | null = null;
  private events: AbilityEvent[] = [];
  private readonly rng: Rng;

  constructor(
    private readonly grid: Grid,
    private readonly battle: Battle,
    seed: number = CONFIG.sim.seed + 5,
  ) {
    this.rng = new Rng(seed);
    this.battle.setWeapon(this.active.weapon);
  }

  get active(): Character {
    return PARTY[this.activeIndex]!;
  }

  reset(): void {
    this.energies = PARTY.map(() => 0);
    this.cooldown = PARTY.map(() => 0);
    this.sealed = PARTY.map(() => 0);
    this.burstLock = 0;
    this.burstCool = PARTY.map(() => 0);
    this.reactionGap = 0;
    this.swapGap = 0;
    this.skillGap = 0;
    this.burstHits = 0;
    this.blockGap = 0;
    this.timed = [];
    this.later = [];
    this.pending = null;
    this.events = [];
    this.battle.setWeapon(this.active.weapon);
  }

  /** True from a burst press until it lands: the world waits for the cut-in. */
  get burstPending(): boolean {
    return this.pending !== null;
  }

  drainEvents(): AbilityEvent[] {
    return this.events.splice(0);
  }

  /**
   * Brings another member onto the field. During a fight a swap waits `swapGapSec` after the last
   * one. Returns false when nothing changed.
   */
  select(index: number): boolean {
    if (index < 0 || index >= PARTY.length || index === this.activeIndex) return false;
    if (this.swapGap > 0) return false;
    if (this.battle.phase === "fighting") this.swapGap = sec(CONFIG.party.swapGapSec);
    this.activeIndex = index;
    this.battle.setWeapon(this.active.weapon);
    // Pyro melts the hero free of ice the moment Ember steps in.
    if (this.active.id === "pyro") this.battle.thawHero();
    const r = this.battle.enemy.rect;
    this.events.push({ kind: "switch", character: this.active, x: r.x, y: r.y });
    return true;
  }

  // Cooldowns and energy ----------------------------------------------------------------------

  /** 0 when another member can step in, up to 1 right after a swap. */
  get swapWaitFraction(): number {
    return this.swapGap / sec(CONFIG.party.swapGapSec);
  }

  /** Steps the active member's skill still waits: its own cooldown or the shared gap. */
  private get skillWait(): number {
    return Math.max(this.cooldown[this.activeIndex]!, this.skillGap);
  }

  /** 0 when ready, up to 1 right after use. */
  get skillCooldownFraction(): number {
    const own = this.cooldown[this.activeIndex]! / sec(this.active.skillCooldownSec);
    const shared = this.skillGap / sec(CONFIG.party.skillGapSec);
    return Math.max(own, shared);
  }

  get skillSecondsLeft(): number {
    return this.skillWait / STEPS;
  }

  get skillReady(): boolean {
    return (
      this.battle.phase === "fighting" && this.skillWait === 0 && !this.isSealed(this.activeIndex)
    );
  }

  get burstReady(): boolean {
    return (
      this.battle.phase === "fighting" &&
      this.energy >= this.active.burstCost &&
      this.burstLock === 0 &&
      this.burstCool[this.activeIndex] === 0 &&
      this.pending === null &&
      !this.isSealed(this.activeIndex)
    );
  }

  /** Energy of the member on the field. */
  get energy(): number {
    return this.energies[this.activeIndex]!;
  }

  /** The active member's energy toward their burst, 0 to 1. */
  get energyFraction(): number {
    return this.energyFractionOf(this.activeIndex);
  }

  energyFractionOf(index: number): number {
    return Math.min(1, this.energies[index]! / PARTY[index]!.burstCost);
  }

  isSealed(index: number): boolean {
    return this.sealed[index]! > 0;
  }

  /** Adds energy to one member (the active one by default), never above the maximum. */
  addEnergy(amount: number, index = this.activeIndex): void {
    this.energies[index] = Math.min(CONFIG.party.energyMax, this.energies[index]! + amount);
  }

  private addTo(id: CharacterId, amount: number): void {
    this.addEnergy(
      amount,
      PARTY.findIndex((c) => c.id === id),
    );
  }

  /** Energy everyone earns: the member on the field gets it all, the others a share. */
  private share(amount: number): void {
    const bench = CONFIG.party.benchShare;
    PARTY.forEach((_, i) => this.addEnergy(i === this.activeIndex ? amount : amount * bench, i));
  }

  /**
   * Charges the bars from what happened in the battle. Reactions on enemies and damage are shared;
   * each member also has a specialty (Character.charge) that charges only their own bar.
   */
  observe(battleEvents: readonly BattleEvent[]): void {
    const p = CONFIG.party;
    const s = p.specialty;
    for (const e of battleEvents) {
      switch (e.kind) {
        case "reaction":
          // Painted cells can react every step; the bars take at most one reaction per gap.
          if (this.reactionGap > 0) break;
          this.reactionGap = sec(p.reactionEnergyGapSec);
          this.share(p.energyPerReaction);
          this.addTo("hydro", s.reaction);
          break;
        case "damage": {
          // A burst's own hits charge nothing, or one burst would pay for the next.
          if (this.burstHits > 0 || this.pending) break;
          const scale = this.active.charge === "hits" ? s.hitScale : 1;
          this.share(e.amount * p.energyPerDamage * scale);
          break;
        }
        case "shock":
          this.addTo("electro", s.shock);
          break;
        case "shotStopped":
          this.addTo(e.by === "fire" ? "pyro" : e.by === "ice" ? "cryo" : "electro", s.spark);
          break;
        case "parried":
          // A parry pays the member on the field, and Rime most of all.
          this.addEnergy(p.energyPerParry);
          this.addTo("cryo", s.parry);
          break;
        case "projectileBlocked":
          if (e.on === "stone" && this.blockGap === 0) {
            this.addTo("geo", s.block);
            this.blockGap = BLOCK_ENERGY_GAP;
          }
          break;
        case "hex":
          // A boss hex locks the skill and burst of whoever is on the field.
          this.sealed[this.activeIndex] = e.steps;
          break;
        default:
          break;
      }
    }
  }

  update(): void {
    if (this.burstLock > 0) this.burstLock--;
    // A burst waiting for its cut-in: nothing else moves until it lands.
    if (this.pending) {
      if (--this.pending.stepsLeft > 0) return;
      const index = this.pending.index;
      this.pending = null;
      const c = PARTY[index]!;
      this.burstHits = sec(CONFIG.party.burstHitsSec);
      const at = this.runBurst(c.id);
      this.events.push({ kind: "burstLand", character: c, ...at });
      return;
    }
    // Absolute Zero slows everything: cooldowns and seals tick at half speed.
    const frozenTick = this.battle.chilled && (this.tick++ & 1) === 1;
    if (!frozenTick) {
      for (let i = 0; i < PARTY.length; i++) {
        if (this.cooldown[i]! > 0) this.cooldown[i]!--;
        if (this.sealed[i]! > 0) this.sealed[i]!--;
      }
    }
    if (this.swapGap > 0) this.swapGap--;
    if (this.skillGap > 0) this.skillGap--;
    if (this.burstHits > 0) this.burstHits--;
    if (this.reactionGap > 0) this.reactionGap--;
    for (let i = 0; i < PARTY.length; i++) if (this.burstCool[i]! > 0) this.burstCool[i]!--;
    if (this.blockGap > 0) this.blockGap--;

    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i]!;
      if (t.stepsLeft % t.every === 0) t.act();
      if (--t.stepsLeft <= 0) this.timed.splice(i, 1);
    }
    for (let i = this.later.length - 1; i >= 0; i--) {
      const l = this.later[i]!;
      if (--l.stepsLeft > 0) continue;
      this.later.splice(i, 1);
      l.act();
    }
  }

  // Using abilities ---------------------------------------------------------------------------

  useSkill(): boolean {
    if (!this.skillReady) return false;
    const c = this.active;
    this.cooldown[this.activeIndex] = sec(c.skillCooldownSec);
    this.skillGap = sec(CONFIG.party.skillGapSec);
    this.addEnergy(CONFIG.party.energyPerSkill);
    const at = this.runSkill(c.id);
    this.events.push({ kind: "skill", character: c, ...at });
    return true;
  }

  useBurst(): boolean {
    if (!this.burstReady) return false;
    const c = this.active;
    this.energies[this.activeIndex]! -= c.burstCost;
    this.burstLock = sec(CONFIG.party.burstLockoutSec);
    this.burstCool[this.activeIndex] = sec(CONFIG.party.burstCooldownSec);
    // The energy is spent now; the burst itself lands when the cut-in ends (see update()).
    this.pending = { index: this.activeIndex, stepsLeft: BURST_WINDUP_STEPS };
    this.events.push({ kind: "burst", character: c, ...this.enemyCenter() });
    return true;
  }

  private get enemy() {
    return this.battle.enemy.rect;
  }

  private enemyCenter(): { x: number; y: number } {
    const r = this.enemy;
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  /** Skills: each member's short-cooldown move. */
  private runSkill(id: CharacterId): { x: number; y: number } {
    const r = this.enemy;
    const { shrine, groundY, hero } = this.battle;
    switch (id) {
      case "pyro":
        // Flame Arc: a heavy hit, and the spin burns enemy shots around Ember.
        this.scatter(r.x - 2, r.y + 6, r.x + r.w + 2, r.y + 10, Element.Fire, 0.9);
        this.hit("fire", 54);
        this.battle.burnShotsNear(hero.centerX, groundY - 12, 40);
        this.battle.thawHero();
        return this.enemyCenter();
      case "hydro":
        // Downpour: every enemy is soaked and attacks slower for a while.
        this.scatter(r.x - 6, 0, r.x + r.w + 6, 3, Element.Water, 0.8);
        this.hitAll("water", 16);
        this.battle.soakAll(sec(3), 0.2);
        return this.enemyCenter();
      case "geo": {
        // Geo Spikes: four stone triangles between the shrine and the enemy; they block shots.
        const from = shrine.x + shrine.w + 12;
        const to = r.x - 8;
        for (let k = 0; k < 4; k++) {
          this.spike(Math.round(from + ((to - from) * k) / 3), groundY - 1, 13, 4);
        }
        this.hit("geo", 34);
        return this.enemyCenter();
      }
      case "electro": {
        // Thunderfall: a bolt on the enemy in focus that chains to every other enemy.
        this.lightning(Math.round(r.x + r.w / 2), r.y + 4);
        const focus = this.battle.enemy;
        this.hit("electro", 34, focus);
        // The shock makes every foe lose its rhythm, which gives Volt the time he needs from afar.
        for (const e of this.battle.alive) this.battle.stagger(e, CONFIG.party.boltStaggerSec);
        for (const e of this.battle.alive) if (e !== focus) this.hit("electro", 18, e);
        return this.enemyCenter();
      }
      case "cryo": {
        // Frost Spire: an ice wall springs up in front of Rime and shots near her freeze and drop;
        // a spire of ice bursts up under the enemy in focus, hits hard, and pins it in place.
        this.battle.raiseIceWall(Math.round(hero.centerX + 14), 12, 2);
        this.battle.freezeShotsNear(hero.centerX, groundY - 12, 48);
        const focus = this.battle.enemy;
        this.hit("ice", 40, focus);
        this.battle.spireUnder(focus, sec(CONFIG.party.spireFreezeSec));
        return this.enemyCenter();
      }
    }
  }

  /** Bursts: each member's big move, paid with their own energy. */
  private runBurst(id: CharacterId): { x: number; y: number } {
    const caster = this.active;
    const r = this.enemy;
    const { shrine, groundY } = this.battle;
    switch (id) {
      case "pyro": {
        // Inferno: a sun swells over the enemy in focus (Ember's sword is ablaze at once), then
        // falls: a pillar of fire on every enemy (the one in focus takes the most), a blast that
        // throws them back, and the end of Absolute Zero.
        this.battle.blazeBlade(sec(8));
        this.battle.thawHero();
        const sunX = Math.round(r.x + r.w / 2);
        const sunY = Math.max(14, r.y - 20);
        this.later.push({
          stepsLeft: SUN_FALL_STEPS,
          act: () => {
            const focus = this.battle.enemy;
            for (const e of this.battle.alive) {
              const fr = e.rect;
              this.scatter(
                fr.x - 4,
                Math.max(0, fr.y - 20),
                fr.x + fr.w + 4,
                fr.y - 2,
                Element.Fire,
                0.45,
              );
              this.hit("fire", e === focus ? 170 : 110, e);
              this.events.push({
                kind: "strike",
                character: caster,
                x: Math.round(fr.x + fr.w / 2),
                y: fr.y + fr.h / 2,
              });
            }
            this.battle.staggerAll(sec(1.2));
            this.battle.thaw();
          },
        });
        return { x: sunX, y: sunY };
      }
      case "hydro":
        // Deluge: six seconds of rain that keeps every enemy soaked and slow.
        this.battle.soakAll(sec(6), 0.4);
        this.timed.push({
          stepsLeft: sec(6),
          every: 3,
          act: () => {
            for (let i = 0; i < 5; i++) {
              const x = this.rng.int(this.grid.width);
              this.putIfEmpty(x, this.rng.int(2), Element.Water, RAIN_LIFE);
            }
          },
        });
        this.timed.push({
          stepsLeft: sec(6),
          every: 30,
          act: () => this.hitAll("water", 9),
        });
        return { x: this.grid.width / 2, y: 4 };
      case "geo": {
        // Crystal Ring: a stone dome over the tower (a ring on the ellipse (x/a)² + (y/b)² = 1),
        // the shrine mended, then crystals falling on the enemy.
        const cx = shrine.x + shrine.w / 2;
        const cy = groundY - 1;
        const a = shrine.w / 2 + 11;
        const b = shrine.h + 9;
        for (let dy = -b; dy <= 0; dy++) {
          for (let dx = -a; dx <= a; dx++) {
            const d = Math.hypot(dx / a, dy / b);
            if (d >= 0.91 && d <= 1.02)
              this.putIfEmpty(Math.round(cx + dx), cy + dy, Element.Stone);
          }
        }
        this.battle.healShrine(CONFIG.party.domeHeal);
        this.timed.push({
          stepsLeft: 100,
          every: 20,
          act: () => {
            const x = Math.round(r.x + r.w / 2 + this.rng.int(11) - 5);
            this.hit("geo", 20);
            this.events.push({ kind: "strike", character: caster, x, y: r.y });
          },
        });
        return { x: cx, y: cy - 10 };
      }
      case "electro":
        // Storm Surge: eight seconds of bolts on random enemies; every other bolt zaps a shot.
        let bolt = 0;
        this.timed.push({
          stepsLeft: sec(8),
          every: 30,
          act: () => {
            const foes = this.battle.alive;
            if (foes.length === 0) return;
            const foe = foes[this.rng.int(foes.length)]!;
            const fr = foe.rect;
            const x = Math.round(fr.x + fr.w / 2 + this.rng.int(9) - 4);
            this.lightning(x, fr.y + 4);
            this.hit("electro", 13, foe);
            if (bolt++ % 2 === 0) this.battle.zapShot();
            this.events.push({ kind: "strike", character: caster, x, y: fr.y });
          },
        });
        return this.enemyCenter();
      case "cryo": {
        // Permafrost: the whole field freezes. Every enemy is locked in ice (a boss for half as
        // long), takes a hit of cold, and all water on the field turns to ice.
        this.battle.freezeAll(sec(2));
        this.hitAll("ice", 85);
        this.battle.freezeField();
        return { x: this.grid.width / 2, y: groundY - 30 };
      }
    }
  }

  // Building blocks ---------------------------------------------------------------------------

  /** A hit from a skill or burst, scaled by CONFIG.battle.power.skills. */
  private hit(element: Aura | "geo", amount: number, foe?: Enemy): void {
    const scaled = amount * CONFIG.battle.power.skills;
    if (foe) this.battle.strikeEnemy(element, scaled, foe);
    else this.battle.strikeEnemy(element, scaled);
  }

  /** The same scaled hit on every enemy that can be hit. */
  private hitAll(element: Aura | "geo", amount: number): void {
    this.battle.strikeAll(element, amount * CONFIG.battle.power.skills);
  }

  private putIfEmpty(x: number, y: number, element: ElementId, life?: number): boolean {
    if (!this.grid.inBounds(x, y) || this.grid.get(x, y) !== Element.Empty) return false;
    return this.grid.set(x, y, element, life);
  }

  /** Fills a box with the element: only empty cells, each with the given chance. */
  private scatter(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    element: ElementId,
    density: number,
  ): void {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (density >= 1 || this.rng.chance(density)) this.putIfEmpty(x, y, element);
      }
    }
  }

  /** A stone triangle standing on `baseY`: `height` rows, `halfWidth` cells wide at the base. */
  private spike(x: number, baseY: number, height: number, halfWidth: number): void {
    for (let row = 0; row < height; row++) {
      const half = Math.round(halfWidth * (1 - row / height));
      for (let dx = -half; dx <= half; dx++) this.putIfEmpty(x + dx, baseY - row, Element.Stone);
    }
  }

  /** A jagged two-cell-wide bolt from the top of the field down to yEnd. */
  private lightning(x: number, yEnd: number): void {
    let cx = x;
    for (let y = 0; y <= yEnd; y++) {
      this.putIfEmpty(cx, y, Element.Electro);
      this.putIfEmpty(cx + 1, y, Element.Electro);
      cx = Math.min(x + 4, Math.max(x - 4, cx + this.rng.int(3) - 1));
    }
  }
}
