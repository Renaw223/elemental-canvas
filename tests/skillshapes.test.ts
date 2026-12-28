import { describe, expect, it } from "vitest";
import {
  drain,
  SPENT,
  WEAVE,
  FADE,
  FAINT,
  quench,
  SEAM,
  CLUSTER_H,
  CLUSTER_W,
  FALL_H,
  FALL_STEPS,
  FALL_W,
  FANG_H,
  FANG_W,
  ICE,
  SPIKE_STEPS,
  STONE,
  WATER,
  paintCluster,
  paintFall,
  paintFang,
  standing,
} from "../src/gfx/skillshapes";
import { DamageNumbers } from "../src/gfx/numbers";

const GROUND = 400;
const count = (px: Uint32Array): number => px.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0);
const share = (px: Uint32Array, tone: number): number =>
  px.reduce((n, v) => n + (v === tone ? 1 : 0), 0) / count(px);
function fall(age: number, seed = 5): Uint32Array {
  const px = new Uint32Array(FALL_W * FALL_H);
  paintFall(px, 60, GROUND, age, seed);
  return px;
}

describe("The great shapes of the skills", () => {
  it("stone and ice show every tone, inside a dark edge, and stay in their pictures", () => {
    for (const stone of [true, false]) {
      const px = new Uint32Array(CLUSTER_W * CLUSTER_H);
      for (const seed of [3, 40, 88]) {
        paintCluster(px, stone, 250, seed);
        const tones = stone ? STONE : ICE;
        for (let k = 0; k < 5; k++)
          expect(share(px, tones[k]!), `${stone} ${k}`).toBeGreaterThan(0.02);
        for (let x = 0; x < CLUSTER_W; x++) expect(px[x]).toBe(0);
        // It stands on the ground: the last row is filled under the middle.
        expect(px[(CLUSTER_H - 1) * CLUSTER_W + CLUSTER_W / 2]).not.toBe(0);
      }
    }
  });

  it("painted row by row as they rise, they are the same as painted at once", () => {
    for (const stone of [true, false]) {
      const whole = new Uint32Array(CLUSTER_W * CLUSTER_H);
      paintCluster(whole, stone, 250, 40);
      // What the last one left behind does not show through.
      const parts = new Uint32Array(CLUSTER_W * CLUSTER_H).fill(7);
      for (let age = 0, from = 0; from < CLUSTER_H; age++) {
        const to = Math.round(CLUSTER_H * standing(age));
        paintCluster(parts, stone, 250, 40, [from, to]);
        from = to;
      }
      expect(parts.every((v, i) => v === whole[i])).toBe(true);
    }
  });

  it("a fang covers the spike of field cells it stands on", () => {
    const px = new Uint32Array(FANG_W * FANG_H);
    paintFang(px, 11);
    // The cells of that spike are up to 13 high and lie around the foot of the fang.
    for (let up = 2; up < 44; up += 6) {
      const row = px.subarray((FANG_H - 1 - up) * FANG_W, (FANG_H - up) * FANG_W);
      const half = Math.max(1, 14 * (1 - up / 52));
      for (let dx = -half; dx <= half; dx++) expect(row[Math.round(42 + dx)], `${up}`).not.toBe(0);
    }
  });

  it("the torrent reaches the ground at once, runs out, and is gone", () => {
    const early = fall(2);
    const mid = FALL_W / 2;
    expect(early[(GROUND - 2) * FALL_W + mid]).not.toBe(0);
    // A few torn strands in the sky, and more than twice as much water where it lands.
    for (const seed of [0, 5, 23, 41, 66, 96]) {
      const px = fall(4, seed);
      const rows = (y: number): number => count(px.subarray(y * FALL_W, (y + 40) * FALL_W));
      expect(rows(0), `${seed}`).toBeGreaterThan(0);
      expect(rows(GROUND - 60), `${seed}`).toBeGreaterThan(rows(0) * 2);
    }
    for (const k of [1, 2, 3, 4, 5]) expect(share(early, WATER[k]!), `${k}`).toBeGreaterThan(0.03);
    expect(count(fall(FALL_STEPS - 1))).toBeLessThan(count(early) * 0.08);
    for (let y = 0; y < FALL_H; y++) {
      expect(early[y * FALL_W]).toBe(0);
      expect(early[y * FALL_W + FALL_W - 1]).toBe(0);
    }
  });

  it("the crown leaps up at once and sinks soon, and leaves the number beside the foe to be read", () => {
    const beside = (age: number, seed: number): number[] => {
      const px = fall(age, seed);
      const seen: number[] = [];
      for (let y = GROUND - 110; y < GROUND; y++)
        for (let x = 1; x < FALL_W - 1; x++) {
          const at = px[y * FALL_W + x]!;
          if (Math.abs(x - FALL_W / 2) > 64 && at !== 0) seen.push(at);
        }
      return seen;
    };
    for (const seed of [0, 5, 23, 41, 66, 96]) {
      const high = beside(5, seed);
      expect(high.length, `${seed}`).toBeGreaterThan(300);
      // Most of it is blue: the numbers are white.
      const pale = high.filter((v) => v === WATER[4] || v === WATER[5]).length;
      expect(pale / high.length, `${seed}`).toBeLessThan(0.4);
      expect(beside(21, seed).length, `${seed}`).toBeLessThan(high.length * 0.75);
    }
  });

  it("the gold drains out of a stone from its point down and leaves its shape as it was", () => {
    const gold = new Uint32Array(FANG_W * FANG_H);
    paintFang(gold, 11);
    const px = gold.slice();
    const bright = (o: Uint32Array, from: number, to: number): number =>
      o.subarray(from * FANG_W, to * FANG_W).filter((v) => v === STONE[3] || v === STONE[4]).length;
    // Half way: plain above, a woven strip, and gold as it was below.
    drain(px, FANG_W, FANG_H, 0, 60);
    expect(bright(px, 0, 60 - WEAVE)).toBe(0);
    expect(bright(px, 60 - WEAVE, 60)).toBeGreaterThan(0);
    expect(px.subarray(60 * FANG_W)).toEqual(gold.subarray(60 * FANG_W));
    drain(px, FANG_W, FANG_H, 60 - WEAVE, FANG_H + WEAVE);
    expect(bright(px, 0, FANG_H)).toBe(0);
    for (let i = 0; i < px.length; i++) if ((px[i] === 0) !== (gold[i] === 0)) expect(i).toBe(-1);
    // Some seams still glow, and that dies from the point down too.
    const lit = (from: number, to: number): number =>
      px.subarray(from * FANG_W, to * FANG_W).filter((v) => v === SEAM || v === FAINT).length;
    expect(lit(0, FANG_H)).toBeGreaterThan(40);
    expect(lit(0, FANG_H)).toBeLessThan(px.filter((v) => v !== 0).length * 0.12);
    quench(px, FANG_W, FANG_H, 0, 90);
    expect(lit(0, 90 - FADE)).toBe(0);
    expect(lit(90, FANG_H)).toBeGreaterThan(0);
    quench(px, FANG_W, FANG_H, 90 - FADE, FANG_H + FADE);
    expect(lit(0, FANG_H)).toBe(0);
    for (let i = 0; i < px.length; i++) if ((px[i] === 0) !== (gold[i] === 0)) expect(i).toBe(-1);
    // Every tone of the plain stone is darker than the gold it takes the place of.
    const light = (v: number): number => (v & 255) * 3 + ((v >> 8) & 255) * 6 + ((v >> 16) & 255);
    for (let k = 1; k < 6; k++) expect(light(SPENT[k]!), `${k}`).toBeLessThan(light(STONE[k]!));
  });

  it("spikes shoot up, stand, and sink back into the ground", () => {
    expect(standing(0)).toBeGreaterThan(0.4);
    expect(standing(8)).toBe(1);
    expect(standing(SPIKE_STEPS)).toBe(0);
    for (let a = 35; a < SPIKE_STEPS; a++) expect(standing(a)).toBeLessThanOrEqual(standing(a - 1));
  });
});

describe("The room over the numbers", () => {
  it("is free where no number stands, and ends at the top of one that does", () => {
    const numbers = new DamageNumbers();
    expect(numbers.above(40, 80, 30, 41)).toBe(41);
    const n = numbers.hit({
      amount: 90,
      rect: { x: 50, y: 60, w: 10, h: 20 },
      reaction: "Melt",
      heavy: true,
    });
    const free = numbers.above(n.x - 10, n.x + 10, n.y - 8, n.y + 3);
    expect(free).toBeLessThan(n.y - 2);
    expect(numbers.above(n.x + 40, n.x + 60, n.y - 8, n.y + 3)).toBe(n.y + 3);
  });
});
