// Damage numbers. They are drawn after everything else on the canvas (Renderer.draw), with a dark
// edge all around, so no sprite, band, flash, or letterbox ever covers one. A stream of small hits
// adds up into one number; a skill, a burst, or a reaction gets its own, larger, and each reaction
// has a color of its own (REACTION_COLOR in palette.ts) with its name over the number. The hit
// itself is the show, so a number never lies on the enemy: it is knocked out of the body on the
// side away from the hero, and a reaction's stands above the blast.

import { CONFIG } from "../config";
import type { ReactionName } from "../game/battle/reactions";
import type { Rect } from "../game/battle/types";
import type { WeaponElement } from "../game/battle/weapons";
import { mix } from "./color";
import {
  GLYPH_HEIGHT,
  NUMERAL_HEIGHT,
  TITLE_HEIGHT,
  rowsOf,
  smallRowsOf,
  textWidth,
  titleWidth,
} from "./font";
import { drawCut } from "./numerals";
import { REACTION_COLOR, TONE_OF, cssColor } from "./palette";

/** Pixels of the screen canvas to a cell. */
const S = CONFIG.grid.renderScale;

export interface Hit {
  amount: number;
  rect: Rect;
  reaction?: ReactionName;
  element?: WeaponElement;
  /** The enemy fears this element. */
  weak?: boolean;
  /** A skill, a burst, or a drawn solid. */
  heavy?: boolean;
  /** On a boss: the number stands in front of the body, clear of its head and its chest. */
  front?: boolean;
}

export type NumberRank = "tick" | "heavy" | "reaction";

export interface DamageNumber {
  rank: NumberRank;
  amount: number;
  reaction: ReactionName | null;
  element: WeaponElement | null;
  weak: boolean;
  /** Middle of the number when it appeared, in cells. */
  x: number;
  y: number;
  /** Steps since it appeared, and since something was last added to it. */
  age: number;
  fresh: number;
}

/**
 * For how long later hits of the same kind are added to a number, how long it stays, and its size:
 * canvas pixels to a pixel of the heavy digits.
 */
const RANKS: Record<NumberRank, { merge: number; life: number; px: number }> = {
  tick: { merge: CONFIG.effects.damageNumberEvery, life: 44, px: 2 },
  heavy: { merge: 10, life: 64, px: 3 },
  reaction: { merge: 22, life: 76, px: 3 },
};
/** More than this many at once and the oldest small ones go first. */
const MAX_NUMBERS = 14;
const LABEL_GAP = 1;
/** WEAK over a number: the small font at half size, two canvas pixels to a letter pixel. */
const LABEL_SCALE = 0.5;
/** A reaction's name over its number: the title font, two canvas pixels to a letter pixel. */
const NAME_PX = 2;
const DIGITS = "0123456789";
const INK = 0x0b0f1a;
const digitRows = (ch: string): string[] => rowsOf(ch, true);
const nameRows = (ch: string): string[] => rowsOf(ch, false);

export function colorOf(n: Pick<DamageNumber, "reaction" | "element">): string {
  if (n.reaction) return REACTION_COLOR[n.reaction];
  return n.element ? cssColor(TONE_OF[n.element].main) : "#ffffff";
}

/** The two tones of a number: the upper half of its digits catches the light. */
function facesOf(n: DamageNumber): [number, number] {
  if (n.reaction) {
    const color = parseInt(REACTION_COLOR[n.reaction].slice(1), 16);
    return [mix(color, 0xffffff, 0.6), color];
  }
  if (!n.element) return [0xffffff, 0xd9dde6];
  const tone = TONE_OF[n.element];
  return [tone.hi, tone.main];
}

function labelOf(n: DamageNumber): string {
  if (n.reaction) return n.reaction.toUpperCase();
  return n.weak && n.rank !== "tick" ? "WEAK" : "";
}

/** Width and height of the name over a number, in cells. */
function labelBox(n: DamageNumber): { w: number; h: number } {
  const label = labelOf(n);
  if (!label) return { w: 0, h: 0 };
  return n.reaction
    ? { w: titleWidth(label, NAME_PX) / S, h: (TITLE_HEIGHT * NAME_PX) / S }
    : { w: textWidth(label, LABEL_SCALE), h: GLYPH_HEIGHT * LABEL_SCALE };
}

/** The room a number takes around its middle: half its width, and above and below. */
export function numberBox(n: DamageNumber): { half: number; up: number; down: number } {
  const { px } = RANKS[n.rank];
  const label = labelBox(n);
  // A reaction's name keeps room for the number that follows it, so the two never cover others.
  const tall = n.amount > 0 || n.rank === "reaction" ? (NUMERAL_HEIGHT * px) / S : 0;
  const wide = Math.max(label.w, titleWidth(String(Math.round(n.amount)), px, true) / S);
  return {
    half: wide / 2 + 1,
    up: tall / 2 + (label.h ? label.h + LABEL_GAP : 0) + 1,
    down: tall / 2 + 1,
  };
}
const boxOf = numberBox;

export class DamageNumbers {
  readonly list: DamageNumber[] = [];

  clear(): void {
    this.list.length = 0;
  }

  /** A hit landed: adds it to a number that is still growing, or starts a new one. */
  hit(h: Hit): DamageNumber {
    const rank: NumberRank = h.reaction ? "reaction" : h.heavy ? "heavy" : "tick";
    const cx = h.rect.x + h.rect.w / 2;
    const reaction = h.reaction ?? null;
    const element = h.element ?? null;
    const same = this.list.find(
      (n) =>
        n.rank === rank &&
        n.reaction === reaction &&
        (rank === "reaction" || n.element === element) &&
        n.age < RANKS[rank].merge &&
        Math.abs(n.x - cx) < 26,
    );
    if (same) {
      same.amount += h.amount;
      same.weak ||= h.weak ?? false;
      same.fresh = 0;
      return same;
    }
    const n: DamageNumber = {
      rank,
      amount: h.amount,
      reaction,
      element,
      weak: h.weak ?? false,
      x: cx,
      y: h.rect.y,
      age: 0,
      fresh: 0,
    };
    this.place(n, h.rect, h.front ?? false);
    // A big number takes the best spot: small ones in its way have been read, and go.
    if (rank !== "tick") {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const o = this.list[i]!;
        if (o.rank === "tick" && overlaps(n, o)) this.list.splice(i, 1);
      }
    }
    if (this.list.length >= MAX_NUMBERS) {
      const small = this.list.findIndex((o) => o.rank === "tick");
      this.list.splice(Math.max(0, small), 1);
    }
    this.list.push(n);
    return n;
  }

  /** A reaction that did no damage of its own still says its name. */
  word(reaction: ReactionName, rect: Rect, front = false): void {
    this.hit({ amount: 0, rect, reaction, front });
  }

  /**
   * Looks for a free spot off the body, so the struck enemy stays in sight. A hit's number is
   * knocked out of it on the side away from the hero, or goes over its head when others are in the
   * way, and to the near side only where the screen ends; a reaction's stands over the blast. On a
   * boss (`front`), whose picture is much larger than its box, both go to the near side.
   */
  private place(n: DamageNumber, r: Rect, front: boolean): void {
    const box = boxOf(n);
    const cx = r.x + r.w / 2;
    // The drawing reaches a little past the box it is hit in.
    const right = r.x + r.w + box.half + 4;
    const left = r.x - box.half - 4;
    const side = r.y;
    // Clear of the element badge over its head.
    const over = r.y - 10 - box.down;
    const far: [number, number][] = [
      [right, side],
      [right, side + 12],
      [right, side - 12],
    ];
    const near: [number, number][] = [
      [left, side],
      [left, side + 12],
    ];
    const above: [number, number][] = [
      [cx, over],
      [cx, over - 12],
      [cx, over - 24],
    ];
    const room = right + box.half + 1 <= CONFIG.grid.width;
    const beside = room ? [...far, ...above, ...near] : [...near, ...above];
    const spots = front
      ? [...near, [left, side - 12] as [number, number], ...above]
      : n.rank === "reaction"
        ? [...above, ...far, ...near]
        : beside;
    for (const [x, y] of spots) {
      n.x = x;
      n.y = y;
      this.keepInside(n);
      // Pushed back over the body by the edge of the screen: not a free spot.
      if (Math.abs(n.x - x) > 2 || Math.abs(n.y - y) > 6) continue;
      const taken = this.list.some(
        (o) =>
          o.age < RANKS[o.rank].life - 8 &&
          (o.rank !== "tick" || n.rank === "tick") &&
          overlaps(n, o),
      );
      if (!taken) return;
    }
    n.x = cx;
    n.y = over;
    this.keepInside(n);
  }

  /** Keeps all of a number on the screen, under the bars at the top, also as it floats up. */
  private keepInside(n: DamageNumber): void {
    const box = boxOf(n);
    const { width, height } = CONFIG.grid;
    n.x = Math.max(box.half + 1, Math.min(width - box.half - 1, n.x));
    n.y = Math.max(box.up + 18, Math.min(height - box.down - 2, n.y));
  }

  /** The top of the numbers inside a box, or the foot of the box when it is free (cells). */
  above(x0: number, x1: number, y0: number, y1: number): number {
    let top = y1;
    // From the lowest up: moved above one number, the box may meet the next.
    for (const n of [...this.list].sort((a, b) => b.y - a.y)) {
      const box = boxOf(n);
      const up = n.y - riseOf(n) - box.up;
      const down = n.y + box.down;
      if (n.rank === "tick" || n.x + box.half < x0 || n.x - box.half > x1) continue;
      if (down > Math.min(y0, top - (y1 - y0)) && up < top) top = up;
    }
    return top;
  }

  step(): void {
    for (const n of this.list) {
      n.age++;
      n.fresh++;
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i]!;
      if (n.age >= RANKS[n.rank].life) this.list.splice(i, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // Small ones first, so the ones that matter lie on top.
    for (const rank of ["tick", "heavy", "reaction"] as const) {
      for (const n of this.list) if (n.rank === rank) drawNumber(ctx, n);
    }
    ctx.globalAlpha = 1;
  }
}

/** How far a number has floated up, in cells: fast at first, then slower. */
function riseOf(n: DamageNumber): number {
  return 7 * (1 - Math.exp(-n.age / 14));
}

/** Whether a new number would cover an older one, now or once both have floated up. */
function overlaps(a: DamageNumber, b: DamageNumber): boolean {
  const p = boxOf(a);
  const q = boxOf(b);
  if (Math.abs(a.x - b.x) >= p.half + q.half) return false;
  const risen = b.y - riseOf(b);
  return a.y - p.up < b.y + q.down && risen - q.up < a.y + p.down;
}

function drawNumber(ctx: CanvasRenderingContext2D, n: DamageNumber): void {
  const { life, px: size } = RANKS[n.rank];
  const left = life - n.age;
  ctx.globalAlpha = left < 12 ? left / 12 : 1;
  // It pops in one size larger and white, and again whenever a hit is added to it. Sizes are whole
  // canvas pixels, so the digits stay as crisp as the sprites.
  const px = size + (n.fresh < 4 ? 1 : 0);
  const y = (n.y - riseOf(n)) * S;
  const x = n.x * S;
  const [hi, main] = facesOf(n);
  const tall = n.amount > 0 ? NUMERAL_HEIGHT * px : 0;
  if (n.amount > 0) {
    const text = String(Math.max(1, Math.round(n.amount)));
    const fresh = n.fresh < 3;
    drawCut(
      ctx,
      text,
      DIGITS,
      digitRows,
      Math.round(x - titleWidth(text, px, true) / 2),
      Math.round(y - tall / 2),
      px,
      S,
      { hi: fresh ? 0xffffff : hi, main: fresh ? hi : main, edge: INK },
      n.rank === "tick" ? 1 : 2,
    );
  }
  const label = labelOf(n);
  if (!label) return;
  const box = labelBox(n);
  const lx = Math.round(x - (box.w * S) / 2);
  const ly = Math.round(y - tall / 2 - (box.h + LABEL_GAP) * S);
  const tones = { hi, main, edge: INK };
  if (n.reaction) drawCut(ctx, label, label, nameRows, lx, ly, NAME_PX, S, tones, 2);
  else drawCut(ctx, label, label, smallRowsOf, lx, ly, LABEL_SCALE * S, S, tones, 1);
}
