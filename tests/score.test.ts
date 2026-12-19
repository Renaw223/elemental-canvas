import { describe, expect, it } from "vitest";
import { STEPS_PER_BAR, stepSeconds } from "../src/audio/musicData";
import {
  ALL_SCORES,
  BATTLE_SCORES,
  BOSS_SCORES,
  LAYERS,
  MENU_SCORE,
  bar,
  chord,
  pitch,
  type Score,
} from "../src/audio/score";

/** The notes of one bar of one layer, flattened. */
function barNotes(score: Score, layer: (typeof LAYERS)[number], b: number) {
  return Array.from({ length: STEPS_PER_BAR }, (_, i) =>
    score.notes(layer, b * STEPS_PER_BAR + i).map((n) => ({ ...n, at: i })),
  ).flat();
}

describe("Score notation", () => {
  it("reads pitch names, bars, and chords", () => {
    expect(pitch("C4")).toBe(60);
    expect(pitch("F#5")).toBe(78);
    expect(pitch("Bb4")).toBe(70);
    expect(bar("E5:3 F#5:1 r:4 B5:8")).toEqual([
      [0, 76, 3],
      [3, 78, 1],
      [8, 83, 8],
    ]);
    expect(() => bar("E5:4 G5:4")).toThrow();
    expect(chord("Em")).toEqual({ root: 40, tones: [59, 64, 67 - 12].sort((a, b) => a - b) });
    expect(chord("D/F#").root).toBe(42);
    expect(
      chord("B7")
        .tones.map((t) => t % 12)
        .sort(),
    ).toEqual([3, 6, 9]);
  });
});

describe("The soundtrack", () => {
  it("gives every place a battle theme and a boss theme of its own", () => {
    const names = ALL_SCORES.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const score of [...Object.values(BATTLE_SCORES), ...Object.values(BOSS_SCORES)]) {
      expect(score.loopSteps % STEPS_PER_BAR, score.name).toBe(0);
      for (const layer of LAYERS) {
        const count = Array.from(
          { length: score.loopSteps },
          (_, s) => score.notes(layer, s).length,
        );
        expect(
          count.reduce((a, b) => a + b),
          `${score.name} ${layer}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("loops seamlessly and never plays a silent or empty note", () => {
    for (const score of [MENU_SCORE, ...ALL_SCORES]) {
      for (const layer of LAYERS) {
        expect(score.notes(layer, score.loopSteps)).toEqual(score.notes(layer, 0));
        for (let s = 0; s < score.loopSteps; s++) {
          for (const n of score.notes(layer, s)) {
            expect(n.steps, score.name).toBeGreaterThan(0);
            expect(n.velocity, `${score.name} ${n.voice}`).toBeGreaterThan(0);
            expect(n.velocity).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });

  it("brings back Lumi's motif, a rising triad, in the middle of every new theme", () => {
    const fresh = [
      BATTLE_SCORES.dusk,
      BATTLE_SCORES.night,
      BATTLE_SCORES.frost,
      BOSS_SCORES.dusk,
      BOSS_SCORES.night,
      BOSS_SCORES.frost,
    ];
    for (const score of fresh) {
      const bars = score.loopSteps / STEPS_PER_BAR;
      const found = Array.from({ length: bars }, (_, b) => b).some((b) => {
        const lead = barNotes(score, "mid", b).filter(
          (n) => n.voice === "violin" || n.voice === "oboe",
        );
        const [a, m, c] = lead.map((n) => n.midi);
        if (a === undefined || m === undefined || c === undefined) return false;
        return [3, 4].includes(m - a) && c - a === 7;
      });
      expect(found, score.name).toBe(true);
    }
  });

  it("has a clear tune in the mid layer of every bar of every fight", () => {
    for (const score of [...Object.values(BATTLE_SCORES), ...Object.values(BOSS_SCORES)]) {
      for (let b = 0; b < score.loopSteps / STEPS_PER_BAR; b++) {
        const pitched = barNotes(score, "mid", b).filter((n) => n.midi >= 60);
        expect(pitched.length, `${score.name} bar ${b + 1}`).toBeGreaterThan(0);
      }
    }
  });

  it("keeps the number of notes a phone has to start each second within reason", () => {
    for (const score of ALL_SCORES) {
      const perStep = Array.from({ length: score.loopSteps }, (_, s) =>
        LAYERS.reduce((sum, layer) => sum + score.notes(layer, s).length, 0),
      );
      const stepsPerSecond = Math.round(1 / stepSeconds(score.bpm));
      let worst = 0;
      for (let s = 0; s < score.loopSteps; s++) {
        let sum = 0;
        for (let k = 0; k < stepsPerSecond; k++) sum += perStep[(s + k) % score.loopSteps]!;
        worst = Math.max(worst, sum);
      }
      expect(worst, score.name).toBeLessThanOrEqual(64);
    }
  });
});
