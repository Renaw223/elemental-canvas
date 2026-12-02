import { CONFIG } from "../config";
import { Element, type ElementId } from "../core/elements";
import type { Grid } from "../core/grid";
import { Rng } from "../core/rng";
import type { ReactionEvent } from "../core/simulation";
import type { Battle, BattleEvent } from "./battle";
import { PARTY, type Character } from "./characters";

/** Life of a rain drop from Marin's burst (water ages every few steps): about 4 seconds. */
const RAIN_LIFE = 60;

/** Something the effects and sound should react to. */
export interface AbilityEvent {
  /** "strike" is one bolt of a burst that hits several times. */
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

/**
 * The party: who is active, skill cooldowns, burst energy, and what each skill and burst does.
 * Skills change the grid directly and strike the enemy through Battle.strikeEnemy, so they
 * trigger the same aura reactions as painted cells. Call update() once per simulation step.
 */
export class Abilities {
  activeIndex = 0;
  energy = 0;
  private cooldown: number[] = PARTY.map(() => 0);
  private burstLock = 0;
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
    this.energy = 0;
    this.cooldown = PARTY.map(() => 0);
    this.burstLock = 0;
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
    const r = this.battle.enemy.rect;
    this.events.push({ kind: "switch", character: this.active, x: r.x, y: r.y });
  }

  // Cooldowns and energy ----------------------------------------------------------------------

  private cooldownSteps(character: Character): number {
    return Math.round(CONFIG.party.skillCooldownSec[character.id] * STEPS);
  }

  /** 0 when ready, up to 1 right after use. */
  get skillCooldownFraction(): number {
    return this.cooldown[this.activeIndex]! / this.cooldownSteps(this.active);
  }

  get skillSecondsLeft(): number {
    return this.cooldown[this.activeIndex]! / STEPS;
  }

  get skillReady(): boolean {
    return this.battle.phase === "fighting" && this.cooldown[this.activeIndex] === 0;
  }

  get burstReady(): boolean {
    return (
      this.battle.phase === "fighting" &&
      this.energy >= CONFIG.party.burstCost &&
      this.burstLock === 0
    );
  }

  get energyFraction(): number {
    return this.energy / CONFIG.party.energyMax;
  }

  addEnergy(amount: number): void {
    this.energy = Math.min(CONFIG.party.energyMax, this.energy + amount);
  }

  /** Reactions and damage charge the burst. */
  observe(reactions: readonly ReactionEvent[], battleEvents: readonly BattleEvent[]): void {
    this.addEnergy(CONFIG.party.energyPerReaction * reactions.length);
    for (const e of battleEvents) {
      if (e.kind === "damage") this.addEnergy(e.amount * CONFIG.party.energyPerDamage);
    }
  }

  update(): void {
    for (let i = 0; i < this.cooldown.length; i++) {
      if (this.cooldown[i]! > 0) this.cooldown[i] = this.cooldown[i]! - 1;
    }
    if (this.burstLock > 0) this.burstLock--;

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
    this.cooldown[this.activeIndex] = this.cooldownSteps(c);
    this.addEnergy(CONFIG.party.energyPerSkill);
    const at = this.runSkill(c.id);
    this.events.push({ kind: "skill", character: c, ...at });
    return true;
  }

  useBurst(): boolean {
    if (!this.burstReady) return false;
    const c = this.active;
    this.energy -= CONFIG.party.burstCost;
    this.burstLock = Math.round(CONFIG.party.burstLockoutSec * STEPS);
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

  private runSkill(id: Character["id"]): { x: number; y: number } {
    const r = this.enemy;
    const { shrine, groundY } = this.battle;
    switch (id) {
      case "pyro":
        this.scatter(r.x - 2, r.y + 6, r.x + r.w + 2, r.y + 10, Element.Fire, 0.9);
        this.battle.strikeEnemy("fire", 24);
        return this.enemyCenter();
      case "hydro":
        this.scatter(r.x - 6, 0, r.x + r.w + 6, 3, Element.Water, 0.8);
        this.battle.strikeEnemy("water", 6);
        return this.enemyCenter();
      case "geo": {
        // Four stone spikes burst from the ground between the shrine and the enemy. They are
        // sharp triangles (wide at the base, a point at the top) and they also block shots.
        const from = shrine.x + shrine.w + 12;
        const to = r.x - 8;
        for (let k = 0; k < 4; k++) {
          this.spike(Math.round(from + ((to - from) * k) / 3), groundY - 1, 13, 4);
        }
        this.battle.strikeEnemy("geo", 26);
        return this.enemyCenter();
      }
      case "electro":
        this.lightning(Math.round(r.x + r.w / 2), r.y + 4);
        this.battle.strikeEnemy("electro", 20);
        return this.enemyCenter();
    }
  }

  private runBurst(id: Character["id"]): { x: number; y: number } {
    const caster = this.active;
    const r = this.enemy;
    const { shrine, groundY } = this.battle;
    switch (id) {
      case "pyro":
        this.scatter(r.x - 6, Math.max(0, r.y - 24), r.x + r.w + 6, r.y - 3, Element.Fire, 0.5);
        // The firestorm falls on every enemy on the field.
        this.battle.strikeAll("fire", 60);
        return this.enemyCenter();
      case "hydro":
        this.timed.push({
          stepsLeft: 150,
          every: 3,
          act: () => {
            // Rain: fewer drops than a flood, and they dry up quickly once they land.
            for (let i = 0; i < 5; i++) {
              this.putIfEmpty(
                this.rng.int(this.grid.width),
                this.rng.int(2),
                Element.Water,
                RAIN_LIFE,
              );
            }
          },
        });
        this.timed.push({
          stepsLeft: 150,
          every: 30,
          act: () => this.battle.strikeAll("water", 6),
        });
        return { x: this.grid.width / 2, y: 4 };
      case "geo": {
        const cx = shrine.x + shrine.w / 2;
        const cy = groundY - 1;
        // A dome that fits over the tower: a thin ring on the ellipse (x/a)^2 + (y/b)^2 = 1.
        const a = shrine.w / 2 + 11;
        const b = shrine.h + 9;
        for (let dy = -b; dy <= 0; dy++) {
          for (let dx = -a; dx <= a; dx++) {
            const d = Math.hypot(dx / a, dy / b);
            if (d >= 0.91 && d <= 1.02) {
              this.putIfEmpty(Math.round(cx + dx), cy + dy, Element.Stone);
            }
          }
        }
        this.battle.healShrine(40);
        // Then crystals fall on the enemy one after another.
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
        this.timed.push({
          stepsLeft: 120,
          every: 20,
          act: () => {
            const x = Math.round(r.x + r.w / 2 + this.rng.int(13) - 6);
            this.lightning(x, r.y + 4);
            this.battle.strikeEnemy("electro", 14);
            this.events.push({ kind: "strike", character: caster, x, y: r.y });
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

  /** Fills a box with the element. Only empty cells, each with the given chance. */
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

  /** A triangle of stone standing on `baseY`: `height` rows, `halfWidth` cells wide at the base. */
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
