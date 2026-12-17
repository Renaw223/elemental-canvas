import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/config";
import { BOSS_SCALE } from "../src/game/battle/battle";
import { ENEMIES, type EnemyKind } from "../src/game/battle/enemies";
import { ENEMY_PIXELS } from "../src/gfx/enemypixels";
import { BOSS_EYES, FOE_FRAMES, FOE_MARGIN, FOE_PX, decodePixels, foeShift } from "../src/gfx/foes";

const KINDS = Object.keys(ENEMIES) as EnemyKind[];
const RANKS = ["lesser", "boss"] as const;
const phases = Array.from({ length: FOE_FRAMES }, (_, k) => (k / FOE_FRAMES) * Math.PI * 2);

describe("Enemy art", () => {
  it("is drawn at the same pixel size as the field and the heroes", () => {
    expect(FOE_PX).toBe(CONFIG.grid.renderScale);
  });

  it("every row of every picture unpacks to the full width", () => {
    for (const kind of KINDS) {
      for (const rank of RANKS) {
        const art = ENEMY_PIXELS[kind][rank];
        expect(art.palette.length % 6).toBe(0);
        for (const row of art.rows.split("/")) {
          let width = 0;
          for (const [, n] of row.matchAll(/(\d*)([a-zA-Z.])/g)) width += n ? Number(n) : 1;
          expect(width).toBe(art.width);
        }
        const still = decodePixels(art);
        const solid = still.px.filter((p) => p !== 0).length;
        expect(solid / still.px.length).toBeGreaterThan(0.2);
      }
    }
  });

  it("is about as tall as the box it is hit in", () => {
    for (const kind of KINDS) {
      for (const rank of RANKS) {
        const tall = decodePixels(ENEMY_PIXELS[kind][rank]).height / FOE_PX;
        const box = ENEMIES[kind].h * (rank === "boss" ? BOSS_SCALE : 1);
        expect(tall / box, `${kind} ${rank}`).toBeGreaterThan(0.7);
        expect(tall / box, `${kind} ${rank}`).toBeLessThan(1.5);
      }
    }
  });
});

describe("Enemy motion", () => {
  const steps = Array.from({ length: 11 }, (_, i) => i / 10);

  it("loops, and never pushes the art past its margin", () => {
    for (const kind of KINDS) {
      for (const u of steps) {
        for (const v of steps) {
          const a = foeShift(kind, u, v, 0);
          const b = foeShift(kind, u, v, Math.PI * 2);
          expect(a.dx).toBeCloseTo(b.dx, 9);
          expect(a.dy).toBeCloseTo(b.dy, 9);
          for (const phase of phases) {
            const s = foeShift(kind, u, v, phase);
            if (u === 0 || u === 1) expect(Math.abs(s.dx)).toBeLessThanOrEqual(FOE_MARGIN);
            // The tips of the dragon's wings reach a little further than the margin, but the
            // corners of its picture are empty.
            if (v === 0 || v === 1)
              expect(Math.abs(s.dy)).toBeLessThanOrEqual(FOE_MARGIN + (kind === "dragon" ? 4 : 0));
          }
        }
      }
    }
  });

  it("keeps the feet of walkers on the ground", () => {
    for (const kind of ["brute", "drake"] as const)
      for (const phase of phases) {
        const s = foeShift(kind, 0.4, 1, phase);
        expect(Math.abs(s.dx) + Math.abs(s.dy)).toBeLessThan(0.01);
      }
  });

  it("every boss has its eyes marked inside its picture", () => {
    for (const kind of KINDS) {
      expect(BOSS_EYES[kind].x).toBeGreaterThan(0);
      expect(BOSS_EYES[kind].x).toBeLessThan(1);
      expect(BOSS_EYES[kind].y).toBeGreaterThan(0);
      expect(BOSS_EYES[kind].y).toBeLessThan(1);
    }
  });
});
