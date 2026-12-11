/**
 * The boss intro: a short cutscene before a boss wave, built like a paper theater (a 2.5D
 * diorama). Flat layers stand at different depths in one CSS 3D scene: the level's own backdrop
 * far away, turning rays of light, a checkered floor tilted back in perspective, the boss in the
 * middle, and drifting motes close to the camera. The camera dollies in and turns a little, so
 * the near layers slide past the far ones (parallax). The boss rises as a dark silhouette, lands
 * with a shake, a flash, and a shockwave ring, lights up, and its name card slides in. A tap or a
 * key skips it.
 *
 * Smooth on slow phones: every layer is drawn once into a small canvas (gfx/bossstage.ts), ahead
 * of time with prepare(), and the animations only move and fade those canvases. No filter, mask,
 * or layout change runs while it plays.
 *
 * The timing lives in BOSS_INTRO below so the game and the tests agree on it.
 */

import { css } from "../gfx/color";
import {
  floorCanvas,
  glowCanvas,
  gradedSky,
  raysCanvas,
  ringCanvas,
  silhouette,
} from "../gfx/bossstage";
import { T } from "./strings";

/** When each beat of the cutscene happens, in milliseconds from the start. */
export const BOSS_INTRO = {
  /** The boss starts to rise out of the dark. */
  rise: 450,
  /** It lands: shake, flash, shockwave. */
  land: 1450,
  /** Its name card slides in. */
  name: 1900,
  /** Everything rushes past the camera... */
  out: 4100,
  /** ...and the fight goes on. */
  end: 4550,
  /** With reduced motion: no camera move, no shake, a shorter hold. */
  reducedEnd: 2600,
  /** A tap this soon after the start is ignored, so a tap meant for the field does not skip it. */
  skipGuard: 500,
  /** After this long the cutscene covers the whole screen, so the field need not be drawn. */
  covered: 300,
} as const;

/** Room around the boss sprite for its glow, in sprite pixels. */
const GLOW_PAD = 6;

export type BossBeat = "start" | "rise" | "land" | "name";

export interface BossIntroView {
  /** Names the stage the layers are baked for (the level), so prepared layers can be reused. */
  key: string;
  title: string;
  line: string;
  /** The rule this boss adds and what to do about it (traits.ts). */
  trait: { name: string; tip: string };
  /** The boss sprite (read only: the layers are baked from it). */
  sprite: HTMLCanvasElement;
  /** The level's backdrop, drawn far behind. */
  backdrop: HTMLCanvasElement;
  /** Floor colors of the stage as 0xRRGGBB: near (grass) and far (dirt). */
  floor: [number, number];
  /** The glow of the boss, its rays, and its ring, as 0xRRGGBB. */
  accent: number;
  reduced: boolean;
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

/** A copy of a canvas, so the page can show it without moving the original. */
function copyCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  c.getContext("2d")?.drawImage(src, 0, 0);
  return c;
}

/** How each layer of the stage is baked. Each one is a small piece of work of its own. */
const LAYERS = {
  sky: (v: BossIntroView) => gradedSky(v.backdrop),
  glow: (v: BossIntroView) => glowCanvas(v.sprite, v.accent, GLOW_PAD),
  rays: (v: BossIntroView) => raysCanvas(v.accent),
  floor: (v: BossIntroView) => floorCanvas(v.floor[0], v.floor[1]),
  ring: (v: BossIntroView) => ringCanvas(v.accent),
  boss: (v: BossIntroView) => copyCanvas(v.sprite),
  dark: (v: BossIntroView) => silhouette(v.sprite, "#06070c"),
  white: (v: BossIntroView) => silhouette(v.sprite, "#fff8ee"),
};
type Layer = keyof typeof LAYERS;
/** The baked canvases of one stage. */
type Stage = Record<Layer, HTMLCanvasElement>;
const LAYER_NAMES = Object.keys(LAYERS) as Layer[];

/** Gives a baked canvas its class (one cutscene is on the page at a time, so it can move there). */
function layer(canvas: HTMLCanvasElement, className: string): HTMLCanvasElement {
  canvas.className = className;
  return canvas;
}

export class BossIntro {
  private root: HTMLElement | null = null;
  private timers: number[] = [];
  private onDone: (() => void) | null = null;
  private startedAt = 0;
  /** The layers baked so far, for the stage named by `stageKey`. */
  private layers: Partial<Stage> = {};
  private stageKey = "";

  constructor(
    private readonly parent: HTMLElement,
    private readonly onBeat: (beat: BossBeat) => void,
  ) {}

  get open(): boolean {
    return this.root !== null;
  }

  /** True once the cutscene covers the whole screen: the field behind it need not be drawn. */
  get covering(): boolean {
    return this.root !== null && performance.now() - this.startedAt >= BOSS_INTRO.covered;
  }

  /** True when every layer of this stage is already baked. */
  isPrepared(key: string): boolean {
    return this.stageKey === key && LAYER_NAMES.every((name) => this.layers[name]);
  }

  /** Starts over when the layers on hand belong to another stage. */
  private useStage(key: string): void {
    if (this.stageKey === key) return;
    this.stageKey = key;
    this.layers = {};
  }

  /**
   * Bakes the next layer ahead of time, so play() starts at once. One layer per call, so a slow
   * phone can spread the work over several free moments instead of one long stall. Returns true
   * once every layer is ready.
   */
  prepare(view: BossIntroView): boolean {
    this.useStage(view.key);
    const next = LAYER_NAMES.find((name) => !this.layers[name]);
    if (next) this.layers[next] = LAYERS[next](view);
    return this.isPrepared(view.key);
  }

  play(view: BossIntroView, onDone: () => void): void {
    this.finish(false);
    // Whatever was not baked ahead of time is baked now. The canvases are kept afterwards: a
    // retry of the level shows the same ones again.
    this.useStage(view.key);
    for (const name of LAYER_NAMES) this.layers[name] ??= LAYERS[name](view);
    const stage = this.layers as Stage;
    this.onDone = onDone;
    this.startedAt = performance.now();

    const root = el("div", "boss-intro");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", `${T.bossTag}: ${view.title}`);
    root.style.setProperty("--accent", css(view.accent));
    root.style.setProperty("--floor-near", css(view.floor[0]));
    if (view.reduced) root.classList.add("reduced");

    // The diorama: every layer sits at its own depth inside one 3D world.
    const camera = el("div", "bi-camera");
    const world = el("div", "bi-world");
    const stand = el("div", "bi-stand");
    const shadow = el("div", "bi-shadow");

    // The boss: its glow, the sprite, and two silhouettes over it (dark while it rises, white for
    // the flash as it lands). Fading those in and out replaces brightness filters.
    const body = el("div", "bi-body");
    const glow = layer(stage.glow, "bi-glow");
    const w = stage.boss.width;
    const h = stage.boss.height;
    glow.style.left = `${(-GLOW_PAD / w) * 100}%`;
    glow.style.top = `${(-GLOW_PAD / h) * 100}%`;
    glow.style.width = `${((w + GLOW_PAD * 2) / w) * 100}%`;
    glow.style.height = `${((h + GLOW_PAD * 2) / h) * 100}%`;
    body.append(
      glow,
      layer(stage.boss, "bi-boss"),
      layer(stage.white, "bi-white"),
      layer(stage.dark, "bi-dark"),
    );

    const dust = el("div", "bi-dust");
    for (let i = 0; i < 10; i++) {
      const d = el("span", "bi-puff");
      const side = i % 2 ? 1 : -1;
      d.style.setProperty("--dx", `${side * (20 + ((i * 37) % 60))}px`);
      d.style.setProperty("--dy", `${-10 - ((i * 23) % 40)}px`);
      d.style.setProperty("--s", `${0.6 + ((i * 13) % 10) / 10}`);
      dust.append(d);
    }
    stand.append(shadow, layer(stage.ring, "bi-ring"), body, dust);
    const motes = el("div", "bi-motes");
    for (let i = 0; i < 14; i++) {
      const m = el("span", "bi-mote");
      m.style.left = `${(i * 53) % 100}%`;
      m.style.top = `${20 + ((i * 31) % 70)}%`;
      m.style.animationDelay = `${-((i * 0.37) % 3)}s`;
      motes.append(m);
    }
    world.append(
      layer(stage.sky, "bi-sky"),
      layer(stage.rays, "bi-rays"),
      layer(stage.floor, "bi-floor"),
      stand,
      motes,
    );
    camera.append(world);

    const vignette = el("div", "bi-vignette");
    const bars = el("div", "bi-bars");
    const flash = el("div", "bi-flash");
    const card = el("div", "bi-card");
    card.append(
      el("span", "bi-tag", T.bossTag),
      el("h2", "bi-name", view.title),
      el("span", "bi-rule"),
      el("p", "bi-line", view.line),
      el("p", "bi-trait", `${view.trait.name}: ${view.trait.tip}`),
    );
    const skip = el("div", "bi-skip", T.bossSkip);
    // The flash sits under the letterbox bars, so they stay black while it lights the scene.
    root.append(camera, flash, vignette, bars, card, skip);

    root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.skip();
    });
    this.parent.append(root);
    this.root = root;
    // Start the animations on the next frame, so every layer begins from its first keyframe.
    requestAnimationFrame(() => root.classList.add("play"));
    this.onBeat("start");

    const at = (ms: number, fn: () => void): void => {
      this.timers.push(window.setTimeout(fn, ms));
    };
    if (view.reduced) {
      at(BOSS_INTRO.rise, () => this.onBeat("name"));
      at(BOSS_INTRO.reducedEnd, () => this.finish(true));
      return;
    }
    at(BOSS_INTRO.rise, () => this.onBeat("rise"));
    at(BOSS_INTRO.land, () => {
      root.classList.add("landed");
      this.onBeat("land");
    });
    at(BOSS_INTRO.name, () => this.onBeat("name"));
    at(BOSS_INTRO.out, () => root.classList.add("out"));
    at(BOSS_INTRO.end, () => this.finish(true));
  }

  /** A tap or a key: jump to the end (after a short guard, so a stray tap does not skip it). */
  skip(): void {
    if (!this.root || performance.now() - this.startedAt < BOSS_INTRO.skipGuard) return;
    this.finish(true);
  }

  /** Removes the cutscene. `report` calls the callback (false when it closes without a fight). */
  finish(report = true): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
    this.root?.remove();
    this.root = null;
    const done = this.onDone;
    this.onDone = null;
    if (report) done?.();
  }
}
