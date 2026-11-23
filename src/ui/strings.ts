/** All text shown to the player. Keep new strings here so translating later is one file. */
export const T = {
  title: "Elemental Canvas",
  intro:
    "Paint fire, water, electro, and stone. Mix them to trigger reactions and hurt the enemy, " +
    "and build walls to stop its shots. Protect the shrine!",
  start: "Start",
  wonTitle: "Victory!",
  wonBody: (waves: number) => `The shrine still stands. All ${waves} waves cleared.`,
  lostTitle: "The shrine fell",
  lostBody: (wave: number) => `You reached wave ${wave}.`,
  playAgain: "Play again",
  tryAgain: "Try again",
  wave: (wave: number, waves: number) => `Wave ${wave} / ${waves}`,
  waveIncoming: (wave: number) => `Wave ${wave} incoming`,
  shrine: "Shrine",
  clear: "Clear",
  soundOn: "Sound on",
  soundOff: "Sound off",
} as const;
