/**
 * The notes of the soundtrack as plain data. No Web Audio here, so it can be tested.
 *
 * Design rules, learned from listening notes: one clear melody carried by one instrument, a
 * theme that comes back (so it can be remembered), and few instruments at a time.
 *
 * - Menu (D major): flute melody over a harp arpeggio and a soft string pad.
 * - Battle (D minor, 16 bars): a four-phrase theme, A A' B A''. Three layers fade in with tension.
 *   calm = harp arpeggio and cello; mid = adds the violin theme and a taiko pulse;
 *   intense = adds driving plucked strings and timpani.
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

/** Four phrases of four bars: A (Dm Bb F C), A' (Dm Bb C A), B (Gm Dm Bb A), A'' (Dm Bb C A). */
const BATTLE_CHORDS: Chord[] = [Dm, Bb, F, C, Dm, Bb, C, A, Gm, Dm, Bb, A, Dm, Bb, C, A];

// The theme. Bars 1 and 2 are the "hook": a long note, a step up, then a leap and a fall. They return
// in bars 5-6 and again in 13-14, so the ear learns them. Every bar starts on step 0.
const HOOK_A: Phrase = [
  [0, 74, 6],
  [6, 76, 2],
  [8, 77, 4],
  [12, 74, 4],
];
const HOOK_B: Phrase = [
  [0, 74, 6],
  [6, 72, 2],
  [8, 70, 4],
  [12, 72, 4],
];

const BATTLE_LEAD: Phrase[] = [
  // A: the hook, then a lift and a held answer
  HOOK_A,
  HOOK_B,
  [
    [0, 77, 6],
    [6, 76, 2],
    [8, 74, 4],
    [12, 81, 4],
  ],
  [
    [0, 79, 8],
    [8, 76, 4],
    [12, 72, 4],
  ],
  // A': the hook again, but the answer climbs
  HOOK_A,
  HOOK_B,
  [
    [0, 79, 6],
    [6, 81, 2],
    [8, 84, 4],
    [12, 81, 4],
  ],
  [
    [0, 81, 4],
    [4, 85, 4],
    [8, 85, 4],
    [12, 81, 4],
  ],
  // B: higher and more urgent, in steady quarter notes
  [
    [0, 82, 4],
    [4, 79, 4],
    [8, 82, 4],
    [12, 86, 4],
  ],
  [
    [0, 84, 4],
    [4, 81, 4],
    [8, 77, 4],
    [12, 81, 4],
  ],
  [
    [0, 82, 4],
    [4, 79, 4],
    [8, 77, 4],
    [12, 74, 4],
  ],
  [
    [0, 81, 8],
    [8, 85, 4],
    [12, 81, 4],
  ],
  // A'': the hook one last time, then a clean landing that leads back to bar 1
  HOOK_A,
  HOOK_B,
  [
    [0, 79, 6],
    [6, 81, 2],
    [8, 84, 4],
    [12, 79, 4],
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
  const sectionB = bar >= 8 && bar < 12;
  const out: NoteEvent[] = [];

  if (layer === "calm") {
    // Harp arpeggio and a cello that holds the root: nothing else.
    if (inBar % 2 === 0) {
      out.push({
        voice: "harp",
        midi: arpNote(chord, ARP[inBar / 2]!) + 12,
        steps: 2,
        velocity: inBar % 4 === 0 ? 0.75 : 0.55,
      });
    }
    if (inBar === 0) out.push({ voice: "cello", midi: chord.root, steps: 16, velocity: 0.8 });
  }

  if (layer === "mid") {
    // The violin plays the theme, and a soft taiko marks the beat.
    for (const [at, midi, steps] of BATTLE_LEAD[bar]!) {
      if (at === inBar) out.push({ voice: "violin", midi, steps, velocity: 0.7 });
    }
    if (inBar === 0 || inBar === 8) {
      out.push({ voice: "taiko", midi: 0, steps: 1, velocity: inBar === 0 ? 0.6 : 0.4 });
    }
  }

  if (layer === "intense") {
    // Plucked violins drive in eighth notes, with timpani underneath. Section B pushes harder:
    // the plucks double to sixteenth notes.
    if (inBar % 2 === 0 || sectionB) {
      const i = sectionB ? inBar : inBar / 2;
      out.push({
        voice: "pizz",
        midi: chord.triad[[0, 1, 2, 1][i % 4]!]! + 12,
        steps: 1,
        velocity: inBar % 4 === 0 ? 0.7 : inBar % 2 === 0 ? 0.5 : 0.35,
      });
    }
    if (inBar === 0 || inBar === 8 || (sectionB && (inBar === 6 || inBar === 14))) {
      out.push({ voice: "timpani", midi: 0, steps: 1, velocity: inBar === 0 ? 0.8 : 0.55 });
    }
  }
  return out;
}

// Menu theme: D major, 92 BPM, 8 bars. Airy and wondrous: a flute sings over a harp arpeggio and a
// soft string pad. Bars 5 and 6 repeat bars 1 and 2.
interface MenuChord {
  triad: [number, number, number];
}

const MENU_CHORDS: MenuChord[] = [
  { triad: [62, 66, 69] }, // D
  { triad: [57, 61, 64] }, // A
  { triad: [59, 62, 66] }, // Bm
  { triad: [55, 59, 62] }, // G
  { triad: [62, 66, 69] }, // D
  { triad: [57, 61, 64] }, // A
  { triad: [55, 59, 62] }, // G
  { triad: [57, 61, 64] }, // A, leads back to D
];

const MENU_LEAD: Phrase[] = [
  [
    [0, 74, 4],
    [4, 78, 4],
    [8, 81, 6],
    [14, 78, 2],
  ],
  [
    [0, 76, 4],
    [4, 81, 4],
    [8, 85, 6],
    [14, 81, 2],
  ],
  [
    [0, 83, 4],
    [4, 81, 4],
    [8, 78, 4],
    [12, 74, 4],
  ],
  [
    [0, 79, 4],
    [4, 83, 4],
    [8, 81, 6],
    [14, 79, 2],
  ],
  [
    [0, 74, 4],
    [4, 78, 4],
    [8, 81, 6],
    [14, 78, 2],
  ],
  [
    [0, 76, 4],
    [4, 81, 4],
    [8, 85, 6],
    [14, 81, 2],
  ],
  [
    [0, 79, 4],
    [4, 81, 4],
    [8, 83, 4],
    [12, 86, 4],
  ],
  [
    [0, 85, 8],
    [8, 81, 8],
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
    for (const tone of chord.triad) {
      out.push({ voice: "strings", midi: tone, steps: 16, velocity: 0.35 });
    }
  }
  if (inBar % 2 === 0) {
    const i = MENU_ARP[inBar / 2]!;
    out.push({
      voice: "harp",
      midi: chord.triad[i % 3]! + 12 * Math.floor(i / 3),
      steps: 3,
      velocity: inBar % 4 === 0 ? 0.6 : 0.45,
    });
  }
  for (const [at, midi, steps] of MENU_LEAD[bar]!) {
    if (at === inBar) out.push({ voice: "flute", midi, steps, velocity: 0.65 });
  }
  return out;
}
