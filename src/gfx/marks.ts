// Small marks for the five elements, drawn over enemies: the element now on them, and the element
// that cracks their shield. Each has its own shape as well as its own color.

import type { WeaponElement } from "../game/battle/weapons";
import { TONE_OF, cssColor } from "./palette";
import { fillPolygon, plotLine, regularPolygon, scale2d, translate2d } from "./shapes";

/** A filled disc, one row at a time: each row spans the circle equation x² + y² <= r². */
export function fillDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}

/**
 * A flame (a triangle) for Pyro, a drop (a circle under a small triangle) for Hydro, a turning
 * diamond for Electro, a hexagon for Geo, and a six-armed flake for Cryo. `s` scales it.
 */
export function drawElementMark(
  ctx: CanvasRenderingContext2D,
  element: WeaponElement,
  cx: number,
  cy: number,
  s: number,
  tick: number,
): void {
  const at = (pts: readonly (readonly [number, number])[]) =>
    pts.map((p) => translate2d(scale2d(p, s), cx, cy));
  // A dark backing disc keeps the mark readable on any backdrop.
  fillDisc(ctx, cx, cy, Math.round(4.5 * s), "#0b0f1a");
  const tone = TONE_OF[element];
  const main = cssColor(tone.main);
  const hi = cssColor(tone.hi);
  switch (element) {
    case "fire":
      fillPolygon(
        ctx,
        at([
          [0, -4],
          [3, 3],
          [-3, 3],
        ]),
        main,
      );
      fillPolygon(
        ctx,
        at([
          [0, -1],
          [1.5, 3],
          [-1.5, 3],
        ]),
        hi,
      );
      break;
    case "water":
      fillPolygon(
        ctx,
        at([
          [0, -4],
          [2, -1],
          [-2, -1],
        ]),
        main,
      );
      fillDisc(ctx, cx, cy + Math.round(s), Math.round(2.5 * s), main);
      ctx.fillStyle = hi;
      ctx.fillRect(cx - 1, cy, 1, 1);
      break;
    case "electro": {
      // The diamond turns: its width follows a cosine, like a square spinning in 3D.
      const w = 3 * Math.abs(Math.cos(tick * 0.12)) + 0.6;
      fillPolygon(
        ctx,
        at([
          [0, -4],
          [w, 0],
          [0, 4],
          [-w, 0],
        ]),
        main,
      );
      fillPolygon(
        ctx,
        at([
          [0, -2],
          [w * 0.5, 0],
          [0, 2],
          [-w * 0.5, 0],
        ]),
        hi,
      );
      break;
    }
    case "geo":
      fillPolygon(ctx, regularPolygon(cx + 0.5, cy + 0.5, 3.6 * s, 6, Math.PI / 6), main);
      fillPolygon(ctx, regularPolygon(cx + 0.5, cy + 0.5, 1.7 * s, 6, Math.PI / 6), hi);
      break;
    case "ice":
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 2;
        const dx = Math.cos(a) * 3.4 * s;
        const dy = Math.sin(a) * 3.4 * s;
        plotLine(ctx, cx - dx, cy - dy, cx + dx, cy + dy, k === 0 ? hi : main);
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx, cy, 1, 1);
      break;
  }
}

/**
 * An enemy's shield, in the color of the element that cracks it: a ring of plates around the body
 * that go out one by one as it wears down, a bar of what is left, and the mark of that element.
 */
export function drawShield(
  ctx: CanvasRenderingContext2D,
  shield: { element: WeaponElement; left: number },
  body: { x: number; y: number; w: number; h: number },
  tick: number,
): void {
  const tone = TONE_OF[shield.element];
  const main = cssColor(tone.main);
  const hi = cssColor(tone.hi);
  const cx = body.x + body.w / 2;
  const cy = body.y + body.h / 2;
  const rx = body.w / 2 + 6;
  const ry = body.h / 2 + 5;
  // A thin film of the element over the whole body.
  ctx.globalAlpha = 0.13 + Math.sin(tick * 0.07) * 0.03;
  ctx.fillStyle = main;
  for (let dy = -Math.floor(ry); dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2 + 1, 1);
  }
  // The plates: each a short arc of the ellipse, with a dark edge behind it.
  const plates = 14;
  const lit = Math.ceil(plates * shield.left);
  for (let k = 0; k < plates; k++) {
    const on = k < lit;
    const from = -Math.PI / 2 + ((k + 0.12) / plates) * Math.PI * 2;
    const to = -Math.PI / 2 + ((k + 0.88) / plates) * Math.PI * 2;
    const glint = (tick >> 3) % plates === k;
    const arc = Array.from({ length: 8 }, (_, i) => {
      const a = from + ((to - from) * i) / 7;
      return [Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry)] as const;
    });
    ctx.globalAlpha = on ? 0.95 : 0.18;
    if (on) {
      ctx.fillStyle = "#0b0f1a";
      for (const [x, y] of arc) ctx.fillRect(x - 0.5, y - 0.5, 2, 2);
    }
    arc.forEach(([x, y], i) => {
      ctx.fillStyle = on && glint ? "#ffffff" : on && i % 3 === 1 ? hi : main;
      ctx.fillRect(x, y, 1, 1);
    });
  }
  ctx.globalAlpha = 1;
  // The bar over it, with the element's mark in front.
  const bw = Math.max(14, Math.round(body.w));
  const bx = Math.round(cx - bw / 2);
  const by = Math.round(body.y - 13);
  ctx.fillStyle = "#0b0f1a";
  ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
  const full = Math.max(1, Math.round(bw * shield.left));
  ctx.fillStyle = main;
  ctx.fillRect(bx, by, full, 2);
  ctx.fillStyle = hi;
  ctx.fillRect(bx, by, full, 0.5);
  drawElementMark(ctx, shield.element, bx - 4, by + 1, 1, tick);
}
