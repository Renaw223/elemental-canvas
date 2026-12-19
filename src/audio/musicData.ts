/**
 * The notes of the soundtrack as plain data. No Web Audio here, so it can be tested.
 *
 * Design rules, learned from listening notes: one clear melody carried by one instrument, a
 * theme that comes back (so it can be remembered), and few instruments at a time.
 *
 * - Menu (D major): flute melody over a harp arpeggio and a soft string pad.
 * - Battle (D minor, 140 BPM, 16 bars): a rondo with a dance feel, refrain / "flowers" / refrain /
 *   "rapiers". Three layers fade in with tension: calm = cello and harp (oom-pah in the refrain);
 *   mid = adds the violin tune and snare; intense = adds flute flourishes, bounced string chords,
 *   and timpani. Two chords per bar, dynamics that follow the form, and fills into each section.
 * - Boss (C minor, 150 BPM, 8 bars): a galloping string ostinato, timpani, and a heroic theme
 *   (see bossNotes).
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
  | "shaker"
  | "snare"
  // The full orchestra of the region and boss themes (score.ts).
  | "horn"
  | "trombone"
  | "trumpet"
  | "viola"
  | "vlntrem"
  | "cellotrem"
  | "oboe"
  | "clarinet"
  | "piano"
  | "glock"
  | "bassdrum"
  | "crash"
  | "gong"
  | "timproll"
  | "chimes";

/** Voices with no pitch. */
export const UNPITCHED: readonly Voice[] = [
  "taiko",
  "timpani",
  "hand",
  "shaker",
  "snare",
  "bassdrum",
  "crash",
  "gong",
  "timproll",
  "chimes",
];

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
export const BATTLE_BPM = 140;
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
const DmF: Chord = { root: 41, triad: [50, 53, 57] };
const A7: Chord = { root: 45, triad: [55, 61, 64] }; // G C# E: the dominant seventh
const Gm: Chord = { root: 43, triad: [55, 58, 62] };
const E7: Chord = { root: 40, triad: [50, 52, 56] }; // D E G#: the dominant of the dominant
const F: Chord = { root: 41, triad: [53, 57, 60] };
const CE: Chord = { root: 40, triad: [48, 52, 55] };
const Bb: Chord = { root: 34, triad: [46, 50, 53] };

/**
 * The battle is a rondo, a court dance form: a refrain that keeps coming back between two
 * contrasting episodes. Refrain (bars 1-4), episode B "flowers" (5-8, light and lyrical, in F),
 * the refrain again (9-12), episode C "rapiers" (13-16, a fencing duel over a falling bass).
 * Two chords per bar, with secondary dominants (E7, A7) for a theatrical, Belle Epoque color.
 */
const BATTLE_HARMONY: [Chord, Chord][] = [
  // Refrain
  [Dm, Dm],
  [A7, A7],
  [Dm, Gm],
  [E7, A7],
  // Episode B: flowers
  [F, F],
  [CE, CE],
  [Dm, Dm],
  [Bb, A7],
  // Refrain
  [Dm, Dm],
  [A7, A7],
  [Dm, Gm],
  [E7, A7],
  // Episode C: rapiers, the bass falls G F E then lands on A
  [Gm, Gm],
  [DmF, DmF],
  [E7, E7],
  [A7, A7],
];

type Section = "refrain" | "flowers" | "refrain2" | "rapiers";
const SECTIONS: Section[] = ["refrain", "flowers", "refrain2", "rapiers"];

/**
 * Dynamics like a stage number: the refrain is bold, the flowers episode drops back, the refrain
 * returns stronger, and the duel is the loudest. Every phrase still grows over its four bars.
 */
const SECTION_LEVEL: Record<Section, number> = {
  refrain: 0.84,
  flowers: 0.68,
  refrain2: 0.9,
  rapiers: 0.96,
};

function dynamics(bar: number): number {
  return Math.min(1, SECTION_LEVEL[SECTIONS[Math.floor(bar / 4)]!] + (bar % 4) * 0.035);
}

// The refrain: a dance tune with a dotted step (long-short), a leap, and quick turns. Bars 1 and 2
// are the hook, and the whole refrain returns in bars 9-12. Every bar starts on step 0.
const REFRAIN: Phrase[] = [
  [
    [0, 74, 3],
    [3, 76, 1],
    [4, 77, 2],
    [6, 74, 2],
    [8, 81, 6],
    [14, 79, 1],
    [15, 77, 1],
  ],
  [
    [0, 76, 3],
    [3, 77, 1],
    [4, 79, 2],
    [6, 76, 2],
    [8, 73, 6],
    [14, 74, 1],
    [15, 76, 1],
  ],
  [
    [0, 77, 3],
    [3, 79, 1],
    [4, 81, 2],
    [6, 77, 2],
    [8, 82, 4],
    [12, 81, 2],
    [14, 79, 2],
  ],
  [
    [0, 83, 4],
    [4, 80, 4],
    [8, 81, 8],
  ],
];

const BATTLE_LEAD: Phrase[] = [
  ...REFRAIN,
  // Flowers: long, singing notes
  [
    [0, 81, 8],
    [8, 84, 4],
    [12, 81, 4],
  ],
  [
    [0, 79, 6],
    [6, 77, 2],
    [8, 76, 8],
  ],
  [
    [0, 77, 4],
    [4, 81, 4],
    [8, 86, 6],
    [14, 84, 2],
  ],
  [
    [0, 82, 8],
    [8, 79, 4],
    [12, 76, 4],
  ],
  ...REFRAIN,
  // Rapiers: repeated thrusts (one long, two quick), then a falling parry
  [
    [0, 86, 2],
    [2, 86, 1],
    [3, 86, 1],
    [4, 84, 2],
    [6, 82, 2],
    [8, 81, 2],
    [10, 82, 2],
    [12, 79, 4],
  ],
  [
    [0, 84, 2],
    [2, 84, 1],
    [3, 84, 1],
    [4, 82, 2],
    [6, 81, 2],
    [8, 77, 2],
    [10, 81, 2],
    [12, 74, 4],
  ],
  [
    [0, 83, 2],
    [2, 83, 1],
    [3, 83, 1],
    [4, 80, 2],
    [6, 83, 2],
    [8, 86, 4],
    [12, 88, 4],
  ],
  [
    [0, 85, 6],
    [6, 81, 2],
    [8, 79, 4],
    [12, 76, 4],
  ],
];

/**
 * Flute flourishes in the refrain: a quick four-note run into the gap the melody leaves while it
 * holds a long note (bars 1-3), then a trill (bar 4).
 */
const REFRAIN_RUNS: Phrase[] = [
  [
    [9, 81, 1],
    [10, 82, 1],
    [11, 84, 1],
    [12, 86, 2],
  ],
  [
    [9, 76, 1],
    [10, 79, 1],
    [11, 82, 1],
    [12, 85, 2],
  ],
  [
    [9, 86, 1],
    [10, 84, 1],
    [11, 82, 1],
    [12, 79, 2],
  ],
  [8, 9, 10, 11, 12, 13, 14, 15].map((s) => [s, s % 2 ? 86 : 85, 1] as [number, number, number]),
];

/** Chord tone `i` counted upward: 0-2 are the triad, 3-5 the same an octave higher, and so on. */
function arpNote(chord: Chord, i: number): number {
  return chord.triad[i % 3]! + 12 * Math.floor(i / 3);
}

/** An octave above the bass when that still fits the cello's low range, else a fifth. */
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
  const refrain = section === "refrain" || section === "refrain2";
  const lastBar = bar % 4 === 3;
  // Before the duel everything but the held melody stops for a beat: a breath, then en garde.
  const breath = bar === 11 && inBar >= 12;
  const d = dynamics(bar);
  const out: NoteEvent[] = [];
  const add = (voice: NoteEvent["voice"], midi: number, steps: number, velocity: number) =>
    out.push({ voice, midi, steps, velocity: Math.min(1, velocity * d) });

  if (layer === "calm") {
    if (refrain) {
      // A dance accompaniment: the cello on the downbeats, the harp on the offbeats (oom-pah).
      if (inBar === 0) add("cello", first.root, 2, 0.9);
      if (inBar === 8) add("cello", second === first ? bassUpper(first.root) : second.root, 2, 0.7);
      if (lastBar && inBar >= 8) {
        // A harp glissando up into the next phrase.
        add("harp", arpNote(chord, inBar - 8), 1, 0.45 + (inBar - 8) * 0.05);
      } else if (inBar === 4 || inBar === 12) {
        for (const tone of chord.triad) add("harp", tone + 12, 2, 0.6);
      }
    } else if (section === "flowers") {
      // Rolled harp chords and a singing cello: the music opens up.
      if (inBar === 0 || inBar === 8) {
        chord.triad.forEach((tone, i) => add("harp", tone + 12, 6, 0.55 - i * 0.05));
        add("cello", chord.root, 8, 0.75);
      }
    } else {
      // The duel: the cello drives in eighth notes, jumping the octave, while the bass line falls.
      if (inBar % 2 === 0) {
        add(
          "cello",
          inBar % 4 === 2 ? bassUpper(chord.root) : chord.root,
          2,
          inBar % 8 ? 0.6 : 0.9,
        );
      }
      if (bar === 15) {
        // Rising harp sweeps, one chord tone higher each beat, back to the refrain.
        add("harp", arpNote(chord, Math.floor(inBar / 4) + (inBar % 4)), 1, 0.45 + inBar * 0.03);
      }
    }
  }

  if (layer === "mid") {
    // The violin sings the tune; quick notes are bounced (spiccato) by the player.
    for (const [at, midi, steps] of BATTLE_LEAD[bar]!) {
      if (at === inBar) add("violin", midi, steps, 0.78);
    }
    // Snare: a light backbeat in the refrain, silence for the flowers, a fencing rhythm in the duel.
    if (breath) {
      // Held.
    } else if (lastBar && inBar >= (section === "rapiers" ? 8 : 12)) {
      add("snare", 0, 1, 0.3 + (inBar - 8) * 0.06);
    } else if (refrain && (inBar === 4 || inBar === 12)) {
      add("snare", 0, 1, 0.55);
    } else if (refrain && inBar === 15) {
      add("snare", 0, 1, 0.25);
    } else if (section === "rapiers" && inBar % 2 === 0) {
      add("snare", 0, 1, inBar === 0 || inBar === 6 || inBar === 12 ? 0.7 : 0.32);
    }
  }

  if (layer === "intense") {
    if (!breath) {
      // Flute: flourishes in the refrain, a bubbling arpeggio in the flowers, flurries in the duel.
      if (refrain) {
        for (const [at, midi, steps] of REFRAIN_RUNS[bar % 4]!) {
          if (at === inBar) add("flute", midi, steps, 0.7);
        }
      } else if (section === "flowers" && inBar % 2 === 0) {
        add("flute", arpNote(chord, [2, 3, 4, 5, 4, 3, 4, 3][inBar / 2]!) + 12, 1, 0.5);
      } else if (section === "rapiers" && inBar >= 8) {
        const run =
          bar === 14
            ? [80, 81]
            : bar === 15
              ? [88, 85, 81, 79, 76, 73, 69, 67]
              : [0, 1, 2, 3, 4, 3, 2, 1].map((i) => arpNote(chord, i) + 12);
        add("flute", run[(inBar - 8) % run.length]!, 1, 0.45 + (inBar - 8) * 0.04);
      }

      // Bounced string chords: on the offbeats in the refrain, a sixteenth-note ostinato in the duel.
      if (refrain && inBar % 4 === 2) {
        add("violin", chord.triad[1] + 12, 1, 0.5);
        add("violin", chord.triad[2] + 12, 1, 0.45);
      } else if (section === "rapiers") {
        add("violin", chord.triad[inBar % 3 === 0 ? 0 : 2] + 12, 1, inBar % 4 ? 0.35 : 0.6);
      }
    }

    // Timpani on the downbeat, with a roll that swells into every new section.
    if (breath) {
      // Held.
    } else if (lastBar && inBar >= (section === "rapiers" ? 8 : 12)) {
      add("timpani", 0, 1, 0.3 + (inBar - 8) * 0.07);
    } else if (inBar === 0 && (section !== "flowers" || bar === 4)) {
      add("timpani", 0, 1, section === "flowers" ? 0.45 : 0.8);
    } else if (section === "rapiers" && inBar === 8) {
      add("timpani", 0, 1, 0.6);
    }
  }
  return out;
}

// Boss theme: C minor, 150 BPM, 8 bars. Darker and heavier than the battle rondo, and it never
// lets up: a galloping low string ostinato in a 3-3-2 pulse, timpani on every bar, and a heroic
// theme in long notes that climbs to the top of the phrase. Three layers again: calm = the
// ostinato, bounced strings, and timpani; mid = the theme on violins and a marching snare (always
// on during a boss); intense = the theme doubled by flute above and brass below, a choir pad, and
// big drums.

export const BOSS_BPM = 150;
export const BOSS_BARS = 8;
export const BOSS_LOOP_STEPS = BOSS_BARS * STEPS_PER_BAR;

const Cm: Chord = { root: 36, triad: [60, 63, 67] };
const Ab: Chord = { root: 44, triad: [60, 63, 68] };
const Fm: Chord = { root: 41, triad: [60, 65, 68] };
const G7: Chord = { root: 43, triad: [59, 62, 67] };
const BbM: Chord = { root: 46, triad: [58, 62, 65] };

/** One chord per bar: i - VI - iv - V, then i - VI - VII - V, the last bar pulling back to C. */
const BOSS_HARMONY: Chord[] = [Cm, Ab, Fm, G7, Cm, Ab, BbM, G7];

/** The theme: long heroic notes, a leap of a fourth, and a climb to A flat in the second phrase. */
const BOSS_THEME: Phrase[] = [
  [
    [0, 67, 4],
    [4, 72, 6],
    [10, 75, 2],
    [12, 74, 4],
  ],
  [
    [0, 72, 8],
    [8, 68, 4],
    [12, 70, 4],
  ],
  [
    [0, 68, 4],
    [4, 72, 4],
    [8, 77, 6],
    [14, 75, 2],
  ],
  [
    [0, 74, 8],
    [8, 71, 4],
    [12, 67, 4],
  ],
  [
    [0, 67, 4],
    [4, 72, 6],
    [10, 75, 2],
    [12, 79, 4],
  ],
  [
    [0, 80, 8],
    [8, 79, 4],
    [12, 77, 4],
  ],
  [
    [0, 77, 4],
    [4, 75, 2],
    [6, 74, 2],
    [8, 70, 4],
    [12, 74, 4],
  ],
  [
    [0, 74, 6],
    [6, 71, 2],
    [8, 67, 8],
  ],
];

/** The 3-3-2 pulse in eighth notes: accents on steps 0, 6, and 12 of every bar. */
const PULSE_ACCENT = new Set([0, 6, 12]);

/** Notes that start on this step of the boss loop, for one layer. */
export function bossNotes(layer: Layer, step: number): NoteEvent[] {
  const s = ((step % BOSS_LOOP_STEPS) + BOSS_LOOP_STEPS) % BOSS_LOOP_STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const inBar = s % STEPS_PER_BAR;
  const chord = BOSS_HARMONY[bar]!;
  const phraseEnd = bar % 4 === 3;
  // The second phrase is louder: the music climbs with the fight.
  const d = Math.min(1, 0.86 + (bar >= 4 ? 0.08 : 0) + (bar % 4) * 0.02);
  const out: NoteEvent[] = [];
  const add = (voice: Voice, midi: number, steps: number, velocity: number) =>
    out.push({ voice, midi, steps, velocity: Math.min(1, velocity * d) });

  if (layer === "calm") {
    // Low strings gallop in eighth notes, the octave jumping on the accents of the 3-3-2 pulse.
    if (inBar % 2 === 0) {
      const accent = PULSE_ACCENT.has(inBar);
      // The jump goes down instead where an octave up would leave the cello's range.
      const jump = chord.root + 12 > 55 ? chord.root - 12 : chord.root + 12;
      add("cello", accent && inBar !== 0 ? jump : chord.root, 2, accent ? 0.95 : 0.6);
    }
    // Bounced violins: a sixteenth-note ostinato on the chord, an octave up.
    const ost = [0, 1, 2, 1];
    add("violin", chord.triad[ost[inBar % 4]!]! + 12, 1, inBar % 4 === 0 ? 0.42 : 0.28);
    // Timpani on the downbeat and the middle of the bar, and a roll into each new phrase.
    if (phraseEnd && inBar >= 12) add("timpani", 0, 1, 0.45 + (inBar - 12) * 0.12);
    else if (inBar === 0) add("timpani", 0, 1, 0.95);
    else if (inBar === 8) add("timpani", 0, 1, 0.6);
  }

  if (layer === "mid") {
    for (const [at, midi, steps] of BOSS_THEME[bar]!) {
      if (at === inBar) add("violin", midi, steps, 0.85);
    }
    // A marching snare on the 3-3-2 accents, with a roll at the end of each phrase.
    if (phraseEnd && inBar >= 8) add("snare", 0, 1, 0.3 + (inBar - 8) * 0.07);
    else if (PULSE_ACCENT.has(inBar)) add("snare", 0, 1, 0.62);
    else if (inBar % 4 === 2) add("snare", 0, 1, 0.22);
  }

  if (layer === "intense") {
    for (const [at, midi, steps] of BOSS_THEME[bar]!) {
      if (at !== inBar) continue;
      add("flute", midi + 12, steps, 0.5);
      add("brass", midi - 12, steps, 0.75);
    }
    // A wordless choir holds the chord through the bar.
    if (inBar === 0) for (const tone of chord.triad) add("choir", tone, 16, 0.5);
    // Big drums on the accents.
    if (PULSE_ACCENT.has(inBar)) add("taiko", 0, 1, inBar === 0 ? 0.9 : 0.65);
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
