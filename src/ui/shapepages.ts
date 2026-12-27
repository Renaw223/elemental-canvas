import type { Battle } from "../game/battle/battle";
import {
  SOLIDS,
  type Solid,
  type SolidElement,
  type SolidInfo,
  type SolidKind,
} from "../game/drawing/solids";
import { css, mix } from "../gfx/color";
import { TONE_OF } from "../gfx/palette";
import { drawSolids } from "../gfx/solidfx";
import { el } from "./dom";
import { hang, lightBy } from "./journey";

/**
 * The shapes a player can draw: a window for each, with the stroke on the left and what it becomes on the
 * right, painted by the painter of the fight in the element of the hero. The bar under them tells what the
 * chosen one does.
 */

type Spot = readonly [x: number, y: number];

/** The size of a picture in its own pixels, the middles of its two halves, and the row the ground begins in. */
const VIEW = { w: 112, h: 64, stroke: 39, solid: 73, middle: 32, ground: 46 } as const;
const NIGHT = 0x0b0a1c;
const RIM = "#0d0919";
/** The strokes are pale violet: the color, not the brightness, parts them from what they become. */
const CHALK = "#a79fc6";

/** A round of n corners, r wide, up to a part of the way. */
const ring = (n: number, r: number, end: number): Spot[] =>
  Array.from({ length: Math.floor(n * end) + 1 }, (_, k) => {
    const a = -Math.PI / 2 + (k / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  });

/** How each shape is drawn, from the white dot to the arrow, around the middle of the left half. */
export function strokeOf(kind: SolidKind): readonly Spot[] {
  switch (kind) {
    case "cube":
      return [
        [-11, -11],
        [11, -11],
        [11, 11],
        [-11, 11],
        [-11, -4],
      ];
    case "pyramid":
      return [
        [0, -12],
        [13, 11],
        [-13, 11],
        [-3, -7],
      ];
    case "sphere":
      return ring(32, 12, 0.9);
    case "star":
      // Along the outline: a point, a notch, and so on, almost back to the dot.
      return Array.from({ length: 10 }, (_, k) => {
        const [a, r] = [(k / 5 - 0.5) * Math.PI, k % 2 ? 6 : 12];
        return [Math.cos(a) * r, Math.sin(a) * r] as const;
      });
    case "boomerang":
      return [
        [-9, -12],
        [11, 0],
        [-9, 12],
      ];
    case "sword": {
      const turn = Math.SQRT1_2;
      return ring(32, 1, 0.82).map(([x, y]) => {
        const [u, v] = [-y * 16, x * 3.4];
        return [(u + v) * turn, (v - u) * turn] as const;
      });
    }
    default:
      return [
        [-13, 11],
        [13, -11],
      ];
  }
}

/** Calls back for every pixel of a line through the spots. */
function along(spots: readonly Spot[], dot: (x: number, y: number) => void): void {
  for (let i = 1; i < spots.length; i++) {
    const [[x0, y0], [x1, y1]] = [spots[i - 1]!, spots[i]!];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let k = 0; k <= steps; k++)
      dot(Math.round(x0 + ((x1 - x0) * k) / steps), Math.round(y0 + ((y1 - y0) * k) / steps));
  }
}

/** The way to draw, from its white start to the arrow, in the color of the words that explain it. */
function paintStroke(ctx: CanvasRenderingContext2D, kind: SolidKind): void {
  const spots = strokeOf(kind).map(([x, y]): Spot => [x + VIEW.stroke, y + VIEW.middle]);
  const [end, before] = [spots.at(-1)!, spots.at(-2)!];
  const way = Math.atan2(end[1] - before[1], end[0] - before[0]);
  const long = kind === "star" ? 4 : 5;
  const barb = (turn: number): Spot[] => [
    end,
    [end[0] - Math.cos(way + turn) * long, end[1] - Math.sin(way + turn) * long],
  ];
  const lines = [spots, barb(0.7), barb(-0.7)];
  for (const [wide, tone] of [
    [4, RIM],
    [2, CHALK],
  ] as const) {
    ctx.fillStyle = tone;
    for (const line of lines)
      along(line, (x, y) => ctx.fillRect(x - wide / 2, y - wide / 2, wide, wide));
  }
  const [x, y] = spots[0]!.map(Math.round) as [number, number];
  ctx.fillStyle = RIM;
  ctx.fillRect(x - 4, y - 3, 8, 6);
  ctx.fillRect(x - 3, y - 4, 6, 8);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 3, y - 2, 6, 4);
  ctx.fillRect(x - 2, y - 3, 4, 6);
}

/** The enemy a slash goes through: a slime, as wide as each of these rows. */
const SLIME = [6, 10, 12, 14, 16, 16, 18, 18, 18, 20, 20, 20, 18];

function paintSlime(ctx: CanvasRenderingContext2D, x: number): void {
  const top = VIEW.ground - SLIME.length;
  SLIME.forEach((wide, i) => {
    ctx.fillStyle = RIM;
    ctx.fillRect(x - wide / 2 - 1, top + i - 1, wide + 2, 3);
  });
  SLIME.forEach((wide, i) => {
    ctx.fillStyle = i < 3 ? "#a68be0" : i < 9 ? "#7557b8" : "#553c92";
    ctx.fillRect(x - wide / 2, top + i, wide, 1);
  });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 5, top + 5, 2, 3);
  ctx.fillRect(x + 3, top + 5, 2, 3);
}

/** A shot of an enemy that comes from the right, meets the mirror and goes back. */
function paintShot(ctx: CanvasRenderingContext2D): void {
  const [x, y] = [VIEW.solid - 9, VIEW.middle];
  const dash = (way: number, alpha: number): void => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#b79cf0";
    for (let k = 1; k < 5; k++) ctx.fillRect(x + k * 4, y + Math.round(way * k * 2.4), 2, 2);
  };
  dash(-1, 0.45);
  dash(1, 0.9);
  ctx.globalAlpha = 1;
  const at = y + 13;
  ctx.fillStyle = RIM;
  ctx.fillRect(x + 18, at - 3, 7, 7);
  ctx.fillStyle = "#b79cf0";
  ctx.fillRect(x + 19, at - 2, 5, 5);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + 20, at - 1, 2, 2);
}

/** What the stroke becomes, as the fight has it at its best moment. */
function solidOf(kind: SolidKind, element: SolidElement): Solid {
  const [x, y] = [VIEW.solid, VIEW.middle];
  const still = {
    kind,
    element,
    x,
    y,
    hw: 13,
    hh: 13,
    size: 13,
    aim: 0,
    hp: 1,
    life: 999,
    clock: 40,
    vx: 0,
    vy: 0,
    settled: false,
    hitCool: 0,
    hits: 0,
    ox: x,
    oy: y,
  };
  switch (kind) {
    case "cube":
      return { ...still, hw: 11, hh: 12, y: VIEW.ground - 12, settled: true };
    case "pyramid":
      return { ...still, aim: -Math.PI / 2, clock: 52 };
    case "sphere":
      return { ...still, hw: 11, hh: 11, y: y - 1 };
    case "star":
      return { ...still, hw: 14, aim: -Math.PI / 2 };
    case "boomerang":
      return { ...still, hw: 11, clock: 0, ox: x + 2 };
    case "sword":
      return { ...still, hw: 18, hh: 3, aim: -Math.PI / 4 };
    case "mirror":
      return { ...still, line: { a: { x: x - 15, y: y + 13 }, b: { x: x - 9, y: y - 13 } } };
    default:
      return {
        ...still,
        clock: 2,
        line: {
          a: { x: x - 14, y: y + 14 },
          b: { x: x + 14, y: y - 10 },
          cut: { a: { x: x - 10, y: y + 11 }, b: { x: x + 10, y: y - 6 } },
          crit: true,
        },
      };
  }
}

function* pictureOf(kind: SolidKind, element: SolidElement): Generator<void, HTMLElement> {
  const canvas = el("canvas", "shape-view");
  canvas.width = VIEW.w;
  canvas.height = VIEW.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const tone = TONE_OF[element];
  // The sky in five bands with a checked seam, and the ground.
  for (let y = 0; y < VIEW.h; y++) {
    const band = Math.floor((y / VIEW.ground) * 5);
    ctx.fillStyle = css(mix(NIGHT, tone.main, 0.06 + band * 0.045));
    ctx.fillRect(0, y, VIEW.w, 1);
    if (Math.floor(((y + 1) / VIEW.ground) * 5) === band) continue;
    ctx.fillStyle = css(mix(NIGHT, tone.main, 0.06 + (band + 1) * 0.045));
    for (let x = y % 2; x < VIEW.w; x += 2) ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = css(mix(NIGHT, tone.deep, 0.62));
  ctx.fillRect(0, VIEW.ground, VIEW.w, VIEW.h);
  ctx.fillStyle = css(mix(NIGHT, tone.main, 0.62));
  ctx.fillRect(0, VIEW.ground, VIEW.w, 1);
  yield;
  if (kind === "slash") {
    paintSlime(ctx, VIEW.stroke);
    paintSlime(ctx, VIEW.solid);
  }
  paintStroke(ctx, kind);
  yield;
  if (kind === "mirror") paintShot(ctx);
  const slime = { x: VIEW.solid - 10, y: VIEW.ground - 14, w: 20, h: 14 };
  // Thin things are painted three times side by side: they stand still here, and nothing moves to show them.
  for (const aside of kind === "boomerang" || kind === "mirror" ? [-2, -1, 0] : [0]) {
    // The painter of the fight asks for no more than this of it.
    const fight = {
      solids: [solidOf(kind, element)],
      enemy: { rect: slime },
      groundY: VIEW.ground,
    };
    ctx.setTransform(1, 0, 0, 1, aside, 0);
    drawSolids(ctx, fight as unknown as Battle, 0);
  }
  return canvas;
}

export function shapeParts(element: SolidElement): HTMLElement[] {
  const light = TONE_OF[element].main;
  const grid = el("div", "level-grid");
  const foot = el("div", "level-foot");
  const hint = el("p", "level-hint");
  const cost = el("p", "star-rules");
  lightBy(light, foot);
  const cards = Object.values(SOLIDS).map((s) => {
    const card = el("button", "level-card");
    card.type = "button";
    card.setAttribute("aria-label", `${s.gesture}: ${s.name}. ${s.short} ${s.ink} ink`);
    lightBy(light, card);
    const plate = el("span", "level-plate");
    plate.append(el("span", "level-name", s.name), el("span", "shape-gesture", s.gesture));
    card.append(el("span", "level-window"), plate);
    for (const event of ["pointerenter", "focus", "click"] as const)
      card.addEventListener(event, () => choose(s, card));
    grid.append(card);
    return { s, card };
  });
  const choose = (s: SolidInfo, chosen: HTMLElement): void => {
    for (const { card } of cards) card.classList.toggle("next", card === chosen);
    hint.replaceChildren(el("b", "", s.name), el("span", "", s.short));
    cost.textContent = `${s.ink} ink`;
  };
  choose(cards[0]!.s, cards[0]!.card);
  foot.append(hint, cost);
  hang(
    cards.map(({ s, card }) => ({
      key: `shape ${s.kind} ${element}`,
      frame: card.firstElementChild as HTMLElement,
      paint: () => pictureOf(s.kind, element),
    })),
  );
  return [grid, foot];
}
