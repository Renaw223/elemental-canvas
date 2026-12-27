import { Element, type ElementId } from "../../core/elements";
import { THEME, type Tone } from "../../gfx/palette";
import type { SolidElement } from "../drawing/solids";
import { WEAPONS, type Weapon } from "../battle/weapons";

export type CharacterId = "pyro" | "hydro" | "geo" | "electro" | "cryo";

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

/** What fills a character's own energy bar fastest (see Abilities.observe). */
export type ChargeStyle = "hits" | "reactions" | "walls" | "sparks" | "parries";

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
  /** Seconds before the skill is ready again. */
  skillCooldownSec: number;
  /** Energy this character's burst needs. Each character fills a bar of their own. */
  burstCost: number;
  charge: ChargeStyle;
  /** One line on what charges the burst, shown in the guide. */
  chargeText: string;
}

const NO_PERK = { radius: 0, inkScale: 1, lifeScale: 1, shapeInkScale: 1 };

/** The party in palette order (keys 1 to 5). */
export const PARTY: readonly Character[] = [
  {
    id: "pyro",
    name: "Ember",
    element: Element.Fire,
    elementName: "Pyro",
    role: "Close-range damage. The strongest burst, and Pyro melts ice.",
    tone: THEME.pyro,
    skillName: "Flame Arc",
    burstName: "Inferno",
    technique: "2D Rotation",
    skillText: "A flaming spin: a heavy hit, and it burns away enemy shots near her.",
    burstText:
      "A sun of fire rises behind her and crashes down on every enemy. Her sword then blazes for 8 seconds.",
    perk: {
      ...NO_PERK,
      lifeScale: 1.4,
      shapeInkScale: 0.9,
      text: "Flames burn up enemy shots and last 40% longer. Shapes cost 10% less ink.",
    },
    weapon: WEAPONS.pyro,
    skillCooldownSec: 8,
    burstCost: 100,
    charge: "hits",
    chargeText: "Charges twice as fast from her own hits.",
  },
  {
    id: "hydro",
    name: "Marin",
    element: Element.Water,
    elementName: "Hydro",
    role: "A captain who fights from afar. Soaks every enemy and slows their attacks.",
    tone: THEME.hydro,
    skillName: "Downpour",
    burstName: "Deluge",
    technique: "Midpoint Circle",
    skillText: "Soaks every enemy: they attack slower for a while.",
    burstText: "Six seconds of rain: every enemy stays soaked and attacks much slower.",
    perk: {
      ...NO_PERK,
      radius: 1,
      inkScale: 0.85,
      shapeInkScale: 0.8,
      text: "A wider, cheaper brush, and the cheapest shapes (20% less ink). Water stops shots but dries up after about 10 seconds.",
    },
    weapon: WEAPONS.hydro,
    skillCooldownSec: 6,
    burstCost: 60,
    charge: "reactions",
    chargeText: "Charges from every reaction, even off the field.",
  },
  {
    id: "geo",
    name: "Terra",
    element: Element.Stone,
    elementName: "Geo",
    role: "Defense. Cheap walls, a shield for the shrine, and Geo breaks armor.",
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
    skillCooldownSec: 12,
    burstCost: 70,
    charge: "walls",
    chargeText: "Charges when her walls block enemy shots.",
  },
  {
    id: "electro",
    name: "Volt",
    element: Element.Electro,
    elementName: "Electro",
    role: "A storm runner in a neon jacket. Homing orbs from a storm staff and lightning that chains to every enemy.",
    tone: THEME.electro,
    skillName: "Thunderfall",
    burstName: "Storm Surge",
    technique: "Fractal Line",
    skillText: "A bolt strikes the enemy, chains to every other one, and delays their attacks.",
    burstText: "An 8 second storm: bolts strike the enemies and zap their shots out of the air.",
    perk: {
      ...NO_PERK,
      lifeScale: 1.7,
      inkScale: 0.9,
      text: "Sparks zap enemy shots that pass near and last 70% longer, at 10% less ink.",
    },
    weapon: WEAPONS.electro,
    skillCooldownSec: 10,
    burstCost: 90,
    charge: "sparks",
    chargeText: "Charges from Electro-Charged shocks and from sparks that stop shots.",
  },
  {
    id: "cryo",
    name: "Rime",
    element: Element.Ice,
    elementName: "Cryo",
    role: "Control. Freezes enemies in place, walls the field with ice, and parries best.",
    tone: THEME.cryo,
    skillName: "Frost Spire",
    burstName: "Permafrost",
    technique: "Flood Fill",
    skillText:
      "A spire of ice bursts up under the enemy: a heavy hit that pins it in place. An ice wall rises in front of her, and shots nearby freeze and drop.",
    burstText:
      "Every enemy freezes solid for a few seconds, and all water on the field turns to ice.",
    perk: {
      ...NO_PERK,
      lifeScale: 1.3,
      shapeInkScale: 0.95,
      text: "Ice stops shots like stone and lasts 30% longer, then melts into water. Shapes cost 5% less.",
    },
    weapon: WEAPONS.cryo,
    skillCooldownSec: 9,
    burstCost: 80,
    charge: "parries",
    chargeText: "Charges fastest from parries.",
  },
];

/** The element of the solids each party member draws into being. */
export const SOLID_ELEMENT: Record<CharacterId, SolidElement> = {
  pyro: "fire",
  hydro: "water",
  geo: "geo",
  electro: "electro",
  cryo: "ice",
};

export function characterFor(element: ElementId): Character {
  return PARTY.find((c) => c.element === element) ?? PARTY[0]!;
}
