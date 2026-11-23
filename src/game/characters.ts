import { Element, type ElementId } from "../core/elements";
import { THEME, type Tone } from "../gfx/palette";
import { WEAPONS, type Weapon } from "./weapons";

export type CharacterId = "pyro" | "hydro" | "geo" | "electro";

/** Small bonus a character gives the brush while active. */
export interface Perk {
  /** Extra brush radius in cells. */
  radius: number;
  /** Multiplier on ink cost. Below 1 is cheaper. */
  inkScale: number;
  /** Multiplier on how long painted cells last. */
  lifeScale: number;
  text: string;
}

export interface Character {
  id: CharacterId;
  /** Placeholder names, change freely. */
  name: string;
  element: ElementId;
  tone: Tone;
  skillName: string;
  burstName: string;
  /** The graphics technique behind this character's effects, shown on the skill banner. */
  technique: string;
  skillText: string;
  burstText: string;
  perk: Perk;
  /** The weapon that attacks by itself while this character is on the field. */
  weapon: Weapon;
}

const NO_PERK = { radius: 0, inkScale: 1, lifeScale: 1 };

/** The party in palette order (keys 1 to 4). */
export const PARTY: readonly Character[] = [
  {
    id: "pyro",
    name: "Ember",
    element: Element.Fire,
    tone: THEME.pyro,
    skillName: "Flame Arc",
    burstName: "Inferno",
    technique: "2D Rotation",
    skillText: "A spinning star of flame scorches the enemy.",
    burstText: "A pillar of fire engulfs the enemy.",
    perk: { ...NO_PERK, lifeScale: 1.3, text: "Painted flames burn longer." },
    weapon: WEAPONS.pyro,
  },
  {
    id: "hydro",
    name: "Marin",
    element: Element.Water,
    tone: THEME.hydro,
    skillName: "Downpour",
    burstName: "Deluge",
    technique: "Midpoint Circle",
    skillText: "Rippling rings drench the enemy, ready for a reaction.",
    burstText: "Rain floods the whole field.",
    perk: { ...NO_PERK, radius: 1, text: "A wider brush." },
    weapon: WEAPONS.hydro,
  },
  {
    id: "geo",
    name: "Terra",
    element: Element.Stone,
    tone: THEME.geo,
    skillName: "Geo Spikes",
    burstName: "Crystal Ring",
    technique: "Polygon Fill",
    skillText: "Spikes burst from the ground toward the enemy, and also block shots.",
    burstText: "A crystal dome shields and mends the shrine, then crystals rain on the enemy.",
    perk: { ...NO_PERK, inkScale: 0.7, text: "Walls cost less ink." },
    weapon: WEAPONS.geo,
  },
  {
    id: "electro",
    name: "Volt",
    element: Element.Electro,
    tone: THEME.electro,
    skillName: "Thunderfall",
    burstName: "Storm Surge",
    technique: "Fractal Line",
    skillText: "A forking bolt of lightning strikes the enemy.",
    burstText: "A storm of lightning strikes again and again.",
    perk: { ...NO_PERK, lifeScale: 1.5, text: "Sparks last longer." },
    weapon: WEAPONS.electro,
  },
];

export function characterFor(element: ElementId): Character {
  return PARTY.find((c) => c.element === element) ?? PARTY[0]!;
}
