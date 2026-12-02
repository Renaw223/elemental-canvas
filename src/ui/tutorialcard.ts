import { T } from "./strings";

export interface TutorialCardView {
  tag: string;
  title: string;
  lines: readonly string[];
  art: HTMLElement | null;
}

/** A tap this soon after the card opens is ignored, so a finger still drawing cannot close it. */
const ARM_MS = 450;

/**
 * A tutorial card over a dimmed field. The game holds still while it is open. Tapping anywhere
 * (the dim field or the card) or the button closes it; "Skip tutorial" ends the whole tutorial.
 */
export class TutorialCard {
  readonly element: HTMLElement;
  private readonly box: HTMLElement;
  private onNext: () => void = () => {};
  private onSkip: () => void = () => {};
  private openedAt = 0;

  constructor() {
    this.element = document.createElement("div");
    this.element.className = "lesson-veil";
    this.element.hidden = true;
    this.box = document.createElement("div");
    this.box.className = "lesson-card";
    this.element.append(this.box);
    this.element.addEventListener("click", () => this.next());
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  show(view: TutorialCardView, onNext: () => void, onSkip: () => void): void {
    this.onNext = onNext;
    this.onSkip = onSkip;
    this.openedAt = performance.now();
    const add = <K extends keyof HTMLElementTagNameMap>(
      tag: K,
      className: string,
      text?: string,
    ): HTMLElementTagNameMap[K] => {
      const node = document.createElement(tag);
      node.className = className;
      if (text !== undefined) node.textContent = text;
      this.box.append(node);
      return node;
    };
    this.box.replaceChildren();
    add("div", "lesson-tag", view.tag);
    add("h2", "lesson-title", view.title);
    if (view.art) this.box.append(view.art);
    for (const line of view.lines) add("p", "lesson-line", line);
    const ok = add("button", "panel-button", T.tutorialNext);
    ok.type = "button";
    add("div", "lesson-tap", T.tutorialTap);
    const skip = add("button", "hint-skip", T.tutorialSkipAll);
    skip.type = "button";
    skip.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this.armed) this.onSkip();
    });
    this.element.hidden = false;
  }

  /** Closes the card, once it has been up long enough to be seen. */
  next(): void {
    if (this.open && this.armed) this.onNext();
  }

  hide(): void {
    this.element.hidden = true;
  }

  private get armed(): boolean {
    return performance.now() - this.openedAt >= ARM_MS;
  }
}
