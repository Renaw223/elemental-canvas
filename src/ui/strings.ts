/** All text shown to the player. Keep new strings here so translating later is one file. */
export const T = {
  title: "Elemental Canvas",

  options: "Options",
  shapes: "Shapes",
  shapesTitle: "Shapes to draw",
  shapesBody:
    "One stroke, starting at the white dot. A clean shape saves ink; a missed one gives most of it back.",
  optionsTitle: "Options",
  soundTitle: "Sound",
  music: "Music",
  effects: "Effects",
  fullscreen: "Full screen",
  exitFullscreen: "Exit full screen",
  controlsTitle: "Controls",
  /** The keyboard list on the options screen: a label and the keys. */
  controls: [
    ["Walk, jump", "A D, W or Space"],
    ["Heroes", "1 to 5"],
    ["Skill, burst", "E, Q"],
    ["Parry", "R or Shift"],
    ["Pause", "P or Esc"],
  ] as const,
  start: "Start",
  guide: "Heroes",
  guideTitle: "Heroes",
  guideBody: "Each hero has their own skill cooldown and burst energy. Swap with 1 to 5.",
  /** On a hero's page: what a skill and a burst cost, and the names of the other two lines. */
  guideSkill: "Skill",
  guideBurst: "Burst",
  guideSeconds: (secs: number) => `${secs} s`,
  guideEnergy: (cost: number) => `${cost} energy`,
  guideCharge: "Charge",
  guideDrawing: "Drawing",
  wonTitle: "Victory!",
  wonBody: (waves: number, stats: string) =>
    `The shrine still stands. All ${waves} waves cleared.\n${stats}`,
  lostTitle: "The shrine fell",
  lostNote: (wave: number, waves: number) => `You reached wave ${wave} of ${waves}.`,
  lostHint: (hint: string) => `Hint: ${hint}.`,
  /** The numbers of a run, under a win or a loss. */
  statTime: "Time",
  statReactions: "Reactions",
  statBursts: "Bursts",
  statDamage: "Damage",
  starsWon: (stars: number) => `${stars} of 3 stars`,
  playAgain: "Play again",
  tryAgain: "Try again",
  wave: (wave: number, waves: number) => `Wave ${wave} / ${waves}`,
  waveIncoming: (wave: number) => `Wave ${wave} incoming`,
  shrine: "Shrine",
  ink: "Ink",
  clear: "Clear",
  credit: "Sound effects and voices generated with elevenlabs.io",
  /** The title screen. */
  titlePress: "Press any key, or touch the picture",
  titleKeys: "Arrow keys to choose, Enter to confirm. Your pointer is a brush.",
  titleBegin: "Begin",
  titleContinue: "Continue",
  titleAt: (id: number, name: string) => `Level ${id}, ${name}`,
  titleJourney: "Journey",
  titleJourneyNote: "Go back to any place you have already seen.",
  titleHeroesNote: "Five painters, and what each of them can do.",
  titleShapesNote: "Draw one of these, and it becomes real.",
  titleTutorialNote: "The first steps, one at a time.",
  titleOptionsNote: "Sound, screen, and keys.",
  levelsTitle: "Choose a level",
  /** What each star asks for (see progress.ts). */
  starRules: (two: number, three: number) => `★ Win   ★★ Shrine ${two}%+   ★★★ Shrine ${three}%+`,
  /** Under the stars on the clear panel: what the next star needs. */
  nextStar: (stars: number, percent: number) =>
    stars >= 3 ? "All three stars!" : `Next star: finish with the shrine at ${percent}% or more.`,
  locked: "Locked",
  back: "Back",
  levels: "Levels",
  nextLevel: "Next level",
  levelClearTitle: "Level clear!",
  journeyDone: (stars: string, stats: string, ending: string) => `${ending}  ${stars}\n${stats}`,
  /** The line under the wave banner: who arrives and how it fights (pixel font: no punctuation). */
  foeLine: (name: string, tagline: string) => `${name} - ${tagline}`,
  /** A servant of the boss that waits at the end of the level. */
  servantLine: (name: string, boss: string) => `${name}, sent by the ${boss}`,
  /** The line under the wave banner when two enemies come together. */
  groupLine: (names: readonly string[]) => `${names.join(" and ")} together`,
  weakTo: (element: string) => `Weak to ${element}`,
  /** Boss intro and boss wave. */
  bossTag: "Boss",
  bossSkip: "Tap to skip",
  bossWave: (title: string) => `Boss: ${title}`,
  /** The wave banner title (the pixel font has no slash). */
  waveBanner: (wave: number, waves: number) => `Wave ${wave} of ${waves}`,
  levelBanner: (id: number) => `Level ${id}`,
  pausedTitle: "Paused",
  resume: "Resume",
  pause: "Pause",
  /** Leaving a fight for the title screen. */
  mainMenu: "Main menu",
  leaveTitle: "Leave the fight?",
  leaveBody: "This level starts over.",
  keepPlaying: "Keep playing",
  finalWave: "Final wave",
  skipTutorial: "Skip",
  /** Tutorial cards. The game holds still while one is open. */
  tutorialTag: (step: number, total: number) => `Tutorial ${step} of ${total}`,
  tutorialNext: "Got it",
  tutorialTap: "The game is paused. Tap anywhere to go on.",
  tutorialSkipAll: "Skip tutorial",
  tutorialReplay: "Tutorial",
  lessons: {
    goal: {
      title: "Protect the shrine",
      lines: [
        "Enemy shots that reach your shrine tower drain the SHRINE bar. At zero, you lose.",
        "Your hero attacks by itself. You move, draw, and swap heroes.",
      ],
    },
    move: {
      title: "Move your hero",
      lines: [
        "A and D walk. W or Space jumps.",
        "Dodge shots, and step closer to reach the enemy.",
      ],
    },
    wall: {
      title: "Build a wall",
      lines: [
        "Pick Terra (3), then drag on the field between your tower and the enemy.",
        "Stone blocks shots, rushes, and runes; a roof catches what falls. The oldest crumbles first.",
        "Painting uses ink, the top bar. It refills by itself.",
      ],
    },
    shape: {
      title: "Draw a shape",
      lines: [
        "Draw one of these in a single stroke. A clean shape attacks and costs little ink.",
        "A closed scribble that is no shape fades and costs a little ink. Try a square first.",
      ],
    },
    react: {
      title: "Mix two elements",
      lines: [
        "Let Marin (2) soak the enemy. Then swap to Ember (1) or Volt (4) and hit it.",
        "A reaction deals bonus damage and charges your burst.",
      ],
    },
    skill: {
      title: "Use a skill",
      lines: ["Press E or the small round button. It recharges after a few seconds."],
    },
    burst: {
      title: "Burst is ready!",
      lines: ["Press Q or the big round button to unleash your strongest attack."],
    },
  },
  /** On a touch screen there are no keys. */
  moveTouch: "Use the joystick to walk. Push it up to jump.",
  hintMove: "Walk left or right.",
  hintWall: "Pick Terra (3) and paint a wall.",
  hintShape: "Draw a shape, for example a square.",
  hintReact: "Hit with Marin (2), then swap to Ember (1) or Volt (4).",
  hintSkill: "Tap the Skill button (E).",
  hintBurst: "Tap the Burst button (Q).",
  /** Floating hint over the hero the first times an attack comes (pixel font: letters only). */
  parryHintKeys: "PRESS R TO PARRY",
  parryHintTouch: "TAP SHIELD TO PARRY",
  /** Notes over a drawing that did not become a solid (pixel font: letters only). */
  noInk: "No ink",
  missed: "Missed shape",
  tooSoon: "Too soon",
  /** Story scenes (DOM text, so any punctuation is fine here). */
  storyNext: "Tap to continue",
  storySkip: "Skip",
  rewardTitle: (name: string) => `${name} obtained!`,
  rewardBody: (text: string, stars: string, stats: string) => `${text}
${stars}
${stats}`,
  soundOn: "Sound on",
  soundOff: "Sound off",
} as const;
