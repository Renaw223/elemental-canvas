import { ELEMENTS, Element, type ElementId } from "./elements";

/** The battlefield: one element id and one life counter per cell, stored in flat typed arrays. */
export class Grid {
  readonly cells: Uint8Array;
  readonly life: Uint8Array;
  /**
   * 1 for a cell of the stroke the player is drawing right now. Held cells keep still (no
   * falling, flowing, fading, or reacting) so the drawing keeps its shape until the finger lifts.
   */
  readonly held: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.cells = new Uint8Array(width * height);
    this.life = new Uint8Array(width * height);
    this.held = new Uint8Array(width * height);
  }

  index(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Element at (x, y). Outside the grid counts as stone so nothing leaves the field. */
  get(x: number, y: number): ElementId {
    return this.inBounds(x, y) ? (this.cells[this.index(x, y)] as ElementId) : Element.Stone;
  }

  /** Places an element. Returns false when (x, y) is outside the grid. */
  set(x: number, y: number, id: ElementId, life: number = ELEMENTS[id].lifetime): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.index(x, y);
    this.cells[i] = id;
    this.life[i] = life;
    this.held[i] = 0;
    return true;
  }

  clear(): void {
    this.cells.fill(0);
    this.life.fill(0);
    this.held.fill(0);
  }

  /** Number of cells holding the given element. */
  count(id: ElementId): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === id) n++;
    return n;
  }
}
