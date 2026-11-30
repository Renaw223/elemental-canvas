import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findOnset, parseInstruments, pickZone } from "../src/audio/instruments";
import {
  BATTLE_LOOP_STEPS,
  MENU_LOOP_STEPS,
  battleNotes,
  menuNotes,
  type NoteEvent,
} from "../src/audio/musicData";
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

  it("has a recording within a fifth of every note the score plays", () => {
    const notes: NoteEvent[] = [];
    for (let s = 0; s < BATTLE_LOOP_STEPS; s++) {
      for (const layer of ["calm", "mid", "intense"] as const) notes.push(...battleNotes(layer, s));
    }
    for (let s = 0; s < MENU_LOOP_STEPS; s++) notes.push(...menuNotes(s));
    for (const n of notes) {
      const how = SAMPLED[n.voice];
      if (!how || how.inst === "snare" || how.inst === "timpani") continue;
      const inst = how.short && n.steps <= 2 ? how.short.inst : how.inst;
      const { rate } = pickZone(list[inst]!, n.midi)!;
      const semitones = Math.abs(12 * Math.log2(rate));
      expect(semitones, `${inst} ${n.midi}`).toBeLessThanOrEqual(7);
    }
  });

  it("stays small enough to load fast", () => {
    let bytes = 0;
    for (const zones of Object.values(list)) {
      for (const z of zones) bytes += readFileSync(`${DIR}/${z.file}`).length;
    }
    expect(bytes).toBeLessThan(1_200_000);
  });
});
