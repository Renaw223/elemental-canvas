import { PARTY } from "../game/party/characters";
import type { Act, Speaker, StoryLine } from "../game/campaign/script";
import { THEME, cssColor } from "../gfx/palette";
import { withoutLight } from "./onelight";
import { onGrid } from "./results";
import { actsOf, bodyOf, lidsOf, pose, poseOf, stageOf, type Moment } from "./storyacting";
import { GROUND_ROWS, paintStage, type StageView } from "./resultsstage";
import { shrine } from "./storyshrine";
import { airOf, lightLand, paintLand, type Land } from "./storyland";
import {
  FLOOR_ROWS,
  grassTone,
  paintFloor,
  paintSlab,
  paintSparks,
  type Standing,
} from "./storyground";
import {
  backLight,
  enter,
  headAt,
  lightHeight,
  lumi,
  openingCast,
  paintLight,
  underLight,
  type Cast,
  type Side,
} from "./storystage";
import { T } from "./strings";

/** The name and the color of a speaker. */
function lookOf(who: Speaker): { name: string; color: number } {
  if (who === "lumi") return { name: "Lumi", color: THEME.ui.gold };
  if (who === "herald") return { name: "The Herald", color: THEME.rose };
  if (who === "orin") return { name: "Orin", color: 0xc9a27a };
  const hero = PARTY.find((c) => c.id === who)!;
  return { name: hero.name, color: hero.tone.main };
}

/** The Herald stands almost twice as tall as the party, so his scenes are framed for him. */
const isTall = (who: Speaker): boolean => who === "herald" || who === "orin";

/** One picture the light of a speaker falls on. The same key always gives the same picture. */
interface Piece {
  key: string;
  canvas: HTMLCanvasElement;
  /** The row and the column of the canvas the picture begins in. */
  top: number;
  left?: number;
  /** Not seen at once: a person a breath later, or on the way into a pose. */
  later?: true;
  /** The first half of the work, if it can be done ahead: false once it is done. */
  first?: () => boolean;
  paint: () => ImageData | null;
}

/** What one of the people is doing: the pictures of it by their keys, and the one that is seen. */
interface Playing {
  who: Exclude<Speaker, "lumi">;
  act: Act;
  canvas: HTMLCanvasElement;
  keys: Record<Moment, string>;
  since: number;
  seen: string;
}

const MOMENTS: readonly Moment[] = ["held", "breath", "half"];

/** The beats of the people, in milliseconds: how often they are looked at, how long the way into a pose
 * takes, a breath of the one who speaks and of the one who listens, and the time between two blinks. */
const BEAT = { tick: 70, half: 130, speaks: 700, listens: 1100, blink: 3700, shut: 140 } as const;

/** How many rows of the land, the sky and the ground are painted in one go. */
const BAND = 48;

/** The pause between two pieces that are painted ahead, in milliseconds: a few frames go by. */
const AHEAD = 40;

/** The row of ground the shrine stands on, a little behind the people. */
const SHRINE_ROW = 5;

/** How fast the words appear, in milliseconds: a letter, and the breath after a comma or a stop. */
const PACE = { letter: 22, comma: 130, stop: 260 } as const;

/** The wait after showing `text` up to `shown` letters. */
export function typingDelay(text: string, shown: number): number {
  if (shown >= text.length) return 0;
  const last = text[shown - 1] ?? "";
  // A full stop inside an ellipsis runs on; the pause comes after the last one.
  if (".?!".includes(last) && last !== "" && text[shown] === " ") return PACE.stop;
  if (last === ",") return PACE.comma;
  return PACE.letter;
}

/**
 * The story scenes between fights, staged like a quiet film: two people stand in the level's world,
 * the one who speaks in the light, and the words are written out at the pace of speech in a box that
 * points at them. A tap, Space, or Enter finishes the line or moves on; Skip ends the scene.
 */
export class StoryDialog {
  private readonly root: HTMLElement;
  private readonly world: HTMLElement;
  private readonly box: HTMLElement;
  /** The stone under the words. */
  private readonly slab: HTMLCanvasElement;
  private readonly nameTag: HTMLElement;
  private readonly text: HTMLElement;
  private lines: readonly StoryLine[] = [];
  private index = 0;
  private shown = 0;
  private timer: number | null = null;
  private speaker: Speaker | null = null;
  private onDone: () => void = () => {};
  private cast: Cast = { left: null, right: null };
  /** Pictures of this scene that are already painted, by what they show and where the light is. */
  private painted = new Map<string, ImageData>();
  /** Runs while the pictures for the next speaker are painted. */
  private ahead: number | null = null;
  private readonly figures: Record<Side, HTMLElement>;
  /** The people of this scene, each on a canvas of their own, and what they are doing. */
  private people = new Map<Speaker, HTMLCanvasElement>();
  private playing: Playing[] = [];
  private beat: number | null = null;
  /** The layer with the light behind the speaker, and where the sky is open for it. */
  private light: HTMLCanvasElement | null = null;
  private sky = new Uint8Array(0);
  /** The ground in front of the scene, the color of its grass, and the shrine that stands on it. */
  private floor: HTMLCanvasElement | null = null;
  private sparks: HTMLCanvasElement | null = null;
  private tone: readonly number[] = [0, 0, 0];
  private tower: ImageData | null = null;
  private towerArt: HTMLCanvasElement | null = null;
  /** The painted world, and its pixels before the light behind the speaker falls on them. */
  private scene: HTMLCanvasElement | null = null;
  private land: Land | null = null;

  constructor(
    parent: HTMLElement,
    /** The world the scene takes place in. */
    private readonly place: () => StageView,
    /** Called for every line as it appears, for sound. */
    private readonly onLine: (line: StoryLine) => void = () => {},
  ) {
    this.root = document.createElement("div");
    this.root.className = "story";
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");

    this.world = document.createElement("div");
    this.world.className = "story-world";
    const figure = (side: Side): HTMLElement => {
      const f = document.createElement("div");
      f.className = `story-figure ${side}`;
      return f;
    };
    this.figures = { left: figure("left"), right: figure("right") };
    this.slab = document.createElement("canvas");
    this.slab.className = "story-slab";

    const box = document.createElement("div");
    box.className = "story-box";
    this.box = box;
    this.nameTag = document.createElement("div");
    this.nameTag.className = "story-name";
    this.text = document.createElement("p");
    this.text.className = "story-text";
    const next = document.createElement("div");
    next.className = "story-next";
    next.textContent = T.storyNext;
    box.append(this.slab, this.nameTag, this.text, next);

    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "story-skip";
    skip.textContent = T.storySkip;
    skip.addEventListener("click", (e) => {
      e.stopPropagation();
      this.finish();
    });

    this.root.append(this.world, box, skip);
    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.advance();
    });
    parent.append(this.root);
    // Turning a phone moves the figures, so the light has to follow.
    window.addEventListener("resize", () => this.open && this.shine());
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** Plays the lines in order, then calls onDone. With no lines it calls onDone right away. */
  play(lines: readonly StoryLine[], onDone: () => void): void {
    this.lines = lines;
    this.onDone = onDone;
    this.index = 0;
    this.speaker = null;
    if (lines.length === 0) {
      onDone();
      return;
    }
    this.root.hidden = false;
    this.root.classList.toggle(
      "tall",
      lines.some((line) => isTall(line.who)),
    );
    // Where the Herald speaks the day goes out, until he takes the mask off.
    const speaks = (who: Speaker): boolean => lines.some((line) => line.who === who);
    this.setStage(speaks("herald") && !speaks("orin"));
    this.figures.left.replaceChildren();
    this.figures.right.replaceChildren();
    this.cast = { left: null, right: null };
    this.stand(openingCast(lines));
    this.showLine();
  }

  /** Finishes the line being typed, or moves to the next one. */
  advance(): void {
    if (!this.open) return;
    const line = this.lines[this.index];
    if (line && this.shown < line.text.length) {
      this.shown = line.text.length;
      this.text.textContent = line.text;
      this.stopTyping();
      return;
    }
    this.index++;
    if (this.index >= this.lines.length) this.finish();
    else this.showLine();
  }

  /** Ends the scene at once. */
  finish(): void {
    if (!this.open) return;
    this.stopTyping();
    if (this.ahead !== null) window.clearTimeout(this.ahead);
    this.ahead = null;
    if (this.beat !== null) window.clearInterval(this.beat);
    this.beat = null;
    this.root.hidden = true;
    const done = this.onDone;
    this.onDone = () => {};
    done();
  }

  private showLine(): void {
    const line = this.lines[this.index]!;
    const look = lookOf(line.who);
    this.root.style.setProperty("--speaker", cssColor(look.color));
    if (line.who !== this.speaker) {
      this.stand(enter(this.cast, line.who, this.speaker));
      this.speaker = line.who;
      const side: Side = this.cast.left === line.who ? "left" : "right";
      this.root.dataset.side = side;
      this.root.dataset.who = line.who;
      this.nameTag.textContent = look.name;
      for (const s of ["left", "right"] as const)
        this.figures[s].classList.toggle("speaks", s === side);
    }
    this.shine();
    this.beat ??= window.setInterval(() => this.act(), BEAT.tick);
    this.ahead ??= window.setTimeout(() => this.prepare(), AHEAD);

    this.shown = 0;
    this.text.textContent = "";
    this.stopTyping();
    this.root.classList.add("typing");
    const type = (): void => {
      this.shown++;
      this.text.textContent = line.text.slice(0, this.shown);
      if (this.shown >= line.text.length) this.stopTyping();
      else this.timer = window.setTimeout(type, typingDelay(line.text, this.shown));
    };
    this.timer = window.setTimeout(type, PACE.letter);
    this.onLine(line);
  }

  /** Paints the world of the scene. The ground is where the figures stand. */
  private setStage(grim: boolean): void {
    this.painted.clear();
    this.people.clear();
    this.playing = [];
    const { backdrop, ground } = this.place();
    // The light behind the speaker is the only one: the level's own sun or moon is out.
    const view = { backdrop: withoutLight(backdrop, ground), ground };
    const { scene, sky } = paintStage(view, grim ? "grim" : "story");
    const light = document.createElement("canvas");
    light.width = scene.width;
    light.height = scene.height;
    this.light = light;
    this.scene = scene;
    this.tone = grassTone(backdrop, ground, grim);
    const world = scene.getContext("2d")?.getImageData(0, 0, scene.width, scene.height);
    this.land = world ? paintLand(world, sky, ground, this.tone) : null;
    this.sky = this.land ? airOf(this.land) : new Uint8Array(0);
    const floor = document.createElement("canvas");
    floor.width = scene.width;
    floor.height = FLOOR_ROWS;
    this.floor = floor;
    const sparks = document.createElement("canvas");
    sparks.width = scene.width;
    sparks.height = scene.height * 2;
    this.sparks = sparks;
    const tower = shrine(grim);
    this.towerArt = tower;
    this.tower = tower.getContext("2d")?.getImageData(0, 0, tower.width, tower.height) ?? null;
    const layer = (canvas: HTMLCanvasElement, name: string): HTMLCanvasElement => {
      canvas.className = "";
      onGrid(canvas).classList.add("story-layer", name);
      return canvas;
    };
    this.world.replaceChildren(
      layer(scene, "scene"),
      layer(light, "scene"),
      layer(floor, "floor"),
      layer(tower, "shrine"),
      layer(sparks, "sparks"),
      this.figures.left,
      this.figures.right,
    );
  }

  /** The canvas one of the cast is drawn on. */
  private person(who: Speaker): HTMLCanvasElement {
    let canvas = this.people.get(who);
    if (!canvas) {
      if (who === "lumi") canvas = lumi();
      else {
        canvas = document.createElement("canvas");
        ({ w: canvas.width, h: canvas.height } = stageOf(who));
      }
      this.people.set(who, onGrid(canvas));
    }
    return canvas;
  }

  /** Brings the cast onto the stage. Whoever already stands there stays. */
  private stand(cast: Cast): void {
    for (const side of ["left", "right"] as const) {
      const who = cast[side];
      if (who === this.cast[side]) continue;
      this.figures[side].replaceChildren(...(who ? [this.person(who)] : []));
      this.figures[side].dataset.who = who ?? "";
    }
    this.cast = cast;
  }

  /** Puts the light behind the one who speaks, and its shine on everything around them. */
  private shine(): void {
    const line = this.lines[this.index];
    if (!line || !this.speaker) return;
    const before = this.playing;
    this.playing = [];
    for (const piece of this.pieces(line, this.cast, this.playing)) {
      if (piece.later) continue;
      const image = this.painted.get(piece.key) ?? this.paint(piece);
      const { canvas, top, left } = piece;
      // The people change their pose on the beat, or a picture halfway would be missed.
      if (!image || left !== undefined) continue;
      // The stone of the words is as large as its box.
      if (canvas === this.slab) [canvas.width, canvas.height] = [image.width, image.height];
      canvas.getContext("2d")?.putImageData(image, 0, top);
    }
    for (const one of this.playing) {
      const old = before.find(({ canvas }) => canvas === one.canvas);
      // Whoever goes on doing the same does not begin again.
      if (old && old.act === one.act) one.since = old.since;
      // Somebody who comes in is there at once, in the pose they hold.
      else if (!old) one.since = -Infinity;
    }
    this.act();
    if (this.sparks)
      paintSparks(this.sparks, this.lightX(this.speaker, this.cast), lookOf(this.speaker).color);
  }

  /** Shows everyone as they are at this moment: on the way into a pose, breathing, or with the eyes shut. */
  private act(): void {
    const now = performance.now();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.playing.forEach((one, n) => {
      const { who, act, canvas, keys, since } = one;
      const speaks = who === this.speaker;
      const breath = Math.floor((now + n * 400) / (speaks ? BEAT.speaks : BEAT.listens)) % 2;
      const moment: Moment = now - since < BEAT.half ? "half" : breath ? "breath" : "held";
      const shut = !calm && moment === "held" && (now + n * 1700) % BEAT.blink < BEAT.shut;
      const key = calm || !this.painted.has(keys[moment]) ? keys.held : keys[moment];
      const seen = key + (shut && lidsOf(who, act) ? "shut" : "");
      const image = this.painted.get(key);
      const ctx = canvas.getContext("2d");
      if (seen === one.seen || !image || !ctx) return;
      one.seen = seen;
      const pose = poseOf(who, act, key === keys.held ? "held" : moment);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.putImageData(image, pose.left, pose.top);
      if (seen !== key) this.shut(ctx, who, act);
    });
  }

  /** Lays the lids over the eyes of a hero. */
  private shut(ctx: CanvasRenderingContext2D, who: Speaker, act: Act): void {
    const lids = lidsOf(who, act);
    if (!lids) return;
    const { left, top, width: w, height: h, px } = lids;
    const under = ctx.getImageData(left, top, w, h);
    const to = new Uint32Array(under.data.buffer);
    px.forEach((v, k) => v && (to[k] = v));
    ctx.putImageData(under, left, top);
  }

  private paint({ key, paint }: Piece): ImageData | null {
    const image = paint();
    if (image) this.painted.set(key, image);
    return image;
  }

  /**
   * While a line is read, the pictures for the next one who speaks are painted, a small piece at a
   * time, so the light changes without a halt.
   */
  private prepare(): void {
    if (this.ahead !== null) window.clearTimeout(this.ahead);
    this.ahead = null;
    const now = this.lines[this.index];
    if (!now || !this.open) return;
    // First what is left of this line, then the next ones, until somebody else has spoken.
    let [cast, spoke, piece]: [Cast, Speaker, Piece | undefined] = [this.cast, now.who, undefined];
    for (const line of this.lines.slice(this.index)) {
      if (line.who !== spoke) cast = enter(cast, line.who, spoke);
      piece = this.pieces(line, cast).find(({ key }) => !this.painted.has(key));
      if (piece || line.who !== now.who) break;
      spoke = line.who;
    }
    const more = piece !== undefined && (piece.first?.() || this.paint(piece) !== null);
    if (more) this.ahead = window.setTimeout(() => this.prepare(), AHEAD);
  }

  /** The column of the scene the light stands in when `who` speaks. */
  private lightX(who: Speaker, cast: Cast): number {
    return this.column(this.figures[cast.left === who ? "left" : "right"], "--x") + headAt(who);
  }

  /** The column of the scene a thing stands in, `name` pixels from the middle. */
  private column(el: HTMLElement, name: string): number {
    return (this.scene?.width ?? 0) / 2 + Number(getComputedStyle(el).getPropertyValue(name));
  }

  /** How many painted pixels below the horizon of the ground a person stands. */
  private feetRow(side: Side): number {
    const px = parseFloat(getComputedStyle(this.root).getPropertyValue("--px"));
    const horizon = this.floor?.getBoundingClientRect().top ?? 0;
    return Math.round((this.figures[side].getBoundingClientRect().bottom - horizon) / px);
  }

  /**
   * Everything the light of a speaker falls on while they say `line`, each with the way to paint it. What the
   * people do goes into `playing`.
   */
  private pieces(line: StoryLine, cast: Cast, playing: Playing[] = []): Piece[] {
    const speaker = line.who;
    const { scene, land, light, sky, floor, tower, towerArt, tone } = this;
    if (!scene || !land || !light || !floor || !tower || !towerArt) return [];
    const { color } = lookOf(speaker);
    const x = this.lightX(speaker, cast);
    const feet = this.feetRow(cast.left === speaker ? "left" : "right");
    const y = scene.height - GROUND_ROWS + feet - lightHeight(speaker);
    const shrineX = this.column(this.root, "--shrine");
    const pieces: Piece[] = [];
    // Where the light stands and what color it has decides about all of them.
    const add = (
      canvas: HTMLCanvasElement,
      what: string,
      paint: () => ImageData | null,
      top = 0,
    ): void => void pieces.push({ key: [what, x, y, color, top].join(), canvas, top, paint });
    const bands = (
      canvas: HTMLCanvasElement,
      what: string,
      rows: number,
      paint: (from: number, to: number) => ImageData,
    ): void => {
      for (let from = 0; from < rows; from += BAND)
        add(canvas, what, () => paint(from, Math.min(rows, from + BAND)), from);
    };
    const acts = actsOf(line, cast);
    const people: Standing[] = [{ picture: tower, cx: shrineX, feet: SHRINE_ROW, mirrored: false }];
    for (const side of ["left", "right"] as const) {
      const who = cast[side];
      // Lumi is light: none falls on it, and it throws no shadow.
      if (!who || who === "lumi") continue;
      const toward = who === speaker ? 0 : side === "left" ? 1 : -1;
      // Everyone faces left in their picture. On the left they are mirrored (style.css), and so is the light.
      const mirrored = side === "left";
      const from = mirrored ? -toward : toward;
      const canvas = this.person(who);
      const act = acts[side];
      const keys = {} as Playing["keys"];
      for (const moment of MOMENTS) {
        // There is no way into standing still.
        if (moment === "half" && act === "rest") {
          keys.half = keys.held;
          continue;
        }
        const paint = (): ImageData => {
          const { px, width, height, top } = poseOf(who, act, moment);
          const clean = new ImageData(new Uint8ClampedArray(px.slice().buffer), width, height);
          return underLight(clean, color, from, canvas.height - top - height, bodyOf(who).height);
        };
        const key = [who, act, moment, from, color].join();
        keys[moment] = key;
        const first = (): boolean => pose(who, act, moment);
        const piece: Piece = { key, canvas, top: 0, left: 0, first, paint };
        pieces.push(moment === "held" ? piece : { ...piece, later: true });
      }
      playing.push({ who, act, canvas, keys, since: performance.now(), seen: "" });
      const { px, width, height } = bodyOf(who);
      const cx = this.column(this.figures[side], "--x");
      const picture = { width, height, data: new Uint8ClampedArray(px.buffer) } as ImageData;
      people.push({ picture, cx, feet: this.feetRow(side), mirrored });
    }

    // The hills, the trees and the ruins; the shrine; the sky; the ground with the shadows.
    const rows = sky.length / scene.width;
    bands(scene, "land", rows, (from, to) => lightLand(land, x, y, color, 0.9, from, to));
    const { width: w, height: h, data } = tower;
    const [left, top] = [shrineX - w / 2, scene.height - GROUND_ROWS + SHRINE_ROW - h];
    const open = (cx: number, cy: number): boolean =>
      cx < 0 || cx >= w || cy < 0 || cy >= h || data[(cy * w + cx) * 4 + 3]! < 128;
    add(towerArt, `shrine${shrineX}`, () =>
      backLight(tower, h, open, x - left, y - top, color, 0.86),
    );
    bands(light, "light", rows, (from, to) => paintLight(scene.width, sky, x, y, color, from, to));
    const where = people.map((one) => one.cx + (one.mirrored ? "m" : "")).join();
    const who = [cast.left, cast.right].join();
    bands(floor, `floor${where}${who}`, FLOOR_ROWS, (from, to) =>
      paintFloor(scene.width, tone, color, x, people, from, to),
    );

    // The stone under the words, with its peak toward the speaker.
    const style = getComputedStyle(this.root);
    const [px, bit] = ["--px", "--bit"].map((name) => parseFloat(style.getPropertyValue(name)));
    const box = this.box.getBoundingClientRect();
    const [sw, sh] = [Math.round(box.width / bit!), Math.round(box.height / bit!)];
    const at = window.innerWidth / 2 + (x - scene.width / 2) * px!;
    const point = Math.max(20, Math.min(sw - 20, Math.round((at - box.left) / bit!)));
    add(this.slab, ["slab", sw, sh, point].join(), () => {
      const slab = document.createElement("canvas");
      paintSlab(slab, sw, sh, color, tone, point);
      return slab.getContext("2d")?.getImageData(0, 0, sw, sh) ?? null;
    });
    return pieces;
  }

  private stopTyping(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.root.classList.remove("typing");
  }
}
