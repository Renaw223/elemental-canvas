import { PARTY } from "../game/party/characters";
import type { Speaker, StoryLine } from "../game/campaign/script";
import { BOSS_EYES, FOE_MARGIN, foeSprite } from "../gfx/foes";
import { heroSprite } from "../gfx/heroes";
import { THEME, cssColor } from "../gfx/palette";
import { T } from "./strings";

/** How a speaker looks on the dialog: name, color, side of the screen, and portrait. */
interface Look {
  name: string;
  color: string;
  side: "left" | "right";
  portrait: () => HTMLCanvasElement;
}

/** Portraits are squares of this many art pixels: the head and shoulders. */
const SIZE = 56;
/** The Herald is larger than anyone in the party, so his picture holds more of him. */
const TALL = 92;

function canvas(size = SIZE): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/**
 * Lumi has no body: a point of light with a glow that falls off with the square of the distance,
 * drawn in a few flat steps with ordered dithering between them.
 */
function lumiPortrait(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  if (!ctx) return c;
  const steps = ["#3b2f4a", "#7a5a52", "#c99a5e", "#f0cf8e", "#fff0c8", "#ffffff"];
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const mid = SIZE / 2 - 0.5;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = Math.hypot(x - mid, y - mid);
      // Four soft rays, like light seen through wet eyes.
      const ray = 1 + 0.35 * Math.cos(4 * Math.atan2(y - mid, x - mid));
      const light = (ray * 120) / (d * d + 14) - 0.12 - d * 0.004;
      const level = Math.min(steps.length, light * 3.2) + bayer[(y & 3) * 4 + (x & 3)]! / 16 - 0.5;
      const i = Math.floor(level);
      if (i < 0) continue;
      ctx.fillStyle = steps[Math.min(steps.length - 1, i)]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

/** The Herald from the shoulders up: horns, hood, and the white mask. */
function heraldPortrait(): HTMLCanvasElement {
  const [c, ctx] = canvas(TALL);
  if (!ctx) return c;
  const sprite = foeSprite("herald", "boss", 0);
  ctx.drawImage(sprite.canvas, FOE_MARGIN, FOE_MARGIN, TALL, TALL, 0, 0, TALL, TALL);
  return c;
}

/** The same man with the mask off: where the porcelain was, a tired face in the hood's shade. */
function orinPortrait(): HTMLCanvasElement {
  const c = heraldPortrait();
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const eyes = { x: BOSS_EYES.herald.x * 104, y: BOSS_EYES.herald.y * 160 };
  const image = ctx.getImageData(0, 0, TALL, TALL);
  const d = image.data;
  for (let y = 0; y < TALL; y++) {
    for (let x = 0; x < TALL; x++) {
      const i = (y * TALL + x) * 4;
      if (!d[i + 3] || Math.hypot((x - eyes.x) * 1.3, y - eyes.y) > 14) continue;
      const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!];
      const light = (r + g + b) / 765;
      if (r > 130 && g < 110) [d[i], d[i + 1], d[i + 2]] = [52, 34, 40];
      else if (light > 0.42)
        [d[i], d[i + 1], d[i + 2]] = [70 + light * 160, 40 + light * 140, 36 + light * 112];
    }
  }
  ctx.putImageData(image, 0, 0);
  return c;
}

function lookOf(who: Speaker): Look {
  if (who === "lumi") {
    return { name: "Lumi", color: cssColor(THEME.ui.gold), side: "right", portrait: lumiPortrait };
  }
  if (who === "herald") {
    return {
      name: "The Herald",
      color: cssColor(THEME.rose),
      side: "right",
      portrait: heraldPortrait,
    };
  }
  if (who === "orin") {
    return { name: "Orin", color: "#c9a27a", side: "right", portrait: orinPortrait };
  }
  const hero = PARTY.find((c) => c.id === who)!;
  return {
    name: hero.name,
    color: cssColor(hero.tone.main),
    side: "left",
    portrait: () => {
      const [c, ctx] = canvas();
      if (ctx) ctx.drawImage(heroSprite(hero.id, false, 0), 1, 0, SIZE, SIZE, 0, 0, SIZE, SIZE);
      return c;
    },
  };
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
 * The story scenes between fights, staged like a quiet film: the field sinks into the dark, the
 * speaker stands large at their own side, and the words are written out at the pace of speech. The
 * portrait only moves when someone else begins to speak. A tap, Space, or Enter finishes the line
 * or moves on; Skip ends the scene.
 */
export class StoryDialog {
  private readonly root: HTMLElement;
  private readonly portraitBox: HTMLElement;
  private readonly nameTag: HTMLElement;
  private readonly text: HTMLElement;
  private lines: readonly StoryLine[] = [];
  private index = 0;
  private shown = 0;
  private timer: number | null = null;
  private speaker: Speaker | null = null;
  private onDone: () => void = () => {};

  constructor(
    parent: HTMLElement,
    /** Called for every line as it appears, for sound. */
    private readonly onLine: (line: StoryLine) => void = () => {},
  ) {
    this.root = document.createElement("div");
    this.root.className = "story";
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");

    const shade = document.createElement("div");
    shade.className = "story-shade";
    this.portraitBox = document.createElement("div");
    this.portraitBox.className = "story-portrait";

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

    this.root.append(shade, this.portraitBox, box, skip);
    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.advance();
    });
    parent.append(this.root);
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
    this.root.dataset.side = look.side;
    this.root.style.setProperty("--speaker", look.color);
    if (line.who !== this.speaker) {
      this.speaker = line.who;
      this.root.dataset.who = line.who;
      this.nameTag.textContent = look.name;
      // Restart the entrance by replacing the portrait.
      const art = look.portrait();
      art.className = "story-art";
      this.portraitBox.replaceChildren(art);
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

  private stopTyping(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.root.classList.remove("typing");
  }
}
