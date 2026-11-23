import { ELEMENTS, PAINTABLE, type ElementId } from "../core/elements";

export interface HudHandlers {
  onSelect(id: ElementId): void;
  onClear(): void;
}

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** The palette, the ink bar, and the clear button. Plain DOM, so it is easy to restyle in CSS. */
export class Hud {
  private readonly inkFill: HTMLElement;
  private readonly buttons = new Map<ElementId, HTMLButtonElement>();
  private readonly fpsLabel: HTMLElement;

  constructor(root: HTMLElement, handlers: HudHandlers) {
    root.replaceChildren();

    const ink = el("div", "ink");
    this.inkFill = el("div", "ink-fill");
    ink.append(this.inkFill);

    const palette = el("div", "palette");
    PAINTABLE.forEach((id, index) => {
      const def = ELEMENTS[id];
      const button = el("button", "swatch");
      button.type = "button";
      button.title = `${def.name} (${index + 1})`;
      button.style.setProperty("--swatch", hex(def.color));
      button.innerHTML = `<span class="swatch-dot"></span><span class="swatch-name">${def.name}</span>`;
      button.addEventListener("click", () => handlers.onSelect(id));
      this.buttons.set(id, button);
      palette.append(button);
    });

    const clear = el("button", "swatch clear");
    clear.type = "button";
    clear.title = "Clear the field (C)";
    clear.innerHTML = `<span class="swatch-name">Clear</span>`;
    clear.addEventListener("click", () => handlers.onClear());
    palette.append(clear);

    this.fpsLabel = el("div", "fps");
    this.fpsLabel.hidden = true;

    root.append(ink, palette, this.fpsLabel);
  }

  setSelected(id: ElementId): void {
    for (const [buttonId, button] of this.buttons) {
      button.classList.toggle("selected", buttonId === id);
      button.setAttribute("aria-pressed", String(buttonId === id));
    }
  }

  /** fraction is 0..1. */
  setInk(fraction: number): void {
    this.inkFill.style.transform = `scaleX(${Math.max(0, Math.min(1, fraction))})`;
  }

  setFps(fps: number | null): void {
    this.fpsLabel.hidden = fps === null;
    if (fps !== null) this.fpsLabel.textContent = `${Math.round(fps)} fps`;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}
