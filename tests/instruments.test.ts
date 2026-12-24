import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  UNPITCHED_INSTRUMENTS,
  findOnset,
  parseInstruments,
  pickZone,
  type Instrument,
} from "../src/audio/instruments";
import type { NoteEvent } from "../src/audio/musicData";
import {
  ALL_SCORES,
  BATTLE_SCORES,
  BOSS_SCORES,
  LAYERS,
  MENU_SCORE,
  REGIONS,
  voicesOf,
} from "../src/audio/score";
import { SAMPLED } from "../src/audio/voices";

const DIR = "public/audio/inst";
const list = parseInstruments(JSON.parse(readFileSync(`${DIR}/instruments.json`, "utf8")));

describe("Recorded instruments", () => {
  it("reads the list defensively", () => {
    expect(parseInstruments(null)).toEqual({});
    expect(
      parseInstruments({
        harp: [
          { file: "b.mp3", midi: 70 },
          { file: "a.mp3", midi: 60 },
          { file: "../evil.mp3", midi: 61 },
          { file: "c.mp3", midi: "x" },
        ],
        kazoo: [{ file: "k.mp3", midi: 60 }],
      }),
    ).toEqual({
      harp: [
        { file: "a.mp3", midi: 60 },
        { file: "b.mp3", midi: 70 },
      ],
    });
  });

  it("plays the nearest recording, retuned by the right ratio", () => {
    const zones = [{ midi: 60 }, { midi: 67 }];
    expect(pickZone(zones, 60)).toEqual({ zone: zones[0], rate: 1 });
    expect(pickZone(zones, 72)!.zone).toBe(zones[1]);
    expect(pickZone(zones, 72)!.rate).toBeCloseTo(2 ** (5 / 12));
    expect(pickZone(zones, 48)!.rate).toBeCloseTo(0.5);
    expect(pickZone([], 60)).toBeNull();
  });

  it("finds where the sound starts", () => {
    const data = new Float32Array(1000);
    data.fill(0.5, 400);
    expect(findOnset(data, 4000)).toBeCloseTo(0.097);
    expect(findOnset(new Float32Array(10), 1000)).toBe(0);
  });

  it("ships every listed file, and every sampled voice has an instrument", () => {
    for (const zones of Object.values(list)) {
      for (const z of zones) expect(existsSync(`${DIR}/${z.file}`), z.file).toBe(true);
    }
    for (const [voice, how] of Object.entries(SAMPLED)) {
      expect(list[how!.inst]?.length, voice).toBeGreaterThan(0);
    }
  });

  it("has a recording within a fifth of every note any score plays", () => {
    for (const score of ALL_SCORES) {
      const notes: NoteEvent[] = [];
      for (let s = 0; s < score.loopSteps; s++) {
        for (const layer of LAYERS) notes.push(...score.notes(layer, s));
      }
      for (const n of notes) {
        const how = SAMPLED[n.voice];
        if (!how || UNPITCHED_INSTRUMENTS.has(how.inst)) continue;
        const inst = how.short && n.steps <= 2 ? how.short.inst : how.inst;
        const { rate } = pickZone(list[inst]!, n.midi)!;
        const semitones = Math.abs(12 * Math.log2(rate));
        expect(semitones, `${score.name}: ${n.voice} as ${inst} ${n.midi}`).toBeLessThanOrEqual(7);
      }
    }
  });

  it("stays small enough to load fast: a place's themes load only what they play", () => {
    const size = (names: Iterable<Instrument>) => {
      let bytes = 0;
      for (const name of names) {
        for (const z of list[name] ?? []) bytes += statSync(`${DIR}/${z.file}`).size;
      }
      return bytes;
    };
    const needs = (voices: Iterable<string>) =>
      [...voices].flatMap((v) => {
        const how = SAMPLED[v as keyof typeof SAMPLED];
        return how ? [how.inst, ...(how.short ? [how.short.inst] : [])] : [];
      });
    expect(size(Object.keys(list) as Instrument[])).toBeLessThan(3_600_000);
    for (const region of REGIONS) {
      const voices = new Set([
        ...voicesOf(MENU_SCORE),
        ...voicesOf(BATTLE_SCORES[region]),
        ...voicesOf(BOSS_SCORES[region]),
      ]);
      expect(size(new Set(needs(voices))), region).toBeLessThan(2_800_000);
    }
  });
});
