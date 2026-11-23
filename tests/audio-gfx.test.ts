import { describe, expect, it } from "vitest";
import { layerIsOn, musicIntensity } from "../src/audio/intensity";
import {
  BATTLE_LOOP_STEPS,
  MENU_LOOP_STEPS,
  battleNotes,
  menuNotes,
  midiToHz,
  stepSeconds,
  type Layer,
  type NoteEvent,
} from "../src/audio/musicData";
import { CONFIG } from "../src/config";
import { Grid } from "../src/core/grid";
import { Battle } from "../src/game/battle";
import { Effects } from "../src/gfx/effects";
import { textWidth } from "../src/gfx/font";
import { buildScenery, stageForWave } from "../src/gfx/scenery";

const DORIAN_D = new Set([2, 4, 5, 7, 9, 11, 0]); // D E F G A B C
const PENTATONIC_D = new Set([2, 4, 6, 9, 11]); // D E F# A B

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

  it("keeps every pitched battle note in D Dorian", () => {
    for (const layer of ["calm", "mid", "intense"] as const) {
      for (const n of collect(layer)) {
        if (["kick", "snare", "hat"].includes(n.voice)) continue;
        expect(DORIAN_D.has(n.midi % 12), `${layer} ${n.voice} ${n.midi}`).toBe(true);
      }
    }
  });

  it("keeps the menu theme in D major pentatonic or its chord tones", () => {
    const chordTones = new Set([2, 6, 9, 1, 4, 11, 7]); // D F# A, A C# E, B D F#, G B D
    for (let s = 0; s < MENU_LOOP_STEPS; s++) {
      for (const n of menuNotes(s)) {
        const pc = n.midi % 12;
        expect(PENTATONIC_D.has(pc) || chordTones.has(pc), `${n.voice} ${n.midi}`).toBe(true);
      }
    }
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

  it("shows one damage number per short window instead of one per step", () => {
    const { battle, effects } = setup();
    for (let i = 0; i < 5; i++) {
      effects.handleBattle({ kind: "damage", amount: 2, x: 100, y: 50, aura: "fire" }, battle);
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
