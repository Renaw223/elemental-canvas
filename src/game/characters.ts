import { Element, type ElementId } from "../core/elements";
import { THEME, type Tone } from "../gfx/palette";
import type { SolidElement } from "./solids";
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
  /** Multiplier on the ink a drawn shape costs. Below 1 is cheaper. */
  shapeInkScale: number;
  text: string;
}

export interface Character {
  id: CharacterId;
  /** Placeholder names, change freely. */
  name: string;
  element: ElementId;
  /** The real name of the element, shown in the guide. */
  elementName: string;
  /** One line on how this character plays, shown in the guide. */
  role: string;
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

const NO_PERK = { radius: 0, inkScale: 1, lifeScale: 1, shapeInkScale: 1 };

/** The party in palette order (keys 1 to 4). */
export const PARTY: readonly Character[] = [
  {
    id: "pyro",
    name: "Ember",
    element: Element.Fire,
    elementName: "Pyro",
    role: "A swordfighter who fights up close. Sword hits set the enemy ablaze, ready for Vaporize or Overloaded.",
    tone: THEME.pyro,
    skillName: "Flame Arc",
    burstName: "Inferno",
    technique: "2D Rotation",
    skillText: "A spinning star of flame scorches the enemy.",
    burstText: "A pillar of fire engulfs the enemy.",
    perk: {
      ...NO_PERK,
      lifeScale: 1.4,
      shapeInkScale: 0.9,
      text: "Flames burn up enemy shots and last 40% longer. Shapes cost 10% less ink.",
    },
    weapon: WEAPONS.pyro,
  },
  {
    id: "hydro",
    name: "Marin",
    element: Element.Water,
    elementName: "Hydro",
    role: "An archer who shoots from afar. Arrows soak the enemy so Pyro or Electro can react.",
    tone: THEME.hydro,
    skillName: "Downpour",
    burstName: "Deluge",
    technique: "Midpoint Circle",
    skillText: "Rippling rings drench the enemy, ready for a reaction.",
    burstText: "Rain floods the whole field.",
    perk: {
      ...NO_PERK,
      radius: 1,
      inkScale: 0.85,
      shapeInkScale: 0.8,
      text: "A wider, cheaper brush, and the cheapest shapes (20% less ink). Water stops shots but dries up after about 10 seconds.",
    },
    weapon: WEAPONS.hydro,
  },
  {
    id: "geo",
    name: "Terra",
    element: Element.Stone,
    elementName: "Geo",
    role: "A hammer bearer who defends. Builds cheap walls and crystallizes any element on the enemy.",
    tone: THEME.geo,
    skillName: "Geo Spikes",
    burstName: "Crystal Ring",
    technique: "Polygon Fill",
    skillText: "Spikes burst from the ground toward the enemy, and also block shots.",
    burstText: "A crystal dome shields and mends the shrine, then crystals rain on the enemy.",
    perk: {
      ...NO_PERK,
      inkScale: 0.7,
      shapeInkScale: 1.1,
      text: "Stone walls cost 30% less ink and never fade, but only so much can stand: the oldest crumbles. Shapes cost 10% more.",
    },
    weapon: WEAPONS.geo,
  },
  {
    id: "electro",
    name: "Volt",
    element: Element.Electro,
    elementName: "Electro",
    role: "A caster who throws homing orbs. Sparks last longer and shock enemies soaked by Hydro.",
    tone: THEME.electro,
    skillName: "Thunderfall",
    burstName: "Storm Surge",
    technique: "Fractal Line",
    skillText: "A forking bolt of lightning strikes the enemy.",
    burstText: "A storm of lightning strikes again and again.",
    perk: {
      ...NO_PERK,
      lifeScale: 1.7,
      inkScale: 0.9,
      text: "Sparks zap enemy shots that pass near and last 70% longer, at 10% less ink.",
    },
    weapon: WEAPONS.electro,
  },
];

/** The element of the solids each party member draws into being. */
export const SOLID_ELEMENT: Record<CharacterId, SolidElement> = {
  pyro: "fire",
  hydro: "water",
  geo: "geo",
  electro: "electro",
};

export function characterFor(element: ElementId): Character {
  return PARTY.find((c) => c.element === element) ?? PARTY[0]!;
}
