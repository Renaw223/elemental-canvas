import { CONFIG } from "../../config";
import type { Stage } from "../../gfx/scenery";
import type { AttackKind } from "../battle/attacks";
import type { EnemyKind } from "../battle/enemies";

/** One enemy, or a group that comes together. */
export type WaveEntry = EnemyKind | readonly EnemyKind[];

/** The boss of a level. Names use letters, digits, spaces, - and ! only (the pixel font). */
export interface BossDef {
  kind: EnemyKind;
  /** Its name on the intro card and over the health bar. */
  title: string;
  /** One line under its name on the intro card. */
  line: string;
}

/** The kinds in a wave entry, as a list. */
export function waveKinds(entry: WaveEntry): EnemyKind[] {
  return typeof entry === "string" ? [entry] : [...entry];
}

/** One level of the journey. Numbers scale the base values in src/config.ts. */
export interface LevelDef {
  id: number;
  name: string;
  /** One line under the name on the level select screen. */
  subtitle: string;
  stage: Stage;
  waves: number;
  /** Multiplies the enemy's health. */
  hpScale: number;
  /** Multiplies the time between enemy attacks (above 1 is slower and easier). */
  attackScale: number;
  /** Most shots the enemy fires at once in this level. */
  maxVolley: number;
  /** The attacks the enemy may use, picked at random. New shapes arrive as levels go on. */
  attacks: readonly AttackKind[];
  /**
   * Which enemies come in each wave (it repeats if there are more waves than entries). An entry is
   * one kind, or a list of two kinds that come together.
   */
  roster: readonly WaveEntry[];
  /** The boss that ends the level: it takes the last wave, with its own intro and music. */
  boss?: BossDef;
  /** Kinds in the roster that come as mini bosses: the last level's boss, with a lighter trait. */
  minis?: readonly EnemyKind[];
  /** The story of the level in one line, shown when it starts. Letters, digits, - and ! only. */
  story: string;
  /** What happens after the last wave, shown on the level clear panel. */
  ending: string;
}

/** The default fight: exactly the numbers in config. Tests and the balance bots use it. */
export const DEFAULT_LEVEL: LevelDef = {
  id: 0,
  name: "Skirmish",
  subtitle: "Config defaults",
  stage: "day",
  waves: CONFIG.battle.waves,
  hpScale: 1,
  attackScale: 1,
  maxVolley: CONFIG.battle.projectile.maxVolley,
  attacks: ["bolt"],
  roster: ["herald"],
  story: "Hold the shrine!",
  ending: "The shrine holds.",
};

/**
 * The journey, played in order: each win unlocks the next level. Names only use letters, digits,
 * and spaces so the pixel font can draw them.
 */
export const LEVELS: readonly LevelDef[] = [
  {
    id: 1,
    name: "Meadow Shrine",
    subtitle: "Learn to paint, mix, and block",
    stage: "day",
    waves: 2,
    hpScale: 0.6,
    attackScale: 1.3,
    maxVolley: 1,
    attacks: ["bolt"],
    roster: ["herald"],
    boss: { kind: "herald", title: "Dark Herald", line: "It came to erase the shrine" },
    story: "A dark herald comes to erase the shrine",
    ending: "The herald flees, but the shrine's light shows more of them on the road ahead.",
  },
  {
    id: 2,
    name: "Spire Falls",
    subtitle: "Reactions break the storm shield",
    stage: "day",
    waves: 3,
    hpScale: 0.9,
    attackScale: 1.1,
    maxVolley: 1,
    attacks: ["bolt", "triangle", "star", "swoop", "slam"],
    roster: ["wisp", ["slime", "herald"]],
    minis: ["herald"],
    boss: { kind: "wisp", title: "Storm Wisp", line: "Queen of the swarm at the falls" },
    story: "Wisps swarm the falls to snuff out the light",
    ending: "The falls run clear again. At sunset, heavy footsteps shake the road.",
  },
  {
    id: 3,
    name: "Golden Hour",
    subtitle: "Geo cracks rock armor",
    stage: "dusk",
    waves: 3,
    hpScale: 1.15,
    attackScale: 0.95,
    maxVolley: 2,
    attacks: ["bolt", "triangle", "square", "star", "swoop", "slam", "charge"],
    roster: [
      ["herald", "slime"],
      ["wisp", "slime"],
    ],
    minis: ["wisp"],
    boss: { kind: "brute", title: "Dusk Brute", line: "Its rock armor shrugs off blows" },
    story: "At dusk an armored brute marches on the shrine",
    ending: "The brute's armor lies in pieces. Smoke rises from the fields beyond.",
  },
  {
    id: 4,
    name: "Ember Fields",
    subtitle: "Pyro only feeds the drake",
    stage: "dusk",
    waves: 3,
    hpScale: 1.35,
    attackScale: 0.85,
    maxVolley: 2,
    attacks: ["bolt", "triangle", "square", "wheel", "cube", "star", "swoop", "slam", "charge"],
    roster: [
      ["brute", "wisp"],
      ["slime", "herald"],
    ],
    minis: ["brute"],
    boss: { kind: "drake", title: "Ember Drake", line: "Fire only makes it stronger" },
    story: "The fields burn as a fire drake wakes",
    ending: "The drake's flames gutter out. Something pale slips through the moonlit vale.",
  },
  {
    id: 5,
    name: "Moonlit Vale",
    subtitle: "Big hits before it slips away",
    stage: "night",
    waves: 4,
    hpScale: 1.4,
    attackScale: 0.8,
    maxVolley: 2,
    attacks: ["bolt", "square", "wheel", "cube", "pyramid", "star", "slam", "charge", "slash"],
    roster: ["drake", ["brute", "phantom"], ["slime", "herald"]],
    minis: ["drake"],
    boss: { kind: "phantom", title: "Pale Phantom", line: "Now you see it - now you do not" },
    story: "Phantoms slip through the dark vale",
    ending:
      "The phantoms scatter. Below the falls the tide rises, and something big rises with it.",
  },
  {
    id: 6,
    name: "Tidal Shrine",
    subtitle: "One king, many slimes",
    stage: "night",
    waves: 4,
    hpScale: 1.75,
    attackScale: 0.75,
    maxVolley: 2,
    attacks: [
      "bolt",
      "triangle",
      "square",
      "wheel",
      "pyramid",
      "star",
      "swoop",
      "slam",
      "charge",
      "slash",
    ],
    roster: ["phantom", ["slime", "wisp"], ["brute", "phantom"]],
    minis: ["phantom"],
    boss: { kind: "slime", title: "Tide King", line: "One king - and a sea of slimes" },
    story: "The tide rises and a slime king with it",
    ending: "The tide falls back. Under the new moon, a witch is weaving hexes.",
  },
  {
    id: 7,
    name: "Witching Night",
    subtitle: "Hexes lock whoever fights",
    stage: "night",
    waves: 4,
    hpScale: 1.6,
    attackScale: 0.7,
    maxVolley: 2,
    attacks: [
      "bolt",
      "triangle",
      "square",
      "wheel",
      "cube",
      "pyramid",
      "star",
      "swoop",
      "slam",
      "charge",
      "slash",
      "rune",
    ],
    roster: [
      ["slime", "slime"],
      ["drake", "phantom"],
      ["herald", "brute"],
    ],
    minis: ["slime"],
    boss: { kind: "witch", title: "Hex Witch", line: "Her curse falls on whoever fights" },
    story: "A witch weaves hexes under the new moon",
    ending: "The hex breaks. A cold wind howls down from the frozen peak.",
  },
  {
    id: 8,
    name: "Frozen Peak",
    subtitle: "The final battle in the cold",
    stage: "frost",
    waves: 5,
    hpScale: 2.4,
    attackScale: 0.55,
    maxVolley: 2,
    attacks: [
      "bolt",
      "triangle",
      "square",
      "wheel",
      "cube",
      "pyramid",
      "star",
      "swoop",
      "slam",
      "charge",
      "slash",
      "rune",
    ],
    roster: [["wisp", "witch"], "brute", ["phantom", "drake"], ["witch", "slime"]],
    minis: ["witch"],
    boss: { kind: "dragon", title: "Ice Dragon", line: "Winter itself takes wing" },
    story: "On the frozen peak the ice dragon wakes",
    ending: "The dragon falls and the long winter breaks. The four elements rest at last.",
  },
];

/** The title a kind wears as the boss of some level (for its mini boss banner). */
export function bossTitleOf(kind: EnemyKind): string | null {
  return LEVELS.find((l) => l.boss?.kind === kind)?.boss?.title ?? null;
}

export function levelById(id: number): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0]!;
}

export function nextLevel(id: number): LevelDef | null {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < LEVELS.length ? LEVELS[i + 1]! : null;
}
