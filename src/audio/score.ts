/**
 * The soundtrack as a set of scores, one per place and moment, in the manner of a large game
 * score: every region has its own battle theme and its own boss theme, and all of them grow from
 * the same idea, Lumi's motif (a rising major triad that falls back a step, first heard on the
 * flute of the title screen). It returns in the middle section of every theme, in that theme's
 * key and color, so the whole journey sounds like one story.
 *
 * - Day (levels 1-2): the original D minor dance rondo and C minor boss theme (musicData.ts),
 *   now with the full orchestra on top: a viola pad, horn calls, trumpet on the hook, bells.
 * - Dusk (levels 3-4): "Ember Road", a heroic march in E minor. Boss: "Iron Dusk", G minor.
 * - Night (levels 5-7): "Moonlit Vale", a nocturne in A minor led by the oboe over harp. Boss:
 *   "Hexed Moon", B minor, tremolo strings and bells.
 * - Frost (level 8): "Frozen Peak", D minor, a glassy piano ostinato that quotes the day refrain.
 *   Boss: "Absolute Zero", F minor, the whole orchestra, Lumi's motif in brass at its center.
 *
 * Every score has three layers that fade in with tension (calm, mid, intense), like the day
 * rondo. A score is plain data: the notes of the whole loop are worked out once, up front.
 */
import {
  BATTLE_BPM,
  BATTLE_LOOP_STEPS,
  BOSS_BPM,
  BOSS_LOOP_STEPS,
  MENU_BPM,
  MENU_LOOP_STEPS,
  STEPS_PER_BAR,
  battleNotes,
  bossNotes,
  menuNotes,
  type Layer,
  type NoteEvent,
  type Voice,
} from "./musicData";

export const LAYERS: readonly Layer[] = ["calm", "mid", "intense"];

/** Where the level takes place; each place has its own pair of themes. */
export type Region = "day" | "dusk" | "night" | "frost";
export const REGIONS: readonly Region[] = ["day", "dusk", "night", "frost"];

export interface Score {
  name: string;
  bpm: number;
  loopSteps: number;
  /** Notes that start on this step of the loop, for one layer. */
  notes(layer: Layer, step: number): NoteEvent[];
}

// Notation ------------------------------------------------------------------------------------

const PITCH_CLASS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "F#5" is 78, "Bb4" is 70: scientific pitch names to MIDI. */
export function pitch(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad pitch ${name}`);
  const accidental = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + PITCH_CLASS[m[1]!]! + accidental;
}

/** One note of a bar: where it starts, its pitch, and how many 16th steps it lasts. */
export type BarNote = [step: number, midi: number, steps: number];

/** "E5:3 F#5:1 G5:4 r:8" to notes. A bar must fill its 16 steps exactly. */
export function bar(text: string): BarNote[] {
  const notes: BarNote[] = [];
  let at = 0;
  for (const token of text.trim().split(/\s+/)) {
    const [name, len] = token.split(":");
    const steps = Number(len);
    if (!name || !Number.isInteger(steps) || steps <= 0) throw new Error(`bad note ${token}`);
    if (name !== "r") notes.push([at, pitch(name), steps]);
    at += steps;
  }
  if (at !== STEPS_PER_BAR) throw new Error(`bar of ${at} steps: ${text}`);
  return notes;
}

export interface Chord {
  /** Bass note, C2 to B2 (the cello's lowest octave). */
  root: number;
  /** Chord tones, close together between G3 and F#4. */
  tones: number[];
}

const QUALITY: Record<string, number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "7": [4, 7, 10],
  m7: [3, 7, 10],
  maj7: [4, 7, 11],
  sus4: [0, 5, 7],
  dim: [0, 3, 6],
};

/** "Em", "B7", "D/F#" to a chord. A 7th chord drops its root from the tones (the bass has it). */
export function chord(symbol: string): Chord {
  const m = /^([A-G])(#|b)?(m7|maj7|sus4|dim|m|7)?(?:\/([A-G])(#|b)?)?$/.exec(symbol);
  if (!m) throw new Error(`bad chord ${symbol}`);
  const pc = (letter: string, acc?: string) =>
    (PITCH_CLASS[letter]! + (acc === "#" ? 1 : acc === "b" ? -1 : 0) + 12) % 12;
  const rootPc = pc(m[1]!, m[2]);
  const bassPc = m[4] ? pc(m[4], m[5]) : rootPc;
  const tones = QUALITY[m[3] ?? ""]!.map((i) => {
    const p = (rootPc + i) % 12;
    return 55 + ((p - 7 + 12) % 12); // G3 (55) up to F#4 (66)
  }).sort((a, b) => a - b);
  return { root: 36 + bassPc, tones };
}

/** Chord tone `i` counted upward: tones first, then the same an octave up, and so on. */
function tone(c: Chord, i: number): number {
  return c.tones[i % c.tones.length]! + 12 * Math.floor(i / c.tones.length);
}

// The arranger -------------------------------------------------------------------------------

/**
 * One instrument's job in a score. Rhythms are 16 characters, one per step of the bar:
 * - bass: R/r root (loud/soft), O/o an octave up, F/f the fifth, "-" holds, "." rests.
 * - arp: a digit is a chord tone counted upward (see tone), "-" holds, "." rests.
 * - drum: X loud, x medium, o soft, "." nothing.
 */
type Part = { layer: Layer; voice: Voice; vel: number; when?: (bar: number) => boolean } & (
  | { kind: "lead"; shift?: number; long?: boolean; max?: number }
  | { kind: "counter"; shift?: number }
  | { kind: "pad"; shift?: number; count?: number }
  | { kind: "bass"; rhythm: string; shift?: number; max?: number }
  | { kind: "arp"; rhythm: string; shift?: number }
  | { kind: "drum"; pattern: string; fill?: string }
  | { kind: "hit"; at: [bar: number, step: number, steps?: number][] }
);

interface ThemeDef {
  name: string;
  bpm: number;
  /** One or two chords per bar ("C D" changes at the half bar). */
  chords: string[];
  lead: string[];
  /** A slower second line under the tune, for the horns. */
  counter?: string[];
  /** Loudness of each four-bar phrase; every phrase also grows a little bar by bar. */
  phrases: number[];
  parts: Part[];
}

const PHRASE_BARS = 4;

/** Steps from `at` to the next chord change (the half bar or the end of the bar). */
function chordSpan(halves: Chord[], at: number): number {
  if (halves.length === 1 || halves[0] === halves[1]) return STEPS_PER_BAR - at;
  return at < 8 ? 8 - at : STEPS_PER_BAR - at;
}

/** Notes one part plays in one bar, at their steps. */
function partBar(
  p: Part,
  b: number,
  bars: number,
  halves: Chord[],
  lead: BarNote[],
  counter: BarNote[],
): BarNote[] {
  const chordAt = (s: number) => halves[s < 8 ? 0 : halves.length - 1]!;
  const changes = halves.length > 1 && halves[0] !== halves[1] ? [0, 8] : [0];
  const out: BarNote[] = [];
  switch (p.kind) {
    case "lead":
      for (const [at, midi, steps] of lead) {
        if (p.long && steps < 4) continue;
        let m = midi + (p.shift ?? 0);
        while (p.max !== undefined && m > p.max) m -= 12;
        out.push([at, m, steps]);
      }
      break;
    case "counter":
      for (const [at, midi, steps] of counter) out.push([at, midi + (p.shift ?? 0), steps]);
      break;
    case "pad":
      for (const at of changes) {
        const c = chordAt(at);
        const tones = c.tones.slice(c.tones.length - (p.count ?? c.tones.length));
        for (const t of tones) out.push([at, t + (p.shift ?? 0), chordSpan(halves, at)]);
      }
      break;
    case "bass":
    case "arp":
      for (let s = 0; s < STEPS_PER_BAR; s++) {
        const ch = p.rhythm[s]!;
        if (ch === "-" || ch === ".") continue;
        let len = 1;
        while (s + len < STEPS_PER_BAR && p.rhythm[s + len] === "-") len++;
        const c = chordAt(s);
        let midi: number;
        if (p.kind === "arp") midi = tone(c, Number(ch));
        else {
          const up = ch === "O" || ch === "o" ? 12 : ch === "F" || ch === "f" ? 7 : 0;
          midi = c.root + up;
        }
        midi += p.shift ?? 0;
        // A leap past the instrument's top folds back down an octave.
        while (p.kind === "bass" && p.max !== undefined && midi > p.max) midi -= 12;
        out.push([s, midi, len]);
      }
      break;
    case "drum": {
      const pattern = p.fill && b % PHRASE_BARS === PHRASE_BARS - 1 ? p.fill : p.pattern;
      for (let s = 0; s < STEPS_PER_BAR; s++) {
        const ch = pattern[s]!;
        if (ch !== ".") out.push([s, ch === "X" ? 3 : ch === "x" ? 2 : 1, 1]);
      }
      break;
    }
    case "hit":
      for (const [hb, s, steps] of p.at) if ((hb + bars) % bars === b) out.push([s, 0, steps ?? 1]);
      break;
  }
  return out;
}

const DRUM_LEVEL = [0, 0.38, 0.65, 1];

/** Works out every note of a theme's loop, once. */
function compose(def: ThemeDef): Score {
  const bars = def.chords.length;
  if (def.lead.length !== bars || (def.counter && def.counter.length !== bars)) {
    throw new Error(`${def.name}: every line needs one entry per bar`);
  }
  const loopSteps = bars * STEPS_PER_BAR;
  const table = new Map<Layer, NoteEvent[][]>(
    LAYERS.map((l) => [l, Array.from({ length: loopSteps }, () => [])]),
  );
  for (let b = 0; b < bars; b++) {
    const halves = def.chords[b]!.split(" ").map(chord);
    const lead = bar(def.lead[b]!);
    const counter = def.counter ? bar(def.counter[b]!) : [];
    const phrase = def.phrases[Math.floor(b / PHRASE_BARS)] ?? 1;
    const level = Math.min(1, phrase + (b % PHRASE_BARS) * 0.03);
    for (const p of def.parts) {
      if (p.when && !p.when(b)) continue;
      for (const [at, midi, steps] of partBar(p, b, bars, halves, lead, counter)) {
        const drum = p.kind === "drum";
        const velocity = Math.min(1, p.vel * level * (drum ? DRUM_LEVEL[midi]! : 1));
        table.get(p.layer)![b * STEPS_PER_BAR + at]!.push({
          voice: p.voice,
          midi: drum || p.kind === "hit" ? 0 : midi,
          steps,
          velocity,
        });
      }
    }
  }
  return {
    name: def.name,
    bpm: def.bpm,
    loopSteps,
    notes: (layer, step) => {
      const s = ((step % loopSteps) + loopSteps) % loopSteps;
      return table.get(layer)![s]!;
    },
  };
}

/** A score made of another one plus more notes on top (the orchestra over the day themes). */
function withExtras(base: Score, extra: Score): Score {
  return {
    name: base.name,
    bpm: base.bpm,
    loopSteps: base.loopSteps,
    notes: (layer, step) => [...base.notes(layer, step), ...extra.notes(layer, step)],
  };
}

const inBars =
  (...ranges: [number, number][]) =>
  (b: number) =>
    ranges.some(([from, to]) => b >= from && b <= to);
const every =
  (n: number, from = 0) =>
  (b: number) =>
    b >= from && (b - from) % n === 0;

// Day: the original themes, with the full orchestra added ----------------------------------

/** The day rondo's chords, as written in musicData.ts (two per bar). */
const RONDO_CHORDS = [
  "Dm",
  "A7",
  "Dm Gm",
  "E7 A7",
  "F",
  "C/E",
  "Dm",
  "Bb A7",
  "Dm",
  "A7",
  "Dm Gm",
  "E7 A7",
  "Gm",
  "Dm/F",
  "E7",
  "A7",
];
const REST_BAR = "r:16";
/** The refrain hook, for the trumpet an octave below the violins (bars 1-2 and 9-10). */
const RONDO_HOOK = ["D5:3 E5:1 F5:2 D5:2 A5:6 G5:1 F5:1", "E5:3 F5:1 G5:2 E5:2 C#5:6 D5:1 E5:1"];
/** The flowers tune, for the bells (bars 5-8). */
const RONDO_FLOWERS = [
  "A5:8 C6:4 A5:4",
  "G5:6 F5:2 E5:8",
  "F5:4 A5:4 D6:6 C6:2",
  "Bb5:8 G5:4 E5:4",
];

const DAY_BATTLE_EXTRAS = compose({
  name: "day battle orchestra",
  bpm: BATTLE_BPM,
  chords: RONDO_CHORDS,
  lead: RONDO_CHORDS.map((_, b) =>
    b % 8 < 2 ? RONDO_HOOK[b % 8]! : b >= 4 && b < 8 ? RONDO_FLOWERS[b - 4]! : REST_BAR,
  ),
  phrases: [0.84, 0.68, 0.9, 0.96],
  parts: [
    // A soft viola pad under the dance, so the harp and cello never sound alone.
    { layer: "calm", voice: "viola", kind: "pad", count: 2, vel: 0.32 },
    // Horns hold the chord in the refrains; trombones drive the duel.
    {
      layer: "mid",
      voice: "horn",
      kind: "pad",
      count: 2,
      shift: -12,
      vel: 0.42,
      when: inBars([0, 3], [8, 11]),
    },
    { layer: "mid", voice: "bassdrum", kind: "drum", pattern: "X.......x.......", vel: 0.55 },
    {
      layer: "intense",
      voice: "trumpet",
      kind: "lead",
      shift: -12,
      vel: 0.5,
      when: inBars([0, 1], [8, 9]),
    },
    {
      layer: "intense",
      voice: "glock",
      kind: "lead",
      long: true,
      shift: 12,
      vel: 0.5,
      when: inBars([4, 7]),
    },
    {
      layer: "intense",
      voice: "trombone",
      kind: "bass",
      rhythm: "R-------R-------",
      shift: 12,
      vel: 0.55,
      when: inBars([12, 15]),
    },
    {
      layer: "intense",
      voice: "crash",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
        [12, 0],
      ],
      vel: 0.6,
    },
  ],
});

const BOSS_DAY_CHORDS = ["Cm", "Ab", "Fm", "G7", "Cm", "Ab", "Bb", "G7"];
const BOSS_DAY_THEME = [
  "G4:4 C5:6 Eb5:2 D5:4",
  "C5:8 Ab4:4 Bb4:4",
  "Ab4:4 C5:4 F5:6 Eb5:2",
  "D5:8 B4:4 G4:4",
  "G4:4 C5:6 Eb5:2 G5:4",
  "Ab5:8 G5:4 F5:4",
  "F5:4 Eb5:2 D5:2 Bb4:4 D5:4",
  "D5:6 B4:2 G4:8",
];

const DAY_BOSS_EXTRAS = compose({
  name: "day boss orchestra",
  bpm: BOSS_BPM,
  chords: BOSS_DAY_CHORDS,
  lead: BOSS_DAY_THEME,
  // The original boss theme is already loud; the orchestra only thickens it.
  phrases: [0.55, 0.62],
  parts: [
    { layer: "calm", voice: "bassdrum", kind: "drum", pattern: "X.....x.....x...", vel: 0.6 },
    { layer: "mid", voice: "viola", kind: "lead", shift: -12, vel: 0.5 },
    { layer: "intense", voice: "trombone", kind: "lead", shift: -24, vel: 0.55 },
    { layer: "intense", voice: "horn", kind: "lead", long: true, shift: -12, max: 64, vel: 0.5 },
    { layer: "intense", voice: "vlntrem", kind: "pad", shift: 12, count: 2, vel: 0.3 },
    {
      layer: "intense",
      voice: "crash",
      kind: "hit",
      at: [
        [0, 0],
        [4, 0],
      ],
      vel: 0.55,
    },
    { layer: "intense", voice: "gong", kind: "hit", at: [[0, 0]], vel: 0.5 },
    {
      layer: "intense",
      voice: "timproll",
      kind: "hit",
      at: [
        [3, 8, 8],
        [7, 8, 8],
      ],
      vel: 0.55,
    },
  ],
});

/** Day's score: the rondo as it always was, with the orchestra added. */
const DAY_BATTLE: Score = withExtras(
  { name: "Shrine Rondo", bpm: BATTLE_BPM, loopSteps: BATTLE_LOOP_STEPS, notes: battleNotes },
  DAY_BATTLE_EXTRAS,
);
const DAY_BOSS: Score = withExtras(
  { name: "Herald of Ink", bpm: BOSS_BPM, loopSteps: BOSS_LOOP_STEPS, notes: bossNotes },
  DAY_BOSS_EXTRAS,
);

// The title screen ---------------------------------------------------------------------------

const MENU_CHORDS = ["D", "A", "Bm", "G", "D", "A", "G", "A"];

const MENU_EXTRAS = compose({
  name: "menu orchestra",
  bpm: MENU_BPM,
  chords: MENU_CHORDS,
  // The oboe answers the flute in the gaps of bars 4 and 8.
  lead: [
    REST_BAR,
    REST_BAR,
    REST_BAR,
    "r:8 D5:2 E5:2 F#5:4",
    REST_BAR,
    REST_BAR,
    REST_BAR,
    "r:8 A4:4 C#5:4",
  ],
  phrases: [0.9, 1],
  parts: [
    // Piano in the low octave and a cello under the strings: warmth under the flute.
    { layer: "mid", voice: "piano", kind: "bass", rhythm: "R.......F.......", vel: 0.42 },
    { layer: "mid", voice: "cello", kind: "bass", rhythm: "r---------------", vel: 0.45 },
    { layer: "mid", voice: "oboe", kind: "lead", vel: 0.5 },
    // Bells sparkle as each phrase turns, and wind chimes open the loop.
    {
      layer: "mid",
      voice: "glock",
      kind: "arp",
      rhythm: "..............5.",
      shift: 12,
      vel: 0.35,
      when: every(2, 1),
    },
    { layer: "mid", voice: "chimes", kind: "hit", at: [[0, 0]], vel: 0.4 },
  ],
});

/** The title theme: the flute melody is Lumi's motif in full (musicData.ts menuNotes). */
export const MENU_SCORE: Score = withExtras(
  {
    name: "Lumi",
    bpm: MENU_BPM,
    loopSteps: MENU_LOOP_STEPS,
    notes: (layer, step) => (layer === "calm" ? menuNotes(step) : []),
  },
  MENU_EXTRAS,
);

// Dusk: "Ember Road" and "Iron Dusk" -------------------------------------------------------

const DUSK_BATTLE = compose({
  name: "Ember Road",
  bpm: 144,
  chords: [
    "Em",
    "C D",
    "Em",
    "C B7",
    "Em",
    "C D",
    "G D",
    "C B7",
    "G",
    "D",
    "Em",
    "C D",
    "Em",
    "C D",
    "Am B7",
    "Em",
  ],
  lead: [
    "E5:3 F#5:1 G5:4 B5:6 A5:1 G5:1",
    "A5:3 G5:1 E5:4 F#5:6 D5:2",
    "E5:3 F#5:1 G5:4 B5:4 E6:4",
    "D6:4 C6:2 B5:2 A5:4 F#5:4",
    "E5:3 F#5:1 G5:4 B5:6 A5:1 G5:1",
    "A5:3 G5:1 E5:4 F#5:4 A5:4",
    "B5:6 A5:2 G5:4 F#5:4",
    "E5:4 G5:2 F#5:2 D#5:8",
    // Lumi's motif, in G major
    "G4:4 B4:4 D5:6 B4:2",
    "A4:4 D5:4 F#5:6 D5:2",
    "E5:4 G5:4 B5:6 A5:2",
    "G5:3 F#5:1 E5:4 D5:4 F#5:4",
    "E5:3 F#5:1 G5:4 B5:6 A5:1 G5:1",
    "A5:3 G5:1 E5:4 F#5:2 G5:2 A5:4",
    "C6:4 B5:2 A5:2 B5:4 D#6:4",
    "E6:8 B5:4 G5:2 F#5:2",
  ],
  counter: [
    "E4:8 D4:4 E4:4",
    "C4:8 D4:8",
    "B3:8 E4:8",
    "C4:8 B3:8",
    "E4:8 D4:4 E4:4",
    "C4:8 D4:8",
    "B3:8 A3:8",
    "C4:8 D#4:8",
    "D4:16",
    "A3:16",
    "B3:16",
    "C4:8 A3:8",
    "E4:8 D4:4 E4:4",
    "C4:8 D4:8",
    "C4:8 D#4:8",
    "E4:16",
  ],
  phrases: [0.82, 0.86, 0.8, 1],
  parts: [
    { layer: "calm", voice: "cello", kind: "bass", rhythm: "R-o-r-o-R-o-r-o-", max: 55, vel: 0.72 },
    { layer: "calm", voice: "viola", kind: "pad", count: 2, vel: 0.34 },
    { layer: "calm", voice: "piano", kind: "arp", rhythm: "0.2.4.2.3.2.4.2.", vel: 0.32 },
    { layer: "mid", voice: "violin", kind: "lead", vel: 0.8 },
    {
      layer: "mid",
      voice: "snare",
      kind: "drum",
      pattern: "X..x..x.x..x.x..",
      fill: "X..x..x.xxxxXXXX",
      vel: 0.5,
    },
    { layer: "mid", voice: "bassdrum", kind: "drum", pattern: "X.......X.......", vel: 0.62 },
    {
      layer: "intense",
      voice: "trumpet",
      kind: "lead",
      max: 79,
      vel: 0.5,
      when: (b) => b < 8 || b >= 12,
    },
    { layer: "intense", voice: "horn", kind: "counter", vel: 0.62 },
    {
      layer: "intense",
      voice: "violin",
      kind: "arp",
      rhythm: "0101210101210121",
      shift: 12,
      vel: 0.3,
    },
    { layer: "intense", voice: "timpani", kind: "drum", pattern: "X.......x.......", vel: 0.6 },
    {
      layer: "intense",
      voice: "crash",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
        [12, 0],
      ],
      vel: 0.55,
    },
    {
      layer: "intense",
      voice: "timproll",
      kind: "hit",
      at: [
        [7, 8, 8],
        [15, 8, 8],
      ],
      vel: 0.55,
    },
  ],
});

const DUSK_BOSS_CHORDS = [
  "Gm",
  "Eb",
  "Cm",
  "D",
  "Gm",
  "Eb",
  "F",
  "D",
  "Gm",
  "Eb",
  "Cm",
  "D",
  "Eb",
  "F",
  "Cm",
  "D",
];

const DUSK_BOSS = compose({
  name: "Iron Dusk",
  bpm: 152,
  chords: DUSK_BOSS_CHORDS,
  lead: [
    "D5:4 G5:6 F5:1 Eb5:1 D5:4",
    "Eb5:4 Bb4:4 G4:8",
    "C5:4 Eb5:4 G5:6 F5:2",
    "F#5:8 D5:4 A4:4",
    "D5:4 G5:6 A5:1 Bb5:1 A5:4",
    "G5:4 Eb5:4 Bb4:6 C5:2",
    "D5:4 F5:4 A5:4 C6:4",
    "D6:6 C6:2 A5:4 F#5:4",
    "G5:4 D6:6 C6:1 Bb5:1 A5:4",
    "Bb5:4 G5:4 Eb5:8",
    "C6:4 Bb5:4 G5:6 Eb5:2",
    "F#5:6 A5:2 D6:8",
    // Lumi's motif, in E flat, hammered out by the brass
    "Eb5:4 G5:4 Bb5:6 G5:2",
    "A5:4 C6:4 F5:6 A5:2",
    "G5:4 Eb5:4 C5:4 Eb5:4",
    "D5:8 F#5:4 A5:4",
  ],
  phrases: [0.86, 0.92, 0.94, 1],
  parts: [
    // A galloping low string ostinato in a 3-3-2 pulse, like the day boss: the same fight, darker.
    { layer: "calm", voice: "cello", kind: "bass", rhythm: "R-r-r-O-r-r-O-r-", max: 55, vel: 0.85 },
    {
      layer: "calm",
      voice: "timpani",
      kind: "drum",
      pattern: "X.....x.....x...",
      fill: "X.....x.....xxxx",
      vel: 0.8,
    },
    { layer: "calm", voice: "viola", kind: "pad", count: 2, vel: 0.3 },
    { layer: "mid", voice: "violin", kind: "lead", vel: 0.85 },
    { layer: "mid", voice: "horn", kind: "lead", long: true, shift: -12, max: 64, vel: 0.55 },
    { layer: "mid", voice: "snare", kind: "drum", pattern: "X.o.o.X.o.o.X.oo", vel: 0.45 },
    { layer: "mid", voice: "bassdrum", kind: "drum", pattern: "X.....X.....X...", vel: 0.7 },
    { layer: "intense", voice: "trumpet", kind: "lead", max: 79, vel: 0.5 },
    { layer: "intense", voice: "trombone", kind: "lead", shift: -24, vel: 0.55 },
    { layer: "intense", voice: "vlntrem", kind: "pad", shift: 12, count: 2, vel: 0.3 },
    {
      layer: "intense",
      voice: "crash",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
        [12, 0],
      ],
      vel: 0.6,
    },
    { layer: "intense", voice: "gong", kind: "hit", at: [[0, 0]], vel: 0.5 },
    {
      layer: "intense",
      voice: "timproll",
      kind: "hit",
      at: [
        [7, 8, 8],
        [15, 8, 8],
      ],
      vel: 0.6,
    },
  ],
});

// Night: "Moonlit Vale" and "Hexed Moon" ---------------------------------------------------

const NIGHT_BATTLE = compose({
  name: "Moonlit Vale",
  bpm: 126,
  chords: [
    "Am",
    "F",
    "Dm",
    "E",
    "Am",
    "F",
    "G",
    "E",
    "C",
    "G/B",
    "Am",
    "F G",
    "Dm",
    "Am",
    "Bb E",
    "Am",
  ],
  lead: [
    "E5:6 A5:2 G#5:2 A5:2 B5:4",
    "C6:6 B5:2 A5:4 F5:4",
    "D5:6 F5:2 A5:4 G5:2 F5:2",
    "E5:8 G#5:4 B5:4",
    "E5:6 A5:2 G#5:2 A5:2 B5:4",
    "C6:6 D6:2 C6:4 A5:4",
    "B5:4 G5:4 D5:4 B5:4",
    "G#5:8 E5:8",
    // Lumi's motif, in C major: the moon comes out
    "C5:4 E5:4 G5:6 E5:2",
    "D5:4 G5:4 B5:6 G5:2",
    "C6:4 B5:4 A5:4 E5:4",
    "F5:4 A5:4 G5:4 D5:4",
    "A5:6 F5:2 D5:4 F5:4",
    "E5:6 C5:2 A4:8",
    "D5:4 F5:4 G#5:4 B5:4",
    "A5:12 E5:4",
  ],
  counter: [
    "A3:8 C4:8",
    "A3:8 F3:8",
    "F3:8 A3:8",
    "G#3:8 B3:8",
    "A3:8 C4:8",
    "A3:8 F3:8",
    "G3:8 B3:8",
    "B3:16",
    "C4:8 E4:8",
    "D4:8 B3:8",
    "C4:8 A3:8",
    "A3:8 B3:8",
    "A3:16",
    "C4:8 E4:8",
    "D4:8 B3:8",
    "A3:8 E4:8",
  ],
  phrases: [0.8, 0.86, 0.84, 0.94],
  parts: [
    { layer: "calm", voice: "harp", kind: "arp", rhythm: "0.2.4.5.4.2.3.1.", vel: 0.62 },
    { layer: "calm", voice: "pizz", kind: "bass", rhythm: "R.......F.......", shift: 12, vel: 0.7 },
    { layer: "calm", voice: "clarinet", kind: "pad", count: 2, vel: 0.3 },
    { layer: "mid", voice: "oboe", kind: "lead", vel: 0.72 },
    {
      layer: "mid",
      voice: "glock",
      kind: "lead",
      long: true,
      shift: 12,
      vel: 0.4,
      when: inBars([8, 11]),
    },
    {
      layer: "mid",
      voice: "chimes",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
      ],
      vel: 0.45,
    },
    { layer: "mid", voice: "bassdrum", kind: "drum", pattern: "X.......x.......", vel: 0.4 },
    { layer: "intense", voice: "vlntrem", kind: "pad", shift: 12, vel: 0.26 },
    { layer: "intense", voice: "violin", kind: "lead", vel: 0.55 },
    { layer: "intense", voice: "horn", kind: "counter", vel: 0.55 },
    { layer: "intense", voice: "timpani", kind: "drum", pattern: "X.......X.......", vel: 0.55 },
    { layer: "intense", voice: "crash", kind: "hit", at: [[8, 0]], vel: 0.45 },
    { layer: "intense", voice: "timproll", kind: "hit", at: [[15, 8, 8]], vel: 0.5 },
  ],
});

const NIGHT_BOSS = compose({
  name: "Hexed Moon",
  bpm: 144,
  chords: [
    "Bm",
    "G",
    "Em",
    "F#",
    "Bm",
    "G",
    "C",
    "F#",
    "Bm",
    "D",
    "Em",
    "F#",
    "G",
    "Em",
    "C F#",
    "F#",
  ],
  lead: [
    "F#5:4 B5:6 A#5:2 B5:4",
    "D6:4 C#6:2 B5:2 G5:8",
    "E5:4 G5:4 B5:6 A5:2",
    "A#5:8 F#5:4 C#5:4",
    "F#5:4 B5:6 C#6:2 D6:4",
    "E6:4 D6:2 C#6:2 B5:8",
    "C6:4 G5:4 E5:4 C6:4",
    "A#5:6 C#6:2 F#6:8",
    // Lumi's motif, turned to minor: the light is caught in the hex
    "B4:4 D5:4 F#5:6 D5:2",
    "A4:4 D5:4 F#5:6 A5:2",
    "G5:4 F#5:4 E5:4 B4:4",
    "A#4:4 C#5:4 F#5:8",
    "G5:6 F#5:2 E5:4 D5:4",
    "E5:6 G5:2 B5:8",
    "C6:4 B5:4 A#5:4 C#6:4",
    "F#5:16",
  ],
  phrases: [0.86, 0.94, 0.88, 1],
  parts: [
    { layer: "calm", voice: "cellotrem", kind: "bass", rhythm: "R---------------", vel: 0.62 },
    { layer: "calm", voice: "timpani", kind: "drum", pattern: "X.....x.....x...", vel: 0.75 },
    { layer: "calm", voice: "chimes", kind: "hit", at: [[0, 0]], vel: 0.45 },
    { layer: "calm", voice: "harp", kind: "arp", rhythm: "0..1..2..3..4.3.", shift: 12, vel: 0.4 },
    { layer: "mid", voice: "violin", kind: "lead", vel: 0.82 },
    { layer: "mid", voice: "vlntrem", kind: "pad", count: 2, vel: 0.3 },
    { layer: "mid", voice: "bassdrum", kind: "drum", pattern: "X.....X.....X...", vel: 0.65 },
    { layer: "mid", voice: "piano", kind: "bass", rhythm: "R.....R.....R...", vel: 0.5 },
    { layer: "intense", voice: "trombone", kind: "lead", shift: -24, vel: 0.5 },
    { layer: "intense", voice: "clarinet", kind: "lead", shift: -12, vel: 0.45 },
    {
      layer: "intense",
      voice: "crash",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
      ],
      vel: 0.55,
    },
    { layer: "intense", voice: "gong", kind: "hit", at: [[0, 0]], vel: 0.5 },
    {
      layer: "intense",
      voice: "timproll",
      kind: "hit",
      at: [
        [7, 8, 8],
        [15, 8, 8],
      ],
      vel: 0.55,
    },
  ],
});

// Frost: "Frozen Peak" and "Absolute Zero" -------------------------------------------------

const FROST_BATTLE = compose({
  name: "Frozen Peak",
  bpm: 132,
  chords: [
    "Dm",
    "Bb",
    "Gm",
    "A",
    "Dm",
    "Bb",
    "C",
    "A",
    "F",
    "C",
    "Dm",
    "Bb A",
    "Gm",
    "Dm",
    "Bb C",
    "A",
  ],
  lead: [
    "A5:6 D6:2 C6:2 A5:2 F5:4",
    "Bb5:6 A5:2 F5:4 D5:4",
    "G5:6 Bb5:2 D6:4 C6:2 Bb5:2",
    "A5:8 C#6:4 E6:4",
    "A5:6 D6:2 E6:2 F6:2 E6:4",
    "D6:6 C6:2 Bb5:4 F5:4",
    "E5:4 G5:4 C6:4 E6:4",
    "C#6:8 A5:8",
    // Lumi's motif, in F major, then the day refrain's hook, remembered in the cold
    "F5:4 A5:4 C6:6 A5:2",
    "G5:4 C6:4 E6:6 C6:2",
    "D5:3 E5:1 F5:2 D5:2 A5:6 G5:1 F5:1",
    "Bb5:4 A5:2 G5:2 A5:4 C#6:4",
    "D6:6 C6:2 Bb5:4 G5:4",
    "F5:6 A5:2 D6:8",
    "F6:4 E6:4 D6:4 E6:4",
    "C#6:8 E6:4 A5:4",
  ],
  counter: [
    "A3:8 D4:8",
    "Bb3:8 D4:8",
    "Bb3:8 D4:8",
    "C#4:8 E4:8",
    "D4:8 F4:8",
    "F4:8 D4:8",
    "C4:8 E4:8",
    "C#4:16",
    "C4:8 A3:8",
    "C4:8 E4:8",
    "D4:16",
    "D4:8 C#4:8",
    "D4:8 Bb3:8",
    "A3:8 D4:8",
    "D4:8 E4:8",
    "E4:16",
  ],
  phrases: [0.8, 0.86, 0.84, 1],
  parts: [
    { layer: "calm", voice: "piano", kind: "arp", rhythm: "0.1.2.1.0.1.2.1.", shift: 12, vel: 0.3 },
    { layer: "calm", voice: "cello", kind: "bass", rhythm: "R-------R-------", vel: 0.7 },
    {
      layer: "calm",
      voice: "chimes",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
      ],
      vel: 0.4,
    },
    { layer: "mid", voice: "violin", kind: "lead", vel: 0.78 },
    { layer: "mid", voice: "glock", kind: "lead", long: true, shift: 12, vel: 0.38 },
    { layer: "mid", voice: "viola", kind: "pad", count: 2, vel: 0.3 },
    { layer: "mid", voice: "bassdrum", kind: "drum", pattern: "X.......X...x...", vel: 0.5 },
    { layer: "intense", voice: "horn", kind: "counter", vel: 0.58 },
    { layer: "intense", voice: "trombone", kind: "bass", rhythm: "R-------R-------", vel: 0.45 },
    { layer: "intense", voice: "vlntrem", kind: "pad", shift: 12, vel: 0.24 },
    { layer: "intense", voice: "timpani", kind: "drum", pattern: "X.......x.x.....", vel: 0.6 },
    {
      layer: "intense",
      voice: "crash",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
      ],
      vel: 0.5,
    },
    {
      layer: "intense",
      voice: "timproll",
      kind: "hit",
      at: [
        [7, 8, 8],
        [15, 8, 8],
      ],
      vel: 0.55,
    },
  ],
});

const FROST_BOSS = compose({
  name: "Absolute Zero",
  bpm: 138,
  chords: [
    "Fm",
    "Db",
    "Bbm",
    "C",
    "Fm",
    "Db",
    "Eb",
    "C",
    "Ab",
    "Eb",
    "Fm",
    "Db C",
    "Bbm",
    "Fm",
    "Db Eb",
    "C",
  ],
  lead: [
    "C5:4 F5:6 E5:2 F5:4",
    "Ab5:6 G5:2 F5:4 Db5:4",
    "Bb4:4 Db5:4 F5:6 Eb5:2",
    "E5:8 G5:4 C6:4",
    "C6:4 F5:6 G5:2 Ab5:4",
    "Bb5:4 Ab5:4 F5:8",
    "G5:4 Bb5:4 Eb6:6 Db6:2",
    "C6:8 E5:4 G5:4",
    // Lumi's motif, in A flat major: the last light, held up against the cold
    "Ab4:4 C5:4 Eb5:6 C5:2",
    "Bb4:4 Eb5:4 G5:6 Eb5:2",
    "C6:4 Bb5:4 Ab5:4 F5:4",
    "Ab5:4 F5:4 G5:4 E5:4",
    "F5:6 Db6:2 Bb5:8",
    "Ab5:6 G5:2 F5:4 C5:4",
    "Db6:4 C6:4 Bb5:4 Eb6:4",
    "C6:8 G5:4 E5:4",
  ],
  phrases: [0.78, 0.84, 0.8, 0.9],
  parts: [
    { layer: "calm", voice: "cello", kind: "bass", rhythm: "R-r-r-O-r-r-O-r-", max: 55, vel: 0.82 },
    {
      layer: "calm",
      voice: "piano",
      kind: "arp",
      rhythm: "0..1..2..3..2.1.",
      shift: 12,
      vel: 0.26,
    },
    {
      layer: "calm",
      voice: "timpani",
      kind: "drum",
      pattern: "X.....x.....x...",
      fill: "X.....x.....xxxx",
      vel: 0.8,
    },
    { layer: "mid", voice: "violin", kind: "lead", vel: 0.85 },
    { layer: "mid", voice: "viola", kind: "lead", shift: -12, vel: 0.5 },
    { layer: "mid", voice: "bassdrum", kind: "drum", pattern: "X.....X.....X...", vel: 0.7 },
    { layer: "mid", voice: "snare", kind: "drum", pattern: "....x.......x..x", vel: 0.42 },
    { layer: "intense", voice: "trumpet", kind: "lead", max: 79, vel: 0.5 },
    { layer: "intense", voice: "trombone", kind: "lead", shift: -24, vel: 0.55 },
    { layer: "intense", voice: "horn", kind: "pad", shift: -12, count: 2, vel: 0.45 },
    { layer: "intense", voice: "vlntrem", kind: "pad", shift: 12, vel: 0.28 },
    { layer: "intense", voice: "glock", kind: "lead", long: true, shift: 12, vel: 0.3 },
    {
      layer: "intense",
      voice: "crash",
      kind: "hit",
      at: [
        [0, 0],
        [8, 0],
      ],
      vel: 0.6,
    },
    { layer: "intense", voice: "gong", kind: "hit", at: [[0, 0]], vel: 0.55 },
    { layer: "intense", voice: "chimes", kind: "hit", at: [[8, 0]], vel: 0.4 },
    {
      layer: "intense",
      voice: "timproll",
      kind: "hit",
      at: [
        [7, 8, 8],
        [15, 8, 8],
      ],
      vel: 0.6,
    },
  ],
});

export const BATTLE_SCORES: Record<Region, Score> = {
  day: DAY_BATTLE,
  dusk: DUSK_BATTLE,
  night: NIGHT_BATTLE,
  frost: FROST_BATTLE,
};

export const BOSS_SCORES: Record<Region, Score> = {
  day: DAY_BOSS,
  dusk: DUSK_BOSS,
  night: NIGHT_BOSS,
  frost: FROST_BOSS,
};

/** Every score, for tests and the render tool. */
export const ALL_SCORES: Score[] = [
  MENU_SCORE,
  ...REGIONS.map((r) => BATTLE_SCORES[r]),
  ...REGIONS.map((r) => BOSS_SCORES[r]),
];

/** The voices a score plays, across its whole loop and every layer. */
export function voicesOf(score: Score): Set<Voice> {
  const voices = new Set<Voice>();
  for (let s = 0; s < score.loopSteps; s++) {
    for (const layer of LAYERS) for (const n of score.notes(layer, s)) voices.add(n.voice);
  }
  return voices;
}
