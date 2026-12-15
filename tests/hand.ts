import { Rng } from "../src/core/rng";
import type { Pt } from "../src/game/drawing/gesture";

/**
 * Imitates strokes drawn by a real hand, for measuring how often a shape is read right. A hand does
 * not jitter at every point: it bends slowly, rounds its corners, squashes the shape, and stops a
 * little before or after the start. `mess` sets how much: 0.5 is careful, 1 is quick, 1.5 sloppy.
 */
export type Drawn = "circle" | "triangle" | "square" | "star" | "sword" | "chevron" | "line";

const TAU = Math.PI * 2;

/** The ideal corners (or many points for a round shape) around 0,0 with a radius of about 1. */
function ideal(kind: Drawn, rng: Rng): { pts: Pt[]; closed: boolean; round: boolean } {
  const at = (a: number, r = 1): Pt => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  const list = (n: number, f: (i: number) => Pt): Pt[] => Array.from({ length: n }, (_, i) => f(i));
  switch (kind) {
    case "circle":
      return { pts: list(48, (i) => at((i / 48) * TAU)), closed: true, round: true };
    case "triangle":
      return { pts: list(3, (i) => at((i / 3) * TAU)), closed: true, round: false };
    case "square": {
      const a = Math.PI / 4 + (rng.next() - 0.5) * 0.4;
      return { pts: [at(a), at(Math.PI - a), at(Math.PI + a), at(-a)], closed: true, round: false };
    }
    case "star":
      return { pts: list(5, (i) => at(((i * 2) / 5) * TAU)), closed: true, round: false };
    case "sword": {
      const thin = 0.16 + rng.next() * 0.1;
      const pts = list(48, (i) => at((i / 48) * TAU)).map((p) => ({ x: p.x, y: p.y * thin }));
      return { pts, closed: true, round: true };
    }
    case "chevron": {
      const a = 0.45 + rng.next() * 0.3;
      return {
        pts: [at(Math.PI - a), { x: 0.6, y: 0 }, at(Math.PI + a)],
        closed: false,
        round: false,
      };
    }
    case "line":
      return { pts: [at(Math.PI), at(0)], closed: false, round: false };
  }
}

export function drawByHand(kind: Drawn, seed: number, mess: number): Pt[] {
  const rng = new Rng(seed * 7919 + 13);
  const spread = (): number => rng.next() * 2 - 1;
  const { pts, closed, round } = ideal(kind, rng);
  const radius = kind === "sword" || kind === "line" ? 14 + rng.next() * 8 : 8 + rng.next() * 11;

  // Corners land a little off. Round shapes get their slips from the slow bend below instead.
  const corners = round
    ? pts
    : pts.map((p) => ({ x: p.x + spread() * 0.13 * mess, y: p.y + spread() * 0.13 * mess }));

  // Walk the outline in small steps. A closed stroke may stop early or run past its start.
  const n = corners.length;
  const sides = closed ? n : n - 1;
  const first = round ? rng.int(n) : 0;
  const close = closed ? 1 + (spread() * 0.11 - 0.02) * mess : 1;
  const steps = 160;
  let path: Pt[] = [];
  for (let i = 0; i <= steps * close; i++) {
    const at = (i / steps) * sides;
    const k = Math.floor(at);
    const t = at - k;
    const a = corners[(first + k) % n]!;
    const b = corners[Math.min(first + k + 1, closed ? Infinity : n - 1) % n]!;
    path.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }

  // Rounded corners: each point moves toward the average of its neighbours along the stroke.
  const reach = Math.round((kind === "star" ? 2 : 5) * mess);
  path = path.map((_, i) => {
    const r = Math.min(reach, i, path.length - 1 - i);
    let x = 0;
    let y = 0;
    for (let k = -r; k <= r; k++) {
      x += path[i + k]!.x;
      y += path[i + k]!.y;
    }
    return { x: x / (2 * r + 1), y: y / (2 * r + 1) };
  });

  // The slow bend of a hand, a spiral drift, a squash, and a turn of the whole drawing.
  const soft = kind === "sword" || kind === "line" ? 0.025 : 0.055;
  const waves = [1, 2, 3].map((f) => ({
    f: f + rng.next(),
    ax: spread() * soft * mess,
    ay: spread() * soft * mess,
    p: rng.next() * TAU,
  }));
  const drift = kind === "circle" ? spread() * 0.13 * mess : 0;
  const squash = kind === "sword" || kind === "line" ? 1 : 1 - rng.next() * 0.3 * mess;
  const turn = rng.next() * TAU;
  const back = kind === "circle" ? rng.next() * TAU : 0;
  return path.map((p, i) => {
    const t = i / path.length;
    let x = p.x * (1 + drift * t);
    let y = p.y * (1 + drift * t);
    for (const w of waves) {
      x += Math.sin(t * w.f * TAU + w.p) * w.ax;
      y += Math.cos(t * w.f * TAU + w.p) * w.ay;
    }
    const sx = (x * Math.cos(back) - y * Math.sin(back)) * radius;
    const sy = (x * Math.sin(back) + y * Math.cos(back)) * squash * radius;
    const jitter = 0.35 * mess;
    return {
      x: Math.round(90 + sx * Math.cos(turn) - sy * Math.sin(turn) + spread() * jitter),
      y: Math.round(52 + sx * Math.sin(turn) + sy * Math.cos(turn) + spread() * jitter),
    };
  });
}
