/**
 * The boss intro: a short cutscene before a boss wave, built like a paper theater (a 2.5D
 * diorama). Flat layers stand at different depths in one CSS 3D scene: the level's own backdrop
 * far away, turning rays of light, a floor plane tilted back in perspective, the boss in the
 * middle, and drifting motes close to the camera. The camera dollies in and turns a little, so
 * the near layers slide past the far ones (parallax). The boss rises as a dark silhouette, lands
 * with a shake, lights up, and its name card slides in. A tap or a key skips it.
 *
 * The timing lives in BOSS_INTRO below so the game and the tests agree on it.
 */

import { T } from "./strings";

/** When each beat of the cutscene happens, in milliseconds from the start. */
export const BOSS_INTRO = {
  /** The boss starts to rise out of the dark. */
  rise: 450,
  /** It lands: shake, flash, dust. */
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
} as const;

export type BossBeat = "start" | "rise" | "land" | "name";

export interface BossIntroView {
  title: string;
  line: string;
  /** The rule this boss adds and what to do about it (traits.ts). */
  trait: { name: string; tip: string };
  /** The boss sprite (it is copied, so a cached sprite stays untouched). */
  sprite: HTMLCanvasElement;
  /** The level's backdrop, drawn far behind. */
  backdrop: HTMLCanvasElement;
  /** Floor colors of the stage: near (grass) and far (dirt). */
  floor: [string, string];
  /** The glow of the boss and its rays. */
  accent: string;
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

/** A copy of a canvas, so the cutscene can put it on the page without moving the original. */
function copyCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  c.getContext("2d")?.drawImage(src, 0, 0);
  return c;
}

export class BossIntro {
  private root: HTMLElement | null = null;
  private timers: number[] = [];
  private onDone: (() => void) | null = null;
  private startedAt = 0;

  constructor(
    private readonly parent: HTMLElement,
    private readonly onBeat: (beat: BossBeat) => void,
  ) {}

  get open(): boolean {
    return this.root !== null;
  }

  play(view: BossIntroView, onDone: () => void): void {
    this.finish(false);
    this.onDone = onDone;
    this.startedAt = performance.now();

    const root = el("div", "boss-intro");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", `${T.bossTag}: ${view.title}`);
    root.style.setProperty("--accent", view.accent);
    root.style.setProperty("--floor-near", view.floor[0]);
    root.style.setProperty("--floor-far", view.floor[1]);
    if (view.reduced) root.classList.add("reduced");

    // The diorama: every layer sits at its own depth inside one 3D world.
    const camera = el("div", "bi-camera");
    const world = el("div", "bi-world");
    const sky = copyCanvas(view.backdrop);
    sky.className = "bi-sky";
    const rays = el("div", "bi-rays");
    const floor = el("div", "bi-floor");
    const stand = el("div", "bi-stand");
    const shadow = el("div", "bi-shadow");
    const boss = copyCanvas(view.sprite);
    boss.className = "bi-boss";
    const dust = el("div", "bi-dust");
    for (let i = 0; i < 14; i++) {
      const d = el("span", "bi-puff");
      const side = i % 2 ? 1 : -1;
      d.style.setProperty("--dx", `${side * (20 + ((i * 37) % 60))}px`);
      d.style.setProperty("--dy", `${-10 - ((i * 23) % 40)}px`);
      d.style.setProperty("--s", `${0.6 + ((i * 13) % 10) / 10}`);
      dust.append(d);
    }
    stand.append(shadow, boss, dust);
    const motes = el("div", "bi-motes");
    for (let i = 0; i < 18; i++) {
      const m = el("span", "bi-mote");
      m.style.left = `${(i * 53) % 100}%`;
      m.style.top = `${20 + ((i * 31) % 70)}%`;
      m.style.animationDelay = `${-((i * 0.37) % 3)}s`;
      motes.append(m);
    }
    world.append(sky, rays, floor, stand, motes);
    camera.append(world);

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
    root.append(camera, bars, flash, card, skip);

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

  /** Removes the cutscene. `report` calls the callback (false when a new one replaces it). */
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
