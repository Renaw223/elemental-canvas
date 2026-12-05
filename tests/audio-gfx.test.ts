import { describe, expect, it } from "vitest";
import { layerIsOn, musicIntensity } from "../src/audio/intensity";
import {
  BATTLE_LOOP_STEPS,
  MENU_LOOP_STEPS,
  battleNotes,
  menuNotes,
  midiToHz,
  stepSeconds,
  UNPITCHED,
  type Layer,
  type NoteEvent,
} from "../src/audio/musicData";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle/battle";
import { impactOf } from "../src/game/battle/impact";
import { Effects } from "../src/gfx/effects";
import { textWidth } from "../src/gfx/font";
import { buildScenery, stageForWave } from "../src/gfx/scenery";

// D minor with its dorian (B natural) and harmonic (C sharp) colors: D E F G A Bb B C C#, plus
// G# for the E7 chord (the dominant of the dominant).
const D_MINOR_FAMILY = new Set([2, 4, 5, 7, 9, 10, 11, 0, 1, 8]);
// D major scale: D E F# G A B C#
const D_MAJOR = new Set([2, 4, 6, 7, 9, 11, 1]);

function collect(layer: Layer): NoteEvent[] {
  const notes: NoteEvent[] = [];
  for (let s = 0; s < BATTLE_LOOP_STEPS; s++) notes.push(...battleNotes(layer, s));
  return notes;
}

describe("Music data", () => {
  it("has the tempo math right", () => {
    expect(stepSeconds(120)).toBeCloseTo(0.125);
    expect(midiToHz(69)).toBeCloseTo(440);
    expect(midiToHz(81)).toBeCloseTo(880);
  });

  it("keeps every pitched battle note in the D minor family", () => {
    for (const layer of ["calm", "mid", "intense"] as const) {
      for (const n of collect(layer)) {
        if (UNPITCHED.includes(n.voice)) continue;
        expect(D_MINOR_FAMILY.has(n.midi % 12), `${layer} ${n.voice} ${n.midi}`).toBe(true);
      }
    }
  });

  it("keeps the menu theme in D major", () => {
    for (let s = 0; s < MENU_LOOP_STEPS; s++) {
      for (const n of menuNotes(s)) {
        expect(D_MAJOR.has(n.midi % 12), `${n.voice} ${n.midi}`).toBe(true);
      }
    }
  });

  it("has a theme that comes back and only a few instruments at a time", () => {
    const bar = (n: number) =>
      Array.from({ length: 16 }, (_, i) => battleNotes("mid", n * 16 + i))
        .flat()
        .filter((x) => x.voice === "violin")
        .map((x) => x.midi)
        .join(",");
    // A rondo: the whole refrain (bars 1-4) returns in bars 9-12, and the episodes differ from it.
    for (let b = 0; b < 4; b++) expect(bar(b + 8)).toBe(bar(b));
    expect(bar(4)).not.toBe(bar(0));
    expect(bar(12)).not.toBe(bar(0));

    for (let s = 0; s < BATTLE_LOOP_STEPS; s++) {
      const voices = new Set(
        (["calm", "mid", "intense"] as const).flatMap((l) => battleNotes(l, s).map((n) => n.voice)),
      );
      expect(voices.size, `step ${s}`).toBeLessThanOrEqual(6);
    }
    const all = new Set<string>();
    for (const layer of ["calm", "mid", "intense"] as const) {
      for (const n of collect(layer)) all.add(n.voice);
    }
    expect(all.size).toBeLessThanOrEqual(6);
    const menu = new Set<string>();
    for (let s = 0; s < MENU_LOOP_STEPS; s++) menuNotes(s).forEach((n) => menu.add(n.voice));
    expect(menu.size).toBeLessThanOrEqual(3);
  });

  it("keeps melodies in a singable range and bass low", () => {
    for (const n of collect("mid")) {
      if (n.voice === "violin") {
        expect(n.midi).toBeGreaterThanOrEqual(66);
        expect(n.midi).toBeLessThanOrEqual(90);
      }
    }
    for (const n of collect("calm")) {
      if (n.voice === "cello") {
        expect(n.midi).toBeGreaterThanOrEqual(33);
        expect(n.midi).toBeLessThanOrEqual(55);
      }
    }
  });

  it("uses a melody phrase that fills each bar without overlapping itself", () => {
    // The lead of every bar must start at step 0 and each note must start after the last one ends.
    for (let bar = 0; bar < 16; bar++) {
      const notes: { at: number; steps: number }[] = [];
      for (let i = 0; i < 16; i++) {
        for (const n of battleNotes("mid", bar * 16 + i)) {
          if (n.voice === "violin") notes.push({ at: i, steps: n.steps });
        }
      }
      expect(notes[0]?.at, `bar ${bar + 1}`).toBe(0);
      for (let k = 1; k < notes.length; k++) {
        expect(notes[k]!.at).toBeGreaterThanOrEqual(notes[k - 1]!.at + notes[k - 1]!.steps);
      }
      const last = notes[notes.length - 1]!;
      expect(last.at + last.steps).toBeLessThanOrEqual(16);
    }
  });

  it("is not flat: chords move, phrases grow, and every section has its own figure", () => {
    const barNotes = (layer: Layer, bar: number) =>
      Array.from({ length: 16 }, (_, i) => battleNotes(layer, bar * 16 + i)).flat();
    // Loudness of the tune itself, so only the dynamics change it, not the figures.
    const loudness = (bars: number[]) => {
      const v = bars.flatMap((b) =>
        barNotes("mid", b)
          .filter((n) => n.voice === "violin")
          .map((n) => n.velocity),
      );
      return v.reduce((a, b) => a + b, 0) / v.length;
    };
    // The flowers episode drops back, the duel is the loudest, and each phrase grows.
    expect(loudness([4, 5, 6, 7])).toBeLessThan(loudness([0, 1, 2, 3]) - 0.05);
    expect(loudness([12, 13, 14, 15])).toBeGreaterThan(loudness([4, 5, 6, 7]) + 0.1);
    expect(loudness([3])).toBeGreaterThan(loudness([0]));

    // The bass changes inside a bar (two chords per bar) somewhere in every phrase.
    for (const phrase of [0, 4, 8, 12]) {
      const moves = [phrase, phrase + 1, phrase + 2, phrase + 3].some((b) => {
        const bass = barNotes("calm", b).filter((n) => n.voice === "cello");
        return new Set(bass.map((n) => n.midi)).size > 1;
      });
      expect(moves, `phrase at bar ${phrase + 1}`).toBe(true);
    }

    // The harp plays a different rhythm in each phrase.
    const rhythm = (bar: number) =>
      Array.from({ length: 16 }, (_, i) =>
        battleNotes("calm", bar * 16 + i).some((n) => n.voice === "harp") ? "x" : ".",
      ).join("");
    expect(new Set([0, 4, 12].map(rhythm)).size).toBe(3);

    // Drum fills into each section, and a breath (no drums) right before the duel.
    const drums = (bar: number, from: number) =>
      Array.from({ length: 16 - from }, (_, i) => [
        ...battleNotes("mid", bar * 16 + from + i),
        ...battleNotes("intense", bar * 16 + from + i),
      ])
        .flat()
        .filter((n) => n.voice === "snare" || n.voice === "timpani").length;
    expect(drums(3, 12)).toBeGreaterThanOrEqual(6);
    expect(drums(11, 12)).toBe(0);
  });

  it("loops: the step after the end plays the same as step zero", () => {
    for (const layer of ["calm", "mid", "intense"] as const) {
      expect(battleNotes(layer, BATTLE_LOOP_STEPS)).toEqual(battleNotes(layer, 0));
    }
    expect(menuNotes(MENU_LOOP_STEPS)).toEqual(menuNotes(0));
  });

  it("gives every layer something to play, and no note a zero length or silent volume", () => {
    for (const layer of ["calm", "mid", "intense"] as const) {
      const notes = collect(layer);
      expect(notes.length).toBeGreaterThan(20);
      for (const n of notes) {
        expect(n.steps).toBeGreaterThan(0);
        expect(n.velocity).toBeGreaterThan(0);
        expect(n.velocity).toBeLessThanOrEqual(1);
      }
    }
  });

  it("adds layers as the fight gets tense", () => {
    expect(musicIntensity({ enemyFraction: 1, shrineFraction: 1, recentReaction: false })).toBe(0);
    expect(musicIntensity({ enemyFraction: 1, shrineFraction: 1, recentReaction: true })).toBe(1);
    expect(musicIntensity({ enemyFraction: 0.2, shrineFraction: 1, recentReaction: false })).toBe(
      2,
    );
    expect(musicIntensity({ enemyFraction: 1, shrineFraction: 0.2, recentReaction: false })).toBe(
      2,
    );
    expect(layerIsOn("calm", 0)).toBe(true);
    expect(layerIsOn("mid", 0)).toBe(false);
    expect(layerIsOn("intense", 1)).toBe(false);
    expect(layerIsOn("intense", 2)).toBe(true);
  });
});

describe("Scenery", () => {
  it("moves from day to dusk to night over the waves", () => {
    const stages = [1, 2, 3, 4, 5].map((w) => stageForWave(w, 5));
    expect(stages).toEqual(["day", "day", "dusk", "dusk", "night"]);
  });

  it("paints every pixel of the backdrop and the floor", () => {
    const { width, height } = CONFIG.grid;
    const groundY = height - CONFIG.battle.groundHeight;
    for (const stage of ["day", "dusk", "night"] as const) {
      const scenery = buildScenery(stage, width, height, groundY);
      expect(scenery.background).toHaveLength(width * height);
      expect(scenery.floor).toHaveLength(width * CONFIG.battle.groundHeight);
      for (let y = 0; y < groundY; y++) {
        for (let x = 0; x < width; x += 7) {
          expect(scenery.background[y * width + x]! >>> 24, `${stage} ${x},${y}`).toBe(0xff);
        }
      }
      for (const px of scenery.floor) expect(px >>> 24).toBe(0xff);
    }
  });
});

describe("Effects", () => {
  function setup() {
    const battle = new Battle(new Grid(CONFIG.grid.width, CONFIG.grid.height));
    return { battle, effects: new Effects() };
  }

  it("makes particles for a reaction and lets them fade away", () => {
    const { battle, effects } = setup();
    effects.handleReaction({ kind: "overblast", x: 50, y: 50, size: 4 });
    expect(effects.particleCount).toBeGreaterThan(10);
    expect(effects.shake).toBeGreaterThan(0);
    for (let i = 0; i < 400; i++) effects.step(battle);
    expect(effects.particleCount).toBe(0);
    expect(effects.shake).toBe(0);
  });

  it("freezes the game briefly on a big reaction, but not on steam", () => {
    const a = setup().effects;
    a.handleReaction({ kind: "overblast", x: 50, y: 50, size: 4 });
    expect(a.hitStop).toBe(CONFIG.effects.hitStopSteps.overblast);
    const b = setup().effects;
    b.handleReaction({ kind: "steamBurst", x: 50, y: 50, size: 2 });
    expect(b.hitStop).toBe(0);
  });

  it("never holds more particles than the limit", () => {
    const { battle, effects } = setup();
    for (let i = 0; i < 40; i++)
      effects.handleReaction({ kind: "overblast", x: 10, y: 10, size: 4 });
    expect(effects.particleCount).toBeLessThanOrEqual(CONFIG.effects.maxParticles);
    effects.step(battle);
  });

  it("starts a new fight with nothing left over from the last one", () => {
    const { effects } = setup();
    effects.celebrate();
    effects.handleReaction({ kind: "overblast", x: 50, y: 50, size: 4 });
    effects.showBanner("Level clear", "Meadow Shrine");
    effects.clear();
    expect(effects.particleCount).toBe(0);
    expect(effects.hitStop).toBe(0);
    expect(effects.shake).toBe(0);
    expect((effects as unknown as { banner: unknown }).banner).toBeNull();
  });

  it("shows one damage number per short window instead of one per step", () => {
    const { battle, effects } = setup();
    for (let i = 0; i < 5; i++) {
      effects.handleBattle(
        {
          kind: "damage",
          amount: 2,
          x: 100,
          y: 50,
          aura: "fire",
          impact: impactOf(2),
          rect: { x: 92, y: 50, w: 16, h: 24 },
        },
        battle,
      );
      effects.step(battle);
    }
    // The first number is shown right away; the rest are folded into the next one.
    const texts = (effects as unknown as { texts: unknown[] }).texts;
    expect(texts.length).toBe(1);
  });
});

describe("Pixel font", () => {
  it("measures text width", () => {
    expect(textWidth("")).toBe(0);
    expect(textWidth("A")).toBe(3);
    expect(textWidth("AB")).toBe(7);
  });
});
