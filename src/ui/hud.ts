// The heads-up display in plain DOM over the canvas: the fight's controls (painted in fightbar.ts),
// health bars, hints, and the menus (title, levels, pause, options, guides).

import type { Aura } from "../game/battle/battle";
import type { WeaponElement } from "../game/battle/weapons";
import { CONFIG } from "../config";
import { PARTY } from "../game/party/characters";
import { STAR_SHRINE } from "../game/campaign/progress";
import { SOLIDS, type SolidElement, type SolidKind } from "../game/drawing/solids";
import { LESSONS, type Lesson } from "../game/campaign/tutorial";
import { drawPortrait } from "../gfx/heroes";
import { THEME, TONE_OF, cssColor } from "../gfx/palette";
import { shrineSprite } from "../gfx/sprites";
import { TitleScreen, type TitleView } from "./titlescreen";
import { TutorialCard } from "./tutorialcard";
import { Joystick } from "../input/joystick";
import { el } from "./dom";
import {
  SIZES,
  barGem,
  barSign,
  dressStick,
  filled,
  leftOf,
  paintAbility,
  paintAura,
  paintButton,
  paintMember,
  type Layout,
} from "./fightbar";
import { heroPages } from "./heropages";
import { journeyParts, pauseView, type LevelCard } from "./journey";
import { optionParts, type OptionsView } from "./optionspage";
import { shapeParts } from "./shapepages";
import { lightTitle } from "./littitle";
import { fallenContent } from "./fallen";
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

export interface BattleView {
  waveText: string;
  /** The boss is on the field: its bar is the wide one. */
  boss: boolean;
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

/** Three stars, filled up to `n`. */
export function starText(n: number): string {
  return "★".repeat(n) + "☆".repeat(Math.max(0, 3 - n));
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

/** A bar: what is left, and behind it, for a moment, what was just lost. `set` tells whether it moved. */
function bar(
  className: string,
  most = 200,
): { root: HTMLElement; set: (fraction: number) => boolean } {
  const root = el("div", `bar ${className}`);
  root.append(el("div", "bar-trail"), el("div", "bar-fill"));
  let shown = -1;
  const set = (fraction: number): boolean => {
    const steps = filled(fraction, most);
    if (steps === shown) return false;
    shown = steps;
    root.style.setProperty("--part", String(steps / most));
    return true;
  };
  return { root, set };
}

/**
 * What the player lives on, as one line of the plate at the top left: its picture, a bar of ten cells, and how
 * much is left as a number. Below `low` of the whole it turns red. Ink flows back all the time, so its number
 * waits for the bar to move by a pixel: two or three ink at a time.
 */
function vital(
  which: "ink" | "shrine",
  label: string,
  most: number,
  low: number,
): { row: HTMLElement; root: HTMLElement; set: (fraction: number) => void } {
  const row = el("div", `vital ${which}`);
  const { root, set } = bar(which, 90);
  const number = el("span", "vital-number");
  number.setAttribute("aria-hidden", "true");
  root.setAttribute("aria-label", label);
  root.append(el("div", "bar-cells"));
  row.append(barSign(which), root, number);
  let shown = -1;
  return {
    row,
    root,
    set: (fraction) => {
      const moved = set(fraction);
      if (which === "ink" && !moved) return;
      const left = leftOf(which, fraction, most);
      if (left === shown) return;
      shown = left;
      number.textContent = String(left);
      row.classList.toggle("low", left < low * most);
    },
  };
}

/** Phones and upright windows have their controls under the thumbs, others in one bar. */
const TOUCH = "(pointer: coarse), (orientation: portrait)";

/** The parry belongs to every hero, so it has the gold of the interface. */
const PARRY_TONE = { hi: THEME.ui.cream, main: THEME.ui.gold, deep: 0x6a5530 };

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
  private readonly setShrine: (fraction: number) => void;
  private readonly setEnemy: (fraction: number) => void;
  /** Shows the ink that is left, 0 to 1. */
  readonly setInk: (fraction: number) => void;
  private readonly auraSign = el("canvas", "tile-art aura-sign");
  private shownAura: Aura | null = null;
  private readonly weakChip: HTMLElement;
  private shownWeakness: WeaponElement | null = null;
  private readonly top: HTMLElement;
  private readonly waveLabel: HTMLElement;
  private readonly members: HTMLButtonElement[] = [];
  private views: readonly MemberView[] = PARTY.map(() => ({ energy: 0, sealed: false }));
  private active = 0;
  private action: ActionView | null = null;
  private soundOn = true;
  private swapWaiting = false;
  private readonly palette: HTMLElement;
  private readonly clearButton: HTMLButtonElement;
  private readonly skillButton: HTMLButtonElement;
  private readonly burstButton: HTMLButtonElement;
  private readonly parryButton: HTMLButtonElement;
  /** The hint that is up, and the control that glows for it. */
  private hinted: { text: string | null; highlight: Highlight } | null = null;
  /** What each painted tile shows now, so that it is painted again only when that changes. */
  private readonly painted = new Map<HTMLElement, string>();
  private readonly touch = matchMedia(TOUCH);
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
  /** The thumb stick for walking and jumping on phones. */
  readonly joystick = new Joystick();

  private readonly root: HTMLElement;

  constructor(root: HTMLElement, handlers: HudHandlers) {
    this.root = root;
    applyTheme();
    root.replaceChildren();
    this.title = new TitleScreen(handlers.onMenuMove);
    root.append(this.title.root);

    // Where the window is wider or taller than the field, the field hangs in a frame.
    root.append(el("div", "side-band"), el("div", "side-band far"));

    const vitals = el("div", "vitals");
    const shrine = vital("shrine", T.shrine, CONFIG.base.hp, 0.3);
    this.setShrine = shrine.set;
    const ink = vital("ink", T.ink, CONFIG.ink.max, 0.15);
    this.setInk = ink.set;
    vitals.append(ink.row, shrine.row);

    const tile = (className: string, label: string, title: string): HTMLButtonElement => {
      const button = el("button", className);
      button.type = "button";
      button.title = title;
      button.setAttribute("aria-label", label);
      button.append(el("canvas", "tile-art"));
      return button;
    };

    // The party: one portrait tile per character.
    this.palette = el("div", "palette");
    PARTY.forEach((c, index) => {
      const button = tile("swatch member", c.name, `${c.name} (${index + 1}): ${c.perk.text}`);
      button.append(el("span", "swatch-name", c.name));
      button.addEventListener("click", () => handlers.onSelect(index));
      this.members.push(button);
      this.palette.append(button);
    });
    this.clearButton = tile("swatch clear", T.clear, "Clear the field (C)");
    this.clearButton.append(el("span", "swatch-name", T.clear));
    this.clearButton.addEventListener("click", () => handlers.onClear());
    this.palette.append(this.clearButton);

    this.top = el("div", "top");
    this.waveLabel = el("div", "wave");
    const enemy = bar("enemy");
    this.setEnemy = enemy.set;
    enemy.root.append(barGem(), barGem());
    this.auraSign.hidden = true;
    this.weakChip = el("div", "weak-chip");
    this.weakChip.hidden = true;
    this.top.append(this.waveLabel, enemy.root, this.weakChip, this.auraSign);

    // The abilities, under the right thumb on a touch screen.
    this.actions = el("div", "actions");
    this.burstButton = tile("ability burst-btn", "Burst", "Burst (Q)");
    this.burstButton.addEventListener("click", () => handlers.onBurst());
    this.skillButton = tile("ability skill-btn", "Skill", "Skill (E)");
    this.skillButton.addEventListener("click", () => handlers.onSkill());
    // The parry is for the moment a shot or a rush reaches the hero, so it acts on the press.
    this.parryButton = tile("ability parry-btn", "Parry", "Parry (R or Shift)");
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
    window.addEventListener("resize", this.litTitle);

    this.fpsLabel = el("div", "fps");
    this.fpsLabel.hidden = true;

    this.soundButton = tile("corner-btn sound-btn", T.soundOn, "Sound (M)");
    this.soundButton.addEventListener("click", () => handlers.onToggleSound());

    this.pauseButton = tile("corner-btn pause-btn", T.pause, "Pause (P or Esc)");
    this.pauseButton.addEventListener("click", () => handlers.onTogglePause());
    this.pauseButton.hidden = true;

    this.inkBar = ink.root;
    this.shrineBar = shrine.root;

    dressStick(this.joystick.element);
    const controls = el("div", "fight-bar");
    controls.append(this.palette, this.actions);
    root.append(
      vitals,
      controls,
      this.top,
      this.joystick.element,
      this.hintBox,
      this.panel,
      this.fpsLabel,
      this.soundButton,
      this.pauseButton,
      this.tutorialCard.element,
    );
    this.touch.addEventListener("change", () => this.paint());
    this.paint();
  }

  private get layout(): Layout {
    return this.touch.matches ? "touch" : "bar";
  }

  /** Paints a tile if what it shows, said in `key`, has changed since the last time. */
  private repaint(
    button: HTMLElement,
    key: string,
    draw: (canvas: HTMLCanvasElement) => void,
  ): void {
    if (this.painted.get(button) === key) return;
    this.painted.set(button, key);
    draw(button.querySelector("canvas")!);
  }

  /** Brings every tile of the fight up to date. */
  private paint(): void {
    this.paintParty();
    this.paintAbilities();
    this.paintButtons();
  }

  private paintParty(): void {
    const layout = this.layout;
    const size = SIZES[layout];
    this.members.forEach((button, i) => {
      const view = this.views[i]!;
      const look = {
        energy: filled(view.energy, size.tile - 4) / (size.tile - 4),
        selected: i === this.active,
        sealed: view.sealed,
      };
      const key = `${look.energy}|${look.selected}|${look.sealed}|${layout}`;
      this.repaint(button, key, (canvas) =>
        paintMember(canvas, PARTY[i]!, String(i + 1), look, layout),
      );
    });
  }

  private paintAbilities(): void {
    const layout = this.layout;
    const size = SIZES[layout];
    const c = PARTY[this.active]!;
    const a = this.action;
    const high = (wanted: number): number => (layout === "bar" ? size.tile : wanted);
    const abilities = [
      {
        button: this.burstButton,
        size: size.burst,
        look: {
          picture: "burst" as const,
          tone: c.tone,
          key: "Q",
          ready: a?.burstReady ?? false,
          charge: a?.energy ?? 0,
          seconds: "",
          sealed: a?.sealed ?? false,
        },
      },
      {
        button: this.skillButton,
        size: size.skill,
        look: {
          picture: c.id,
          tone: c.tone,
          key: "E",
          ready: a?.skillReady ?? false,
          charge: 1 - (a?.skillCooldown ?? 0),
          seconds: a && a.skillCooldown > 0 ? String(Math.ceil(a.skillSeconds)) : "",
          sealed: a?.sealed ?? false,
        },
      },
      {
        button: this.parryButton,
        size: size.parry,
        look: {
          picture: "shield" as const,
          tone: PARRY_TONE,
          key: "R",
          ready: true,
          calm: true,
          charge: 1,
          seconds: "",
          sealed: false,
        },
      },
    ];
    for (const { button, size: wanted, look } of abilities) {
      const rows = high(wanted) - 4;
      const charge = filled(look.charge, rows) / rows;
      const key = `${look.picture}|${look.tone.main}|${look.ready}|${charge}|${look.seconds}|${look.sealed}|${layout}`;
      this.repaint(button, key, (canvas) =>
        paintAbility(canvas, { ...look, charge }, wanted, high(wanted), layout),
      );
    }
  }

  private paintButtons(): void {
    const layout = this.layout;
    const size = SIZES[layout];
    this.repaint(this.clearButton, layout, (canvas) =>
      paintButton(canvas, "clear", size.clear, layout === "bar" ? size.tile : size.clear),
    );
    this.repaint(this.pauseButton, layout, (canvas) => paintButton(canvas, "pause", size.corner));
    this.repaint(this.soundButton, `${layout}|${this.soundOn}`, (canvas) =>
      paintButton(canvas, this.soundOn ? "sound" : "mute", size.corner),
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
    this.soundOn = on;
    this.soundButton.setAttribute("aria-label", on ? T.soundOn : T.soundOff);
    this.paintButtons();
    this.soundButton.setAttribute("aria-pressed", String(on));
  }

  /** Marks the active party member and colors the ability buttons to match. */
  setParty(activeIndex: number): void {
    this.members.forEach((button, i) => {
      button.classList.toggle("selected", i === activeIndex);
      button.setAttribute("aria-pressed", String(i === activeIndex));
    });
    this.active = activeIndex;
    this.paint();
  }

  setBattle(view: BattleView): void {
    this.setEnemy(view.enemy);
    this.setShrine(view.shrine);
    if (this.waveLabel.textContent !== view.waveText) this.waveLabel.textContent = view.waveText;
    this.top.classList.toggle("boss", view.boss);
    if (view.weakness !== this.shownWeakness) {
      this.shownWeakness = view.weakness;
      this.weakChip.hidden = view.weakness === null;
      if (view.weakness) {
        const hero = PARTY.find((c) => c.weapon.element === view.weakness);
        this.weakChip.textContent = T.weakTo(hero?.elementName ?? "");
        this.weakChip.style.setProperty("--weak", cssColor(TONE_OF[view.weakness].main));
      }
    }
    if (view.aura !== this.shownAura) {
      this.shownAura = view.aura;
      this.auraSign.hidden = view.aura === null;
      if (view.aura) paintAura(this.auraSign, view.aura, TONE_OF[view.aura]);
    }
  }

  setActions(view: ActionView): void {
    const was = this.action;
    this.action = view;
    if (view.skillReady !== was?.skillReady)
      this.skillButton.classList.toggle("ready", view.skillReady);
    if (view.burstReady !== was?.burstReady)
      this.burstButton.classList.toggle("ready", view.burstReady);
    this.paintAbilities();
  }

  /** Right after a swap the others wait a moment: the party column dims until they can step in. */
  setSwapWait(fraction: number): void {
    const waiting = fraction > 0;
    if (waiting === this.swapWaiting) return;
    this.swapWaiting = waiting;
    this.palette.classList.toggle("swap-wait", waiting);
  }

  /** Each member's energy and hex seal. */
  setMembers(views: readonly MemberView[]): void {
    this.views = views;
    this.paintParty();
  }

  /** Shows a tutorial hint, or hides it when text is null. */
  setHint(text: string | null, highlight: Highlight): void {
    if (text === this.hinted?.text && highlight === this.hinted.highlight) return;
    this.hinted = { text, highlight };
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
    // Nothing of the screen before stays: each one adds the names of its own style.
    this.panel.className = "panel";
    this.panel.hidden = false;
    // Over a fight the panel takes the stage: the field dims and the fight's controls step away.
    this.root.classList.add("panel-open");
    // The main choice takes the keyboard, so Enter goes on without reaching for the mouse.
    this.panelButton.focus({ preventScroll: true });
  }

  /** The full screens have a painted title. With the next frame, when the style is known anyway. */
  private readonly litTitle = (): void => {
    requestAnimationFrame(() => {
      if (this.panel.matches(".heroes, .journey, .paused")) lightTitle(this.panelTitle);
    });
  };

  /** The pause screen: the level the party stands in, the way on, and the other choices under it. */
  showPause(level: LevelCard, wave: string, main: PanelAction, choices: PanelAction[]): void {
    this.showPanel(T.pausedTitle, "", main.label, main.onClick);
    this.panel.classList.add("paused");
    this.litTitle();
    const grid = el("div", "menu-grid");
    for (const choice of choices) {
      const b = el("button", "panel-secondary", choice.label);
      b.type = "button";
      b.addEventListener("click", choice.onClick);
      grid.append(b);
    }
    this.panelExtra.append(pauseView(level, wave), grid);
  }

  /** Leaving drops the fight, so this asks once more, over the window of the level that is left. */
  showLeave(level: LevelCard, wave: string, main: PanelAction, leave: PanelAction): void {
    this.showPanel(T.leaveTitle, "", main.label, main.onClick, leave);
    this.panel.classList.add("paused", "leave");
    this.litTitle();
    this.panelExtra.append(pauseView(level, wave, T.leaveBody));
  }

  /** The end of a fight: no box, just the title and the party in their land, or the hero who fell. */
  showResults(view: ResultsView, main: PanelAction, quiet: [PanelAction, PanelAction]): void {
    this.showPanel(view.title, "", main.label, main.onClick, quiet);
    const { stars } = view;
    this.panel.classList.add(stars === null ? "fallen" : "results");
    this.panelExtra.append(...(stars === null ? fallenContent(view) : resultsContent(view, stars)));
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

  /** True while a panel covers the whole screen: what lies behind it need not be drawn. */
  get covering(): boolean {
    return this.panelOpen && this.panel.classList.contains("journey");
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
   * The shape guide (shapepages.ts): a window for every shape that can be drawn, with its stroke (a dot where
   * it starts) and what it becomes in the element of the hero. Over them stands the ink rule, so a player knows
   * a clean drawing pays off.
   */
  showShapes(element: SolidElement, onBack: () => void, backLabel: string = T.back): void {
    this.showPanel(T.shapesTitle, T.shapesBody, backLabel, onBack);
    this.panel.classList.add("journey", "shapes");
    this.litTitle();
    this.panelExtra.append(...shapeParts(element));
    requestAnimationFrame(() => (this.panel.scrollTop = 0));
  }

  /** The volumes, full screen, and the list of keys (optionspage.ts). Every change applies at once. */
  showOptions(
    opts: OptionsView,
    light: number,
    onBack: () => void,
    backLabel: string = T.back,
  ): void {
    this.showPanel(T.optionsTitle, "", backLabel, onBack);
    this.panel.classList.add("paused", "options");
    this.litTitle();
    this.panelExtra.append(...optionParts(opts, light));
  }

  /** The Heroes screen: one hero at a time, with tabs to turn the pages. */
  showGuide(onBack: () => void, backLabel: string = T.back): void {
    this.showPanel(T.guideTitle, T.guideBody, backLabel, onBack);
    this.panel.classList.add("heroes");
    this.litTitle();
    this.panelExtra.append(...heroPages());
    this.panel.scrollTop = 0;
  }

  /** The level select screen: a window into every level (journey.ts). */
  showLevels(
    levels: LevelCard[],
    onPick: (id: number) => void,
    onBack: () => void,
    backLabel: string = T.back,
  ): void {
    this.showPanel(T.levelsTitle, "", backLabel, onBack);
    this.panel.classList.add("journey");
    this.litTitle();
    const rules = T.starRules(
      Math.round(STAR_SHRINE.two * 100),
      Math.round(STAR_SHRINE.three * 100),
    );
    this.panelExtra.append(...journeyParts(levels, rules, onPick));
    // With the next frame: asked for now, the browser would lay out the whole screen twice.
    requestAnimationFrame(() => (this.panel.scrollTop = 0));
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
