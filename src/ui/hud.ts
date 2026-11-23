import { ELEMENTS, Element, PAINTABLE, type ElementId } from "../core/elements";
import type { Aura } from "../game/battle";
import { THEME, cssColor } from "../gfx/palette";
import { T } from "./strings";

export interface HudHandlers {
  onSelect(id: ElementId): void;
  onClear(): void;
  onToggleSound(): void;
}

export interface BattleView {
  waveText: string;
  /** 0..1 */
  enemy: number;
  /** 0..1 */
  shrine: number;
  aura: Aura | null;
}

/** Simple emblem for each element, drawn in the element's color. */
const ICONS: Partial<Record<ElementId, string>> = {
  [Element.Fire]:
    '<path d="M12 2c.8 3.6 5 5.6 5 10.4a5 5 0 0 1-10 0c0-2 .9-3.3 2.2-4.4.1 1.9 1 2.9 2 3C10.4 7.6 10.6 4.6 12 2z"/>',
  [Element.Water]: '<path d="M12 2.5C9.2 6.8 6 10.4 6 14.4a6 6 0 0 0 12 0c0-4-3.2-7.6-6-11.9z"/>',
  [Element.Electro]: '<path d="M13.5 2 5.5 13.5H11L9.5 22l9-12H13z"/>',
  [Element.Stone]:
    '<path d="M12 2.2 19.6 7v10L12 21.8 4.4 17V7z"/><path d="M12 2.2v19.6M4.4 7l15.2 10M19.6 7 4.4 17" class="facet"/>',
};

const AURA_VAR: Record<Aura, string> = {
  fire: "var(--pyro)",
  water: "var(--hydro)",
  electro: "var(--electro)",
};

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

function icon(inner: string): HTMLElement {
  const wrap = el("span", "icon");
  // Static markup from this file only, never player input.
  wrap.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  return wrap;
}

function bar(className: string): { root: HTMLElement; fill: HTMLElement } {
  const root = el("div", `bar ${className}`);
  const fill = el("div", "bar-fill");
  root.append(fill);
  return { root, fill };
}

function setBar(fill: HTMLElement, fraction: number): void {
  fill.style.transform = `scaleX(${Math.max(0, Math.min(1, fraction))})`;
}

/** Defines the CSS color variables from the shared palette, so colors live in one place. */
function applyTheme(): void {
  const style = document.documentElement.style;
  style.setProperty("--pyro", cssColor(THEME.pyro.main));
  style.setProperty("--hydro", cssColor(THEME.hydro.main));
  style.setProperty("--electro", cssColor(THEME.electro.main));
  style.setProperty("--geo", cssColor(THEME.geo.main));
  style.setProperty("--gold", cssColor(THEME.ui.gold));
  style.setProperty("--cream", cssColor(THEME.ui.cream));
  style.setProperty("--navy", cssColor(THEME.ui.navy));
  style.setProperty("--rose", cssColor(THEME.rose));
}

/** The palette, the bars, and the start/end panel. Plain DOM, so it is easy to restyle in CSS. */
export class Hud {
  private readonly inkFill: HTMLElement;
  private readonly shrineFill: HTMLElement;
  private readonly enemyFill: HTMLElement;
  private readonly auraDot: HTMLElement;
  private readonly waveLabel: HTMLElement;
  private readonly buttons = new Map<ElementId, HTMLButtonElement>();
  private readonly fpsLabel: HTMLElement;
  private readonly soundButton: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly panelTitle: HTMLElement;
  private readonly panelBody: HTMLElement;
  private readonly panelButton: HTMLButtonElement;
  private onPanelClick: () => void = () => {};

  constructor(root: HTMLElement, handlers: HudHandlers) {
    applyTheme();
    root.replaceChildren();

    const ink = bar("ink");
    this.inkFill = ink.fill;

    const shrine = bar("shrine");
    this.shrineFill = shrine.fill;
    shrine.root.append(el("span", "bar-label", T.shrine));

    const palette = el("div", "palette");
    PAINTABLE.forEach((id, index) => {
      const def = ELEMENTS[id];
      const button = el("button", "swatch");
      button.type = "button";
      button.title = `${def.name} (${index + 1})`;
      button.setAttribute("aria-label", def.name);
      button.dataset.element = def.name.toLowerCase();
      button.append(
        icon(ICONS[id] ?? ""),
        el("span", "swatch-key", String(index + 1)),
        el("span", "swatch-name", def.name),
      );
      button.addEventListener("click", () => handlers.onSelect(id));
      this.buttons.set(id, button);
      palette.append(button);
    });
    const clear = el("button", "swatch clear");
    clear.type = "button";
    clear.title = "Clear the field (C)";
    clear.setAttribute("aria-label", T.clear);
    clear.append(
      icon('<path d="M6 6l12 12M18 6 6 18" class="stroke"/>'),
      el("span", "swatch-name", T.clear),
    );
    clear.addEventListener("click", () => handlers.onClear());
    palette.append(clear);

    const top = el("div", "top");
    this.waveLabel = el("div", "wave");
    const enemy = bar("enemy");
    this.enemyFill = enemy.fill;
    this.auraDot = el("span", "aura-dot");
    this.auraDot.hidden = true;
    top.append(this.waveLabel, enemy.root, this.auraDot);

    this.panel = el("div", "panel");
    this.panelTitle = el("h1", "panel-title");
    this.panelBody = el("p", "panel-body");
    this.panelButton = el("button", "panel-button");
    this.panelButton.type = "button";
    this.panelButton.addEventListener("click", () => this.onPanelClick());
    this.panel.append(this.panelTitle, el("div", "ornament"), this.panelBody, this.panelButton);
    this.panel.hidden = true;

    this.fpsLabel = el("div", "fps");
    this.fpsLabel.hidden = true;

    this.soundButton = el("button", "sound-btn");
    this.soundButton.type = "button";
    this.soundButton.title = "Sound (M)";
    this.soundButton.addEventListener("click", () => handlers.onToggleSound());

    root.append(ink.root, shrine.root, palette, top, this.panel, this.fpsLabel, this.soundButton);
  }

  setSound(on: boolean): void {
    this.soundButton.textContent = on ? T.soundOn : T.soundOff;
    this.soundButton.setAttribute("aria-pressed", String(on));
  }

  setSelected(id: ElementId): void {
    for (const [buttonId, button] of this.buttons) {
      button.classList.toggle("selected", buttonId === id);
      button.setAttribute("aria-pressed", String(buttonId === id));
    }
  }

  /** fraction is 0..1. */
  setInk(fraction: number): void {
    setBar(this.inkFill, fraction);
  }

  setBattle(view: BattleView): void {
    setBar(this.enemyFill, view.enemy);
    setBar(this.shrineFill, view.shrine);
    if (this.waveLabel.textContent !== view.waveText) this.waveLabel.textContent = view.waveText;
    this.auraDot.hidden = view.aura === null;
    if (view.aura) this.auraDot.style.background = AURA_VAR[view.aura];
  }

  showPanel(title: string, body: string, button: string, onClick: () => void): void {
    this.panelTitle.textContent = title;
    this.panelBody.textContent = body;
    this.panelButton.textContent = button;
    this.onPanelClick = onClick;
    this.panel.hidden = false;
  }

  hidePanel(): void {
    this.panel.hidden = true;
  }

  setFps(fps: number | null): void {
    this.fpsLabel.hidden = fps === null;
    if (fps !== null) this.fpsLabel.textContent = `${Math.round(fps)} fps`;
  }
}
