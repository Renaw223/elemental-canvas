/**
 * The notes of the soundtrack as plain data. No Web Audio here, so it can be tested.
 *
 * Design rules, learned from listening notes: one clear melody carried by one instrument, a
 * theme that comes back (so it can be remembered), and few instruments at a time.
 *
 * - Menu (D major): flute melody over a harp arpeggio and a soft string pad.
 * - Battle (D minor, 16 bars): a four-phrase theme, A A' B A''. Three layers fade in with tension.
 *   calm = harp and a walking cello bass; mid = adds the violin theme and taiko;
 *   intense = adds driving plucked strings and timpani. Chords change every half bar, each phrase
 *   has its own accompaniment figure and grows louder, and phrase ends get a drum fill.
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
  /** Bass note, in the cello range. */
  root: number;
  /** Chord tones in the middle register. */
  triad: [number, number, number];
}

const Dm: Chord = { root: 38, triad: [50, 53, 57] };
const DmC: Chord = { root: 36, triad: [50, 53, 57] }; // Dm over C: the bass steps down
const DmF: Chord = { root: 41, triad: [50, 53, 57] };
const Bb: Chord = { root: 34, triad: [46, 50, 53] };
const F: Chord = { root: 41, triad: [53, 57, 60] };
const FA: Chord = { root: 45, triad: [53, 57, 60] };
const C: Chord = { root: 36, triad: [48, 52, 55] };
const CE: Chord = { root: 40, triad: [48, 52, 55] };
const Gm: Chord = { root: 43, triad: [55, 58, 62] };
const GmBb: Chord = { root: 46, triad: [55, 58, 62] };
const Asus: Chord = { root: 45, triad: [57, 62, 64] };
const A: Chord = { root: 45, triad: [57, 61, 64] };
const A7: Chord = { root: 45, triad: [55, 61, 64] };

/**
 * Two chords per bar (first half, second half). The bass walks between them instead of sitting
 * still: D-Bb-F-A-C-E in phrase A, and every phrase ends on A (or C) so it leans into the next.
 */
const BATTLE_HARMONY: [Chord, Chord][] = [
  // A
  [Dm, Dm],
  [Bb, Bb],
  [F, FA],
  [C, CE],
  // A'
  [Dm, DmC],
  [Bb, Gm],
  [C, C],
  [A, A7],
  // B
  [Gm, GmBb],
  [Dm, DmF],
  [Bb, C],
  [Asus, A],
  // A''
  [Dm, DmC],
  [Bb, Gm],
  [C, CE],
  [A, A7],
];

type Section = "A" | "A2" | "B" | "A3";
const SECTIONS: Section[] = ["A", "A2", "B", "A3"];

/**
 * How loud each part of the loop plays. Every phrase grows over its four bars, phrase B is the
 * strongest, and the return of the theme (bar 13) lands as the peak. The loop breathes instead of
 * staying at one level.
 */
const SECTION_LEVEL: Record<Section, number> = { A: 0.72, A2: 0.82, B: 0.94, A3: 0.88 };

function dynamics(bar: number): number {
  if (bar === 12) return 1;
  return SECTION_LEVEL[SECTIONS[Math.floor(bar / 4)]!] + (bar % 4) * 0.04;
}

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
  // B: higher, with snapped dotted rhythms that push forward
  [
    [0, 82, 3],
    [3, 81, 1],
    [4, 79, 4],
    [8, 82, 2],
    [10, 84, 2],
    [12, 86, 4],
  ],
  [
    [0, 84, 6],
    [6, 82, 2],
    [8, 81, 4],
    [12, 77, 4],
  ],
  [
    [0, 82, 3],
    [3, 81, 1],
    [4, 77, 4],
    [8, 79, 4],
    [12, 76, 4],
  ],
  [
    [0, 81, 6],
    [6, 82, 2],
    [8, 85, 8],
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

/** Chord tone `i` counted upward: 0-2 are the triad, 3-5 the same an octave higher, and so on. */
function arpNote(chord: Chord, i: number): number {
  return chord.triad[i % 3]! + 12 * Math.floor(i / 3);
}

/** Harp figures. Eighths in A, flowing sixteenths later, offbeat chords in B. */
const ARP = [0, 1, 2, 3, 2, 1, 2, 1];
const ARP16 = [0, 1, 2, 3, 4, 3, 2, 1];

/** A fifth above the bass, or an octave when that still fits the cello's low range. */
function bassUpper(root: number): number {
  return root + 12 <= 55 ? root + 12 : root + 7;
}

/** Notes that start on this step of the battle loop, for one layer. */
export function battleNotes(layer: Layer, step: number): NoteEvent[] {
  const s = ((step % BATTLE_LOOP_STEPS) + BATTLE_LOOP_STEPS) % BATTLE_LOOP_STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const inBar = s % STEPS_PER_BAR;
  const [first, second] = BATTLE_HARMONY[bar]!;
  const chord = inBar < 8 ? first : second;
  const section = SECTIONS[Math.floor(bar / 4)]!;
  // The last bar of each phrase ends with a fill; the end of B instead stops for a breath.
  const phraseEnd = bar % 4 === 3 && inBar >= 12;
  const breath = bar === 11 && inBar >= 12;
  const d = dynamics(bar);
  const out: NoteEvent[] = [];
  const add = (voice: NoteEvent["voice"], midi: number, steps: number, velocity: number) =>
    out.push({ voice, midi, steps, velocity: Math.min(1, velocity * d) });

  if (layer === "calm") {
    // Harp: a different figure in each phrase, so the accompaniment never loops the same bar.
    if (section === "A" && inBar % 2 === 0) {
      add("harp", arpNote(chord, ARP[inBar / 2]!) + 12, 2, inBar % 4 === 0 ? 0.8 : 0.6);
    } else if (section === "A2") {
      if (inBar < 8 && inBar % 2 === 0) {
        add("harp", arpNote(chord, ARP[inBar / 2]!) + 12, 2, inBar % 4 === 0 ? 0.8 : 0.6);
      } else if (inBar >= 8) {
        add("harp", arpNote(chord, ARP16[inBar - 8]!) + 12, 1, inBar % 4 === 0 ? 0.7 : 0.48);
      }
    } else if (section === "B") {
      if (inBar === 0 || inBar === 8) {
        for (const tone of chord.triad) add("harp", tone + 12, 4, 0.62);
      } else if (inBar === 3 || inBar === 6 || inBar === 11 || inBar === 14) {
        add("harp", arpNote(chord, inBar % 8 === 3 ? 3 : 4) + 12, 2, 0.5);
      }
    } else if (section === "A3") {
      if (bar === 15) {
        // Rising sweeps, one more chord tone each beat, that throw the music back to bar 1.
        const beat = Math.floor(inBar / 4);
        add("harp", arpNote(chord, beat + (inBar % 4)), 1, 0.45 + inBar * 0.03);
      } else {
        add("harp", arpNote(chord, ARP16[inBar % 8]!) + 12, 1, inBar % 4 === 0 ? 0.72 : 0.46);
      }
    }

    // Cello: the bass line walks with the chords, and its rhythm tightens as the loop builds.
    const r1 = first.root;
    const r2 = second.root === first.root ? bassUpper(first.root) : second.root;
    if (section === "A") {
      if (inBar === 0) add("cello", r1, 8, 0.85);
      if (inBar === 8) add("cello", r2, 8, 0.7);
    } else if (section === "A2") {
      if (inBar === 0) add("cello", r1, 6, 0.85);
      if (inBar === 6) add("cello", bassUpper(r1), 2, 0.6);
      if (inBar === 8) add("cello", second.root, 8, 0.8);
    } else if (section === "B") {
      if (inBar % 4 === 0) {
        const root = inBar < 8 ? first.root : second.root;
        add("cello", inBar % 8 === 4 ? bassUpper(root) : root, 4, inBar % 8 === 0 ? 0.9 : 0.65);
      }
    } else if (section === "A3") {
      if (inBar === 0) add("cello", r1, 8, 0.95);
      if (inBar === 8) add("cello", second.root, 8, 0.8);
    }
  }

  if (layer === "mid") {
    // The violin plays the theme.
    for (const [at, midi, steps] of BATTLE_LEAD[bar]!) {
      if (at === inBar) add("violin", midi, steps, 0.75);
    }
    // Taiko: steady in A, a pickup in A', a 3-3-2 drive in B, four on the floor in A''.
    const pattern: Record<Section, number[]> = {
      A: [0, 8],
      A2: [0, 8, 14],
      B: [0, 3, 6, 8, 11, 14],
      A3: [0, 4, 8, 12],
    };
    if (breath) {
      // Silence before the theme returns.
    } else if (phraseEnd) {
      add("taiko", 0, 1, 0.35 + (inBar - 12) * 0.15);
    } else if (pattern[section].includes(inBar)) {
      add("taiko", 0, 1, inBar === 0 ? 0.7 : inBar === 8 ? 0.55 : 0.4);
    }
  }

  if (layer === "intense") {
    // Plucked violins: eighths, then 3-3-2 accents, sixteenths in B, a falling figure in A''.
    if (!breath) {
      if (section === "A" && inBar % 2 === 0) {
        add("pizz", chord.triad[[0, 1, 2, 1][(inBar / 2) % 4]!]! + 12, 1, inBar % 4 ? 0.45 : 0.7);
      } else if (section === "A2" && inBar % 2 === 0) {
        const accent = inBar === 0 || inBar === 6 || inBar === 12;
        add("pizz", chord.triad[[0, 1, 2][(inBar / 2) % 3]!]! + 12, 1, accent ? 0.78 : 0.4);
      } else if (section === "B") {
        add("pizz", chord.triad[[0, 1, 2, 1][inBar % 4]!]! + 12, 1, inBar % 4 ? 0.38 : 0.7);
      } else if (section === "A3" && inBar % 2 === 0) {
        add("pizz", chord.triad[[2, 1, 0, 1][(inBar / 2) % 4]!]! + 12, 1, inBar % 4 ? 0.45 : 0.72);
      }
    }
    // Timpani on the strong beats, with a roll that swells into every new phrase.
    if (breath) {
      // Held back with everything else.
    } else if (phraseEnd) {
      add("timpani", 0, 1, 0.3 + (inBar - 12) * 0.17);
    } else if (inBar === 0 || inBar === 8 || (section === "B" && (inBar === 6 || inBar === 14))) {
      add("timpani", 0, 1, inBar === 0 ? 0.85 : 0.55);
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
