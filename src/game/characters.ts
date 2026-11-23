import { Element, type ElementId } from "../core/elements";
import { THEME, type Tone } from "../gfx/palette";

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
  skillText: string;
  burstText: string;
  perk: Perk;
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
    skillText: "Scorches the enemy with a wave of flame.",
    burstText: "A pillar of fire engulfs the enemy.",
    perk: { ...NO_PERK, lifeScale: 1.3, text: "Painted flames burn longer." },
  },
  {
    id: "hydro",
    name: "Marin",
    element: Element.Water,
    tone: THEME.hydro,
    skillName: "Downpour",
    burstName: "Deluge",
    skillText: "Drenches the enemy, ready for a reaction.",
    burstText: "Rain floods the whole field.",
    perk: { ...NO_PERK, radius: 1, text: "A wider brush." },
  },
  {
    id: "geo",
    name: "Terra",
    element: Element.Stone,
    tone: THEME.geo,
    skillName: "Stone Pillar",
    burstName: "Crystal Ring",
    skillText: "Raises a tall pillar to block shots.",
    burstText: "A crystal dome shields the shrine and mends it.",
    perk: { ...NO_PERK, inkScale: 0.7, text: "Walls cost less ink." },
  },
  {
    id: "electro",
    name: "Volt",
    element: Element.Electro,
    tone: THEME.electro,
    skillName: "Thunderfall",
    burstName: "Storm Surge",
    skillText: "Calls a bolt of lightning on the enemy.",
    burstText: "A storm of lightning strikes again and again.",
    perk: { ...NO_PERK, lifeScale: 1.5, text: "Sparks last longer." },
  },
];

export function characterFor(element: ElementId): Character {
  return PARTY.find((c) => c.element === element) ?? PARTY[0]!;
}
