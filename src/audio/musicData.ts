/**
 * The notes of the soundtrack as plain data. No Web Audio here, so it can be tested.
 *
 * Style: cinematic fantasy orchestra. The menu is airy (harp, flute, strings, celesta). Battle has
 * three layers that share tempo, key (D minor with a dorian color), and length (16 bars) so they can
 * fade in and out on top of each other without drifting: calm (harp, cello, soft pad), mid (adds
 * pizzicato strings, drums, flute), intense (adds violin lead, brass, choir, timpani).
 */

export type Voice =
  | "harp"
  | "celesta"
  | "flute"
  | "violin"
  | "strings"
  | "pizz"
  | "cello"
  | "brass"
  | "choir"
  | "taiko"
  | "timpani"
  | "hand"
  | "shaker";

/** Voices with no pitch. */
export const UNPITCHED: readonly Voice[] = ["taiko", "timpani", "hand", "shaker"];

export type Layer = "calm" | "mid" | "intense";

export interface NoteEvent {
  voice: Voice;
  /** MIDI note number (ignored by drums). */
  midi: number;
  /** Length in 16th-note steps. */
  steps: number;
  /** 0..1 */
  velocity: number;
}

export const STEPS_PER_BAR = 16;
export const BATTLE_BPM = 124;
export const MENU_BPM = 92;
export const BATTLE_BARS = 16;
export const MENU_BARS = 8;

export const BATTLE_LOOP_STEPS = BATTLE_BARS * STEPS_PER_BAR;
export const MENU_LOOP_STEPS = MENU_BARS * STEPS_PER_BAR;

/** Seconds per 16th note. */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / 4;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

type Phrase = [step: number, midi: number, steps: number][];

interface Chord {
  /** Bass note. */
  root: number;
  /** Chord tones in the middle register. */
  triad: [number, number, number];
}

const Dm: Chord = { root: 38, triad: [50, 53, 57] };
const Bb: Chord = { root: 34, triad: [46, 50, 53] };
const F: Chord = { root: 41, triad: [53, 57, 60] };
const C: Chord = { root: 36, triad: [48, 52, 55] };
const Gm: Chord = { root: 43, triad: [55, 58, 62] };
const A: Chord = { root: 45, triad: [57, 61, 64] };

/** Section A (bars 1 to 8) is steady and hopeful, section B (9 to 16) climbs and turns dramatic. */
const BATTLE_CHORDS: Chord[] = [Dm, Bb, F, C, Dm, Bb, C, A, Gm, Dm, Bb, C, Gm, Dm, A, A];

/** The lead melody, one phrase per bar. Bar 16 leans on A so the loop lands back on D minor. */
const BATTLE_LEAD: Phrase[] = [
  [
    [0, 74, 4],
    [4, 77, 2],
    [6, 76, 2],
    [8, 74, 4],
    [12, 72, 2],
    [14, 74, 2],
  ],
  [
    [0, 70, 4],
    [4, 74, 2],
    [6, 72, 2],
    [8, 70, 4],
    [12, 69, 4],
  ],
  [
    [0, 72, 4],
    [4, 77, 2],
    [6, 76, 2],
    [8, 77, 4],
    [12, 81, 4],
  ],
  [
    [0, 79, 4],
    [4, 76, 2],
    [6, 74, 2],
    [8, 72, 8],
  ],
  [
    [0, 74, 2],
    [2, 77, 2],
    [4, 81, 4],
    [8, 79, 2],
    [10, 77, 2],
    [12, 76, 4],
  ],
  [
    [0, 74, 4],
    [4, 77, 2],
    [6, 79, 2],
    [8, 82, 6],
    [14, 81, 2],
  ],
  [
    [0, 79, 2],
    [2, 76, 2],
    [4, 72, 4],
    [8, 76, 4],
    [12, 79, 4],
  ],
  [
    [0, 81, 4],
    [4, 85, 2],
    [6, 81, 2],
    [8, 76, 4],
    [12, 81, 4],
  ],
  [
    [0, 82, 4],
    [4, 79, 4],
    [8, 86, 4],
    [12, 82, 4],
  ],
  [
    [0, 81, 4],
    [4, 77, 4],
    [8, 81, 4],
    [12, 86, 4],
  ],
  [
    [0, 82, 6],
    [6, 81, 2],
    [8, 79, 4],
    [12, 77, 4],
  ],
  [
    [0, 84, 4],
    [4, 79, 4],
    [8, 76, 4],
    [12, 79, 4],
  ],
  [
    [0, 86, 4],
    [4, 82, 2],
    [6, 79, 2],
    [8, 82, 4],
    [12, 86, 4],
  ],
  [
    [0, 86, 2],
    [2, 84, 2],
    [4, 81, 4],
    [8, 77, 4],
    [12, 74, 4],
  ],
  [
    [0, 85, 4],
    [4, 81, 4],
    [8, 76, 4],
    [12, 81, 2],
    [14, 85, 2],
  ],
  [
    [0, 85, 4],
    [4, 81, 4],
    [8, 85, 8],
  ],
];

/** Harp arpeggio: indices into the triad, going up an octave when they pass the top. */
const ARP = [0, 1, 2, 3, 2, 1, 2, 1];

function arpNote(chord: Chord, i: number): number {
  return chord.triad[i % 3]! + 12 * Math.floor(i / 3);
}

/** Notes that start on this step of the battle loop, for one layer. */
export function battleNotes(layer: Layer, step: number): NoteEvent[] {
  const s = ((step % BATTLE_LOOP_STEPS) + BATTLE_LOOP_STEPS) % BATTLE_LOOP_STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const inBar = s % STEPS_PER_BAR;
  const chord = BATTLE_CHORDS[bar]!;
  const lead = BATTLE_LEAD[bar]!;
  const sectionB = bar >= 8;
  const out: NoteEvent[] = [];

  if (layer === "calm") {
    if (inBar % 2 === 0) {
      out.push({
        voice: "harp",
        midi: arpNote(chord, ARP[inBar / 2]!) + 12,
        steps: 2,
        velocity: inBar % 4 === 0 ? 0.75 : 0.55,
      });
    }
    if (inBar === 0) out.push({ voice: "cello", midi: chord.root, steps: 8, velocity: 0.8 });
    if (inBar === 8) out.push({ voice: "cello", midi: chord.root + 7, steps: 8, velocity: 0.6 });
    if (inBar === 0) {
      for (const tone of chord.triad)
        out.push({ voice: "strings", midi: tone, steps: 16, velocity: 0.3 });
    }
    if (inBar === 0 && bar % 2 === 0) {
      out.push({ voice: "celesta", midi: chord.triad[2] + 24, steps: 4, velocity: 0.35 });
    }
    if (inBar % 4 === 2) out.push({ voice: "shaker", midi: 0, steps: 1, velocity: 0.16 });
  }

  if (layer === "mid") {
    // Pizzicato strings pulse in eighth notes, accenting the start of each beat.
    if (inBar % 2 === 0) {
      out.push({
        voice: "pizz",
        midi: chord.triad[[0, 1, 2, 1][(inBar / 2) % 4]!]! + (sectionB ? 12 : 0),
        steps: 1,
        velocity: inBar % 4 === 0 ? 0.7 : 0.45,
      });
    }
    if (inBar === 0 || inBar === 8) out.push({ voice: "taiko", midi: 0, steps: 1, velocity: 0.55 });
    if (inBar === 12) out.push({ voice: "taiko", midi: 0, steps: 1, velocity: 0.35 });
    if (inBar === 4 || inBar === 12) out.push({ voice: "hand", midi: 0, steps: 1, velocity: 0.4 });
    out.push({ voice: "shaker", midi: 0, steps: 1, velocity: inBar % 2 === 0 ? 0.12 : 0.08 });
    // A soft flute carries the melody in section A.
    for (const [at, midi, steps] of lead) {
      if (at === inBar && !sectionB) out.push({ voice: "flute", midi, steps, velocity: 0.55 });
    }
  }

  if (layer === "intense") {
    for (const [at, midi, steps] of lead) {
      if (at !== inBar) continue;
      out.push({ voice: "violin", midi, steps, velocity: 0.75 });
      if (sectionB) out.push({ voice: "flute", midi: midi + 12, steps, velocity: 0.4 });
    }
    // Brass stabs on the strong beats of every other bar, a held brass chord in section B.
    if (bar % 2 === 0 && (inBar === 0 || inBar === 8)) {
      out.push({ voice: "brass", midi: chord.triad[0] + 12, steps: 3, velocity: 0.7 });
      out.push({ voice: "brass", midi: chord.triad[2] + 12, steps: 3, velocity: 0.6 });
    }
    if (inBar === 0) {
      for (const tone of chord.triad)
        out.push({ voice: "choir", midi: tone + 12, steps: 16, velocity: 0.45 });
    }
    if (inBar === 0 || inBar === 6 || inBar === 8 || inBar === 14) {
      out.push({ voice: "timpani", midi: 0, steps: 1, velocity: inBar === 0 ? 0.8 : 0.55 });
    }
    if (inBar === 2 || inBar === 10)
      out.push({ voice: "taiko", midi: 0, steps: 1, velocity: 0.45 });
    if (inBar % 4 === 3) {
      out.push({ voice: "celesta", midi: chord.triad[1] + 36, steps: 2, velocity: 0.28 });
    }
  }
  return out;
}

// Menu theme: D major, 92 BPM, 8 bars. Airy and wondrous: harp, flute, strings, celesta.
interface MenuChord {
  root: number;
  triad: [number, number, number];
}

const MENU_CHORDS: MenuChord[] = [
  { root: 38, triad: [62, 66, 69] }, // D
  { root: 45, triad: [57, 61, 64] }, // A
  { root: 47, triad: [59, 62, 66] }, // Bm
  { root: 43, triad: [55, 59, 62] }, // G
  { root: 38, triad: [62, 66, 69] }, // D
  { root: 45, triad: [57, 61, 64] }, // A
  { root: 43, triad: [55, 59, 62] }, // G
  { root: 45, triad: [57, 61, 64] }, // A, leads back to D
];

const MENU_LEAD: Phrase[] = [
  [
    [0, 74, 6],
    [6, 78, 2],
    [8, 81, 8],
  ],
  [
    [0, 81, 4],
    [4, 83, 4],
    [8, 81, 4],
    [12, 78, 4],
  ],
  [
    [0, 83, 6],
    [6, 81, 2],
    [8, 78, 8],
  ],
  [
    [0, 79, 4],
    [4, 81, 4],
    [8, 83, 8],
  ],
  [
    [0, 86, 6],
    [6, 83, 2],
    [8, 81, 8],
  ],
  [
    [0, 85, 4],
    [4, 81, 4],
    [8, 83, 4],
    [12, 85, 4],
  ],
  [
    [0, 83, 4],
    [4, 79, 4],
    [8, 81, 4],
    [12, 78, 4],
  ],
  [
    [0, 76, 8],
    [8, 81, 4],
    [12, 85, 4],
  ],
];

const MENU_ARP = [0, 1, 2, 3, 2, 1, 2, 3];

export function menuNotes(step: number): NoteEvent[] {
  const s = ((step % MENU_LOOP_STEPS) + MENU_LOOP_STEPS) % MENU_LOOP_STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const inBar = s % STEPS_PER_BAR;
  const chord = MENU_CHORDS[bar]!;
  const out: NoteEvent[] = [];

  if (inBar === 0) {
    for (const tone of chord.triad)
      out.push({ voice: "strings", midi: tone, steps: 16, velocity: 0.4 });
    out.push({ voice: "cello", midi: chord.root, steps: 14, velocity: 0.55 });
  }
  if (inBar % 2 === 0) {
    const i = MENU_ARP[inBar / 2]!;
    out.push({
      voice: "harp",
      midi: chord.triad[i % 3]! + 12 * Math.floor(i / 3),
      steps: 3,
      velocity: inBar % 4 === 0 ? 0.65 : 0.5,
    });
  }
  for (const [at, midi, steps] of MENU_LEAD[bar]!) {
    if (at === inBar) out.push({ voice: "flute", midi, steps, velocity: 0.6 });
  }
  if (inBar === 0 && bar % 2 === 1) {
    out.push({ voice: "celesta", midi: chord.triad[2] + 24, steps: 4, velocity: 0.35 });
  }
  if (inBar === 8 && bar % 2 === 0) {
    out.push({ voice: "celesta", midi: chord.triad[1] + 24, steps: 4, velocity: 0.3 });
  }
  return out;
}
