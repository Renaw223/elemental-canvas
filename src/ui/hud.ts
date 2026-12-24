// The heads-up display in plain DOM over the canvas: party portraits with energy rings, skill and
// burst buttons, health bars, hints, and the menus (title, levels, pause, options, guides).

import { Element, type ElementId } from "../core/elements";
import type { Aura } from "../game/battle/battle";
import type { WeaponElement } from "../game/battle/weapons";
import { PARTY, type Character } from "../game/party/characters";
import { STAR_SHRINE } from "../game/campaign/progress";
import { SOLIDS, type SolidKind } from "../game/drawing/solids";
import { LESSONS, type Lesson } from "../game/campaign/tutorial";
import { drawPortrait } from "../gfx/heroes";
import { THEME, TONE_OF, cssColor } from "../gfx/palette";
import { shrineSprite } from "../gfx/sprites";
import { TitleScreen, type TitleView } from "./titlescreen";
import { TutorialCard } from "./tutorialcard";
import { Joystick } from "../input/joystick";
import { resultsContent, type ResultsView } from "./results";
import { T } from "./strings";

export interface HudHandlers {
  onSelect(index: number): void;
  onSkill(): void;
  onBurst(): void;
  onParry(): void;
  onClear(): void;
  onToggleSound(): void;
  onSkipTutorial(): void;
  onTogglePause(): void;
  /** Another line of the title menu was chosen. */
  onMenuMove(): void;
}

export interface PanelAction {
  label: string;
  onClick: () => void;
}

export interface OptionsView {
  /** 0..1 */
  music: number;
  /** 0..1 */
  effects: number;
  fullscreenAvailable: boolean;
  fullscreen: boolean;
  onMusic(value: number): void;
  onEffects(value: number): void;
  onFullscreen(): void;
}

export interface BattleView {
  waveText: string;
  /** 0..1 */
  enemy: number;
  /** 0..1 */
  shrine: number;
  aura: Aura | null;
  /** The element the enemy in front fears. */
  weakness: WeaponElement | null;
}

/** One party member's bar under the portrait. */
export interface MemberView {
  /** Energy toward their own burst, 0 to 1. */
  energy: number;
  /** Locked by a hex. */
  sealed: boolean;
}

export interface ActionView {
  /** The member on the field is locked by a hex. */
  sealed: boolean;
  /** Cooldown left, 0 (ready) to 1 (just used). */
  skillCooldown: number;
  skillSeconds: number;
  skillReady: boolean;
  /** Energy 0..1. */
  energy: number;
  burstReady: boolean;
}

export type Highlight = "geo" | "skill" | "burst" | null;

export interface LevelCard {
  id: number;
  name: string;
  subtitle: string;
  stage: string;
  locked: boolean;
  /** 0 when not cleared yet. */
  stars: number;
}

/** Three stars, filled up to `n`. */
export function starText(n: number): string {
  return "★".repeat(n) + "☆".repeat(Math.max(0, 3 - n));
}

/** Simple emblem for each element, drawn in the element's color. */
const ICONS: Partial<Record<ElementId, string>> = {
  [Element.Fire]:
    '<path d="M12 2c.8 3.6 5 5.6 5 10.4a5 5 0 0 1-10 0c0-2 .9-3.3 2.2-4.4.1 1.9 1 2.9 2 3C10.4 7.6 10.6 4.6 12 2z"/>',
  [Element.Water]: '<path d="M12 2.5C9.2 6.8 6 10.4 6 14.4a6 6 0 0 0 12 0c0-4-3.2-7.6-6-11.9z"/>',
  [Element.Electro]: '<path d="M13.5 2 5.5 13.5H11L9.5 22l9-12H13z"/>',
  [Element.Stone]:
    '<path d="M12 2.2 19.6 7v10L12 21.8 4.4 17V7z"/><path d="M12 2.2v19.6M4.4 7l15.2 10M19.6 7 4.4 17" class="facet"/>',
  [Element.Ice]:
    '<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.2 3.6 12 6l2.8-2.4M9.2 20.4 12 18l2.8 2.4M3.6 11l3.4.9-1-3.5M20.4 11l-3.4.9 1-3.5M3.6 13l3.4-.9-1 3.5M20.4 13l-3.4-.9 1 3.5" class="stroke"/>',
};

/** A shield with a spark: the parry. */
const SHIELD =
  '<path d="M12 2 20 5v6c0 5.2-3.4 9.3-8 11-4.6-1.7-8-5.8-8-11V5z"/><path d="M12 6.5 13.4 10.6 17.5 12l-4.1 1.4L12 17.5l-1.4-4.1L6.5 12l4.1-1.4z" class="facet"/>';

const STAR = '<path d="M12 1.5l2.6 7.9L22.5 12l-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z"/>';

const AURA_VAR: Record<Aura, string> = {
  fire: "var(--pyro)",
  water: "var(--hydro)",
  electro: "var(--electro)",
  ice: "var(--cryo)",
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

/** A small round portrait of a party member on a backdrop in their color. */
function portraitCanvas(c: Character, className: string): HTMLCanvasElement {
  const canvas = el("canvas", className);
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = cssColor(THEME.ui.navy);
    ctx.fillRect(0, 0, 48, 48);
    ctx.fillStyle = cssColor(c.tone.deep);
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 24, 48, 24);
    ctx.globalAlpha = 1;
    drawPortrait(ctx, c.id, 0, 2, 48);
  }
  return canvas;
}

/**
 * The Prism Heart: a gem cut as a hexagon, each facet a triangle from the centre (scanline
 * filled) in one of the colors it gave back to the world.
 */
function prismGem(): HTMLCanvasElement {
  const canvas = el("canvas", "reward-gem");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const colors = [
    THEME.pyro.hi,
    THEME.ui.gold,
    THEME.geo.hi,
    THEME.hydro.hi,
    THEME.electro.hi,
    THEME.rose,
  ];
  const cx = 16;
  const cy = 16;
  const corner = (k: number): [number, number] => {
    const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * 13, cy + Math.sin(a) * 15];
  };
  for (let k = 0; k < 6; k++) {
    const [ax, ay] = corner(k);
    const [bx, by] = corner(k + 1);
    ctx.fillStyle = cssColor(colors[k]!);
    // Scanline fill of the facet triangle (centre, a, b): one row at a time.
    const ys = [cy, ay, by];
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs: number[] = [];
      for (const [p, q] of [
        [
          [cx, cy],
          [ax, ay],
        ],
        [
          [ax, ay],
          [bx, by],
        ],
        [
          [bx, by],
          [cx, cy],
        ],
      ] as const) {
        const [x0, y0] = p;
        const [x1, y1] = q;
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y))
          xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
      }
      if (xs.length >= 2) {
        const l = Math.round(Math.min(...xs));
        const r = Math.round(Math.max(...xs));
        ctx.fillRect(l, y, r - l + 1, 1);
      }
    }
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(12, 7, 2, 5);
  ctx.fillRect(11, 8, 1, 2);
  return canvas;
}

/** The picture on a tutorial card. */
function lessonArt(lesson: Lesson, touch: boolean): HTMLElement | null {
  const row = el("div", "lesson-art");
  const portrait = (index: number): HTMLElement => {
    const box = el("div", "lesson-item");
    const canvas = el("canvas", "lesson-portrait");
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    const who = PARTY[index]!;
    if (ctx) drawPortrait(ctx, who.id, 0, 0, 48);
    box.append(canvas, el("span", "lesson-label", `${who.name} (${index + 1})`));
    return box;
  };
  const key = (label: string): HTMLElement => el("span", "lesson-key", label);
  const sign = (text: string): HTMLElement => el("span", "lesson-sign", text);
  switch (lesson) {
    case "goal": {
      const tower = shrineSprite(0);
      const canvas = el("canvas", "lesson-tower");
      canvas.width = tower.width;
      canvas.height = tower.height;
      canvas.getContext("2d")?.drawImage(tower, 0, 0);
      row.append(canvas);
      break;
    }
    case "move":
      if (touch) return null;
      row.append(key("A"), key("D"), sign("walk"), key("W"), sign("jump"));
      break;
    case "wall":
      row.append(portrait(2));
      break;
    case "shape":
      row.classList.add("shapes");
      for (const s of Object.values(SOLIDS)) {
        const box = el("div", "lesson-item");
        box.append(gestureIcon(s.kind), el("span", "lesson-label", s.name));
        row.append(box);
      }
      break;
    case "react":
      row.append(portrait(1), sign("then"), portrait(0), sign("or"), portrait(3));
      break;
    case "skill":
      row.append(key("E"));
      break;
    case "burst":
      row.append(key("Q"));
      break;
  }
  return row;
}

/** One labelled line of the guide: a small gold label, then the text. */
/**
 * How to draw a shape, as a small picture: the stroke in gold with a dot where it starts and an
 * arrow head where it ends. The slash also shows the enemy's box it cuts through.
 */
function gestureIcon(kind: SolidKind): HTMLCanvasElement {
  const canvas = el("canvas", "shape-icon");
  const S = 56;
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = cssColor(THEME.ui.navy);
  ctx.fillRect(0, 0, S, S);
  const c = S / 2;
  const ring = (n: number, r: number, turn: number, step = 1): [number, number][] =>
    Array.from({ length: n + 1 }, (_, k) => {
      const a = turn + ((k * step) / n) * Math.PI * 2;
      return [c + Math.cos(a) * r, c + Math.sin(a) * r];
    });
  let path: [number, number][] = [];
  if (kind === "cube") {
    path = [
      [14, 14],
      [42, 14],
      [42, 42],
      [14, 42],
      [14, 15],
    ];
  } else if (kind === "pyramid") path = ring(3, 19, -Math.PI / 2);
  else if (kind === "sphere") path = ring(28, 18, -Math.PI / 2);
  else if (kind === "star") path = ring(5, 21, -Math.PI / 2, 2);
  else if (kind === "boomerang") {
    path = [
      [12, 14],
      [40, 28],
      [12, 42],
    ];
  } else if (kind === "sword") {
    const blade = ring(24, 1, 0).map(([x, y]): [number, number] => {
      const u = (x - c) * 22;
      const v = (y - c) * 4;
      return [c + (u - v) * 0.7071, c + (u + v) * 0.7071];
    });
    path = blade;
  } else {
    path = [
      [10, 44],
      [46, 12],
    ];
  }
  if (kind === "slash") {
    ctx.strokeStyle = "rgba(224, 96, 126, 0.85)";
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 16, 13, 24);
  }
  ctx.strokeStyle = cssColor(THEME.ui.gold);
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  // Where the stroke starts.
  const [sx, sy] = path[0]!;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

function guideLine(label: string, text: string): HTMLElement {
  const line = el("p", "guide-line");
  line.append(el("span", "guide-label", label), document.createTextNode(` ${text}`));
  return line;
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
  style.setProperty("--cryo", cssColor(THEME.cryo.main));
  style.setProperty("--gold", cssColor(THEME.ui.gold));
  style.setProperty("--cream", cssColor(THEME.ui.cream));
  style.setProperty("--navy", cssColor(THEME.ui.navy));
  style.setProperty("--rose", cssColor(THEME.rose));
}

/** The party, the ability buttons, the bars, the hint, and the start/end panel. Plain DOM. */
export class Hud {
  private readonly inkFill: HTMLElement;
  private readonly shrineFill: HTMLElement;
  private readonly enemyFill: HTMLElement;
  private readonly auraDot: HTMLElement;
  private readonly weakChip: HTMLElement;
  private shownWeakness: WeaponElement | null = null;
  private readonly waveLabel: HTMLElement;
  private readonly members: HTMLButtonElement[] = [];
  private readonly memberEnergy: HTMLElement[] = [];
  private lastMembers = "";
  private swapWaiting = false;
  private readonly clearButton: HTMLButtonElement;
  private readonly skillButton: HTMLButtonElement;
  private readonly burstButton: HTMLButtonElement;
  private readonly parryButton: HTMLButtonElement;
  private readonly skillSecs: HTMLElement;
  private readonly actions: HTMLElement;
  private readonly hintBox: HTMLElement;
  private readonly hintText: HTMLElement;
  private readonly fpsLabel: HTMLElement;
  private readonly soundButton: HTMLButtonElement;
  private readonly pauseButton: HTMLButtonElement;
  private readonly inkBar: HTMLElement;
  private readonly shrineBar: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly tutorialCard = new TutorialCard();
  private readonly panelTitle: HTMLElement;
  private readonly panelBody: HTMLElement;
  private readonly panelButton: HTMLButtonElement;
  private onPanelClick: () => void = () => {};
  private onSecondaryClick: () => void = () => {};
  private readonly panelExtra: HTMLElement;
  /** The sound credit: shown on the title screen only. */
  /** The title screen: shown while the HUD is in menu mode. */
  readonly title: TitleScreen;
  private readonly panelSecondary: HTMLButtonElement;
  private readonly panelThird: HTMLButtonElement;
  private onThirdClick: () => void = () => {};
  private lastAction = "";
  /** The thumb stick for walking and jumping on phones. */
  readonly joystick = new Joystick();

  private readonly root: HTMLElement;

  constructor(root: HTMLElement, handlers: HudHandlers) {
    this.root = root;
    applyTheme();
    root.replaceChildren();
    this.title = new TitleScreen(handlers.onMenuMove);
    root.append(this.title.root);

    const ink = bar("ink");
    this.inkFill = ink.fill;

    const shrine = bar("shrine");
    this.shrineFill = shrine.fill;
    shrine.root.append(el("span", "bar-label", T.shrine));

    // Party column: one round portrait per character
    const palette = el("div", "palette");
    PARTY.forEach((c, index) => {
      const button = el("button", "swatch member");
      button.type = "button";
      button.setAttribute("aria-label", c.name);
      button.dataset.element = c.id;

      const canvas = portraitCanvas(c, "portrait");

      const badge = el("span", "badge");
      badge.append(icon(ICONS[c.element] ?? ""));
      const energy = el("span", "member-energy");
      this.memberEnergy.push(energy);
      button.append(
        canvas,
        energy,
        badge,
        el("span", "swatch-key", String(index + 1)),
        el("span", "swatch-name", c.name),
      );
      button.title = `${c.name} (${index + 1}): ${c.perk.text}`;
      button.addEventListener("click", () => handlers.onSelect(index));
      this.members.push(button);
      palette.append(button);
    });
    this.clearButton = el("button", "swatch clear");
    this.clearButton.type = "button";
    this.clearButton.title = "Clear the field (C)";
    this.clearButton.setAttribute("aria-label", T.clear);
    this.clearButton.append(
      icon('<path d="M6 6l12 12M18 6 6 18" class="stroke"/>'),
      el("span", "swatch-name", T.clear),
    );
    this.clearButton.addEventListener("click", () => handlers.onClear());
    palette.append(this.clearButton);

    const top = el("div", "top");
    this.waveLabel = el("div", "wave");
    const enemy = bar("enemy");
    this.enemyFill = enemy.fill;
    this.auraDot = el("span", "aura-dot");
    this.auraDot.hidden = true;
    this.weakChip = el("div", "weak-chip");
    this.weakChip.hidden = true;
    top.append(this.waveLabel, enemy.root, this.weakChip, this.auraDot);

    // Ability buttons (right thumb): burst above, skill below
    this.actions = el("div", "actions");
    this.burstButton = el("button", "ability burst-btn");
    this.burstButton.type = "button";
    this.burstButton.title = "Burst (Q)";
    this.burstButton.setAttribute("aria-label", "Burst");
    this.burstButton.append(icon(STAR), el("span", "ability-key", "Q"));
    this.burstButton.addEventListener("click", () => handlers.onBurst());

    this.skillButton = el("button", "ability skill-btn");
    this.skillButton.type = "button";
    this.skillButton.title = "Skill (E)";
    this.skillButton.setAttribute("aria-label", "Skill");
    this.skillSecs = el("span", "ability-secs");
    this.skillButton.append(
      el("span", "cooldown"),
      icon(ICONS[Element.Fire] ?? ""),
      this.skillSecs,
      el("span", "ability-key", "E"),
    );
    this.skillButton.addEventListener("click", () => handlers.onSkill());

    // Parry: beside the skill, for the moment a shot or a rush reaches the hero.
    this.parryButton = el("button", "ability parry-btn");
    this.parryButton.type = "button";
    this.parryButton.title = "Parry (R or Shift)";
    this.parryButton.setAttribute("aria-label", "Parry");
    this.parryButton.append(icon(SHIELD), el("span", "ability-key", "R"));
    this.parryButton.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      handlers.onParry();
    });
    this.actions.append(this.burstButton, this.skillButton, this.parryButton);

    // Tutorial hint
    this.hintBox = el("div", "hint");
    this.hintText = el("span", "hint-text");
    const skip = el("button", "hint-skip", T.skipTutorial);
    skip.type = "button";
    skip.addEventListener("click", () => handlers.onSkipTutorial());
    this.hintBox.append(this.hintText, skip);
    this.hintBox.hidden = true;

    this.panel = el("div", "panel");
    this.panelTitle = el("h1", "panel-title");
    this.panelBody = el("p", "panel-body");
    this.panelButton = el("button", "panel-button");
    this.panelButton.type = "button";
    this.panelButton.addEventListener("click", () => this.onPanelClick());
    this.panelExtra = el("div", "panel-extra");
    this.panelSecondary = el("button", "panel-secondary");
    this.panelSecondary.type = "button";
    this.panelSecondary.addEventListener("click", () => this.onSecondaryClick());
    this.panelThird = el("button", "panel-secondary");
    this.panelThird.type = "button";
    this.panelThird.addEventListener("click", () => this.onThirdClick());
    const buttons = el("div", "panel-buttons");
    buttons.append(this.panelButton, this.panelSecondary, this.panelThird);
    this.panel.append(
      this.panelTitle,
      el("div", "ornament"),
      this.panelBody,
      this.panelExtra,
      buttons,
    );
    this.panel.hidden = true;

    this.fpsLabel = el("div", "fps");
    this.fpsLabel.hidden = true;

    this.soundButton = el("button", "sound-btn");
    this.soundButton.type = "button";
    this.soundButton.title = "Sound (M)";
    this.soundButton.addEventListener("click", () => handlers.onToggleSound());

    this.pauseButton = el("button", "sound-btn pause-btn", T.pause);
    this.pauseButton.type = "button";
    this.pauseButton.title = "Pause (P or Esc)";
    this.pauseButton.addEventListener("click", () => handlers.onTogglePause());
    this.pauseButton.hidden = true;

    this.inkBar = ink.root;
    this.shrineBar = shrine.root;

    root.append(
      ink.root,
      shrine.root,
      palette,
      top,
      this.actions,
      this.joystick.element,
      this.hintBox,
      this.panel,
      this.fpsLabel,
      this.soundButton,
      this.pauseButton,
      this.tutorialCard.element,
    );
  }

  /** The pause button shows only while a fight is on. */
  setPauseAvailable(available: boolean): void {
    if (this.pauseButton.hidden === !available) return;
    this.pauseButton.hidden = !available;
  }

  /** A short pulse on a bar: the shrine was hit, or the ink ran out. */
  flash(which: "shrine" | "ink"): void {
    const bar = which === "shrine" ? this.shrineBar : this.inkBar;
    bar.classList.remove("flash");
    void bar.offsetWidth; // restart the animation
    bar.classList.add("flash");
  }

  setSound(on: boolean): void {
    this.soundButton.textContent = on ? T.soundOn : T.soundOff;
    this.soundButton.setAttribute("aria-pressed", String(on));
  }

  /** Marks the active party member and colors the ability buttons to match. */
  setParty(activeIndex: number): void {
    this.members.forEach((button, i) => {
      button.classList.toggle("selected", i === activeIndex);
      button.setAttribute("aria-pressed", String(i === activeIndex));
    });
    const c = PARTY[activeIndex]!;
    this.actions.dataset.element = c.id;
    // Swap the skill icon to the active element's emblem.
    const skillIcon = this.skillButton.querySelector(".icon");
    if (skillIcon) skillIcon.replaceWith(icon(ICONS[c.element] ?? ""));
  }

  /** fraction is 0..1. */
  setInk(fraction: number): void {
    setBar(this.inkFill, fraction);
  }

  setBattle(view: BattleView): void {
    setBar(this.enemyFill, view.enemy);
    setBar(this.shrineFill, view.shrine);
    if (this.waveLabel.textContent !== view.waveText) this.waveLabel.textContent = view.waveText;
    if (view.weakness !== this.shownWeakness) {
      this.shownWeakness = view.weakness;
      this.weakChip.hidden = view.weakness === null;
      if (view.weakness) {
        const hero = PARTY.find((c) => c.weapon.element === view.weakness);
        this.weakChip.textContent = T.weakTo(hero?.elementName ?? "");
        this.weakChip.style.setProperty("--weak", cssColor(TONE_OF[view.weakness].main));
      }
    }
    this.auraDot.hidden = view.aura === null;
    if (view.aura) this.auraDot.style.background = AURA_VAR[view.aura];
  }

  setActions(view: ActionView): void {
    const key = `${view.skillCooldown.toFixed(3)}|${view.skillSeconds.toFixed(1)}|${view.skillReady}|${view.energy.toFixed(3)}|${view.burstReady}|${view.sealed}`;
    if (key === this.lastAction) return;
    this.lastAction = key;
    this.skillButton.classList.toggle("sealed", view.sealed);
    this.burstButton.classList.toggle("sealed", view.sealed);
    this.skillButton.style.setProperty("--cd", view.skillCooldown.toFixed(3));
    this.skillSecs.textContent = view.skillCooldown > 0 ? String(Math.ceil(view.skillSeconds)) : "";
    this.skillButton.classList.toggle("ready", view.skillReady);
    this.burstButton.style.setProperty("--en", view.energy.toFixed(3));
    this.burstButton.classList.toggle("ready", view.burstReady);
  }

  /** Right after a swap the others wait a moment: the party column dims until they can step in. */
  setSwapWait(fraction: number): void {
    const waiting = fraction > 0;
    if (waiting === this.swapWaiting) return;
    this.swapWaiting = waiting;
    this.members[0]?.parentElement?.classList.toggle("swap-wait", waiting);
  }

  /** Each member's energy bar and hex seal. */
  setMembers(views: readonly MemberView[]): void {
    const key = views.map((v) => `${v.energy.toFixed(2)}${v.sealed ? "s" : ""}`).join("|");
    if (key === this.lastMembers) return;
    this.lastMembers = key;
    views.forEach((v, i) => {
      const bar = this.memberEnergy[i];
      if (!bar) return;
      bar.style.setProperty("--en", v.energy.toFixed(2));
      bar.classList.toggle("full", v.energy >= 1);
      this.members[i]?.classList.toggle("sealed", v.sealed);
    });
  }

  /** Shows a tutorial hint, or hides it when text is null. */
  setHint(text: string | null, highlight: Highlight): void {
    this.hintBox.hidden = text === null;
    if (text !== null && this.hintText.textContent !== text) this.hintText.textContent = text;
    const geoIndex = PARTY.findIndex((c) => c.id === "geo");
    this.members[geoIndex]?.classList.toggle("pulse", highlight === "geo");
    this.skillButton.classList.toggle("pulse", highlight === "skill");
    this.burstButton.classList.toggle("pulse", highlight === "burst");
  }

  /** A panel with a main button and, optionally, a quieter second button. */
  showPanel(
    title: string,
    body: string,
    button: string,
    onClick: () => void,
    secondary?: PanelAction | [PanelAction, PanelAction],
  ): void {
    const quiet = secondary === undefined ? [] : Array.isArray(secondary) ? secondary : [secondary];
    this.panelTitle.textContent = title;
    this.panelBody.textContent = body;
    this.panelBody.hidden = body === "";
    this.panelButton.textContent = button;
    this.panelButton.hidden = false;
    this.onPanelClick = onClick;
    this.panelSecondary.hidden = quiet.length < 1;
    this.panelThird.hidden = quiet.length < 2;
    if (quiet[0]) {
      this.panelSecondary.textContent = quiet[0].label;
      this.onSecondaryClick = quiet[0].onClick;
    }
    if (quiet[1]) {
      this.panelThird.textContent = quiet[1].label;
      this.onThirdClick = quiet[1].onClick;
    }
    this.panelExtra.replaceChildren();
    this.title.hide();
    this.panel.classList.remove("wide", "guide", "menu", "results", "lost");
    this.panel.hidden = false;
    // Over a fight the panel takes the stage: the field dims and the fight's controls step away.
    this.root.classList.add("panel-open");
    // The main choice takes the keyboard, so Enter goes on without reaching for the mouse.
    this.panelButton.focus({ preventScroll: true });
  }

  /**
   * A menu: the title, an optional short line, one wide main button, and the other choices in an
   * even grid of two columns under it.
   */
  showMenu(title: string, body: string, main: PanelAction, choices: PanelAction[]): void {
    this.showPanel(title, body, main.label, main.onClick);
    this.panel.classList.add("menu");
    const grid = el("div", "menu-grid");
    for (const choice of choices) {
      const b = el("button", "panel-secondary", choice.label);
      b.type = "button";
      b.addEventListener("click", choice.onClick);
      grid.append(b);
    }
    this.panelExtra.append(grid);
  }

  /** The end of a fight: no box, just the title, the stars and the party over the dark field. */
  showResults(view: ResultsView, main: PanelAction, quiet: [PanelAction, PanelAction]): void {
    this.showPanel(view.title, "", main.label, main.onClick, quiet);
    this.panel.classList.add("results");
    this.panel.classList.toggle("lost", view.stars === null);
    this.panelExtra.append(...resultsContent(view));
    this.panel.scrollTop = 0;
  }

  /** While the title screen and its menus are up, the fight's controls stay out of sight. */
  setMenuMode(on: boolean): void {
    this.root.classList.toggle("at-menu", on);
  }

  /** The last panel of the journey, with the reward the party won shown as a glowing gem. */
  showReward(
    title: string,
    body: string,
    button: string,
    onClick: () => void,
    secondary: PanelAction | [PanelAction, PanelAction],
  ): void {
    this.showPanel(title, body, button, onClick, secondary);
    this.panelExtra.append(prismGem());
  }

  /** The start screen: the valley with the menu on it, and no panel in front. */
  showTitle(view: TitleView): void {
    this.hidePanel();
    this.title.show(view);
  }

  /** Escape on a screen opened from the title: its button leads back. */
  closePanel(): void {
    if (!this.panel.hidden) this.onPanelClick();
  }

  /** True while a panel is up: a win, a loss, the pause screen, or a screen from the title. */
  get panelOpen(): boolean {
    return !this.panel.hidden;
  }

  /**
   * A key while a panel is up: the arrows move between its buttons, and Enter or Space presses the
   * one that holds the keyboard, or the main one. A slider keeps its arrows. Returns true when the
   * panel used the key.
   */
  panelKey(key: string, repeat: boolean): boolean {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && this.panel.contains(active)) return false;
    const buttons = [...this.panel.querySelectorAll<HTMLButtonElement>("button")].filter(
      (b) => !b.hidden && b.getClientRects().length > 0,
    );
    if (buttons.length === 0) return false;
    const at = buttons.indexOf(active as HTMLButtonElement);
    const back = key === "arrowup" || key === "arrowleft";
    const on = key === "arrowdown" || key === "arrowright";
    if (back || on) {
      const next = at < 0 ? 0 : (at + (on ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus({ preventScroll: true });
      return true;
    }
    if (key === "enter" || key === " ") {
      if (!repeat) (buttons[at] ?? this.panelButton).click();
      return true;
    }
    return false;
  }

  /** True while a tutorial card is open: the game holds still. */
  get tutorialOpen(): boolean {
    return this.tutorialCard.open;
  }

  /** Opens the card of a lesson. A tap anywhere, or its button, closes it. */
  showTutorialCard(lesson: Lesson, onNext: () => void, onSkip: () => void): void {
    const card = T.lessons[lesson];
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const lines: string[] = [...card.lines];
    if (lesson === "move" && touch) lines[0] = T.moveTouch;
    this.tutorialCard.show(
      {
        tag: T.tutorialTag(LESSONS.indexOf(lesson) + 1, LESSONS.length),
        title: card.title,
        lines,
        art: lessonArt(lesson, touch),
      },
      onNext,
      onSkip,
    );
    this.root.classList.add("lesson-open");
  }

  /** Closes the open card as if its button was pressed (for the keyboard). */
  nextTutorialCard(): void {
    this.tutorialCard.next();
  }

  hideTutorialCard(): void {
    this.tutorialCard.hide();
    this.root.classList.remove("lesson-open");
  }

  /**
   * The shape guide: one card for every shape that can be drawn, with a picture of the stroke
   * (a dot where it starts), what it becomes, the graphics technique behind it, what it does, and
   * its ink. Then the ink rule, so a player knows a clean drawing pays off.
   */
  showShapes(onBack: () => void, backLabel: string = T.back): void {
    this.showPanel(T.shapesTitle, T.shapesBody, backLabel, onBack);
    this.panel.classList.add("wide", "guide");
    const list = el("div", "shape-list");
    for (const s of Object.values(SOLIDS)) {
      const card = el("div", "shape-card");
      const text = el("div", "guide-text");
      text.append(
        el("div", "guide-name", `${s.gesture}: ${s.name}`),
        el("p", "guide-role", s.short),
        el("div", "shape-tech", `${s.ink} ink`),
      );
      card.append(gestureIcon(s.kind), text);
      list.append(card);
    }
    this.panelExtra.append(list);
  }

  /** Volume sliders, full screen, and the list of keys. Every change applies at once. */
  showOptions(opts: OptionsView, onBack: () => void, backLabel: string = T.back): void {
    this.showPanel(T.optionsTitle, "", backLabel, onBack);
    const slider = (label: string, value: number, onInput: (v: number) => void): HTMLElement => {
      const row = el("label", "option-row");
      const input = document.createElement("input");
      input.type = "range";
      input.min = "0";
      input.max = "100";
      input.value = String(Math.round(value * 100));
      input.setAttribute("aria-label", label);
      input.addEventListener("input", () => onInput(Number(input.value) / 100));
      row.append(el("span", "guide-label", label), input);
      return row;
    };
    const box = el("div", "guide-shapes");
    box.append(
      slider(T.music, opts.music, opts.onMusic),
      slider(T.effects, opts.effects, opts.onEffects),
    );
    if (opts.fullscreenAvailable) {
      const full = el(
        "button",
        "panel-secondary option-full",
        opts.fullscreen ? T.exitFullscreen : T.fullscreen,
      );
      full.type = "button";
      full.addEventListener("click", () => {
        opts.onFullscreen();
        full.textContent = document.fullscreenElement ? T.fullscreen : T.exitFullscreen;
      });
      box.append(full);
    }
    const keys = el("div", "guide-shapes");
    keys.append(el("div", "guide-name", T.controlsTitle));
    for (const [label, text] of T.controls) keys.append(guideLine(label, text));
    this.panelExtra.append(box, keys);
  }

  /** The hero guide: one card per hero with their role, skill, burst, and what charges it. */
  showGuide(onBack: () => void, backLabel: string = T.back): void {
    this.showPanel(T.guideTitle, T.guideBody, backLabel, onBack);
    this.panel.classList.add("wide", "guide");
    const list = el("div", "guide-list");
    for (const c of PARTY) {
      const card = el("div", "guide-card");
      card.dataset.element = c.id;
      const text = el("div", "guide-text");
      text.append(
        el("div", "guide-name", `${c.name}, ${c.elementName}`),
        el("p", "guide-role", c.role),
        guideLine(T.guideSkill(c.skillCooldownSec), `${c.skillName}. ${c.skillText}`),
        guideLine(T.guideBurst(c.burstCost), `${c.burstName}. ${c.burstText}`),
        guideLine(T.guideCharge, c.chargeText),
      );
      card.append(portraitCanvas(c, "guide-portrait"), text);
      list.append(card);
    }
    this.panelExtra.append(list);
  }

  /** The level select screen: one card per level, locked ones greyed out. */
  showLevels(
    levels: LevelCard[],
    onPick: (id: number) => void,
    onBack: () => void,
    backLabel: string = T.back,
  ): void {
    this.showPanel(T.levelsTitle, "", backLabel, onBack);
    this.panel.classList.add("wide");
    const rules = el(
      "p",
      "star-rules",
      T.starRules(Math.round(STAR_SHRINE.two * 100), Math.round(STAR_SHRINE.three * 100)),
    );
    const grid = el("div", "level-grid");
    for (const level of levels) {
      const card = el("button", "level-card");
      card.type = "button";
      card.disabled = level.locked;
      card.dataset.stage = level.stage;
      card.append(
        el("span", "level-number", String(level.id)),
        el("span", "level-name", level.name),
        el("span", "level-sub", level.locked ? T.locked : level.subtitle),
        el("span", "level-stars", starText(level.stars)),
      );
      if (!level.locked) card.addEventListener("click", () => onPick(level.id));
      grid.append(card);
    }
    this.panelExtra.append(rules, grid);
  }

  hidePanel(): void {
    this.panel.hidden = true;
    this.root.classList.remove("panel-open");
  }

  setFps(fps: number | null): void {
    this.fpsLabel.hidden = fps === null;
    if (fps !== null) this.fpsLabel.textContent = `${Math.round(fps)} fps`;
  }
}
