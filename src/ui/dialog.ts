import { PARTY } from "../game/characters";
import type { Speaker, StoryLine } from "../game/script";
import { drawPortrait } from "../gfx/heroes";
import { THEME, cssColor } from "../gfx/palette";
import { enemySprite } from "../gfx/sprites";
import { T } from "./strings";

/** How a speaker looks on the dialog: name, color, side of the screen, and portrait. */
interface Look {
  name: string;
  color: string;
  side: "left" | "right";
  portrait: () => HTMLCanvasElement;
}

const SIZE = 48;

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement("canvas");
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext("2d");
  if (ctx) ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/** Lumi has no body: a glowing orb of light, filled disc by disc (circle equation scanlines). */
function lumiPortrait(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  if (!ctx) return c;
  ctx.fillStyle = cssColor(THEME.ui.navy);
  ctx.fillRect(0, 0, SIZE, SIZE);
  const rings: [number, string][] = [
    [18, "#5a4a2a"],
    [15, cssColor(THEME.ui.gold)],
    [11, "#f6e2a8"],
    [7, "#ffffff"],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      ctx.fillRect(24 - half, 25 + dy, half * 2 + 1, 1);
    }
  }
  // Two soft eyes and sparkles around the orb.
  ctx.fillStyle = "#8a6a2a";
  ctx.fillRect(20, 24, 2, 3);
  ctx.fillRect(27, 24, 2, 3);
  ctx.fillStyle = "#ffffff";
  for (const [x, y] of [
    [6, 8],
    [41, 12],
    [8, 40],
    [40, 39],
  ]) {
    ctx.fillRect(x!, y! - 1, 1, 3);
    ctx.fillRect(x! - 1, y!, 3, 1);
  }
  return c;
}

function heraldPortrait(): HTMLCanvasElement {
  const [c, ctx] = canvas();
  if (!ctx) return c;
  ctx.fillStyle = "#1a0f1e";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const sprite = enemySprite("herald", 6, null, 0);
  // Scaled up twice and moved so the hood and face fill the frame.
  const w = sprite.width * 2;
  ctx.drawImage(sprite, Math.round((SIZE - w) / 2), 2, w, sprite.height * 2);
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
  const hero = PARTY.find((c) => c.id === who)!;
  return {
    name: hero.name,
    color: cssColor(hero.tone.main),
    side: "left",
    portrait: () => {
      const [c, ctx] = canvas();
      if (!ctx) return c;
      ctx.fillStyle = cssColor(THEME.ui.navy);
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = cssColor(hero.tone.deep);
      ctx.fillRect(0, 24, SIZE, 24);
      drawPortrait(ctx, hero.id, 0, 2, SIZE);
      return c;
    },
  };
}

/**
 * The story scenes between fights, drawn like a manga page: focus lines behind, a slanted white
 * speech panel with a hard shadow, the speaker's big portrait sliding in from their side, the text
 * typed out letter by letter, and sound effects that slam onto the page. A tap, Space, or Enter
 * finishes the line or moves on; Skip ends the scene.
 */
export class StoryDialog {
  private readonly root: HTMLElement;
  private readonly portraitBox: HTMLElement;
  private readonly nameTag: HTMLElement;
  private readonly text: HTMLElement;
  private readonly sfx: HTMLElement;
  private lines: readonly StoryLine[] = [];
  private index = 0;
  private shown = 0;
  private timer: number | null = null;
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

    const lines = document.createElement("div");
    lines.className = "story-lines";
    this.portraitBox = document.createElement("div");
    this.portraitBox.className = "story-portrait";
    this.sfx = document.createElement("div");
    this.sfx.className = "story-sfx";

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

    this.root.append(lines, this.portraitBox, this.sfx, box, skip);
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
    this.nameTag.textContent = look.name;

    // Restart the slide-in and slam animations by replacing the nodes' content.
    const art = look.portrait();
    art.className = "story-art";
    this.portraitBox.replaceChildren(art);
    this.sfx.textContent = line.sfx ? `${line.sfx}!` : "";
    this.sfx.hidden = !line.sfx;
    this.root.classList.remove("hit");
    void this.root.offsetWidth; // let the browser see the class go before it comes back
    if (line.sfx) this.root.classList.add("hit");
    this.portraitBox.classList.remove("enter");
    void this.portraitBox.offsetWidth;
    this.portraitBox.classList.add("enter");

    this.shown = 0;
    this.text.textContent = "";
    this.stopTyping();
    this.timer = window.setInterval(() => {
      this.shown = Math.min(line.text.length, this.shown + 2);
      this.text.textContent = line.text.slice(0, this.shown);
      if (this.shown >= line.text.length) this.stopTyping();
    }, 24);
    this.onLine(line);
  }

  private stopTyping(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }
}
