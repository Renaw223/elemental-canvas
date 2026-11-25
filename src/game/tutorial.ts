import { Element, type ElementId } from "../core/elements";

export type TutorialStep = "move" | "wall" | "shape" | "react" | "skill" | "burst" | "done";

/** What the player should do next, and which control to highlight. */
export interface Hint {
  step: Exclude<TutorialStep, "done">;
  highlight: "geo" | "skill" | "burst" | null;
}

const ORDER: TutorialStep[] = ["move", "wall", "shape", "react", "skill", "burst", "done"];
const WALL_CELLS = 40;

/**
 * A short guided start: build a wall, trigger a reaction, use a skill, spend a burst.
 * It never blocks the game. The hint just moves on when the player does the thing.
 */
export class Tutorial {
  step: TutorialStep;
  private wallCells = 0;

  /** `finished` skips straight to done (the player has seen it before, or skipped it). */
  constructor(finished = false) {
    this.step = finished ? "done" : "move";
  }

  get active(): boolean {
    return this.step !== "done";
  }

  get hint(): Hint | null {
    switch (this.step) {
      case "move":
        return { step: "move", highlight: null };
      case "wall":
        return { step: "wall", highlight: "geo" };
      case "shape":
        return { step: "shape", highlight: null };
      case "react":
        return { step: "react", highlight: null };
      case "skill":
        return { step: "skill", highlight: "skill" };
      case "burst":
        return { step: "burst", highlight: "burst" };
      default:
        return null;
    }
  }

  /** Returns true when this call moved the tutorial to the next step. */
  onMove(): boolean {
    return this.advance("move");
  }

  onPaint(element: ElementId, placed: number): boolean {
    if (this.step !== "wall" || element !== Element.Stone) return false;
    this.wallCells += placed;
    return this.wallCells >= WALL_CELLS ? this.advance("wall") : false;
  }

  /** A drawn shape became a solid. */
  onShape(): boolean {
    return this.advance("shape");
  }

  onReaction(): boolean {
    return this.advance("react");
  }

  onSkill(): boolean {
    return this.advance("skill");
  }

  onBurst(): boolean {
    return this.advance("burst");
  }

  skip(): void {
    this.step = "done";
  }

  private advance(from: TutorialStep): boolean {
    if (this.step !== from) return false;
    this.step = ORDER[ORDER.indexOf(from) + 1]!;
    return true;
  }
}
