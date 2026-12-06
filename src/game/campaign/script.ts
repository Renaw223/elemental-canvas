import type { CharacterId } from "../party/characters";

/**
 * The story told between fights, in short lines like a manga page: who speaks and what they say.
 * The villain is cold and the heroes speak with resolve. Big sound effects are kept for the fights
 * (skills and bursts), so the scenes stay calm and let the words carry the weight.
 *
 * The plot: the shrine holds Lumi, the last light that every color in the world is woven from.
 * The Herald wants to erase the shrine and leave the world a silent gray. The five heroes hold
 * the line one level at a time against the Herald's monsters. When its last one, the Ice Dragon,
 * falls, Lumi is saved and gives them the Prism Heart.
 */

/** Who speaks a line: a party member, the villain, or the shrine's spirit. */
export type Speaker = CharacterId | "herald" | "lumi";

export interface StoryLine {
  who: Speaker;
  text: string;
}

/** What the party wins at the end of the journey. */
export const REWARD = {
  name: "Prism Heart",
  text:
    "A shard of Lumi's own light. The shrine stands, the world has its colors back, and the " +
    "Prism Heart shines in your party's hands.",
} as const;

/** Before the first fight: who Lumi is, what the Herald wants, and why the heroes fight. */
const PROLOGUE: readonly StoryLine[] = [
  {
    who: "lumi",
    text: "Can you hear me? I am Lumi, the last light sleeping inside this shrine.",
  },
  {
    who: "lumi",
    text: "Every color in this world is a thread of my light. If the shrine falls, they all unravel.",
  },
  {
    who: "herald",
    text: "Found you at last. A thousand years in hiding, and you still shine so carelessly.",
  },
  {
    who: "herald",
    text: "Color is noise. I will erase this shrine and give the world a perfect, silent gray.",
  },
  { who: "pyro", text: "Then you will have to burn through me first. And I do not burn easy." },
  {
    who: "hydro",
    text: "You are not alone, Ember. Read the field. Water first, then fire. We strike as one.",
  },
  { who: "geo", text: "My walls have never fallen. Tonight will not be the first." },
  {
    who: "electro",
    text: "A world without color? How dull. Let me give you something bright to remember us by.",
  },
  {
    who: "cryo",
    text: "And whatever charges at the shrine, I stop cold. Stay behind my ice.",
  },
  {
    who: "lumi",
    text: "Then draw, heroes. Every line you paint carries my light. Protect the shrine.",
  },
  {
    who: "pyro",
    text: "Blades up. Whatever comes through that gate, we hold the line.",
  },
];

/** A short scene before each level. Level 1 opens with the prologue. */
const BEFORE_LEVEL: Record<number, readonly StoryLine[]> = {
  1: PROLOGUE,
  2: [
    {
      who: "electro",
      text: "The falls are crawling with wisps. They are drinking the light right out of the water.",
    },
    { who: "lumi", text: "I can feel each one of them... and each one dims me a little more." },
    { who: "hydro", text: "Then this is my ground. Every drop of these falls answers to me." },
  ],
  3: [
    { who: "herald", text: "Brute. Break their walls. Then break their will." },
    { who: "geo", text: "Break my walls, and I raise them again. Stone is patient. Are you?" },
    { who: "pyro", text: "The sun is going down. Good. Fire burns brightest in the dark." },
  ],
  4: [
    { who: "herald", text: "Wake, drake. Feed on their fire until nothing is left but ash." },
    {
      who: "pyro",
      text: "It eats flame? Then my sword stays sheathed for once. Marin, this one is yours.",
    },
    { who: "hydro", text: "Water puts out any fire. Leave it to me." },
  ],
  5: [
    {
      who: "herald",
      text: "In the dark, my phantom has no shape. Strike it, and it is already gone.",
    },
    { who: "electro", text: "Then every hit has to count. No more tickling it." },
    { who: "geo", text: "Let it run. I will hold the shrine until it stops." },
  ],
  6: [
    { who: "lumi", text: "The tide is rising... and something with a crown rises with it." },
    { who: "hydro", text: "A king of water. Hurt it, and it will break into pieces." },
    { who: "electro", text: "Pieces? Good. My lightning loves a crowd." },
  ],
  7: [
    {
      who: "herald",
      text: "My witch curses whoever stands against her. Let us see your bonds break.",
    },
    {
      who: "lumi",
      text: "When the hex falls on one of you, let another step in. That is your strength.",
    },
    { who: "geo", text: "Then we trade places as often as it takes." },
  ],
  8: [
    {
      who: "herald",
      text: "Color, warmth, noise. My dragon will freeze it all to absolute zero. Perfect. Silent.",
    },
    { who: "lumi", text: "Its cold can stop time itself... but fire still answers to Ember." },
    { who: "pyro", text: "Then I am the last spark in this winter. Stay close to me." },
    { who: "hydro", text: "Tide." },
    { who: "geo", text: "Stone." },
    { who: "electro", text: "Lightning." },
    { who: "pyro", text: "Flame. Four elements, one will. NOW!" },
  ],
};

/** After the last fight: the dragon falls, Lumi is saved, and the party gets the Prism Heart. */
export const EPILOGUE: readonly StoryLine[] = [
  {
    who: "herald",
    text: "My dragon... my perfect frozen world... undone by a handful of brushstrokes?",
  },
  {
    who: "herald",
    text: "Treasure this light while it lasts. One day it will flicker, and I will be waiting.",
  },
  {
    who: "lumi",
    text: "Look. The colors are coming home. The world remembers how to shine.",
  },
  {
    who: "lumi",
    text: `You gave me your strength. Take this in return: the ${REWARD.name}, a piece of my own light.`,
  },
  { who: "pyro", text: "It is warm... like holding the first sunrise." },
  { who: "electro", text: "Best thing I have ever won. Not even close." },
  { who: "hydro", text: "We kept her safe. All four of us, together." },
  { who: "geo", text: "The shrine stands. And so do we." },
];

/** The scene to play before a level, or an empty list when there is none. */
export function sceneBefore(levelId: number): readonly StoryLine[] {
  return BEFORE_LEVEL[levelId] ?? [];
}
