import { PARTY } from "../game/party/characters";
import type { Speaker, StoryLine } from "../game/campaign/script";
import { THEME, cssColor } from "../gfx/palette";
import { withoutLight } from "./onelight";
import { onGrid } from "./results";
import { GROUND_ROWS, paintStage, type StageView } from "./resultsstage";
import {
  enter,
  figureOf,
  lightHeight,
  openingCast,
  paintLight,
  paintTail,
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

/** The color inside the box of words, and so of its point. */
const BOX_FILL = "#10122a";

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
  private readonly tail: HTMLCanvasElement;
  private readonly nameTag: HTMLElement;
  private readonly text: HTMLElement;
  private lines: readonly StoryLine[] = [];
  private index = 0;
  private shown = 0;
  private timer: number | null = null;
  private speaker: Speaker | null = null;
  private onDone: () => void = () => {};
  private cast: Cast = { left: null, right: null };
  private readonly figures: Record<Side, HTMLElement>;
  /** The pictures of the people before any light falls on them. */
  private clean: Record<Side, (readonly [HTMLCanvasElement, ImageData])[]> = {
    left: [],
    right: [],
  };
  /** The layer with the light behind the speaker, and where the sky is open for it. */
  private light: HTMLCanvasElement | null = null;
  private sky = new Uint8Array(0);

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
    this.tail = document.createElement("canvas");
    this.tail.className = "story-tail";

    const box = document.createElement("div");
    box.className = "story-box";
    this.nameTag = document.createElement("div");
    this.nameTag.className = "story-name";
    this.text = document.createElement("p");
    this.text.className = "story-text";
    const next = document.createElement("div");
    next.className = "story-next";
    next.textContent = T.storyNext;
    box.append(this.nameTag, this.text, next);

    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "story-skip";
    skip.textContent = T.storySkip;
    skip.addEventListener("click", (e) => {
      e.stopPropagation();
      this.finish();
    });

    this.root.append(this.world, box, this.tail, skip);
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
      paintTail(this.tail, getComputedStyle(this.nameTag).getPropertyValue("--edge"), BOX_FILL);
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
    const { backdrop, ground } = this.place();
    // The light behind the speaker is the only one: the level's own sun or moon is out.
    const view = { backdrop: withoutLight(backdrop, ground), ground };
    const { scene, earth, grass, sky } = paintStage(view, grim ? "grim" : "story");
    const light = document.createElement("canvas");
    light.width = scene.width;
    light.height = scene.height;
    this.light = light;
    this.sky = sky;
    const layer = (canvas: HTMLCanvasElement, name: string): HTMLCanvasElement => {
      canvas.className = "";
      onGrid(canvas).classList.add("story-layer", name);
      return canvas;
    };
    this.world.replaceChildren(
      layer(scene, "scene"),
      layer(light, "scene"),
      layer(earth, "earth"),
      layer(shrine(), "shrine"),
      this.figures.left,
      this.figures.right,
      layer(grass, "grass"),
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
    paintLight(this.light, this.sky, x, y, color);
  }

  private stopTyping(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.root.classList.remove("typing");
  }
}
