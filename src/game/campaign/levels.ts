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
    boss: {
      kind: "herald",
      title: "Dark Herald",
      line: "He painted the first dawn. He has come to take it back.",
    },
    story: "A dark herald comes to erase the shrine",
    ending: "The Herald walks away without hurrying. Behind him, the meadow keeps its green.",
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
    boss: {
      kind: "wisp",
      title: "Storm Wisp",
      line: "She sang the rain down. No one remembers the song.",
    },
    story: "Wisps swarm the falls to snuff out the light",
    ending:
      "The falls are singing again. At sunset, something heavy is still standing at the old gate.",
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
    boss: {
      kind: "brute",
      title: "Dusk Brute",
      line: "He held this gate a hundred years. Nobody came home.",
    },
    story: "At dusk an armored brute marches on the shrine",
    ending:
      "The gate is open for the first time in a hundred years. Beyond it, the fields glow red.",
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
    boss: {
      kind: "drake",
      title: "Ember Drake",
      line: "It kept a village warm. Then it kept nothing.",
    },
    story: "The fields burn as a fire drake wakes",
    ending:
      "One small flame follows Ember down the road. In the vale, someone in white is waiting.",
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
    boss: {
      kind: "phantom",
      title: "Pale Phantom",
      line: "She waited so long that waiting is all she is.",
    },
    story: "Phantoms slip through the dark vale",
    ending: "The veil lies folded on the grass. Far below, the tide has begun to rise.",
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
    boss: {
      kind: "slime",
      title: "Tide King",
      line: "He gave the sea his crown. The sea kept the rest.",
    },
    story: "The tide rises and a slime king with it",
    ending: "The sea is only the sea again. Under the new moon, somebody is sewing in the dark.",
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
    boss: {
      kind: "witch",
      title: "Hex Witch",
      line: "She wove a charm for every child. One did not hold.",
    },
    story: "A witch weaves hexes under the new moon",
    ending: "The thread points uphill, to the snow. Rime is already walking.",
  },
  {
    id: 8,
    name: "Frozen Peak",
    subtitle: "The final battle in the cold",
    stage: "frost",
    waves: 5,
    hpScale: 3,
    attackScale: 0.45,
    maxVolley: 3,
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
    boss: {
      kind: "dragon",
      title: "Ice Dragon",
      line: "The last picture he ever finished. It is still cold.",
    },
    story: "On the frozen peak the ice dragon wakes",
    ending: "The dragon settles into the snow like a held breath. The long winter is over.",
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
