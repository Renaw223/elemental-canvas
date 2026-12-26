import type { CharacterId } from "../party/characters";

/**
 * The story told between fights, in short lines: who speaks and what they say. Nobody explains the
 * plot outright. Each boss is a person the Herald once painted, and each scene after a fight lets
 * one more piece slip, so the player can put the truth together before the last level says it.
 *
 * The plot: Lumi is the last light, and every color in the world is woven from her. Long ago a
 * painter named Orin gave her light its shapes, and he paid for every color with a memory. When
 * his daughter died in the snow, the colors only reminded him of her, so he put on a white mask,
 * called himself the Herald, and began to take the colors back. Gray cannot hurt anyone. The
 * masked ones are his old pictures, emptied of everything but their grief. He left one picture
 * unfinished: the girl in the snow. She walked out of the canvas, with no memory of anything
 * before the winter. The party calls her Rime.
 */

/** Who speaks a line: a party member, the Herald, the man under the mask, or the shrine's spirit. */
export type Speaker = CharacterId | "herald" | "orin" | "lumi";

/**
 * What a speaker does while they say a line: stand, hold out a hand, lift the weapon, bow the head.
 * Only the Herald threatens, and then the one he speaks to lifts the weapon.
 */
export type Act = "rest" | "open" | "ready" | "low" | "threat";

export interface StoryLine {
  who: Speaker;
  text: string;
  act?: Act;
}

/** What the party wins at the end of the journey. */
export const REWARD = {
  name: "Prism Heart",
  text:
    "The last color Orin was keeping, set in a shard of Lumi's light. The shrine stands, " +
    "the snow is melting, and somebody finally finished the picture.",
} as const;

/** Before the first fight: who Lumi is, what the Herald wants, and why the heroes fight. */
const PROLOGUE: readonly StoryLine[] = [
  { who: "lumi", text: "You can hear me. Good. I was afraid I had become too quiet." },
  { who: "lumi", text: "I am Lumi. Every color you have ever seen is a thread of my light." },
  {
    who: "lumi",
    text: "Someone is pulling the threads out. One by one. He is very gentle about it.",
  },
  {
    who: "herald",
    text: "There you are. A thousand years, and you still leave a lamp in the window.",
    act: "threat",
  },
  { who: "pyro", text: "That is close enough. One more step and you burn.", act: "ready" },
  {
    who: "herald",
    text: "I do not hate this world. I have only come to make it stop hurting.",
    act: "open",
  },
  { who: "hydro", text: "By erasing it?", act: "open" },
  {
    who: "herald",
    text: "Gray does not fade. Gray is never taken from you. Think about it, child.",
    act: "open",
  },
  { who: "geo", text: "I have thought about it. The shrine stays up.", act: "ready" },
  { who: "electro", text: "He talks like a man at a funeral. Whose is it?" },
  { who: "cryo", text: "That mask... Have I seen it before? No. It must be the cold.", act: "low" },
  { who: "lumi", text: "Then draw, all five of you. Whatever you draw, I will make it real." },
];

/** A short scene before each level. Level 1 opens with the prologue. */
const BEFORE_LEVEL: Record<number, readonly StoryLine[]> = {
  1: PROLOGUE,
  2: [
    {
      who: "hydro",
      text: "I learned to swim under these falls. They used to sing. Listen to them now.",
      act: "open",
    },
    { who: "electro", text: "Nothing. Just water hitting stone." },
    {
      who: "lumi",
      text: "There was a girl who sang the rain down. He painted her with a storm in her hair.",
    },
    { who: "hydro", text: "And what is wearing her mask now?", act: "open" },
    { who: "lumi", text: "What was left when he took the song." },
  ],
  3: [
    {
      who: "geo",
      text: "I know this gate. My grandmother told me about the man who kept it.",
      act: "open",
    },
    {
      who: "geo",
      text: "The army marched out, and he promised to hold the door until they came home.",
      act: "open",
    },
    { who: "pyro", text: "Did they?" },
    { who: "geo", text: "He is still holding it.", act: "low" },
    {
      who: "herald",
      text: "He asked me to take the waiting away. I could only take the rest of him.",
      act: "low",
    },
  ],
  4: [
    {
      who: "pyro",
      text: "Stop here. I know these fields. I know what they smelled like, the night they burned.",
      act: "open",
    },
    { who: "hydro", text: "Ember. You never told us." },
    {
      who: "pyro",
      text: "The drake slept under our bakery. It kept the whole street warm in winter.",
      act: "open",
    },
    {
      who: "pyro",
      text: "I ran. I have been walking toward the fire ever since, so nobody can say I ran twice.",
      act: "low",
    },
    {
      who: "herald",
      text: "I can take that night from you. You would sleep. You would not even know my name.",
      act: "threat",
    },
    { who: "pyro", text: "It is mine. Keep your hands off it.", act: "ready" },
  ],
  5: [
    {
      who: "electro",
      text: "A wedding veil. Who wears a wedding veil to a battlefield?",
      act: "open",
    },
    { who: "lumi", text: "Somebody who was told to wait, and was never told to stop." },
    {
      who: "electro",
      text: "I had a brother who said he would be right behind me. I still leave a gap in the line.",
      act: "low",
    },
    { who: "geo", text: "That is why you joke so much." },
    { who: "electro", text: "That is why I joke so much. Eyes up. She is here.", act: "ready" },
  ],
  6: [
    {
      who: "hydro",
      text: "The sea gives things back on nights like this. Rings. Names. Once, a whole ship.",
      act: "open",
    },
    { who: "lumi", text: "The king below gave it his crown, so that it would spare his people." },
    { who: "cryo", text: "Did it?" },
    {
      who: "lumi",
      text: "It kept the crown. It kept the people. It kept the king to look after them.",
    },
    { who: "hydro", text: "Then let us bring him up for air.", act: "ready" },
  ],
  7: [
    {
      who: "herald",
      text: "All that quiet, undone. Do you know what you gave them back? Every ache of it.",
      act: "threat",
    },
    { who: "electro", text: "He sounds tired." },
    {
      who: "lumi",
      text: "The witch wove a charm for every child in the valley. She made one that did not hold.",
    },
    { who: "cryo", text: "For a girl. In the snow.", act: "low" },
    { who: "hydro", text: "Rime... how do you know that?", act: "open" },
    { who: "cryo", text: "I do not know. I do not know how I know.", act: "low" },
  ],
  8: [
    {
      who: "cryo",
      text: "This is where you found me. Up here, with no coat and no name.",
      act: "open",
    },
    {
      who: "geo",
      text: "And no footprints. I never said it. There were no footprints leading to you.",
      act: "open",
    },
    {
      who: "herald",
      text: "Do not look at her. Please. Look at the dragon. I finished the dragon.",
      act: "threat",
    },
    { who: "lumi", text: "Orin. Tell them what you painted before it." },
    {
      who: "herald",
      text: "I painted the winter that took my daughter. And then I tried to paint her out of it.",
      act: "low",
    },
    { who: "herald", text: "I could not finish. I got as far as the eyes.", act: "low" },
    { who: "cryo", text: "...", act: "low" },
    { who: "pyro", text: "Rime. You do not have to do this one.", act: "open" },
    {
      who: "cryo",
      text: "Yes. I do. Stay close to me, all of you. It is going to be cold.",
      act: "ready",
    },
  ],
};

/** What is said over the fallen boss, before the results. The last level has the epilogue. */
const AFTER_LEVEL: Record<number, readonly StoryLine[]> = {
  1: [
    {
      who: "herald",
      text: "You draw the way I used to. Badly, and as if it mattered.",
      act: "open",
    },
    { who: "electro", text: "He let us win that.", act: "open" },
    {
      who: "lumi",
      text: "No. His hand shook. Did you see it? He still remembers how to hold a brush.",
    },
  ],
  2: [
    { who: "hydro", text: "The mask is cracked. There is something blue inside it.", act: "open" },
    { who: "lumi", text: "Let it go. It knows the way home." },
    { who: "hydro", text: "...There. The falls. Do you hear that?", act: "low" },
  ],
  3: [
    {
      who: "geo",
      text: "Stand down, old man. They are home. All of them. I checked.",
      act: "open",
    },
    { who: "pyro", text: "Terra. Was that true?" },
    { who: "geo", text: "It was what he needed the wall to hear.", act: "low" },
  ],
  4: [
    {
      who: "pyro",
      text: "It is purring. Look at it. It is the size of a cat and it is purring.",
      act: "open",
    },
    { who: "cryo", text: "Your hands are shaking." },
    { who: "pyro", text: "I know. Let them.", act: "low" },
  ],
  5: [
    {
      who: "electro",
      text: "She put the sword down by herself. Before the last blow. I saw her.",
      act: "open",
    },
    {
      who: "lumi",
      text: "You stood in the empty place beside her. No one had, in a very long time.",
    },
    { who: "electro", text: "...Close up the line. No more gaps. Come on.", act: "ready" },
  ],
  6: [
    { who: "hydro", text: "Coins. A sword. And this, a child's ring. It is warm.", act: "open" },
    { who: "lumi", text: "Throw them back. Gently. Now they are gifts again, and not a ransom." },
  ],
  7: [
    {
      who: "cryo",
      text: "There is a thread in her hand. Red. It has a name sewn into it, and it is not finished.",
      act: "open",
    },
    { who: "pyro", text: "What does it say?" },
    {
      who: "cryo",
      text: "R, I, M... It stops there. It looks like she ran out of thread.",
      act: "low",
    },
  ],
};

/** After the last fight: the mask comes off, and the picture is finished. */
export const EPILOGUE: readonly StoryLine[] = [
  { who: "cryo", text: "It is over. You can take it off now.", act: "open" },
  { who: "herald", text: "If I take it off, I will have to see you.", act: "low" },
  { who: "cryo", text: "Yes." },
  { who: "orin", text: "...You have her eyes. I was so careful with the eyes.", act: "open" },
  {
    who: "cryo",
    text: "I am not her. I am sorry. I think I am what you did when you missed her.",
    act: "low",
  },
  {
    who: "orin",
    text: "Then you are the only honest thing I ever made, and I left you in the snow.",
    act: "low",
  },
  { who: "pyro", text: "She was not alone out there for long.", act: "open" },
  {
    who: "orin",
    text: "I kept one color back. I could not give it up, and I could not look at it. Here.",
    act: "open",
  },
  { who: "lumi", text: `It was never mine to keep, Orin. Give it to her. The ${REWARD.name}.` },
  { who: "cryo", text: "It is the color of morning on the snow.", act: "low" },
  {
    who: "orin",
    text: "It is the last thing she saw. I thought it was cruel. It was only beautiful.",
    act: "low",
  },
  { who: "electro", text: "So what happens to him?" },
  {
    who: "geo",
    text: "There are a great many gray walls between here and the sea. Somebody should paint them.",
    act: "open",
  },
  { who: "orin", text: "My hand is not steady.", act: "low" },
  { who: "cryo", text: "Then I will hold it. Start with something small.", act: "open" },
  { who: "lumi", text: "Look. The sun is coming up. I had forgotten that it does that." },
];

/** The scene to play before a level, or an empty list when there is none. */
export function sceneBefore(levelId: number): readonly StoryLine[] {
  return BEFORE_LEVEL[levelId] ?? [];
}

/** The scene to play when a level's boss has fallen, or an empty list when there is none. */
export function sceneAfter(levelId: number): readonly StoryLine[] {
  return AFTER_LEVEL[levelId] ?? [];
}
