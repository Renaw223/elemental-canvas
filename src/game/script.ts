import type { CharacterId } from "./characters";

/**
 * The story told between fights, in short lines like a manga page: who speaks, what they say, and
 * now and then a loud sound effect that slams onto the panel, written in English the way localized
 * manga and comics do (CRACK, ROAR, QUAKE). The villain is cold, the heroes speak with resolve,
 * and the big hits are saved for the moments that matter.
 *
 * The plot: the shrine holds Lumi, the last light that every color in the world is woven from.
 * The Herald wants to erase the shrine and leave the world a silent gray. The four heroes hold
 * the line one level at a time. When the Herald falls, Lumi is saved and gives them the Prism Heart.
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
    "A shard of Lumi's own light. The shrine stands, the world has its colors back, and the " +
    "Prism Heart shines in your party's hands.",
} as const;

/** Before the first fight: who Lumi is, what the Herald wants, and why the heroes fight. */
const PROLOGUE: readonly StoryLine[] = [
  {
    who: "lumi",
    sfx: "THRUM",
    text: "Can you hear me? I am Lumi, the last light sleeping inside this shrine.",
  },
  {
    who: "lumi",
    text: "Every color in this world is a thread of my light. If the shrine falls, they all unravel.",
  },
  {
    who: "herald",
    sfx: "CRACK",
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
  { who: "geo", sfx: "SLAM", text: "My walls have never fallen. Tonight will not be the first." },
  {
    who: "electro",
    text: "A world without color? How dull. Let me give you something bright to remember us by.",
  },
  {
    who: "lumi",
    text: "Then draw, heroes. Every line you paint carries my light. Protect the shrine.",
  },
  {
    who: "pyro",
    sfx: "ROAR",
    text: "Blades up. Whatever comes through that gate, we hold the line.",
  },
];

/** A short scene before each level. Level 1 opens with the prologue. */
const BEFORE_LEVEL: Record<number, readonly StoryLine[]> = {
  1: PROLOGUE,
  2: [
    {
      who: "electro",
      sfx: "CRACKLE",
      text: "The falls are crawling with wisps. They are drinking the light right out of the water.",
    },
    { who: "lumi", text: "I can feel each one of them... and each one dims me a little more." },
    { who: "hydro", text: "Then this is my ground. Every drop of these falls answers to me." },
  ],
  3: [
    { who: "herald", sfx: "STOMP", text: "Brute. Break their walls. Then break their will." },
    { who: "geo", text: "Break my walls, and I raise them again. Stone is patient. Are you?" },
    { who: "pyro", text: "The sun is going down. Good. Fire burns brightest in the dark." },
  ],
  4: [
    {
      who: "pyro",
      sfx: "FWOOSH",
      text: "They set the fields ablaze with stolen fire. That flame was never theirs to hold.",
    },
    { who: "lumi", text: "The host is closing in. I cannot keep the colors together much longer." },
    { who: "electro", text: "Then we stop holding back. Full voltage. No second chances." },
  ],
  5: [
    {
      who: "herald",
      sfx: "HISSS",
      text: "In the dark, my phantoms have no shape. Your walls will be dust before you see them.",
    },
    { who: "hydro", text: "Darkness blinds the eye, not the current. I know where they move." },
    { who: "geo", text: "Let them crumble my walls. Then I will be the wall." },
  ],
  6: [
    {
      who: "herald",
      sfx: "QUAKE",
      text: "Enough. Tonight my entire host descends. The last light dies here, with you.",
    },
    { who: "lumi", text: "Heroes... this is everything I have left. If you fall, so do I." },
    { who: "pyro", text: "Then we do not fall. Not tonight. Not ever." },
    { who: "hydro", text: "Tide." },
    { who: "geo", text: "Stone." },
    { who: "electro", text: "Lightning." },
    { who: "pyro", sfx: "BOOM", text: "Flame. Four elements, one will. NOW!" },
  ],
};

/** After the last fight: the Herald falls, Lumi is saved, and the party gets the Prism Heart. */
export const EPILOGUE: readonly StoryLine[] = [
  {
    who: "herald",
    sfx: "SHATTER",
    text: "No... my perfect gray world... undone by a handful of brushstrokes?",
  },
  {
    who: "herald",
    text: "Treasure this light while it lasts. One day it will flicker, and I will be waiting.",
  },
  {
    who: "lumi",
    sfx: "FLASH",
    text: "Look. The colors are coming home. The world remembers how to shine.",
  },
  {
    who: "lumi",
    text: `You gave me your strength. Take this in return: the ${REWARD.name}, a piece of my own light.`,
  },
  { who: "pyro", text: "It is warm... like holding the first sunrise." },
  { who: "electro", text: "Best thing I have ever won. Not even close." },
  { who: "hydro", text: "We kept her safe. All four of us, together." },
  { who: "geo", sfx: "SLAM", text: "The shrine stands. And so do we." },
];

/** The scene to play before a level, or an empty list when there is none. */
export function sceneBefore(levelId: number): readonly StoryLine[] {
  return BEFORE_LEVEL[levelId] ?? [];
}
