import type { CharacterId } from "../game/party/characters";
import { TitleArt, VIEW_H, VIEW_W, brushUrl, type TitleState } from "../gfx/titleart";
import { T } from "./strings";

/**
 * The title screen: the gray valley (gfx/titleart.ts), the name of the game, and the main menu as
 * plain words on the picture. The chosen line is marked by a stroke of paint in an element's color.
 *
 * It opens on the picture and the name alone; the first key or touch sends a wave of color over the
 * valley and brings the menu in. From then on the arrow keys (or W and S) walk through the menu and
 * around its ends, Enter or Space chooses, and a mouse or a finger works as well.
 */

export interface TitleItem {
  label: string;
  /** One quiet line about the choice, shown while it is selected. */
  note: string;
  /** The color of its brush stroke. */
  color: CharacterId;
  onClick: () => void;
}

export interface TitleView extends TitleState {
  items: TitleItem[];
}

/** The next line of a menu with `count` lines, walking past either end to the other. */
export function stepMenu(index: number, by: number, count: number): number {
  return (((index + by) % count) + count) % count;
}

/**
 * Where the picture lies in a window, like `object-fit: cover`: it fills the window, and when the
 * window is narrower than the picture, the view stays on the right side, where the shrine is.
 */
export function coverView(w: number, h: number): { x: number; y: number; scale: number } {
  const scale = Math.max(w / VIEW_W, h / VIEW_H);
  return { x: (w - VIEW_W * scale) * 0.86, y: (h - VIEW_H * scale) * 0.6, scale };
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Draw at most this often: the scene drifts slowly, and a phone stays cool. */
const FRAME_MS = 1000 / 30 - 3;

export class TitleScreen {
  readonly root = el("div", "title-scene");
  private readonly canvas = el("canvas", "title-canvas");
  private readonly menu = el("div", "title-menu");
  private readonly list = el("nav", "title-list");
  private readonly note = el("p", "title-note");
  private readonly art: TitleArt;
  private items: TitleItem[] = [];
  private buttons: HTMLButtonElement[] = [];
  private index = 0;
  private started = false;
  private drawnAt = 0;

  constructor(private readonly onMove: () => void) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.canvas.setAttribute("aria-hidden", "true");
    this.root.style.setProperty("--brush", `url(${brushUrl()})`);
    const name = el("h1", "title-name");
    name.setAttribute("aria-label", T.title);
    const [first = "", second = ""] = T.title.split(" ");
    name.append(
      el("span", "title-first", first),
      el("span", "title-second", second),
      el("span", "title-stroke"),
    );
    this.list.setAttribute("aria-label", T.mainMenu);
    const foot = el("div", "title-foot");
    foot.append(el("span", "title-keys", T.titleKeys), el("span", "title-credit", T.credit));
    this.menu.append(name, el("p", "title-press", T.titlePress), this.list, this.note);
    this.root.append(this.canvas, el("div", "title-shade"), this.menu, foot);
    this.art = new TitleArt(this.canvas, reduced);

    this.root.addEventListener("pointermove", (e) => this.paint(e));
    this.root.addEventListener("pointerleave", () => this.art.lift());
    this.root.addEventListener("pointerdown", (e) => {
      this.art.lift();
      this.paint(e);
      this.start();
    });
  }

  /** True while the menu itself is up, and not one of the screens it opens. */
  get menuOpen(): boolean {
    return !this.root.classList.contains("quiet") && this.visible;
  }

  /** True while the title covers the field, so the field need not be drawn. */
  get visible(): boolean {
    return this.canvas.clientWidth > 0;
  }

  show(view: TitleView): void {
    this.root.classList.remove("quiet");
    this.art.setState(view);
    this.items = view.items;
    this.buttons = view.items.map((item, i) => {
      const b = el("button", "title-item");
      b.type = "button";
      b.dataset.element = item.color;
      b.style.setProperty("--i", String(i));
      b.append(el("span", "title-label", item.label));
      b.addEventListener("pointerenter", () => this.select(i));
      b.addEventListener("focus", () => this.select(i));
      b.addEventListener("click", () => this.started && item.onClick());
      return b;
    });
    this.list.replaceChildren(...this.buttons);
    this.index = -1;
    this.select(0, true);
  }

  /** Another screen opens over the picture: the menu steps back. */
  hide(): void {
    this.root.classList.add("quiet");
  }

  private start(): void {
    if (this.started) return;
    this.started = true;
    this.art.wave();
    // The tap that opens the menu must not also press the line that appears under it.
    window.setTimeout(() => this.root.classList.add("started"), 30);
  }

  private select(i: number, silent = false): void {
    if (i === this.index) return;
    this.index = i;
    this.buttons.forEach((b, k) => b.classList.toggle("on", k === i));
    this.note.textContent = this.items[i]?.note ?? "";
    if (!silent && this.started) this.onMove();
  }

  /** A key while the menu is up. Returns true when the menu used it. */
  key(key: string, repeat: boolean): boolean {
    if (!this.started) {
      if (!repeat && !["shift", "control", "alt", "meta", "tab"].includes(key)) this.start();
      return key !== "f" && key !== "tab";
    }
    const step = key === "arrowup" || key === "w" ? -1 : key === "arrowdown" || key === "s" ? 1 : 0;
    if (step) {
      const next = stepMenu(this.index, step, this.items.length);
      this.select(next);
      this.buttons[next]?.focus({ preventScroll: true });
      return true;
    }
    if (key === "enter" || key === " ") {
      if (!repeat) this.items[this.index]?.onClick();
      return true;
    }
    return false;
  }

  private paint(e: PointerEvent): void {
    const box = this.root.getBoundingClientRect();
    const view = coverView(box.width, box.height);
    this.art.paint(
      (e.clientX - box.left - view.x) / view.scale,
      (e.clientY - box.top - view.y) / view.scale,
    );
  }

  /** Called once per frame by the game loop. */
  tick(now: number): void {
    if (now - this.drawnAt < FRAME_MS || !this.visible) return;
    this.drawnAt = now;
    const view = coverView(this.root.clientWidth, this.root.clientHeight);
    this.canvas.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    this.art.draw(now);
  }
}
