// The itch.io cover image (630 x 500), drawn as pixel art with the game's own graphics code: a
// 126 x 100 picture scaled 5 times. tools/store-shots.mjs loads this module from the dev server.

import { PARTY } from "../src/game/party/characters";
import { drawText, textWidth } from "../src/gfx/font";
import { drawPortrait } from "../src/gfx/heroes";
import { THEME, cssColor } from "../src/gfx/palette";
import {
  circlePixels,
  fillPolygon,
  plot,
  plotLine,
  regularPolygon,
  type Point,
} from "../src/gfx/shapes";

const W = 126;
const H = 100;
const SCALE = 5;
const INK = "#0b0f1a";

/** Text with a one pixel dark outline all around, so it reads over anything. */
function outlined(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  color: string,
  scale: number,
) {
  const x = Math.round((W - textWidth(text, scale)) / 2);
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    drawText(ctx, text, x + dx!, y + dy!, INK, INK, scale);
  }
  drawText(ctx, text, x, y, color, INK, scale);
}

/** A thick outline: the shape traced again one pixel to the right and down. */
function thickShape(ctx: CanvasRenderingContext2D, pts: readonly Point[], color: string) {
  for (const [ox, oy] of [
    [0, 0],
    [1, 0],
    [0, 1],
  ]) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      plotLine(
        ctx,
        Math.round(a[0] + ox!),
        Math.round(a[1] + oy!),
        Math.round(b[0] + ox!),
        Math.round(b[1] + oy!),
        color,
      );
    }
  }
}

export function drawCover(): HTMLCanvasElement {
  const small = document.createElement("canvas");
  small.width = W;
  small.height = H;
  const ctx = small.getContext("2d")!;

  // Night sky: bands from navy to a deep violet, with an ordered dither between them.
  const bands = ["#0e1424", "#141a33", "#1b1d3f", "#261f4a", "#33234f"];
  const band = H / bands.length;
  for (let y = 0; y < H; y++) {
    const i = Math.min(bands.length - 1, Math.floor(y / band));
    const t = (y % band) / band;
    for (let x = 0; x < W; x++) {
      const next = t > 0.5 && (x + y) % 2 === 0 && i + 1 < bands.length;
      ctx.fillStyle = bands[next ? i + 1 : i]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Focus lines from the middle of the title, like the burst cut-in (polar coordinates).
  const cx = 63;
  const cy = 30;
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2 + 0.05;
    const r0 = 34 + (k % 3) * 6;
    plotLine(
      ctx,
      Math.round(cx + Math.cos(a) * r0),
      Math.round(cy + Math.sin(a) * r0),
      Math.round(cx + Math.cos(a) * 120),
      Math.round(cy + Math.sin(a) * 120),
      k % 2 ? "#2c2f5a" : "#3a3466",
    );
  }

  // Stars.
  for (const [x, y] of [
    [6, 5],
    [19, 47],
    [112, 8],
    [118, 44],
    [33, 3],
    [92, 50],
  ]) {
    plot(ctx, [[x!, y!]], "#cfd6ff");
  }

  // The drawn shapes the game is about, in element colors behind the title.
  const tri = regularPolygon(cx, cy + 8, 36, 3, -Math.PI / 2);
  fillPolygon(ctx, tri, "#2b2348");
  thickShape(ctx, tri, cssColor(THEME.pyro.main));
  // A circle and a square on either side of the tagline, the other shapes a player can draw.
  for (const r of [5, 6]) plot(ctx, circlePixels(15, 51, r), cssColor(THEME.hydro.main));
  thickShape(ctx, regularPolygon(110, 51, 7, 4, Math.PI / 4), cssColor(THEME.geo.main));
  // Sparks of lightning at the corners of the triangle.
  for (const [x, y] of tri) {
    plot(
      ctx,
      [
        [Math.round(x), Math.round(y) - 2],
        [Math.round(x) - 2, Math.round(y)],
        [Math.round(x) + 2, Math.round(y)],
        [Math.round(x), Math.round(y) + 2],
      ],
      cssColor(THEME.electro.hi),
    );
  }

  // Title.
  outlined(ctx, "ELEMENTAL", 13, cssColor(THEME.ui.gold), 3);
  outlined(ctx, "CANVAS", 31, cssColor(THEME.ui.cream), 3);

  // The four heroes, side by side on their element color.
  const top = 59;
  PARTY.forEach((c, i) => {
    const x = 3 + i * 30;
    ctx.fillStyle = INK;
    ctx.fillRect(x - 1, top - 1, 32, 33);
    ctx.fillStyle = cssColor(c.tone.deep);
    ctx.fillRect(x, top, 30, 31);
    ctx.fillStyle = cssColor(c.tone.main);
    ctx.fillRect(x, top, 30, 3);
    drawPortrait(ctx, c.id, x - 1, top + 1, 32);
  });

  // Tagline on a gold band at the bottom.
  ctx.fillStyle = INK;
  ctx.fillRect(0, 91, W, 9);
  ctx.fillStyle = cssColor(THEME.ui.gold);
  ctx.fillRect(0, 92, W, 1);
  outlined(ctx, "DRAW TO ATTACK", 52, cssColor(THEME.ui.cream), 1);
  drawText(
    ctx,
    "DEFEND THE SHRINE",
    Math.round((W - textWidth("DEFEND THE SHRINE")) / 2),
    94,
    cssColor(THEME.ui.gold),
    INK,
  );

  const big = document.createElement("canvas");
  big.width = W * SCALE;
  big.height = H * SCALE;
  const out = big.getContext("2d")!;
  out.imageSmoothingEnabled = false;
  out.drawImage(small, 0, 0, big.width, big.height);
  return big;
}
