// Damage numbers. They are drawn after everything else on the canvas (Renderer.draw), with a dark
// edge all around, so no sprite, band, flash, or letterbox ever covers one. A stream of small hits
// adds up into one number; a skill, a burst, or a reaction gets its own, larger, and each reaction
// has a color of its own (REACTION_COLOR in palette.ts) with its name over the number in small
// letters. The sizes keep the enemy in view: a number tells what a hit did, the hit itself is the
// show.

import { CONFIG } from "../config";
import type { ReactionName } from "../game/battle/reactions";
import type { Rect } from "../game/battle/types";
import type { WeaponElement } from "../game/battle/weapons";
import { GLYPH_HEIGHT, drawOutlined, textWidth } from "./font";
import { REACTION_COLOR, TONE_OF, cssColor } from "./palette";

export interface Hit {
  amount: number;
  rect: Rect;
  reaction?: ReactionName;
  element?: WeaponElement;
  /** The enemy fears this element. */
  weak?: boolean;
  /** A skill, a burst, or a drawn solid. */
  heavy?: boolean;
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

/** For how long later hits of the same kind are added to a number, and how long it stays. */
const RANKS: Record<NumberRank, { merge: number; life: number; scale: number }> = {
  tick: { merge: CONFIG.effects.damageNumberEvery, life: 44, scale: 0.75 },
  heavy: { merge: 10, life: 64, scale: 1.25 },
  reaction: { merge: 22, life: 76, scale: 1.25 },
};
/** More than this many at once and the oldest small ones go first. */
const MAX_NUMBERS = 14;
const LABEL_GAP = 1;
/** The reaction's name (or WEAK) over a number: half-size letters, two canvas pixels each. */
const LABEL_SCALE = 0.5;

export function colorOf(n: Pick<DamageNumber, "reaction" | "element">): string {
  if (n.reaction) return REACTION_COLOR[n.reaction];
  return n.element ? cssColor(TONE_OF[n.element].main) : "#ffffff";
}

function labelOf(n: DamageNumber): string {
  if (n.reaction) return n.reaction.toUpperCase();
  return n.weak && n.rank !== "tick" ? "WEAK" : "";
}

/** The room a number takes around its middle: half its width, and above and below. */
export function numberBox(n: DamageNumber): { half: number; up: number; down: number } {
  const { scale } = RANKS[n.rank];
  const label = labelOf(n);
  // A reaction's name keeps room for the number that follows it, so the two never cover others.
  const tall = n.amount > 0 || n.rank === "reaction" ? GLYPH_HEIGHT * scale : 0;
  const wide = Math.max(
    textWidth(label, LABEL_SCALE),
    textWidth(String(Math.round(n.amount)), scale),
  );
  return {
    half: wide / 2 + 1,
    up: tall / 2 + (label ? GLYPH_HEIGHT * LABEL_SCALE + LABEL_GAP : 0) + 1,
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
      // Over its head, so the enemy and what happens to it stay in sight.
      y: h.rect.y - 4,
      age: 0,
      fresh: 0,
    };
    this.place(n, h.rect);
    if (this.list.length >= MAX_NUMBERS) {
      const small = this.list.findIndex((o) => o.rank === "tick");
      this.list.splice(Math.max(0, small), 1);
    }
    this.list.push(n);
    return n;
  }

  /** A reaction that did no damage of its own still says its name. */
  word(reaction: ReactionName, rect: Rect): void {
    this.hit({ amount: 0, rect, reaction });
  }

  /** Looks for a free spot: over the body first, then beside it, then further up. */
  private place(n: DamageNumber, r: Rect): void {
    const box = boxOf(n);
    const side = r.w / 2 + box.half;
    const spots: [number, number][] = [
      [0, 0],
      [0, -13],
      [0, 13],
      [0, -26],
      [-side, -4],
      [side, -4],
      [-side, 10],
      [side, 10],
      [-side, -18],
      [side, -18],
    ];
    const { x, y } = n;
    for (const [dx, dy] of spots) {
      n.x = x + dx;
      n.y = y + dy;
      this.keepInside(n);
      if (!this.list.some((o) => o.age < RANKS[o.rank].life - 8 && overlaps(n, o))) return;
    }
    n.x = x;
    n.y = y;
    this.keepInside(n);
  }

  /** Keeps all of a number on the screen, under the bars at the top, also as it floats up. */
  private keepInside(n: DamageNumber): void {
    const box = boxOf(n);
    const { width, height } = CONFIG.grid;
    n.x = Math.max(box.half + 1, Math.min(width - box.half - 1, n.x));
    n.y = Math.max(box.up + 18, Math.min(height - box.down - 2, n.y));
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

function overlaps(a: DamageNumber, b: DamageNumber): boolean {
  const p = boxOf(a);
  const q = boxOf(b);
  return (
    Math.abs(a.x - b.x) < p.half + q.half && a.y - p.up < b.y + q.down && b.y - q.up < a.y + p.down
  );
}

/** Canvas pixels are a quarter of a cell: snapping to them keeps the letters sharp. */
const snap = (v: number): number =>
  Math.round(v * CONFIG.grid.renderScale) / CONFIG.grid.renderScale;

function drawNumber(ctx: CanvasRenderingContext2D, n: DamageNumber): void {
  const { life, scale: full } = RANKS[n.rank];
  const left = life - n.age;
  ctx.globalAlpha = left < 12 ? left / 12 : 1;
  // It pops in large and settles (an ease-out), and again whenever a hit is added to it.
  const pop = n.fresh < 7 ? 1 + 0.6 * (1 - n.fresh / 7) ** 2 : 1;
  const grown = n.amount >= 60 && n.rank !== "tick" ? full * 1.25 : full;
  const scale = snap(grown * pop);
  // It rises fast and slows down.
  const y = n.y - 7 * (1 - Math.exp(-n.age / 14));
  const color = colorOf(n);
  const text = String(Math.max(1, Math.round(n.amount)));
  const tall = n.amount > 0 ? GLYPH_HEIGHT * scale : 0;
  if (n.amount > 0) {
    const face = n.fresh < 3 ? "#ffffff" : color;
    drawOutlined(
      ctx,
      text,
      snap(n.x - textWidth(text, scale) / 2),
      snap(y - tall / 2),
      face,
      scale,
    );
  }
  const label = labelOf(n);
  if (!label) return;
  const ly = snap(y - tall / 2 - GLYPH_HEIGHT * LABEL_SCALE - LABEL_GAP);
  const lx = snap(n.x - textWidth(label, LABEL_SCALE) / 2);
  drawOutlined(ctx, label, lx, ly, color, LABEL_SCALE);
}
