import { ELEMENTS, PAINTABLE, type ElementId } from "../core/elements";
import type { Aura } from "../game/battle";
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

const AURA_COLOR: Record<Aura, string> = {
  fire: "var(--fire)",
  water: "var(--water)",
  electro: "var(--electro)",
};

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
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

function bar(className: string): { root: HTMLElement; fill: HTMLElement } {
  const root = el("div", `bar ${className}`);
  const fill = el("div", "bar-fill");
  root.append(fill);
  return { root, fill };
}

function setBar(fill: HTMLElement, fraction: number): void {
  fill.style.transform = `scaleX(${Math.max(0, Math.min(1, fraction))})`;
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
    root.replaceChildren();

    const ink = bar("ink");
    this.inkFill = ink.fill;

    const shrine = bar("shrine");
    this.shrineFill = shrine.fill;
    const shrineLabel = el("span", "bar-label", T.shrine);
    shrine.root.append(shrineLabel);

    const palette = el("div", "palette");
    PAINTABLE.forEach((id, index) => {
      const def = ELEMENTS[id];
      const button = el("button", "swatch");
      button.type = "button";
      button.title = `${def.name} (${index + 1})`;
      button.style.setProperty("--swatch", hex(def.color));
      button.append(el("span", "swatch-dot"), el("span", "swatch-name", def.name));
      button.addEventListener("click", () => handlers.onSelect(id));
      this.buttons.set(id, button);
      palette.append(button);
    });
    const clear = el("button", "swatch clear");
    clear.type = "button";
    clear.title = "Clear the field (C)";
    clear.append(el("span", "swatch-name", T.clear));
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
    this.panel.append(this.panelTitle, this.panelBody, this.panelButton);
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
    if (view.aura) this.auraDot.style.background = AURA_COLOR[view.aura];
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
