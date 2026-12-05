import { Element, type ElementId } from "../../core/elements";

export type TutorialStep =
  "goal" | "move" | "wall" | "shape" | "react" | "skill" | "burst" | "done";

export type Lesson = Exclude<TutorialStep, "done">;

/** What the player should do next, and which control to highlight. */
export interface Hint {
  step: Lesson;
  highlight: "geo" | "skill" | "burst" | null;
}

export const LESSONS: readonly Lesson[] = [
  "goal",
  "move",
  "wall",
  "shape",
  "react",
  "skill",
  "burst",
];
const WALL_CELLS = 40;

const HIGHLIGHT: Partial<Record<Lesson, Hint["highlight"]>> = {
  wall: "geo",
  skill: "skill",
  burst: "burst",
};

/**
 * A short guided start: build a wall, draw a shape, trigger a reaction, use a skill, spend a
 * burst. Each lesson opens with a card, and the game holds still until the player closes it.
 * After that a small hint stays on screen while the player tries it, and the next card comes once
 * they have done it. The first lesson (the goal) is only a card.
 */
export class Tutorial {
  step: TutorialStep;
  /** The card of the current lesson was closed, so the player is trying it now. */
  private read = false;
  private wallCells = 0;

  /** `finished` skips straight to done (the player has seen it before, or skipped it). */
  constructor(finished = false) {
    this.step = finished ? "done" : "goal";
  }

  get active(): boolean {
    return this.step !== "done";
  }

  /** The lesson whose card still has to be shown, or null. */
  get card(): Lesson | null {
    return this.step !== "done" && !this.read ? this.step : null;
  }

  /** The reminder for the lesson being tried: only after its card was read. */
  get hint(): Hint | null {
    if (this.step === "done" || !this.read) return null;
    return { step: this.step, highlight: Tutorial.highlightOf(this.step) };
  }

  static highlightOf(lesson: Lesson): Hint["highlight"] {
    return HIGHLIGHT[lesson] ?? null;
  }

  /** The player closed the card. */
  readCard(): void {
    if (this.step === "done") return;
    this.read = true;
    if (this.step === "goal") this.advance("goal");
  }

  /** Returns true when this call moved the tutorial to the next step. */
  onMove(): boolean {
    return this.advance("move");
  }

  onPaint(element: ElementId, placed: number): boolean {
    if (this.step !== "wall" || !this.read || element !== Element.Stone) return false;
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

  /** Starts over from the first card. */
  restart(): void {
    this.step = "goal";
    this.read = false;
    this.wallCells = 0;
  }

  /** A lesson only counts after its card was read, so no card is ever skipped by accident. */
  private advance(from: Lesson): boolean {
    if (this.step !== from || !this.read) return false;
    this.step = LESSONS[LESSONS.indexOf(from) + 1] ?? "done";
    this.read = false;
    return true;
  }
}
