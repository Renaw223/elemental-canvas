// The big title of a full screen panel, lit from below: cream on top, amber at the foot, a dark edge
// around it. It is painted from the letters of the game's own type (pixelface.ts) into one small
// picture that lies over the words. A gradient clipped to the text with a chain of shadow filters
// looks the same, but the first time it was drawn it held up a phone for 150 ms.

import { GLYPH_CODE, embolden, glyphRows, inkBoxes } from "./pixelface";

/** From this part of the line height down, the letters have this color. */
const TONES = [
  [0, "#fffdf2"],
  [0.46, "#ffe7ac"],
  [0.6, "#f6c469"],
  [0.74, "#dd8f45"],
] as const;
const EDGE = "#160c28";
/** The edge in px: this far to every side, and twice as far down. */
const RIM = 2;
/** Rows of the grid above the capitals, and in the whole line. */
const HEAD = 2;
const LINE = 16;

/** The ink of a line of bold letters, in pixels of the grid, and how wide it is. `gap`: more air. */
export function setLine(
  words: string,
  gap = 0,
): { boxes: ReturnType<typeof inkBoxes>; wide: number } {
  const boxes: ReturnType<typeof inkBoxes> = [];
  let x = 0;
  for (const letter of words) {
    const code = GLYPH_CODE[letter];
    if (code === undefined) continue;
    const rows = embolden(glyphRows(code));
    const ink = inkBoxes(rows);
    for (const b of ink) boxes.push({ ...b, x: b.x + x });
    x += rows[0]!.length + (ink.length ? 1 : 0) + gap;
  }
  return { boxes, wide: x };
}

/** Paints the words of a title over it, at the size the style gives them. */
export function lightTitle(title: HTMLElement): void {
  title.querySelector("canvas")?.remove();
  const look = getComputedStyle(title);
  const px = parseFloat(look.fontSize) / LINE;
  const words = title.textContent ?? "";
  const { boxes, wide } = setLine(
    look.textTransform === "uppercase" ? words.toUpperCase() : words,
    (parseFloat(look.letterSpacing) || 0) / px,
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(wide * px) + RIM * 2;
  canvas.height = LINE * px + RIM * 3;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = `width: ${canvas.width}px; left: ${-RIM}px; top: ${-RIM}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.translate(RIM, RIM);
  ctx.fillStyle = EDGE;
  for (const b of boxes)
    ctx.fillRect(
      Math.round(b.x * px) - RIM,
      (b.y + HEAD) * px - RIM,
      b.w * px + RIM * 2,
      b.h * px + RIM * 3,
    );
  TONES.forEach(([from, color], i) => {
    const top = Math.round(from * LINE * px);
    const foot = Math.round((TONES[i + 1]?.[0] ?? 2) * LINE * px);
    ctx.fillStyle = color;
    for (const b of boxes) {
      const y = Math.max(top, (b.y + HEAD) * px);
      const end = Math.min(foot, (b.y + b.h + HEAD) * px);
      if (end > y) ctx.fillRect(Math.round(b.x * px), y, b.w * px, end - y);
    }
  });
  title.append(canvas);
}
