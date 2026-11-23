/**
 * The notes of the soundtrack as plain data. No Web Audio here, so it can be tested.
 * Style and structure follow docs/audio-brief.md: battle layers share tempo, key (D Dorian),
 * and length (16 bars), so they can fade in and out on top of each other without drifting.
 */

export type Voice = "pluck" | "bass" | "pulse" | "lead" | "pad" | "kick" | "snare" | "hat";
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
export const BATTLE_BPM = 128;
export const MENU_BPM = 96;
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

interface Chord {
  root: number;
  triad: [number, number, number];
  /** Lead motif: [step in bar, midi, length in steps]. */
  motif: [number, number, number][];
}

// D Dorian: D E F G A B C. Eight chords, played twice for 16 bars.
const Dm: Chord = {
  root: 38,
  triad: [50, 53, 57],
  motif: [
    [0, 74, 4],
    [4, 77, 2],
    [6, 76, 2],
    [8, 74, 4],
    [12, 72, 4],
  ],
};
const G: Chord = {
  root: 43,
  triad: [55, 59, 62],
  motif: [
    [0, 71, 4],
    [4, 74, 4],
    [8, 76, 2],
    [10, 74, 2],
    [12, 71, 4],
  ],
};
const C: Chord = {
  root: 36,
  triad: [48, 52, 55],
  motif: [
    [0, 72, 4],
    [4, 76, 4],
    [8, 74, 2],
    [10, 72, 2],
    [12, 67, 4],
  ],
};
const F: Chord = {
  root: 41,
  triad: [53, 57, 60],
  motif: [
    [0, 69, 4],
    [4, 72, 4],
    [8, 77, 4],
    [12, 76, 2],
    [14, 72, 2],
  ],
};
const BATTLE_CHORDS: Chord[] = [Dm, G, Dm, C, Dm, G, F, C];

const ARP_ORDER = [0, 1, 2, 1, 0, 1, 2, 1];

/** Notes that start on this step of the battle loop, for one layer. */
export function battleNotes(layer: Layer, step: number): NoteEvent[] {
  const s = ((step % BATTLE_LOOP_STEPS) + BATTLE_LOOP_STEPS) % BATTLE_LOOP_STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const inBar = s % STEPS_PER_BAR;
  const chord = BATTLE_CHORDS[bar % BATTLE_CHORDS.length]!;
  const out: NoteEvent[] = [];

  if (layer === "calm") {
    if (inBar % 2 === 0) {
      const tone = chord.triad[ARP_ORDER[inBar / 2]!]! + 12;
      out.push({ voice: "pluck", midi: tone, steps: 2, velocity: inBar % 4 === 0 ? 0.7 : 0.5 });
    }
    if (inBar === 0 || inBar === 8)
      out.push({ voice: "bass", midi: chord.root, steps: 7, velocity: 0.8 });
    if (inBar === 6 || inBar === 14) out.push({ voice: "hat", midi: 0, steps: 1, velocity: 0.25 });
  }

  if (layer === "mid") {
    if (inBar % 4 === 0) out.push({ voice: "kick", midi: 0, steps: 1, velocity: 0.8 });
    if (inBar === 4 || inBar === 12)
      out.push({ voice: "snare", midi: 0, steps: 1, velocity: 0.55 });
    if (inBar % 2 === 0)
      out.push({ voice: "hat", midi: 0, steps: 1, velocity: inBar % 4 === 2 ? 0.4 : 0.22 });
    if (inBar === 6 || inBar === 14) {
      out.push({ voice: "pulse", midi: chord.triad[2] + 12, steps: 2, velocity: 0.5 });
    }
    if (inBar === 2 || inBar === 10) {
      out.push({ voice: "pulse", midi: chord.triad[1] + 12, steps: 2, velocity: 0.4 });
    }
  }

  if (layer === "intense") {
    for (const [at, midi, steps] of chord.motif) {
      if (at === inBar) out.push({ voice: "lead", midi, steps, velocity: 0.7 });
    }
    if (inBar === 2 || inBar === 10 || inBar === 14) {
      out.push({ voice: "kick", midi: 0, steps: 1, velocity: 0.6 });
    }
    if (inBar % 2 === 1) out.push({ voice: "hat", midi: 0, steps: 1, velocity: 0.15 });
    if (inBar === 0)
      out.push({ voice: "pad", midi: chord.triad[0] + 12, steps: 14, velocity: 0.35 });
  }
  return out;
}

// Menu theme: D major pentatonic, 96 BPM, 8 bars.
const MENU_CHORDS: { triad: [number, number, number]; arp: number[] }[] = [
  { triad: [62, 66, 69], arp: [74, 76, 78, 81, 78, 76] },
  { triad: [57, 61, 64], arp: [73, 76, 78, 76, 73, 69] },
  { triad: [59, 62, 66], arp: [74, 78, 81, 78, 74, 71] },
  { triad: [55, 59, 62], arp: [71, 74, 76, 74, 71, 67] },
];

export function menuNotes(step: number): NoteEvent[] {
  const s = ((step % MENU_LOOP_STEPS) + MENU_LOOP_STEPS) % MENU_LOOP_STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const inBar = s % STEPS_PER_BAR;
  const chord = MENU_CHORDS[bar % MENU_CHORDS.length]!;
  const out: NoteEvent[] = [];

  if (inBar === 0) {
    for (const note of chord.triad)
      out.push({ voice: "pad", midi: note, steps: 15, velocity: 0.3 });
  }
  if (inBar % 2 === 0 && inBar < 12) {
    out.push({
      voice: "pluck",
      midi: chord.arp[(inBar / 2) % chord.arp.length]!,
      steps: 3,
      velocity: 0.55,
    });
  }
  if (inBar === 12) out.push({ voice: "pluck", midi: chord.arp[0]! - 12, steps: 4, velocity: 0.4 });
  return out;
}
