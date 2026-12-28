import { CONFIG } from "../config";
import { Element, type ElementId } from "./elements";
import { Grid } from "./grid";
import { Rng } from "./rng";

export type ReactionKind =
  "steamBurst" | "chainShock" | "overblast" | "melt" | "freeze" | "shatter";

/** Something that happened in the grid. Effects, sound, and damage listen to these. */
export interface ReactionEvent {
  readonly kind: ReactionKind;
  readonly x: number;
  readonly y: number;
  /**
   * Steam Burst: cells turned to steam. Chain Shock: cells charged. Overblast and Shatter: radius.
   * Melt: cells melted. Freeze: cells frozen.
   */
  readonly size: number;
}

/** The four neighbors of a cell: above, below, left, right. */
const DX = [0, 0, -1, 1] as const;
const DY = [-1, 1, 0, 0] as const;

/** Water falls through air and through steam. */
const sinks = (id: number): boolean => id === Element.Empty || id === Element.Steam;

/**
 * The rules of the battlefield. One call to step() moves every cell at most once.
 * It never draws and never reads the clock, so the same seed and input always give the same result.
 */
export class Simulation {
  private readonly events: ReactionEvent[] = [];
  private readonly rng: Rng;
  /** Last step in which each cell acted or was created, so no cell moves twice in one step. */
  private readonly acted: Uint32Array;
  private readonly visited: Uint32Array;
  private visitMark = 0;
  private tick = 0;
  /** Water cells counted in the last step (for the flood guard). */
  private water = 0;
  private waterNow = 0;
  /** True in the steps in which every cell of water or ice gets older. */
  private waterAges = false;
  private iceAges = false;
  private readonly stack: number[] = [];
  /** Water frozen by ice this step, reported as one Freeze event. */
  private frozeX = -1;
  private frozeY = -1;
  private frozen = 0;
  /**
   * Stone above this row was painted (geo walls and solids), the rows from here down are the floor.
   * Water held by painted stone seeps through it slowly and dries faster, so it never stands in a
   * pool behind a wall. 0 turns seeping off (plain stone everywhere, as in small test grids).
   */
  floorY = 0;

  constructor(
    readonly grid: Grid,
    seed: number = CONFIG.sim.seed,
  ) {
    this.rng = new Rng(seed);
    this.acted = new Uint32Array(grid.width * grid.height);
    this.visited = new Uint32Array(grid.width * grid.height);
  }

  /** Returns the reactions since the last call and clears the list. */
  drainEvents(): ReactionEvent[] {
    return this.events.splice(0);
  }

  step(): void {
    this.tick++;
    this.water = this.waterNow;
    this.waterNow = 0;
    const flooded = this.water > CONFIG.sim.floodCells;
    this.waterAges = flooded || this.tick % CONFIG.sim.waterAgeEvery === 0;
    this.iceAges = this.tick % CONFIG.sim.iceAgeEvery === 0;
    const { width, height, cells, held } = this.grid;
    const { acted, tick } = this;
    // Bottom to top so falling cells do not fall twice. Direction alternates to avoid drift.
    // Most of the field is air or stone, so the loop itself passes over all that keeps still.
    this.frozen = 0;
    for (let y = height - 1; y >= 0; y--) {
      const row = y * width;
      const way = ((tick + y) & 1) === 0 ? 1 : -1;
      const end = way > 0 ? width : -1;
      for (let x = way > 0 ? 0 : width - 1; x !== end; x += way) {
        const i = row + x;
        const id = cells[i]!;
        // Held cells are part of the stroke being drawn: they wait for the finger.
        if (id <= Element.Stone || held[i] !== 0 || acted[i] === tick) continue;
        acted[i] = tick;
        this.updateCell(x, y, i, id as ElementId);
      }
    }
    if (this.frozen > 0) {
      this.events.push({ kind: "freeze", x: this.frozeX, y: this.frozeY, size: this.frozen });
    }
  }

  private updateCell(x: number, y: number, i: number, id: ElementId): void {
    switch (id) {
      case Element.Water:
      case Element.Charged:
        if (id === Element.Charged && this.age(i, id)) return;
        // Water dries up slowly: it ages once every few steps (see CONFIG.sim.waterAgeEvery),
        // and every step while the field is flooded.
        if (id === Element.Water) {
          this.waterNow++;
          if (this.waterAges && this.age(i, id)) return;
        }
        if (this.flow(x, y, i)) break;
        // Stuck against a painted wall: it trickles through the stone, or else dries off it.
        if (id === Element.Water && this.besidePaintedStone(x, y) && !this.seep(x, y)) {
          this.age(i, id);
        }
        break;
      case Element.Fire:
        if (this.reactFire(x, y)) return;
        if (this.age(i, id)) return;
        this.drift(x, y, 0.55);
        break;
      case Element.Electro:
        if (this.reactElectro(x, y)) return;
        if (this.age(i, id)) return;
        this.wander(x, y);
        break;
      case Element.Steam:
        if (this.age(i, id)) return;
        this.drift(x, y, 0.7);
        break;
      case Element.Ice:
        // Ice stands still like stone. It freezes water beside it, and ages every few steps.
        if (this.reactIce(x, y)) return;
        if (this.iceAges) this.age(i, id);
        break;
    }
  }

  /** Counts the cell down. Returns true when it expired and is no longer the same element. */
  private age(i: number, id: ElementId): boolean {
    const life = this.grid.life;
    if (life[i]! > 1) {
      life[i] = life[i]! - 1;
      return false;
    }
    const x = i % this.grid.width;
    const y = (i / this.grid.width) | 0;
    if (id === Element.Charged || id === Element.Ice) this.put(x, y, Element.Water);
    // Drying water leaves a wisp of steam now and then.
    else if (id === Element.Water && this.rng.chance(0.3)) this.put(x, y, Element.Steam);
    else this.put(x, y, Element.Empty);
    return true;
  }

  // Movement -----------------------------------------------------------------------------------

  /** Water: down, then diagonally down, then sideways. Sinks through steam. True when it moved. */
  private flow(x: number, y: number, i: number): boolean {
    const dir = this.rng.chance(0.5) ? 1 : -1;
    const { width, height, cells } = this.grid;
    const near = x + dir >= 0 && x + dir < width;
    const far = x - dir >= 0 && x - dir < width;
    if (y + 1 < height) {
      const below = i + width;
      if (sinks(cells[below]!)) return this.swap(i, below);
      if (near && sinks(cells[below + dir]!)) return this.swap(i, below + dir);
      if (far && sinks(cells[below - dir]!)) return this.swap(i, below - dir);
    }
    if (near && cells[i + dir] === Element.Empty) return this.swap(i, i + dir);
    if (far && cells[i - dir] === Element.Empty) return this.swap(i, i - dir);
    return false;
  }

  /** True when a cell beside (x, y) is stone the player painted, not the floor or the edge. */
  private besidePaintedStone(x: number, y: number): boolean {
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k]!;
      const ny = y + DY[k]!;
      if (
        ny < this.floorY &&
        this.grid.inBounds(nx, ny) &&
        this.grid.get(nx, ny) === Element.Stone
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Water resting on or against painted stone passes through a thin wall now and then: it reappears
   * in the first free cell on the far side (down first, then sideways). True when it moved.
   */
  private seep(x: number, y: number): boolean {
    const c = CONFIG.sim.seep;
    if (this.rng.chance(c.downChance) && this.seepTo(x, y, 0, 1)) return true;
    if (!this.rng.chance(c.sideChance)) return false;
    const dir = this.rng.chance(0.5) ? 1 : -1;
    return this.seepTo(x, y, dir, 0) || this.seepTo(x, y, -dir, 0);
  }

  private seepTo(x: number, y: number, dx: number, dy: number): boolean {
    const { grid } = this;
    for (let k = 1; k <= CONFIG.sim.seep.maxThickness + 1; k++) {
      const nx = x + dx * k;
      const ny = y + dy * k;
      if (ny >= this.floorY || !grid.inBounds(nx, ny)) return false;
      const target = grid.get(nx, ny);
      if (target === Element.Stone) continue;
      if (k === 1 || (target !== Element.Empty && target !== Element.Steam)) return false;
      this.swap(grid.index(x, y), grid.index(nx, ny));
      return true;
    }
    return false;
  }

  /** Fire and steam: mostly up, otherwise sideways or diagonally up. */
  private drift(x: number, y: number, upChance: number): void {
    if (this.rng.chance(upChance) && this.tryMove(x, y, 0, -1)) return;
    const dir = this.rng.chance(0.5) ? 1 : -1;
    if (this.tryMove(x, y, dir, -1)) return;
    if (this.tryMove(x, y, dir, 0)) return;
    this.tryMove(x, y, -dir, 0);
  }

  /** Electro: random walk in any direction. */
  private wander(x: number, y: number): void {
    const dx = this.rng.int(3) - 1;
    const dy = this.rng.int(3) - 1;
    this.tryMove(x, y, dx, dy);
  }

  /** Moves the cell one place over if nothing is there. */
  private tryMove(x: number, y: number, dx: number, dy: number): boolean {
    const nx = x + dx;
    const ny = y + dy;
    if (!this.grid.inBounds(nx, ny) || (dx === 0 && dy === 0)) return false;
    const to = this.grid.index(nx, ny);
    if (this.grid.cells[to] !== Element.Empty) return false;
    return this.swap(this.grid.index(x, y), to);
  }

  /** Always true, so a move can return it. */
  private swap(a: number, b: number): true {
    const { cells, life, held } = this.grid;
    const h = held[a]!;
    held[a] = held[b]!;
    held[b] = h;
    const c = cells[a]!;
    const l = life[a]!;
    cells[a] = cells[b]!;
    life[a] = life[b]!;
    cells[b] = c;
    life[b] = l;
    this.acted[a] = this.tick;
    this.acted[b] = this.tick;
    return true;
  }

  /** Places an element and marks the cell as already handled this step. */
  private put(x: number, y: number, id: ElementId): void {
    this.grid.set(x, y, id);
    this.acted[this.grid.index(x, y)] = this.tick;
  }

  // Reactions ----------------------------------------------------------------------------------

  /** Fire meets water (Steam Burst), electro (Overblast), or ice (Melt). True when it reacted. */
  private reactFire(x: number, y: number): boolean {
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k]!;
      const ny = y + DY[k]!;
      const other = this.grid.get(nx, ny);
      if (other === Element.Ice) {
        this.melt(x, y, nx, ny);
        return true;
      }
      if (other === Element.Water || other === Element.Charged) {
        this.steamBurst(x, y, nx, ny);
        return true;
      }
      if (other === Element.Electro) {
        this.overblast(x, y);
        return true;
      }
    }
    return false;
  }

  /** Electro meets water (Chain Shock), fire (Overblast), or ice (Shatter). True when it reacted. */
  private reactElectro(x: number, y: number): boolean {
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k]!;
      const ny = y + DY[k]!;
      const other = this.grid.get(nx, ny);
      if (other === Element.Ice) {
        this.shatter(x, y);
        return true;
      }
      if (other === Element.Water) {
        this.chainShock(x, y, nx, ny);
        return true;
      }
      if (other === Element.Fire) {
        this.overblast(x, y);
        return true;
      }
    }
    return false;
  }

  /**
   * Ice beside water freezes it now and then (Freeze), so a pool next to an ice wall slowly turns
   * into more wall. Fire and Electro react with ice from their own side. Never true: the ice stays.
   */
  private reactIce(x: number, y: number): boolean {
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k]!;
      const ny = y + DY[k]!;
      const other = this.grid.get(nx, ny);
      if (other !== Element.Water && other !== Element.Charged) continue;
      if (!this.rng.chance(CONFIG.sim.freezeChance)) continue;
      this.put(nx, ny, Element.Ice);
      this.frozen++;
      this.frozeX = nx;
      this.frozeY = ny;
    }
    return false;
  }

  /**
   * Fire melts the ice around the place it touches: a bite out of the wall that goes up as steam,
   * and the flame with it. No water is left, for it would freeze to the wall again or boil on the
   * next flame, and one melting wall would be three reactions at once.
   */
  private melt(fx: number, fy: number, ix: number, iy: number): void {
    const r = CONFIG.sim.meltRadius;
    let n = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = ix + dx;
        const y = iy + dy;
        if (dx * dx + dy * dy > r * r || this.grid.get(x, y) !== Element.Ice) continue;
        this.put(x, y, Element.Steam);
        n++;
      }
    }
    this.put(fx, fy, Element.Steam);
    this.events.push({ kind: "melt", x: ix, y: iy, size: n });
  }

  /** Electro shatters the ice: a disc of ice around the spark breaks apart. */
  private shatter(x: number, y: number): void {
    const r = CONFIG.sim.shatterRadius;
    this.put(x, y, Element.Empty);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        if (this.grid.get(x + dx, y + dy) === Element.Ice) this.put(x + dx, y + dy, Element.Empty);
      }
    }
    this.events.push({ kind: "shatter", x, y, size: r });
  }

  private steamBurst(fx: number, fy: number, wx: number, wy: number): void {
    this.put(fx, fy, Element.Steam);
    this.put(wx, wy, Element.Steam);
    if (this.grid.get(fx, fy - 1) === Element.Empty) this.put(fx, fy - 1, Element.Steam);
    this.events.push({ kind: "steamBurst", x: fx, y: fy, size: 2 });
  }

  /** The spark is used up and every water cell connected to the hit cell is charged. */
  private chainShock(ex: number, ey: number, wx: number, wy: number): void {
    this.put(ex, ey, Element.Empty);
    this.visitMark++;
    this.stack.length = 0;
    this.stack.push(this.grid.index(wx, wy));
    this.visited[this.grid.index(wx, wy)] = this.visitMark;
    let charged = 0;

    while (this.stack.length > 0 && charged < CONFIG.sim.chainShockLimit) {
      const i = this.stack.pop()!;
      const x = i % this.grid.width;
      const y = (i / this.grid.width) | 0;
      this.put(x, y, Element.Charged);
      charged++;
      for (let k = 0; k < 4; k++) {
        const nx = x + DX[k]!;
        const ny = y + DY[k]!;
        if (!this.grid.inBounds(nx, ny)) continue;
        const ni = this.grid.index(nx, ny);
        const type = this.grid.cells[ni];
        if (this.visited[ni] === this.visitMark) continue;
        if (type !== Element.Water && type !== Element.Charged) continue;
        this.visited[ni] = this.visitMark;
        this.stack.push(ni);
      }
    }
    this.events.push({ kind: "chainShock", x: ex, y: ey, size: charged });
  }

  /** Clears a disc of everything except stone. */
  private overblast(x: number, y: number): void {
    const r = CONFIG.sim.overblastRadius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.grid.inBounds(nx, ny) || this.grid.get(nx, ny) === Element.Stone) continue;
        this.put(nx, ny, Element.Empty);
      }
    }
    this.events.push({ kind: "overblast", x, y, size: r });
  }
}
