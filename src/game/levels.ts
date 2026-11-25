import { CONFIG } from "../config";
import type { Stage } from "../gfx/scenery";
import type { AttackKind } from "./attacks";
import type { EnemyKind } from "./enemies";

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
  /** Which kind of enemy comes in each wave (it repeats if there are more waves than entries). */
  roster: readonly EnemyKind[];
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
    hpScale: 0.55,
    attackScale: 1.3,
    maxVolley: 1,
    attacks: ["bolt"],
    roster: ["herald", "wisp"],
    story: "A dark herald comes to erase the shrine",
    ending: "The herald flees, but the shrine's light shows more of them on the road ahead.",
  },
  {
    id: 2,
    name: "Spire Falls",
    subtitle: "The herald grows bolder",
    stage: "day",
    waves: 3,
    hpScale: 0.75,
    attackScale: 1.15,
    maxVolley: 1,
    attacks: ["bolt", "triangle", "star"],
    roster: ["wisp", "herald", "wisp"],
    story: "Wisps swarm the falls to snuff out the light",
    ending: "The falls run clear again. The herald's trail leads toward the setting sun.",
  },
  {
    id: 3,
    name: "Golden Hour",
    subtitle: "Two shots at once from the second wave",
    stage: "dusk",
    waves: 3,
    hpScale: 0.9,
    attackScale: 1.05,
    maxVolley: 2,
    attacks: ["bolt", "triangle", "square", "star"],
    roster: ["herald", "brute", "wisp"],
    story: "At dusk a brute marches to crush the walls",
    ending: "The brute falls and the dusk goes quiet. Smoke rises from the fields beyond.",
  },
  {
    id: 4,
    name: "Ember Fields",
    subtitle: "Faster attacks, sturdier foes",
    stage: "dusk",
    waves: 4,
    hpScale: 1.0,
    attackScale: 0.8,
    maxVolley: 2,
    attacks: ["bolt", "triangle", "square", "wheel", "cube", "star"],
    roster: ["brute", "wisp", "herald", "brute"],
    story: "The fields burn as the host closes in",
    ending: "The fires die down. Something pale is slipping through the moonlit vale.",
  },
  {
    id: 5,
    name: "Moonlit Vale",
    subtitle: "Walls crumble quickly in the dark",
    stage: "night",
    waves: 4,
    hpScale: 1.15,
    attackScale: 0.66,
    maxVolley: 2,
    attacks: ["bolt", "square", "wheel", "cube", "pyramid", "star"],
    roster: ["phantom", "brute", "herald", "phantom"],
    story: "Phantoms slip through the dark vale",
    ending: "The phantoms scatter. Far off, the herald raises its banner for one last night.",
  },
  {
    id: 6,
    name: "Night of the Herald",
    subtitle: "Five waves and a final stand",
    stage: "night",
    waves: 5,
    hpScale: 1.8,
    attackScale: 0.6,
    maxVolley: 2,
    attacks: ["bolt", "triangle", "square", "wheel", "cube", "pyramid", "star"],
    roster: ["wisp", "brute", "phantom", "herald", "phantom"],
    story: "The herald returns with its whole host",
    ending: "The herald is gone. Dawn touches the shrine, and the four elements rest at last.",
  },
];

export function levelById(id: number): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0]!;
}

export function nextLevel(id: number): LevelDef | null {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < LEVELS.length ? LEVELS[i + 1]! : null;
}
