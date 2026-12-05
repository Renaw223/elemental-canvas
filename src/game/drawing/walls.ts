import { Element } from "../../core/elements";
import type { Grid } from "../../core/grid";

/**
 * How much painted stone can stand at once. Stone never fades, so without a limit a player could
 * fill the sky with walls. The painted cells are kept in the order they were painted (a queue),
 * and when there are too many the oldest crumble first, so a new wall can always be built.
 */
export class PaintedStone {
  /** Grid indices of painted stone, oldest first (a Set keeps the order things were added). */
  private readonly cells = new Set<number>();

  constructor(readonly limit: number) {}

  get count(): number {
    return this.cells.size;
  }

  /**
   * Adds the cells of a stroke (x, y pairs), then crumbles the oldest until the limit holds.
   * Returns the crumbled cells as x, y pairs.
   */
  add(grid: Grid, painted: readonly number[]): number[] {
    // Stone that was knocked out since it was painted no longer counts.
    for (const i of this.cells) if (grid.cells[i] !== Element.Stone) this.cells.delete(i);
    for (let k = 0; k < painted.length; k += 2) {
      const x = painted[k]!;
      const y = painted[k + 1]!;
      if (!grid.inBounds(x, y) || grid.get(x, y) !== Element.Stone) continue;
      const i = grid.index(x, y);
      this.cells.delete(i);
      this.cells.add(i);
    }
    const crumbled: number[] = [];
    for (const i of this.cells) {
      if (this.cells.size <= this.limit) break;
      this.cells.delete(i);
      const x = i % grid.width;
      const y = Math.floor(i / grid.width);
      grid.set(x, y, Element.Empty);
      crumbled.push(x, y);
    }
    return crumbled;
  }

  clear(): void {
    this.cells.clear();
  }
}
