import { CONFIG } from "../../config";
import { Element, type ElementId } from "../../core/elements";
import type { Grid } from "../../core/grid";
import { Rng } from "../../core/rng";
import type { Battle, BattleEvent } from "../battle/battle";
import { PARTY, type Character, type CharacterId } from "./characters";

/** Life of a rain drop from Marin's burst (water ages every few steps): about 4 seconds. */
const RAIN_LIFE = 60;
/** Steps between two energy gains from blocked shots, so one wall cannot flood Terra's bar. */
const BLOCK_ENERGY_GAP = 20;

/** Something the effects and sound should react to. */
export interface AbilityEvent {
  /** "strike" is one hit of a burst that hits several times. */
  kind: "skill" | "burst" | "switch" | "strike";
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
  private blockGap = 0;
  private tick = 0;
  private timed: Timed[] = [];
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
    this.blockGap = 0;
    this.timed = [];
    this.events = [];
    this.battle.setWeapon(this.active.weapon);
  }

  drainEvents(): AbilityEvent[] {
    return this.events.splice(0);
  }

  select(index: number): void {
    if (index < 0 || index >= PARTY.length || index === this.activeIndex) return;
    this.activeIndex = index;
    this.battle.setWeapon(this.active.weapon);
    // Pyro melts the hero free of ice the moment Ember steps in.
    if (this.active.id === "pyro") this.battle.thawHero();
    const r = this.battle.enemy.rect;
    this.events.push({ kind: "switch", character: this.active, x: r.x, y: r.y });
  }

  // Cooldowns and energy ----------------------------------------------------------------------

  /** 0 when ready, up to 1 right after use. */
  get skillCooldownFraction(): number {
    return this.cooldown[this.activeIndex]! / sec(this.active.skillCooldownSec);
  }

  get skillSecondsLeft(): number {
    return this.cooldown[this.activeIndex]! / STEPS;
  }

  get skillReady(): boolean {
    return (
      this.battle.phase === "fighting" &&
      this.cooldown[this.activeIndex] === 0 &&
      !this.isSealed(this.activeIndex)
    );
  }

  get burstReady(): boolean {
    return (
      this.battle.phase === "fighting" &&
      this.energy >= this.active.burstCost &&
      this.burstLock === 0 &&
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
          this.share(p.energyPerReaction);
          this.addTo("hydro", s.reaction);
          break;
        case "damage": {
          const scale = this.active.charge === "hits" ? s.hitScale : 1;
          this.share(e.amount * p.energyPerDamage * scale);
          break;
        }
        case "shock":
          this.addTo("electro", s.shock);
          break;
        case "shotStopped":
          this.addTo(e.by === "fire" ? "pyro" : "electro", s.spark);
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
    // Absolute Zero slows everything: cooldowns and seals tick at half speed.
    const frozenTick = this.battle.chilled && (this.tick++ & 1) === 1;
    if (!frozenTick) {
      for (let i = 0; i < PARTY.length; i++) {
        if (this.cooldown[i]! > 0) this.cooldown[i]!--;
        if (this.sealed[i]! > 0) this.sealed[i]!--;
      }
    }
    if (this.burstLock > 0) this.burstLock--;
    if (this.blockGap > 0) this.blockGap--;

    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i]!;
      if (t.stepsLeft % t.every === 0) t.act();
      if (--t.stepsLeft <= 0) this.timed.splice(i, 1);
    }
  }

  // Using abilities ---------------------------------------------------------------------------

  useSkill(): boolean {
    if (!this.skillReady) return false;
    const c = this.active;
    this.cooldown[this.activeIndex] = sec(c.skillCooldownSec);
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
    const at = this.runBurst(c.id);
    this.events.push({ kind: "burst", character: c, ...at });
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
        this.battle.strikeEnemy("fire", 30);
        this.battle.burnShotsNear(hero.centerX, groundY - 12, 40);
        this.battle.thawHero();
        return this.enemyCenter();
      case "hydro":
        // Downpour: every enemy is soaked and attacks slower for a while.
        this.scatter(r.x - 6, 0, r.x + r.w + 6, 3, Element.Water, 0.8);
        this.battle.strikeAll("water", 8);
        this.battle.soakAll(sec(3), 0.2);
        return this.enemyCenter();
      case "geo": {
        // Geo Spikes: four stone triangles between the shrine and the enemy; they block shots.
        const from = shrine.x + shrine.w + 12;
        const to = r.x - 8;
        for (let k = 0; k < 4; k++) {
          this.spike(Math.round(from + ((to - from) * k) / 3), groundY - 1, 13, 4);
        }
        this.battle.strikeEnemy("geo", 26);
        return this.enemyCenter();
      }
      case "electro": {
        // Thunderfall: a bolt on the enemy in focus that chains to every other enemy.
        this.lightning(Math.round(r.x + r.w / 2), r.y + 4);
        const focus = this.battle.enemy;
        this.battle.strikeEnemy("electro", 22, focus);
        for (const e of this.battle.alive)
          if (e !== focus) this.battle.strikeEnemy("electro", 12, e);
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
        // Inferno: a pillar of fire on every enemy (the one in focus takes the most), a blast
        // that throws them back, and a blazing sword. It also thaws Absolute Zero.
        this.scatter(r.x - 6, Math.max(0, r.y - 24), r.x + r.w + 6, r.y - 3, Element.Fire, 0.5);
        const focus = this.battle.enemy;
        for (const e of this.battle.alive)
          this.battle.strikeEnemy("fire", e === focus ? 110 : 70, e);
        this.battle.staggerAll(sec(0.8));
        this.battle.blazeBlade(sec(8));
        this.battle.thaw();
        return this.enemyCenter();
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
          act: () => this.battle.strikeAll("water", 6),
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
            this.battle.strikeEnemy("geo", 14);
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
            this.battle.strikeEnemy("electro", 12, foe);
            if (bolt++ % 2 === 0) this.battle.zapShot();
            this.events.push({ kind: "strike", character: caster, x, y: fr.y });
          },
        });
        return this.enemyCenter();
    }
  }

  // Building blocks ---------------------------------------------------------------------------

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
