import type { CharacterId } from "./characters";

/**
 * The story told between fights, in short punchy lines like a manga page: who speaks, what they
 * say, and now and then a big sound effect that slams onto the panel.
 *
 * The plot: the shrine holds Lumi, the spirit of light that every color in the world flows from.
 * The Herald wants to erase the shrine and the colors with it. The four heroes hold the line one
 * level at a time. When the Herald falls, Lumi is saved and gives the party the Prism Heart.
 */

/** Who speaks a line: a party member, the villain, or the shrine's spirit. */
export type Speaker = CharacterId | "herald" | "lumi";

export interface StoryLine {
  who: Speaker;
  text: string;
  /** A manga sound effect shown big over the panel, for the lines that hit hard. */
  sfx?: string;
}

/** What the party wins at the end of the journey. */
export const REWARD = {
  name: "Prism Heart",
  text:
    "A shard of Lumi's light. The shrine is safe, the world has its colors back, and the " +
    "Prism Heart shines in your party's hands.",
} as const;

/** Before the first fight: who Lumi is, what the Herald wants, and why the heroes fight. */
const PROLOGUE: readonly StoryLine[] = [
  {
    who: "lumi",
    sfx: "BA-DUM",
    text: "Heroes... can you hear me? I am Lumi, the light inside this shrine.",
  },
  {
    who: "lumi",
    text: "Every color in this world flows from my heart. If the shrine falls, the world turns gray. Forever.",
  },
  {
    who: "herald",
    sfx: "GOGOGOGO",
    text: "Hah! Found you, little light. I will ERASE this shrine, and every color with it!",
  },
  { who: "pyro", text: "Not on my watch! You want the shrine? Get through my blade first!" },
  { who: "hydro", text: "Stay sharp, Ember. Water first, then fire. We fight smart!" },
  { who: "geo", sfx: "KRAAK", text: "I raise the walls. Nothing touches Lumi. NOTHING!" },
  { who: "electro", text: "Heh. My lightning is ready. Let's light this guy up!" },
  { who: "lumi", text: "Draw, heroes! Paint the field with your power and protect the shrine!" },
  { who: "pyro", sfx: "DOOON", text: "Everyone, LET'S GO!" },
];

/** A short scene before each level. Level 1 opens with the prologue. */
const BEFORE_LEVEL: Record<number, readonly StoryLine[]> = {
  1: PROLOGUE,
  2: [
    {
      who: "electro",
      sfx: "ZZZT",
      text: "Wisps all over the falls! They are snuffing out the light!",
    },
    { who: "lumi", text: "My glow is fading... please, hurry!" },
    { who: "hydro", text: "Hold on, Lumi. The falls are MY battlefield!" },
  ],
  3: [
    { who: "herald", sfx: "DOSHIN", text: "Brute! Crush their pathetic little walls!" },
    { who: "geo", text: "Crush my walls? Go ahead. I will just build ten more!" },
    { who: "pyro", text: "The sun is setting... but our fire is only getting started!" },
  ],
  4: [
    {
      who: "pyro",
      sfx: "BOOOM",
      text: "They set the fields on fire. That is MY element you are playing with!",
    },
    { who: "lumi", text: "The host is closing in. I cannot hold the colors much longer!" },
    { who: "electro", text: "Then we finish this fast. Full power!" },
  ],
  5: [
    {
      who: "herald",
      sfx: "FUFUFU",
      text: "In the dark, my phantoms cannot be seen. Your walls will crumble to dust!",
    },
    { who: "hydro", text: "Even in the dark, the tide knows where to strike." },
    { who: "geo", text: "Walls crumble? Fine. Then we hit HARDER!" },
  ],
  6: [
    {
      who: "herald",
      sfx: "GOGOGOGO",
      text: "ENOUGH! Tonight I bring my whole host. The last light dies HERE!",
    },
    { who: "lumi", text: "Heroes... this is everything. If you fall, so do I." },
    { who: "pyro", text: "Then we do not fall. Not tonight. Not ever!" },
    { who: "hydro", text: "Tide!" },
    { who: "geo", text: "Stone!" },
    { who: "electro", text: "Lightning!" },
    { who: "pyro", sfx: "DOOON", text: "Flame! ALL TOGETHER, NOW!" },
  ],
};

/** After the last fight: the Herald falls, Lumi is saved, and the party gets the Prism Heart. */
export const EPILOGUE: readonly StoryLine[] = [
  { who: "herald", sfx: "KRAAAK", text: "Impossible! Beaten by... a bunch of drawings!?" },
  { who: "herald", text: "This... is not... OVER!" },
  { who: "lumi", sfx: "PAAAH", text: "You did it! The light is coming back. Look, the colors!" },
  {
    who: "lumi",
    text: `Take this. The ${REWARD.name}, a piece of my light. With it, your brush can paint the whole world.`,
  },
  { who: "pyro", text: "Whoa... it is warm. Like holding a sunrise." },
  { who: "electro", text: "Heh. Best loot EVER." },
  { who: "hydro", text: "We kept her safe. All of us, together." },
  { who: "geo", sfx: "DOOON", text: "The shrine stands. And so do we!" },
];

/** The scene to play before a level, or an empty list when there is none. */
export function sceneBefore(levelId: number): readonly StoryLine[] {
  return BEFORE_LEVEL[levelId] ?? [];
}
