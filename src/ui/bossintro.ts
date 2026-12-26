/**
 * The boss intro: one slow breath before a boss wave. The level's own backdrop goes dark and out of
 * focus, mist slides in, and two eyes open. An eclipse brightens behind them, so the boss first
 * shows as a black shape with light along its edge. Then the light reaches its face, the mist
 * parts. As its name is written, the camera stands close to its face (bosscloseup.ts), with the name
 * and one line about who it used to be beside it. Nothing shakes
 * and nothing flashes: every move starts quickly and takes a long time to settle. A tap or a key
 * skips it.
 *
 * Smooth on slow phones: every layer is drawn once into a small canvas (gfx/bossstage.ts), ahead
 * of time with prepare(), and the animations only move and fade those canvases. The boss's own
 * idle motion is copied from ready frames.
 *
 * The timing lives in BOSS_INTRO below so the game and the tests agree on it. The keyframes in
 * style.css read the same numbers through CSS variables.
 */

import type { BossKind } from "../game/battle/enemies";
import {
  CORONA_RADIUS,
  coronaCanvas,
  eyesCanvas,
  glowCanvas,
  gradedSky,
  mistCanvas,
  reflectionCanvas,
  rimCanvas,
} from "../gfx/bossstage";
import { css, mix } from "../gfx/color";
import { BOSS_EYES, FOE_FRAMES, FOE_MARGIN, foeSprite } from "../gfx/foes";
import { closeupReady, drawSway, loadCloseup, nearBoss } from "./bosscloseup";
import { bossLand, bossSparks } from "./bossland";
import { withoutLight } from "./onelight";
import { footLight, ledge, pixelLight, waterLight } from "./pixelstage";
import { T } from "./strings";

/** When each beat of the cutscene happens, in milliseconds from the start. */
export const BOSS_INTRO = {
  /** Two eyes open in the dark. */
  eyes: 500,
  /** The eclipse comes up behind the boss: a black shape with a lit edge. */
  rise: 1250,
  /** The light reaches it. */
  light: 2250,
  /** Its name is written. */
  name: 2750,
  /** The scene sinks back into the dark... */
  out: 5300,
  /** ...and the fight goes on. */
  end: 5950,
  /** With reduced motion: nothing moves, a shorter hold. */
  reducedEnd: 3200,
  /** A tap this soon after the start is ignored, so a tap meant for the field does not skip it. */
  skipGuard: 500,
  /** After this long the cutscene covers the whole screen, so the field need not be drawn. */
  covered: 700,
} as const;

/** The camera moves close this long before the name is written, in milliseconds. */
const NEAR_LEAD = 250;

/** Milliseconds between two frames of the boss's idle motion. */
const FRAME_MS = 110;

export type BossBeat = "start" | "eyes" | "rise" | "light" | "name";

/** The light each boss brings with it: its eclipse, the edge of its shape, and its name line. */
export const BOSS_LIGHT: Record<BossKind, number> = {
  herald: 0xd8384f,
  wisp: 0xa685ff,
  brute: 0xff6a36,
  drake: 0xff8f3a,
  phantom: 0xcdbff5,
  slime: 0x58cfc2,
  witch: 0xb063ee,
  dragon: 0x8fdcff,
};

/** Where each boss comes from, in percent of its size: down from the sky, or up off its knees. */
const ENTRANCE: Record<BossKind, { x: number; y: number }> = {
  herald: { x: 0, y: -7 },
  wisp: { x: 5, y: -10 },
  brute: { x: 0, y: 8 },
  drake: { x: 9, y: 0 },
  phantom: { x: 12, y: -2 },
  slime: { x: 0, y: 16 },
  witch: { x: 6, y: -4 },
  dragon: { x: 8, y: -12 },
};

export interface BossIntroView {
  /** Names the stage the layers are baked for (the level), so prepared layers can be reused. */
  key: string;
  kind: BossKind;
  title: string;
  line: string;
  /** The rule this boss adds, as an omen that does not give the answer away (traits.ts). */
  trait: { name: string; omen: string };
  /** The level's backdrop, drawn far behind. */
  backdrop: HTMLCanvasElement;
  /** The row of the backdrop its ground starts at. */
  ground: number;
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

/** Room around the eyes for their glow, in sprite pixels. */
const GLOW_PAD = 9;

const still = (v: BossIntroView) => foeSprite(v.kind, "boss", 0);
const eyesOf = (v: BossIntroView): HTMLCanvasElement => {
  const s = still(v).canvas;
  const at = BOSS_EYES[v.kind];
  return eyesCanvas(
    s,
    FOE_MARGIN + at.x * (s.width - FOE_MARGIN * 2),
    FOE_MARGIN + at.y * (s.height - FOE_MARGIN * 2),
    BOSS_LIGHT[v.kind],
  );
};

/** Small creatures stay smaller than tall ones, but never too small for the stage. */
const tallness = (h: number): number => Math.min(1, Math.max(0.8, h / 176));

/** The height of the tallest boss, as a share of the window's (--height in style.css). */
const TALLEST = 0.66;
/** How far a boss reaches from the middle to its longer side at most, as a share of the window's width. */
const WIDEST = 0.45;

/**
 * Pixels of the boss's sprite to the height of the window. Every layer is painted on this grid,
 * so the light, the mist and the water have pixels of the same size as the boss.
 */
const rowsOf = (v: BossIntroView): number => {
  const h = still(v).canvas.height;
  return h / (TALLEST * tallness(h));
};

/**
 * The column of the picture that stands in the middle of the window, as a share of its width:
 * halfway between the middle of the body and the middle of the picture, so a long train or a wing
 * does not push the face off center.
 */
const centerOf = (v: BossIntroView): number => (still(v).centerX / still(v).canvas.width + 0.5) / 2;
/** The longer side of the picture from there. */
const sideOf = (center: number): number => Math.max(center, 1 - center);

/** On a window taller than wide the boss is as wide as the window allows. */
const upright = (): boolean => window.innerHeight > window.innerWidth;

/**
 * The size of the eclipse with its light, in sprite pixels: about as high as the window. In a tall
 * window it is a little larger than the boss, and its disc stays inside the window.
 */
const coronaOf = (v: BossIntroView): number => {
  if (!upright()) return rowsOf(v) * 1.04;
  const { width: w, height: h } = still(v).canvas;
  const side = sideOf(centerOf(v));
  const pixel = Math.min(
    (TALLEST * tallness(h) * innerHeight) / h,
    (WIDEST * innerWidth) / side / w,
  );
  return Math.min(Math.max(w, h) * 1.7, (innerWidth * 0.86) / (pixel * CORONA_RADIUS));
};

/** How each layer of the stage is baked. Each one is a small piece of work of its own. */
const LAYERS = {
  sky: (v: BossIntroView) => gradedSky(withoutLight(v.backdrop, v.ground)),
  corona: (v: BossIntroView) => {
    const size = Math.round(coronaOf(v));
    return pixelLight(coronaCanvas(BOSS_LIGHT[v.kind], size), size, size, 9, 0.6);
  },
  mist: (v: BossIntroView) => {
    const w = Math.round(rowsOf(v) * 1.78);
    const h = Math.round(rowsOf(v) * 0.3);
    return pixelLight(mistCanvas(mix(0x8b93b8, BOSS_LIGHT[v.kind], 0.22), w, h), w, h, 5, 0.45);
  },
  water: (v: BossIntroView) =>
    waterLight(BOSS_LIGHT[v.kind], Math.round(rowsOf(v) * 0.8), Math.round(rowsOf(v) * 0.31)),
  rock: (v: BossIntroView) =>
    ledge(BOSS_LIGHT[v.kind], Math.round(still(v).canvas.width * 0.9 + 40), 15),
  pool: (v: BossIntroView) =>
    footLight(BOSS_LIGHT[v.kind], Math.round(rowsOf(v) * 1.1), Math.round(rowsOf(v) * 0.3)),
  eyes: eyesOf,
  glare: (v: BossIntroView) => glowCanvas(eyesOf(v), BOSS_LIGHT[v.kind], GLOW_PAD),
  mirror: (v: BossIntroView) => reflectionCanvas(still(v).canvas, still(v).baseY),
  nearSparks: (v: BossIntroView) => bossSparks(BOSS_LIGHT[v.kind]),
};
type Layer = keyof typeof LAYERS;
/** The baked canvases of one stage. */
type Stage = Record<Layer, HTMLCanvasElement>;
const LAYER_NAMES = Object.keys(LAYERS) as Layer[];

/** The layers belong to a level and to the way the window is held. */
const stageName = (key: string): string => `${key}:${upright() ? "tall" : "wide"}`;

/** Gives a baked canvas its class (one cutscene is on the page at a time, so it can move there). */
function layer(canvas: HTMLCanvasElement, className: string): HTMLCanvasElement {
  canvas.className = className;
  return canvas;
}

/** The boss's name, one element per letter: they come out of the dark from the middle outward. */
function nameOf(title: string): HTMLElement {
  const name = el("h2", "bi-name");
  name.setAttribute("aria-label", title);
  const letters = [...title];
  let word = el("span", "bi-word");
  letters.forEach((ch, i) => {
    if (ch === " ") {
      name.append(word, " ");
      word = el("span", "bi-word");
      return;
    }
    const s = el("span", "bi-letter", ch);
    s.style.setProperty("--i", String(Math.abs(i - (letters.length - 1) / 2)));
    word.append(s);
  });
  name.append(word);
  return name;
}

export class BossIntro {
  private root: HTMLElement | null = null;
  private timers: number[] = [];
  private frames: number | null = null;
  private onDone: (() => void) | null = null;
  private startedAt = 0;
  /** The layers baked so far, for the stage named by `stageKey`. */
  private layers: Partial<Stage> = {};
  /** The black, edge-lit version of each idle frame. */
  private dark: HTMLCanvasElement[] = [];
  /** The boss from close by, once its picture has loaded. */
  private near: HTMLCanvasElement | null = null;
  /** The canvas it moves on, while the second shot is up. */
  private nearLive: CanvasRenderingContext2D | null = null;
  /** What stands behind it, and what is left to paint of that. */
  private land: ReturnType<typeof bossLand> | null = null;
  private landReady = false;
  private stageKey = "";

  constructor(
    private readonly parent: HTMLElement,
    private readonly onBeat: (beat: BossBeat) => void,
  ) {}

  get open(): boolean {
    return this.root !== null;
  }

  /** True while the cutscene covers the whole screen: the field behind it need not be drawn. */
  get covering(): boolean {
    return (
      this.root !== null &&
      performance.now() - this.startedAt >= BOSS_INTRO.covered &&
      !this.root.classList.contains("out")
    );
  }

  /** True when every layer of this stage is already baked. */
  isPrepared(key: string): boolean {
    return (
      this.stageKey === stageName(key) &&
      this.dark.length >= FOE_FRAMES &&
      this.landReady &&
      LAYER_NAMES.every((name) => this.layers[name])
    );
  }

  /** Starts over when the layers on hand belong to another stage. */
  private useStage(view: string): void {
    const key = stageName(view);
    if (this.stageKey === key) return;
    this.stageKey = key;
    this.layers = {};
    this.dark = [];
    this.near = null;
    this.land = null;
    this.landReady = false;
  }

  /**
   * Bakes the next layer ahead of time, so play() starts at once. One layer per call, so a slow
   * phone can spread the work over several free moments instead of one long stall. Returns true
   * once every layer is ready.
   */
  prepare(view: BossIntroView): boolean {
    this.useStage(view.key);
    // Without the picture (a slow network) the card stays with its first shot.
    if (!this.near && closeupReady(view.kind)) {
      this.near = nearBoss(view.kind, BOSS_LIGHT[view.kind], upright());
      return this.isPrepared(view.key);
    }
    const next = LAYER_NAMES.find((name) => !this.layers[name]);
    if (next) this.layers[next] = LAYERS[next](view);
    else if (this.dark.length < FOE_FRAMES) {
      const lit = foeSprite(view.kind, "boss", this.dark.length).canvas;
      this.dark.push(rimCanvas(lit, BOSS_LIGHT[view.kind]));
    } else if (!this.landReady) {
      this.land ??= bossLand(BOSS_LIGHT[view.kind], upright());
      this.landReady = this.land.steps.next().done === true;
    }
    return this.isPrepared(view.key);
  }

  play(view: BossIntroView, onDone: () => void): void {
    this.finish(false);
    // Whatever was not baked ahead of time is baked now. The canvases are kept afterwards: a
    // retry of the level shows the same ones again.
    while (!this.prepare(view));
    const stage = this.layers as Stage;
    this.onDone = onDone;
    this.startedAt = performance.now();

    const root = el("div", "boss-intro");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", `${T.bossTag}: ${view.title}`);
    if (view.reduced) root.classList.add("reduced");

    const { figure, draw, w, h, baseY } = this.buildFigure(view, stage);
    const vars: Record<string, string> = {
      "--accent": css(BOSS_LIGHT[view.kind]),
      "--ratio": String(w / h),
      "--tall": String(tallness(h)),
      "--rows": String(h),
      "--mist-w": String(stage.mist.width),
      "--mist-h": String(stage.mist.height),
      "--light-w": String(stage.water.width),
      "--light-h": String(stage.water.height),
      "--corona": String(stage.corona.width),
      "--pool-w": String(stage.pool.width),
      "--pool-h": String(stage.pool.height),
      "--rock-w": String(stage.rock.width),
      "--rock-h": String(stage.rock.height),
      "--center": String(centerOf(view)),
      "--side": String(sideOf(centerOf(view))),
      "--base": String(1 - baseY / h),
      "--from-x": `${ENTRANCE[view.kind].x}%`,
      "--from-y": `${ENTRANCE[view.kind].y}%`,
    };
    for (const beat of ["eyes", "rise", "light", "name", "end"] as const)
      vars[`--${beat}`] = `${BOSS_INTRO[beat]}ms`;
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);

    // Three strips of the same mist: behind the boss, around its feet, and close to the camera.
    const url = stage.mist.toDataURL();
    const mist = (depth: string): HTMLElement => {
      const strip = el("div", `bi-mist ${depth}`);
      const slide = el("div", "bi-slide");
      slide.style.backgroundImage = `url(${url})`;
      strip.append(slide);
      return strip;
    };
    const ash = el("div", "bi-ash");
    for (let i = 0; i < 12; i++) {
      const a = el("i", "");
      a.style.left = `${(i * 53 + 7) % 100}%`;
      a.style.top = `${(i * 31) % 70}%`;
      a.style.animationDelay = `${-((i * 1.37) % 7)}s`;
      a.style.animationDuration = `${6 + (i % 4) * 1.3}s`;
      ash.append(a);
    }
    const scene = el("div", "bi-scene");
    scene.append(
      layer(stage.sky, "bi-sky"),
      layer(stage.corona, "bi-corona"),
      el("div", "bi-water"),
      layer(stage.water, "bi-shine"),
      mist("back"),
      layer(stage.pool, "bi-pool"),
      layer(stage.rock, "bi-rock"),
      figure,
      mist("feet"),
      ash,
      mist("front"),
    );
    const card = el("div", "bi-card");
    card.append(
      el("span", "bi-rule"),
      nameOf(view.title),
      el("p", "bi-line", view.line),
      el("p", "bi-trait", view.trait.omen),
    );
    root.append(scene, el("div", "bi-vignette"), card, el("div", "bi-skip", T.bossSkip));

    root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.skip();
    });
    this.parent.append(root);
    this.root = root;
    if (this.near) this.addNear(root, card, stage, this.near);
    else
      // The picture may still arrive while the first shot runs.
      void loadCloseup(view.kind).then(() => {
        const late = performance.now() - this.startedAt > BOSS_INTRO.name - NEAR_LEAD;
        if (this.root !== root || late || !closeupReady(view.kind)) return;
        this.near = nearBoss(view.kind, BOSS_LIGHT[view.kind], upright());
        this.addNear(root, card, stage, this.near);
      });
    // Start the animations on the next frame, so every layer begins from its first keyframe.
    requestAnimationFrame(() => root.classList.add("play"));
    this.onBeat("start");

    const at = (ms: number, fn: () => void): void => {
      this.timers.push(window.setTimeout(fn, ms));
    };
    if (view.reduced) {
      at(BOSS_INTRO.eyes, () => this.onBeat("name"));
      at(BOSS_INTRO.reducedEnd, () => this.finish(true));
      return;
    }
    let frame = 0;
    this.frames = window.setInterval(() => {
      const since = performance.now() - this.startedAt;
      // Each shot moves only while it is seen.
      if (this.nearLive && this.near && since > BOSS_INTRO.name - NEAR_LEAD)
        drawSway(this.nearLive, this.near, since / 1000);
      if (!this.nearLive || since < BOSS_INTRO.name + NEAR_LEAD) draw(++frame);
    }, FRAME_MS);
    for (const beat of ["eyes", "rise", "light", "name"] as const)
      at(BOSS_INTRO[beat], () => this.onBeat(beat));
    at(BOSS_INTRO.out, () => root.classList.add("out"));
    at(BOSS_INTRO.end, () => this.finish(true));
  }

  /** Puts the second shot between the first one and the words. */
  private addNear(root: HTMLElement, card: HTMLElement, stage: Stage, boss: HTMLCanvasElement) {
    root.classList.add("close");
    const near = el("div", "bi-near");
    const live = el("canvas", "bi-near-boss");
    [live.width, live.height] = [boss.width, boss.height];
    this.nearLive = live.getContext("2d");
    this.nearLive?.drawImage(boss, 0, 0);
    near.append(
      layer(this.land!.canvas, "bi-near-sky"),
      live,
      layer(stage.nearSparks, "bi-near-sparks"),
    );
    // Animations count from now, so a shot that comes in late waits for less.
    const since = this.startedAt ? performance.now() - this.startedAt : 0;
    near.style.setProperty("--cut", `${Math.max(0, BOSS_INTRO.name - NEAR_LEAD - since)}ms`);
    root.insertBefore(near, card);
  }

  /** The boss itself: its reflection, the black shape, the lit sprite, and its eyes on top. */
  private buildFigure(view: BossIntroView, stage: Stage) {
    const { canvas, baseY } = still(view);
    const { width: w, height: h } = canvas;
    const figure = el("div", "bi-figure");
    const lit = el("canvas", "bi-lit");
    const dark = el("canvas", "bi-dark");
    for (const c of [lit, dark]) {
      c.width = w;
      c.height = h;
    }
    const glare = layer(stage.glare, "bi-glare");
    glare.style.left = `${(-GLOW_PAD / w) * 100}%`;
    glare.style.top = `${(-GLOW_PAD / h) * 100}%`;
    glare.style.width = `${((w + GLOW_PAD * 2) / w) * 100}%`;
    glare.style.height = `${((h + GLOW_PAD * 2) / h) * 100}%`;
    figure.append(layer(stage.mirror, "bi-mirror"), dark, lit, glare, layer(stage.eyes, "bi-eyes"));
    const litCtx = lit.getContext("2d");
    const darkCtx = dark.getContext("2d");
    const draw = (frame: number): void => {
      litCtx?.clearRect(0, 0, w, h);
      litCtx?.drawImage(foeSprite(view.kind, "boss", frame).canvas, 0, 0);
      darkCtx?.clearRect(0, 0, w, h);
      darkCtx?.drawImage(this.dark[frame % FOE_FRAMES]!, 0, 0);
    };
    draw(0);
    return { figure, draw, w, h, baseY };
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
    if (this.frames !== null) window.clearInterval(this.frames);
    this.frames = null;
    this.nearLive = null;
    this.root?.remove();
    this.root = null;
    const done = this.onDone;
    this.onDone = null;
    if (report) done?.();
  }
}
