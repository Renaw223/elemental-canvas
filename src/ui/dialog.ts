import { PARTY } from "../game/party/characters";
import type { Speaker, StoryLine } from "../game/campaign/script";
import { THEME, cssColor } from "../gfx/palette";
import { withoutLight } from "./onelight";
import { onGrid } from "./results";
import { GROUND_ROWS, paintStage, type StageView } from "./resultsstage";
import {
  FEET_ROW,
  FLOOR_ROWS,
  paintFloor,
  paintSlab,
  paintSparks,
  type Standing,
} from "./storyground";
import {
  backLight,
  enter,
  figureOf,
  lightHeight,
  openingCast,
  openMap,
  paintLight,
  shrine,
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

/** The row of ground the shrine stands on, a little behind the people. */
const SHRINE_ROW = 5;

/** The color of the level's grass in the dusk of a story scene. */
function grassTone(backdrop: HTMLCanvasElement, ground: number, grim: boolean): number[] {
  const d = backdrop.getContext("2d")?.getImageData(0, ground + 1, backdrop.width, 2).data;
  if (!d) return [40, 50, 50];
  const sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k]! += d[i + k]!;
  const dusk = grim ? [0.52, 0.42, 0.56] : [0.52, 0.56, 0.72];
  return sum.map((v, k) => (v / (d.length / 4)) * dusk[k]!);
}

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
  /** Pictures of this scene that are already painted, by who speaks and who stands where. */
  private painted = new Map<string, ImageData>();
  private readonly figures: Record<Side, HTMLElement>;
  /** The pictures of the people before any light falls on them. */
  private clean: Record<Side, (readonly [HTMLCanvasElement, ImageData])[]> = {
    left: [],
    right: [],
  };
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
  private sceneClean: ImageData | null = null;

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
      this.shine();
    }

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
    const { backdrop, ground } = this.place();
    // The light behind the speaker is the only one: the level's own sun or moon is out.
    const view = { backdrop: withoutLight(backdrop, ground), ground };
    const { scene, sky } = paintStage(view, grim ? "grim" : "story");
    const light = document.createElement("canvas");
    light.width = scene.width;
    light.height = scene.height;
    this.light = light;
    this.sky = openMap(sky, scene.width);
    this.scene = scene;
    this.sceneClean = scene.getContext("2d")?.getImageData(0, 0, scene.width, scene.height) ?? null;
    const floor = document.createElement("canvas");
    floor.width = scene.width;
    floor.height = FLOOR_ROWS;
    this.floor = floor;
    const sparks = document.createElement("canvas");
    sparks.width = scene.width;
    sparks.height = scene.height * 2;
    this.sparks = sparks;
    this.tone = grassTone(backdrop, ground, grim);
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

  /** Brings the cast onto the stage. Whoever already stands there stays. */
  private stand(cast: Cast): void {
    for (const side of ["left", "right"] as const) {
      const who = cast[side];
      if (who === this.cast[side]) continue;
      const pictures = who ? figureOf(who).map((c) => onGrid(c)) : [];
      this.figures[side].replaceChildren(...pictures);
      this.clean[side] = pictures.flatMap((c) => {
        const image = c.getContext("2d")?.getImageData(0, 0, c.width, c.height);
        return image ? [[c, image] as const] : [];
      });
      this.figures[side].dataset.who = who ?? "";
    }
    this.cast = cast;
  }

  /** Puts the light behind the one who speaks, and its shine on the edges of both people. */
  private shine(): void {
    if (!this.light || !this.speaker) return;
    const color = lookOf(this.speaker).color;
    for (const side of ["left", "right"] as const) {
      const who = this.cast[side];
      if (!who || who === "lumi") continue;
      const toward = who === this.speaker ? 0 : side === "left" ? 1 : -1;
      // A hero on the right is drawn mirrored (style.css), and so is the light on them.
      const mirrored = side === "right" && !isTall(who);
      for (const [canvas, clean] of this.clean[side])
        canvas
          .getContext("2d")
          ?.putImageData(underLight(clean, color, mirrored ? -toward : toward), 0, 0);
    }
    const style = getComputedStyle(
      this.figures[this.cast.left === this.speaker ? "left" : "right"],
    );
    const x = this.light.width / 2 + Number(style.getPropertyValue("--x"));
    const ground = this.light.height - GROUND_ROWS;
    const y = ground - lightHeight(this.speaker);
    const { light, sky } = this;
    this.shineAround(x, y, color);
    this.once("light", x, light, () => paintLight(light, sky, x, y, color));
    if (this.sparks) paintSparks(this.sparks, x, color);
    this.shineBelow(x, color);
  }

  /** Paints a picture the first time it is needed, and lays the finished one down after that. */
  private once(
    what: string,
    x: number,
    canvas: HTMLCanvasElement,
    paint: () => ImageData | null,
  ): void {
    const key = [what, x, this.speaker, this.cast.left, this.cast.right].join();
    const done = this.painted.get(key);
    if (done) canvas.getContext("2d")?.putImageData(done, 0, 0);
    else {
      const image = paint();
      if (image) this.painted.set(key, image);
    }
  }

  /** The same light on the hills, the trees and the shrine. */
  private shineAround(x: number, y: number, color: number): void {
    const { scene, sceneClean, tower, towerArt, sky } = this;
    if (scene && sceneClean) {
      const w = scene.width;
      const rows = Math.floor(sky.length / w);
      const open = (cx: number, cy: number): boolean =>
        cx >= 0 && cx < w && cy >= 0 && cy < rows && sky[cy * w + cx] === 1;
      this.once("scene", x, scene, () => {
        const image = backLight(sceneClean, rows, open, x, y, color, 0.8);
        scene.getContext("2d")?.putImageData(image, 0, 0);
        return image;
      });
    }
    if (tower && towerArt) {
      const { width: w, height: h, data } = tower;
      const shrineX = Number(getComputedStyle(this.root).getPropertyValue("--shrine"));
      const left = this.light!.width / 2 + shrineX - w / 2;
      const top = this.light!.height - GROUND_ROWS + SHRINE_ROW - h;
      const open = (cx: number, cy: number): boolean =>
        cx < 0 || cx >= w || cy < 0 || cy >= h || data[(cy * w + cx) * 4 + 3]! < 128;
      towerArt
        .getContext("2d")
        ?.putImageData(backLight(tower, h, open, x - left, y - top, color, 0.86), 0, 0);
    }
  }

  /** The same light on the ground, where everyone throws a shadow, and on the stone of the words. */
  private shineBelow(lightX: number, color: number): void {
    if (!this.floor) return;
    const mid = this.floor.width / 2;
    const at = (el: HTMLElement, name: string): number =>
      Number(getComputedStyle(el).getPropertyValue(name));
    const people: Standing[] = [];
    if (this.tower)
      people.push({
        picture: this.tower,
        cx: mid + at(this.root, "--shrine"),
        feet: SHRINE_ROW,
        mirrored: false,
      });
    for (const side of ["left", "right"] as const) {
      const who = this.cast[side];
      const picture = this.clean[side][0]?.[1];
      // Lumi is light, and light throws no shadow.
      if (!who || who === "lumi" || !picture) continue;
      people.push({
        picture,
        cx: mid + at(this.figures[side], "--x"),
        feet: FEET_ROW,
        mirrored: side === "right" && !isTall(who),
      });
    }
    const { floor, tone } = this;
    this.once("floor", lightX, floor, () => paintFloor(floor, tone, color, lightX, people));

    const px = parseFloat(getComputedStyle(this.root).getPropertyValue("--px"));
    const bit = parseFloat(getComputedStyle(this.root).getPropertyValue("--bit"));
    const box = this.box.getBoundingClientRect();
    const speaker = window.innerWidth / 2 + (lightX - mid) * px;
    const w = Math.round(box.width / bit);
    const point = Math.round((speaker - box.left) / bit);
    paintSlab(
      this.slab,
      w,
      Math.round(box.height / bit),
      color,
      this.tone,
      Math.max(20, Math.min(w - 20, point)),
    );
  }

  private stopTyping(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.root.classList.remove("typing");
  }
}
