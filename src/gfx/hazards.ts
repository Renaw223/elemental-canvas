// Draws the bosses' signature attacks (game/battle/signatures.ts): first the warning that shows
// where and when one lands, then the thing itself.

import type { Battle } from "../game/battle/battle";
import { SIGNATURE, type Hazard, type Mark } from "../game/battle/signatures";
import { THEME, cssColor } from "./palette";
import {
  fillPolygon,
  kochSnowflake,
  lightningPath,
  plotLine,
  plotPolyline,
  type Point,
} from "./shapes";

const ROSE = cssColor(THEME.rose);
const INK = "#0b0f1a";
const HEX = "#b77cff";
const FOAM = "#e2f5ff";
const ELECTRO = cssColor(THEME.electro.main);
const ELECTRO_HI = cssColor(THEME.electro.hi);
const ICE = cssColor(THEME.cryo.main);
const ICE_HI = cssColor(THEME.cryo.hi);
const ICE_DEEP = cssColor(THEME.cryo.deep);
const FIRE = cssColor(THEME.pyro.main);
const FIRE_HI = cssColor(THEME.pyro.hi);
const FIRE_DEEP = cssColor(THEME.pyro.deep);

type Draw = (ctx: CanvasRenderingContext2D, battle: Battle, h: Hazard, tick: number) => void;

/** A fixed random number from 0 to 1 for a position: the same picture every frame. */
function noise(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

/** How close a mark is to landing, 0 to 1. */
const ripe = (m: Mark, t: number): number =>
  Math.max(0, Math.min(1, (t - m.from) / Math.max(1, m.at - m.from)));

/**
 * The Herald's brush, its tip at (x, floor - up): strands of hair that bend away from where the
 * stroke goes, a brass ferrule that holds them, and a handle that leans back.
 */
function drawBrush(ctx: CanvasRenderingContext2D, x: number, floor: number, tall: number): void {
  const neckX = x + 9;
  const strands = 11;
  for (let k = 0; k < strands; k++) {
    const t = k / (strands - 1);
    const rows = tall - Math.round(noise(k * 3.1) * 2);
    for (let row = 0; row <= rows; row++) {
      // 0 at the ferrule, 1 at the floor: the strands fan out and bend the further down they are.
      const v = row / tall;
      const sx = neckX - 2 + t * 4 + (t - 0.35) * 9 * v - 5 * v * v;
      ctx.fillStyle = v > 0.82 && k < 4 ? ROSE : k % 4 === 1 ? "#3a3150" : INK;
      ctx.fillRect(Math.round(sx), floor - tall + row, 1, 1);
    }
  }
  fillPolygon(
    ctx,
    [
      [neckX - 3, floor - tall],
      [neckX + 4, floor - tall],
      [neckX + 6, floor - tall - 5],
      [neckX + 1, floor - tall - 6],
    ],
    "#c79a4e",
  );
  plotLine(ctx, neckX - 1, floor - tall - 2, neckX + 5, floor - tall - 1, "#7a5626");
  plotLine(ctx, neckX + 2, floor - tall - 5, neckX + 10, floor - tall - 25, "#8a5a40");
  plotLine(ctx, neckX + 3, floor - tall - 5, neckX + 11, floor - tall - 25, "#b07a54");
  plotLine(ctx, neckX + 4, floor - tall - 5, neckX + 12, floor - tall - 25, "#4c3028");
}

/** Painted Out: one long dry stroke that leaves the field pale behind it. */
const drawErase: Draw = (ctx, battle, h, tick) => {
  const floor = battle.groundY;
  const { height, windup, width } = SIGNATURE.erase;
  const tall = Math.max(5, Math.round(height * Math.max(0.45, h.power)));
  const x = Math.round(h.x);
  if (h.t <= windup) {
    // The brush comes down.
    drawBrush(ctx, x - 2, floor - Math.round((1 - h.t / windup) * 22), tall);
    return;
  }
  // The stroke: bristle lines, each with its own gaps, fading with distance.
  for (let row = 0; row < tall; row++) {
    const len = 30 + Math.round(noise(row * 3.7) * 40);
    ctx.fillStyle = row % 4 === 0 ? ROSE : row % 4 === 2 ? "#cfc6da" : "#f1ecf5";
    for (let k = 0; k < len; k += 2) {
      if (noise(row * 13 + Math.floor((x + k) / 3)) < 0.1 + (0.5 * k) / len) continue;
      ctx.globalAlpha = 0.75 * (1 - k / len);
      ctx.fillRect(x + width + k, floor - 1 - row, 2, 1);
    }
  }
  // Wet ink pushed ahead of the hair.
  ctx.globalAlpha = 0.95;
  for (let row = 0; row < 4; row++) {
    const run = 5 - row + Math.round(noise(row + (tick >> 2)) * 3);
    ctx.fillStyle = row === 3 ? ROSE : INK;
    ctx.fillRect(x - run, floor - 1 - row, run + 4, 1);
  }
  ctx.globalAlpha = 1;
  drawBrush(ctx, x, floor, tall);
};

/** Thunder Song: a thin line finds the spot, narrows, and the bolt comes down it. */
const drawThunder: Draw = (ctx, battle, h, tick) => {
  for (const m of h.marks) {
    const bottom = m.shrine ? battle.shrine.y : battle.groundY;
    const since = h.t - m.at;
    if (m.landed) {
      if (since > 12) continue;
      ctx.globalAlpha = 1 - since / 12;
      ctx.fillStyle = ELECTRO;
      ctx.fillRect(m.x - 3, 0, 7, bottom);
      for (let k = 0; k < 2; k++) {
        const seed = m.x * 3 + k * 17 + (h.t >> 1);
        let n = 0;
        const path = lightningPath([m.x, 0], [m.x, bottom], () => noise(seed + n++), 0.12, 5);
        plotPolyline(ctx, path, k ? ELECTRO_HI : "#ffffff", false);
      }
      continue;
    }
    const p = ripe(m, h.t);
    const half = Math.round(m.half + (1 - p) * 10);
    ctx.globalAlpha = 0.12 + p * 0.2;
    ctx.fillStyle = ELECTRO;
    ctx.fillRect(m.x - m.half, 0, m.half * 2 + 1, bottom);
    ctx.globalAlpha = p > 0.7 && (tick >> 1) & 1 ? 1 : 0.8;
    ctx.fillStyle = p > 0.7 ? "#ffffff" : ELECTRO_HI;
    ctx.fillRect(m.x - half, 0, 1, bottom);
    ctx.fillRect(m.x + half, 0, 1, bottom);
    ctx.fillRect(m.x - m.half, bottom - 1, m.half * 2 + 1, 1);
  }
};

/** A random walk: each cell the crack goes one up, one down, or straight on, from 0 to 3 deep. */
const CRACK: readonly number[] = (() => {
  const out: number[] = [];
  let d = 1;
  for (let x = 0; x < 192; x++) {
    d = Math.max(0, Math.min(3, d + Math.floor(noise(x * 1.7 + 5) * 3) - 1));
    out.push(d);
  }
  return out;
})();

/** Breaking Ground: a jagged crack (a random walk) with glowing fissures, then rock teeth. */
const drawQuake: Draw = (ctx, battle, h, tick) => {
  const floor = battle.groundY;
  const depth = (x: number): number => CRACK[Math.max(0, x) % CRACK.length]!;
  const first = h.marks[0];
  const glow = first?.at
    ? Math.max(0, Math.min(1, 1 - (first.at - h.t) / SIGNATURE.quake.wait))
    : 0;
  const landed = first?.landed ?? false;
  const since = landed ? h.t - first!.at : 0;
  const fade = landed ? Math.max(0, 1 - since / 40) : 1;
  ctx.globalAlpha = fade;
  ctx.fillStyle = INK;
  for (let x = Math.round(h.x); x < h.homeX; x++) ctx.fillRect(x, floor - 1 + depth(x), 1, 2);
  for (const m of h.marks) {
    if (m.x + m.half < h.x) continue;
    for (let x = m.x - m.half; x <= m.x + m.half; x++) {
      const near = 1 - Math.abs(x - m.x) / (m.half + 1);
      const d = depth(x) + Math.round(near * 4);
      ctx.globalAlpha = fade * (0.55 + 0.45 * glow);
      ctx.fillStyle = INK;
      ctx.fillRect(x, floor - 1, 1, d + 2);
      ctx.fillStyle = glow > 0.6 && (tick >> 2) & 1 ? FIRE_HI : FIRE;
      ctx.fillRect(x, floor + Math.round(d * 0.4), 1, Math.max(1, Math.round(d * 0.6)));
      if (landed) continue;
      // Light leaks out of the crack: how high tells how soon.
      ctx.globalAlpha = 0.1 + glow * 0.28;
      ctx.fillStyle = FIRE;
      const up = Math.round((4 + near * 10) * glow);
      ctx.fillRect(x, floor - 1 - up, 1, up);
    }
    if (!landed || since > 30) continue;
    // The ground bursts up in slabs.
    const rise = Math.sin(Math.min(1, since / 26) * Math.PI);
    ctx.globalAlpha = 1;
    for (let k = -2; k <= 2; k++) {
      const x = m.x + k * 4;
      const tall = Math.round((SIGNATURE.quake.height + 3 - Math.abs(k) * 3) * rise);
      if (tall < 1) continue;
      const tip: Point = [x + k * 1.5, floor - tall];
      fillPolygon(ctx, [[x - 3, floor], tip, [x + 3, floor]], k & 1 ? "#6a4a38" : "#8f6a4c");
      plotLine(ctx, x - 3, floor, tip[0], tip[1], "#d8a878");
      ctx.fillStyle = FIRE;
      ctx.fillRect(x - 1, floor - 2, 2, 1);
    }
  }
};

/** The ground under a burning patch: embers gather, then a glowing bed. */
const drawScorch: Draw = (ctx, battle, h, tick) => {
  const floor = battle.groundY;
  for (const m of h.marks) {
    if (m.out || h.t > m.at + SIGNATURE.scorch.last) continue;
    const p = ripe(m, h.t);
    ctx.globalAlpha = 0.5 + p * 0.4;
    for (let x = m.x - m.half; x <= m.x + m.half; x++) {
      ctx.fillStyle = noise(x * 7 + (tick >> 3)) < 0.3 + p * 0.7 ? FIRE : FIRE_DEEP;
      ctx.fillRect(x, floor - 1, 1, 2);
    }
    if (m.landed) continue;
    // The edges of the patch blink while it heats up.
    ctx.globalAlpha = (tick >> 2) & 1 ? 0.95 : 0.5;
    ctx.fillStyle = FIRE_HI;
    const up = 3 + Math.round(p * 5);
    ctx.fillRect(m.x - m.half, floor - 1 - up, 1, up);
    ctx.fillRect(m.x + m.half, floor - 1 - up, 1, up);
  }
};

/** The flames of a burning patch: columns whose height follows two sine waves. */
const drawFlames: Draw = (ctx, battle, h, tick) => {
  const floor = battle.groundY;
  const last = SIGNATURE.scorch.last;
  for (const m of h.marks) {
    const age = h.t - m.at;
    if (m.out || age < 0 || age > last) continue;
    const size = Math.min(1, age / 10) * Math.min(1, (last - age) / 40);
    ctx.globalAlpha = 0.8;
    for (let x = m.x - m.half; x <= m.x + m.half; x++) {
      const edge = 1 - Math.abs(x - m.x) / (m.half + 2);
      const wave =
        0.6 + 0.25 * Math.sin(x * 0.9 + tick * 0.21) + 0.2 * Math.sin(x * 2 - tick * 0.3);
      const tall = (3 + 10 * edge) * wave * size;
      for (const [share, color] of [
        [1, FIRE_DEEP],
        [0.75, FIRE],
        [0.35, FIRE_HI],
      ] as const) {
        const up = Math.round(tall * share);
        if (up < 1) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, floor - 1 - up, 1, up);
      }
    }
  }
};

/** Flash Step: a thin cross of light where she will stand, then the arc of the cut. */
const drawFlash: Draw = (ctx, battle, h, tick) => {
  const floor = battle.groundY;
  const F = SIGNATURE.flash;
  for (const m of h.marks) {
    const y = floor - 16;
    if (!m.landed) {
      const p = Math.min(1, (h.t - m.from) / F.arrive);
      const len = Math.round(3 + p * 12);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = (tick >> 1) & 1 ? "#ffffff" : "#cdbff5";
      ctx.fillRect(m.x - len, y, len * 2 + 1, 1);
      ctx.fillRect(m.x, y - len, 1, len * 2 + 1);
      // The reach of the blade, so a step out of it is a plan and not a guess.
      ctx.globalAlpha = 0.5 + p * 0.5;
      ctx.fillStyle = ROSE;
      const reach = Math.round(m.half + F.reach);
      for (let x = m.x - reach; x <= m.x + reach; x += 3) ctx.fillRect(x, floor - 1, 2, 1);
      continue;
    }
    const since = h.t - m.at;
    if (since > 12) continue;
    const r = m.half + F.reach;
    const sweep = Math.min(1, (since + 2) / 5);
    ctx.globalAlpha = 1 - since / 13;
    for (let w = 0; w < 4; w++) {
      const arc: Point[] = [];
      for (let k = 0; k <= 14; k++) {
        const a = Math.PI * (1.08 - 1.16 * (k / 14) * sweep);
        arc.push([m.x + Math.cos(a) * (r - w), y + 8 - Math.sin(a) * (14 - w * 1.5)]);
      }
      plotPolyline(ctx, arc, w === 0 ? "#ffffff" : w < 3 ? "#cdbff5" : "#7a5ab8", false);
    }
  }
};

/** Rising Tide: the shallow water drains off, then a wave made of summed sines rolls in. */
const drawTide: Draw = (ctx, battle, h, tick) => {
  const floor = battle.groundY;
  const T = SIGNATURE.tide;
  const w = battle.grid.width;
  const deep = "#1c5a8a";
  const main = "#3f8fc4";
  if (h.t <= T.pull) {
    // A film of water slides back toward the sea, and the sea stands up at the edge.
    const p = h.t / T.pull;
    const from = battle.shrine.x + battle.shrine.w + p * (w - 60);
    ctx.globalAlpha = 0.75;
    for (let x = Math.round(from); x < w; x++) {
      ctx.fillStyle = (x + (tick >> 1)) % 7 === 0 ? FOAM : main;
      ctx.fillRect(x, floor - 1 - ((x + tick) % 11 === 0 ? 1 : 0), 1, 2);
    }
    for (let k = 0; k < 10; k++) {
      const tall = Math.round((T.height * 1.2 * p * p * (k + 1)) / 10);
      ctx.fillStyle = k > 6 ? deep : main;
      ctx.fillRect(w - 10 + k, floor - tall, 1, tall);
    }
    return;
  }
  const tall = T.height * Math.max(0.35, h.power);
  for (let k = -3; k < 74; k++) {
    const x = Math.round(h.x) + k;
    if (x < battle.shrine.x || x >= w) continue;
    // A steep curling front, then swells behind it.
    const swell = 0.72 + 0.16 * Math.sin(k * 0.35 - tick * 0.2) + 0.1 * Math.sin(k * 0.13 + 1);
    const body =
      k < 8
        ? tall * Math.sin(((k + 4) / 12) * (Math.PI / 2))
        : tall * swell * Math.max(0, 1 - (k - 8) / 70);
    const top = Math.round(body);
    if (top < 1) continue;
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = deep;
    ctx.fillRect(x, floor - top, 1, top);
    ctx.fillStyle = main;
    ctx.fillRect(x, floor - top, 1, Math.max(1, Math.round(top * 0.55)));
    ctx.fillStyle = FOAM;
    if (k < 9 || noise(x * 3 + (tick >> 3)) < 0.35) ctx.fillRect(x, floor - top - 1, 1, 2);
  }
  // Foam thrown forward from the crest.
  ctx.globalAlpha = 0.95;
  for (let k = 0; k < 12; k++) {
    const fx = h.x - 4 + noise(k * 5 + (tick >> 1)) * 9;
    const fy = floor - tall - 3 + noise(k + (tick >> 1) * 0.7) * 7;
    ctx.fillStyle = k & 1 ? "#ffffff" : FOAM;
    ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
  }
};

/** Binding Thread: a hanging curve (a catenary) from her hand to the hero that pulls straight. */
const drawThread: Draw = (ctx, battle, h, tick) => {
  const T = SIGNATURE.thread;
  const floor = battle.groundY;
  const r = h.owner.rect;
  const from: Point = [r.x + 2, r.y + r.h * 0.42];
  const hero = battle.hero;
  const to: Point = [hero.centerX, floor - hero.lift - 11];
  const p = h.t / T.hold;
  const sag = 22 * (1 - p) * (1 - p);
  const blink = p > 0.7 && (tick >> 1) & 1;
  for (let s = 1; s >= 0; s--) {
    const pts: Point[] = [];
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      // cosh makes the hanging curve; scaled so both ends stay where they are tied.
      const drop = (Math.cosh(1.4) - Math.cosh(1.4 * (t * 2 - 1))) / (Math.cosh(1.4) - 1);
      const shake = p > 0.7 ? Math.sin(tick * 1.3 + k) * (p - 0.7) * 3 : 0;
      pts.push([
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t + drop * sag + s + shake,
      ]);
    }
    plotPolyline(ctx, pts, s ? "#3a1a5e" : blink ? "#ffffff" : HEX, false);
  }
  // The knot, and how far to walk until it snaps.
  ctx.fillStyle = HEX;
  ctx.fillRect(Math.round(to[0]) - 3, Math.round(to[1]), 7, 1);
  ctx.fillRect(Math.round(to[0]) - 3, Math.round(to[1]) + 2, 7, 1);
  for (const side of [-1, 1]) {
    const x = Math.round(h.x + side * T.slack);
    if (x < battle.heroBounds.min + 4) continue;
    ctx.globalAlpha = (tick >> 3) & 1 ? 0.95 : 0.5;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, floor - 7, 1, 7);
    for (let k = 1; k <= 2; k++) {
      ctx.fillRect(x - side * k, floor - 4 - k, 1, 1);
      ctx.fillRect(x - side * k, floor - 4 + k, 1, 1);
    }
  }
};

/** Cold Snap: a ring of frost closes in, a flake grows over it, and ice stands up where it lands. */
const drawSnap: Draw = (ctx, battle, h, tick) => {
  const floor = battle.groundY;
  for (const m of h.marks) {
    const p = ripe(m, h.t);
    if (!m.landed) {
      ctx.globalAlpha = 0.16 + p * 0.22;
      ctx.fillStyle = ICE;
      ctx.fillRect(m.x - m.half, floor - 26, m.half * 2 + 1, 26);
      // The two walls of cold close on the edge of the ring.
      const reach = m.half + Math.round((1 - p) * 14);
      const now = p > 0.75 ? "#ffffff" : ICE_HI;
      ctx.globalAlpha = p > 0.75 && (tick >> 1) & 1 ? 1 : 0.8;
      ctx.fillStyle = now;
      ctx.fillRect(m.x - reach, floor - 26, 1, 26);
      ctx.fillRect(m.x + reach, floor - 26, 1, 26);
      ctx.fillRect(m.x - m.half, floor - 1, m.half * 2 + 1, 1);
      plotPolyline(ctx, kochSnowflake(m.x, floor - 34, 3 + p * 6, 2, tick * 0.02), now);
      continue;
    }
    const since = h.t - m.at;
    if (since > 26) continue;
    const size = since < 5 ? (since + 1) / 5 : 1 - Math.max(0, since - 16) / 10;
    ctx.globalAlpha = 0.9 * Math.min(1, size + 0.2);
    for (let k = -3; k <= 3; k++) {
      const x = m.x + k * 3;
      const tall = Math.round((19 - Math.abs(k) * 4 + (k & 1) * 3) * size);
      if (tall < 1) continue;
      const tip: Point = [x + k * 0.6, floor - tall];
      fillPolygon(ctx, [[x - 2, floor], tip, [x + 2, floor]], k & 1 ? ICE : ICE_DEEP);
      plotLine(ctx, x - 2, floor, tip[0], tip[1], "#ffffff");
    }
  }
};

/** On the ground, under the hero; and what sweeps over the hero or reaches for them. */
const BEHIND: Partial<Record<Hazard["kind"], Draw>> = {
  quake: drawQuake,
  scorch: drawScorch,
  snap: drawSnap,
  thunder: drawThunder,
};
const FRONT: Partial<Record<Hazard["kind"], Draw>> = {
  erase: drawErase,
  tide: drawTide,
  thread: drawThread,
  flash: drawFlash,
  scorch: drawFlames,
};

export function drawHazards(
  ctx: CanvasRenderingContext2D,
  battle: Battle,
  tick: number,
  layer: "behind" | "front",
): void {
  for (const h of battle.hazards) {
    ctx.globalAlpha = 1;
    (layer === "behind" ? BEHIND : FRONT)[h.kind]?.(ctx, battle, h, tick);
  }
  ctx.globalAlpha = 1;
}
