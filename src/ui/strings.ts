/** All text shown to the player. Keep new strings here so translating later is one file. */
export const T = {
  title: "Elemental Canvas",
  intro:
    "Paint with Ember, Marin, Terra, and Volt. Mix their elements to trigger reactions, use " +
    "skills and bursts, and build walls to stop the enemy's shots. Protect the shrine!",
  start: "Start",
  wonTitle: "Victory!",
  wonBody: (waves: number, stats: string) =>
    `The shrine still stands. All ${waves} waves cleared.\n${stats}`,
  lostTitle: "The shrine fell",
  lostBody: (wave: number, stats: string) => `You reached wave ${wave}.\n${stats}`,
  playAgain: "Play again",
  tryAgain: "Try again",
  wave: (wave: number, waves: number) => `Wave ${wave} / ${waves}`,
  waveIncoming: (wave: number) => `Wave ${wave} incoming`,
  shrine: "Shrine",
  clear: "Clear",
  credit: "Sound effects and voices generated with elevenlabs.io",
  pausedTitle: "Paused",
  pausedBody: "Take a breath. The battle waits for you.",
  resume: "Resume",
  pause: "Pause",
  finalWave: "Final wave",
  skipTutorial: "Skip",
  hintWall: "Choose Terra (3) and paint a wall to block the enemy's shots.",
  hintReact: "Paint Hydro, then Pyro, on the enemy to trigger a reaction.",
  hintSkill: "Tap the Skill button (E) for a special move.",
  hintBurst: "Reactions charge the ring. When it is full, tap Burst (Q).",
  soundOn: "Sound on",
  soundOff: "Sound off",
} as const;
