/** All text shown to the player. Keep new strings here so translating later is one file. */
export const T = {
  title: "Elemental Canvas",
  intro: "Protect the shrine from every wave.",
  /** The start screen's how to play: a label and one short line each. */
  howTo: [
    ["Move", "WASD or the joystick. Your weapon attacks by itself."],
    [
      "Draw",
      "Drag on the field. Square, triangle, circle, line, V, star, or a long blade each make an attack.",
    ],
    ["Swap", "Keys 1 to 4 switch heroes. E is a skill, Q is a burst."],
  ] as const,
  options: "Options",
  shapes: "Shapes",
  shapesTitle: "Shapes to draw",
  shapesBody:
    "One stroke, starting at the white dot. A clean shape saves ink; a missed one wastes it.",
  optionsTitle: "Options",
  music: "Music",
  effects: "Effects",
  fullscreen: "Full screen",
  exitFullscreen: "Exit full screen",
  controlsTitle: "Controls",
  /** The keyboard list on the options screen: a label and the keys. */
  controls: [
    ["Walk", "A and D, or the arrow keys"],
    ["Jump", "W, Up, or Space"],
    ["Draw", "Drag on the field"],
    ["Heroes", "1 to 4"],
    ["Skill, burst", "E, Q"],
    ["Clear drawings", "C"],
    ["Pause", "P or Esc"],
    ["Sound, full screen", "M, F"],
  ] as const,
  start: "Start",
  guide: "Heroes",
  guideTitle: "Heroes",
  guideBody:
    "Swap heroes with keys 1 to 4 or the portraits. Each one has a weapon that attacks by itself, " +
    "a skill, a burst, and an element for painting.",
  guideShapes: "Draw to attack",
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
  play: "Play",
  levelsTitle: "Choose a level",
  levelsBody: "Clear a level to open the next one. Keep the shrine healthy for more stars.",
  locked: "Locked",
  back: "Back",
  levels: "Levels",
  nextLevel: "Next level",
  levelClearTitle: "Level clear!",
  levelClearBody: (name: string, stars: string, stats: string, ending: string) =>
    `${name}  ${stars}\n${ending}\n${stats}`,
  journeyDone: (stars: string, stats: string, ending: string) => `${ending}  ${stars}\n${stats}`,
  /** The line under the wave banner: who arrives and how it fights (pixel font: no punctuation). */
  foeLine: (name: string, tagline: string) => `${name} - ${tagline}`,
  /** The line under the wave banner when two enemies come together. */
  groupLine: (names: readonly string[]) => `${names.join(" and ")} together`,
  /** Boss intro and boss wave. */
  bossTag: "Boss",
  bossSkip: "Tap to skip",
  bossWave: (title: string) => `Boss: ${title}`,
  /** The wave banner title (the pixel font has no slash). */
  waveBanner: (wave: number, waves: number) => `Wave ${wave} of ${waves}`,
  levelBanner: (id: number) => `Level ${id}`,
  pausedTitle: "Paused",
  pausedBody: "Take a breath. The battle waits for you.",
  resume: "Resume",
  pause: "Pause",
  finalWave: "Final wave",
  skipTutorial: "Skip",
  hintMove: "Move with W A D or the joystick (up jumps). Your weapon attacks by itself.",
  hintWall: "Choose Terra (3) and paint a wall to block the enemy's shots.",
  hintShape:
    "Draw a shape. A square is a cube, a triangle a pyramid, a circle a ball that explodes, a line through the enemy a slash, a V a boomerang, a star bursts, and a long blade is a flying sword. A clean shape costs little ink.",
  hintReact: "Let Marin (2) hit the enemy, then swap to Ember (1) or Volt (4) for a reaction.",
  hintSkill: "Tap the Skill button (E) for a special move.",
  hintBurst: "Reactions charge the ring. When it is full, tap Burst (Q).",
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
  introSaved: "The shrine is safe, and the Prism Heart shines in your hands. Play again any time.",
  soundOn: "Sound on",
  soundOff: "Sound off",
} as const;
