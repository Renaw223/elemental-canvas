// Entry point. Builds the grid, battle, party, renderer, audio, and HUD, then runs a fixed-step
// game loop: input, simulation steps, battle rules, effects, and one render per frame.

import "./style.css";
import { AudioEngine, type Sfx } from "./audio/engine";
import { musicIntensity } from "./audio/intensity";
import { MusicPlayer, type Scene } from "./audio/music";
import { CONFIG } from "./config";
import { Element, type ElementId } from "./core/elements";
import { Grid } from "./core/grid";
import { Rng } from "./core/rng";
import { Simulation } from "./core/simulation";
import type { SignatureAttack } from "./game/battle/attacks";
import { ENEMIES, type EnemyKind } from "./game/battle/enemies";
import type { WeaponElement } from "./game/battle/weapons";
import type { ReactionName } from "./game/battle/reactions";
import { Abilities } from "./game/party/abilities";
import { Battle, type BattleEvent, type Phase } from "./game/battle/battle";
import {
  inkCost,
  paintStroke,
  releaseStroke,
  undoStroke,
  type StrokeLog,
} from "./game/drawing/brush";
import { PARTY, SOLID_ELEMENT } from "./game/party/characters";
import { missedShape, recognizeShape, type Pt } from "./game/drawing/gesture";
import { SHAPE_INK_REWARD, drawnSolid, missedShapeInk, solidInk } from "./game/drawing/solids";
import { Ink } from "./game/drawing/ink";
import { LEVELS, levelById, nextLevel, waveKinds, type LevelDef } from "./game/campaign/levels";
import { TRAITS } from "./game/battle/traits";
import {
  STAR_SHRINE,
  loadProgress,
  recordWin,
  saveProgress,
  starsFor,
} from "./game/campaign/progress";
import { RunStats } from "./game/campaign/stats";
import { DrawTime } from "./game/drawing/drawtime";
import { EPILOGUE, REWARD, sceneAfter, sceneBefore } from "./game/campaign/script";
import { StoryDialog } from "./ui/dialog";
import { BossIntro, type BossIntroView } from "./ui/bossintro";
import { FOE_FRAMES, foeSprite } from "./gfx/foes";
import { FixedStepper } from "./core/stepper";
import { Tutorial, type Lesson } from "./game/campaign/tutorial";
import { Effects } from "./gfx/effects";
import {
  BLOW_LIGHTS,
  FIRST_AURAS,
  OTHER_AURAS,
  bentBoss,
  bentFoePictures,
  eclipsePictures,
  heroPictures,
  smallFoePictures,
} from "./gfx/overlay";
import { THEME, cssColor } from "./gfx/palette";
import { rehearsal } from "./gfx/rehearsal";
import { Renderer } from "./gfx/renderer";
import { buildScenery, paintAhead, type Scenery, type Stage } from "./gfx/scenery";
import { attachStrokeInput } from "./input/pointer";
import { fullscreenAvailable, isFullscreen, toggleFullscreen } from "./ui/fullscreen";
import { Hud, starText } from "./ui/hud";
import { journeyBusy, lightOf, type LevelCard } from "./ui/journey";
import { installPixelFace } from "./ui/pixelface";
import { resultStats } from "./ui/results";
import { T } from "./ui/strings";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const hudRoot = document.querySelector<HTMLElement>("#hud");
if (!canvas || !hudRoot) throw new Error("Missing #game or #hud in index.html");

const { width, height } = CONFIG.grid;
const grid = new Grid(width, height);
const sim = new Simulation(grid);
const battle = new Battle(grid, undefined, LEVELS[0]);
sim.floorY = battle.groundY;
const abilities = new Abilities(grid, battle);
const renderer = new Renderer(canvas, width, height, battle.groundY);
const stepper = new FixedStepper(CONFIG.loop.simHz, CONFIG.loop.maxCatchUpSteps);
const ink = new Ink();
const drawTime = new DrawTime();
const effects = new Effects();
const brushRng = new Rng(CONFIG.sim.seed + 1);
const ambientRng = new Rng(CONFIG.sim.seed + 4);

const SHOT_ROSE = cssColor(THEME.rose);
const stats = new RunStats();

const audio = new AudioEngine();
const music = new MusicPlayer(audio);

// Tutorial: shown once, remembered between visits when storage is available.
const TUTORIAL_KEY = "ec-tutorial-done";
function tutorialSeen(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_KEY) === "1";
  } catch {
    return false;
  }
}
function rememberTutorial(): void {
  try {
    localStorage.setItem(TUTORIAL_KEY, "1");
  } catch {
    // Not saving is fine; the tutorial just shows again next time.
  }
}
const tutorial = new Tutorial(
  tutorialSeen() || new URLSearchParams(location.search).has("notutorial"),
);

// Scenery ---------------------------------------------------------------------------------------

// Add ?stage=day, dusk, night, or frost to the address to preview a backdrop.
const forced = new URLSearchParams(location.search).get("stage");
const STAGES: readonly Stage[] = ["day", "dusk", "night", "frost"];
const forcedStage = STAGES.find((s) => s === forced) ?? null;
const currentStage = (): Stage => forcedStage ?? battle.level.stage;

let scenery: Scenery = buildScenery(currentStage(), width, height, battle.groundY);
renderer.setScenery(scenery);

const arenaOf = (stage: Stage): Scenery =>
  buildScenery(stage, width, height, battle.groundY, undefined, true);

function syncScenery(): void {
  const stage = currentStage();
  // The eclipse comes with the boss and passes when it falls.
  const arena = battle.isBossWave && battle.phase === "fighting" && !!battle.level.boss;
  if (stage === scenery.stage && arena === scenery.arena) return;
  // An arena that is not finished yet is painted on, a little in every frame, behind the dark of the
  // boss's intro. Until then the sky stays as it was.
  if (arena) {
    const from = performance.now();
    while (!paintAhead(stage, width, height, battle.groundY))
      if (performance.now() - from > 6) return;
  }
  scenery = arena ? arenaOf(stage) : buildScenery(stage, width, height, battle.groundY);
  renderer.setScenery(scenery);
}

// HUD and input ---------------------------------------------------------------------------------

// Story scenes before each level and after the last one. A line with a sound effect hits harder.
const story = new StoryDialog(
  hudRoot.parentElement ?? document.body,
  () => levelStage(),
  () => audio.play("tap"),
);

// The boss intro: a short, quiet cutscene before every boss wave. The fight waits while it plays.
// Its sounds are low and few: a drone under the dark, one thin note for the eyes, a swell of air
// as the shape appears, and a deep note when the light reaches it.
const bossIntro = new BossIntro(hudRoot.parentElement ?? document.body, (beat) => {
  if (beat === "start") {
    audio.tone({ freq: 55, endFreq: 41, duration: 4.2, type: "sine", volume: 0.3 });
    audio.tone({ freq: 82, endFreq: 77, duration: 3.6, type: "sine", volume: 0.1, delay: 0.3 });
  } else if (beat === "eyes") {
    audio.tone({ freq: 1245, endFreq: 1175, duration: 1.4, type: "sine", volume: 0.05 });
  } else if (beat === "rise") {
    audio.noise({ duration: 1.8, filter: "lowpass", freq: 160, endFreq: 620, volume: 0.12 });
  } else if (beat === "light") {
    audio.tone({ freq: 65, endFreq: 32, duration: 2.4, type: "sine", volume: 0.4 });
    audio.tone({ freq: 155.6, duration: 2.6, type: "triangle", volume: 0.07, delay: 0.1 });
  } else {
    audio.play("waveStart");
  }
});

/** A backdrop and its floor at the sprites' pixel size, for the scenes that stand outside the field. */
function backdropCanvas(from: Scenery = scenery): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = width * from.scale;
  c.height = height * from.scale;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const image = ctx.createImageData(c.width, c.height);
  new Uint32Array(image.data.buffer).set(from.picture.subarray(0, c.width * c.height));
  ctx.putImageData(image, 0, 0);
  return c;
}

/** The world behind the results screen: this level's backdrop, and the row its ground starts at. */
const levelStage = () => ({
  backdrop: backdropCanvas(),
  ground: battle.groundY * scenery.scale,
});

/** What the boss intro of the current level shows, or null when the level has no boss. */
/**
 * Bosses whose weakness the player has found by hitting them with it. Until then a boss shows no
 * "Weak to" chip: its intro only warns, and finding the answer is part of the fight. Servants show
 * theirs from the start, so the player learns the idea on them.
 */
const foundWeakness = new Set<EnemyKind>();
function shownWeakness(kind: EnemyKind): WeaponElement | null {
  const info = ENEMIES[kind];
  // Only a boss has a trait.
  return info.trait !== undefined && !foundWeakness.has(kind) ? null : (info.weakness ?? null);
}

/** After a fall to a boss, its tip: the answer the intro kept back. */
function lossHint(): string | null {
  const boss = battle.level.boss;
  return boss && battle.isBossWave ? TRAITS[ENEMIES[boss.kind].trait!].tip : null;
}

function bossIntroView(): BossIntroView | null {
  const boss = battle.level.boss;
  if (!boss) return null;
  return {
    key: `${battle.level.id}:${scenery.stage}`,
    kind: boss.kind,
    title: boss.title,
    line: boss.line,
    trait: TRAITS[ENEMIES[boss.kind].trait!],
    // The arena under the eclipse has a black sun of its own; the card brings the eclipse itself.
    backdrop: backdropCanvas(buildScenery(currentStage(), width, height, battle.groundY)),
    ground: battle.groundY * scenery.scale,
    reduced: effects.reduced,
  };
}

/**
 * Gets the boss of this level ready long before it arrives: its sprites (the normal and the
 * hit-flash frames) and every layer of its intro. It runs once per level, on the title screen or
 * while the story scene before the level is read, in small pieces whenever the browser has a free
 * moment, so nothing heavy is left for the moment the boss appears.
 */
let bossReadyFor = "";
/**
 * Runs `fn` in a free moment of the browser; `left()` tells how many milliseconds of it remain. A
 * slow phone in a fight has no free moments, so after a short wait it runs anyway: one small piece
 * between two frames, and everything is ready long before the boss comes.
 */
const inFreeMoment =
  typeof requestIdleCallback === "function"
    ? (fn: (left: () => number) => void): void =>
        void requestIdleCallback((idle) => fn(() => idle.timeRemaining()), { timeout: 50 })
    : (fn: (left: () => number) => void): void => void window.setTimeout(() => fn(() => 0), 50);
/** The windows of the Journey go first: the player is looking at them. */
function whenIdle(fn: (left: () => number) => void): void {
  inFreeMoment((left) => {
    if (journeyBusy()) window.setTimeout(() => whenIdle(fn), 100);
    else fn(left);
  });
}
// The great effects are painted once where nobody sees them, a little in every free moment, so the
// first blow of a fight finds its light, its tables and its sheets ready.
const acts = rehearsal(STAGES, battle.groundY);
whenIdle(function next(left) {
  do acts.shift()?.();
  while (acts.length > 0 && left() > 8);
  if (acts.length > 0) whenIdle(next);
});
/** The boss of the level is ready, so the lands of the other levels may have the free moments. */
let bossReady = false;
let landsRunning = false;
let landsDone = false;
const inMenus = (): boolean => battle.phase !== "fighting" && battle.phase !== "intermission";
/**
 * Paints the lands of the levels ahead of time on the title and results screens, the next level's
 * first, so a level shows at once. Never in a fight: there it would take frames from the player.
 */
function prepareLands(): void {
  if (landsDone || landsRunning || !inMenus() || (battle.phase === "ready" && !bossReady)) return;
  landsRunning = true;
  const next = LEVELS.find((l) => l.id === battle.level.id + 1)?.stage ?? "day";
  const order = forcedStage ? [forcedStage] : [next, ...STAGES];
  whenIdle(function step(left) {
    do {
      landsDone = order.every((s) => paintAhead(s, width, height, battle.groundY, false));
      landsRunning = !landsDone && inMenus();
    } while (landsRunning && left() > 8);
    if (landsRunning) whenIdle(step);
  });
}
function prepareBoss(): void {
  const boss = battle.level.boss;
  const key = `${battle.level.id}:${scenery.stage}`;
  if (!boss || bossReadyFor === key || battle.isBossWave) return;
  bossReadyFor = key;
  bossReady = false;
  let view: BossIntroView | null = null;
  // The intro first, since it opens at once: one layer per step at least, more while the free moment
  // lasts.
  const step = (left: () => number): void => {
    if (`${battle.level.id}:${scenery.stage}` !== key) return;
    view ??= bossIntroView();
    if (!view) return;
    do {
      if (bossIntro.prepare(view)) return whenIdle(sprites);
    } while (left() > 8);
    whenIdle(step);
  };
  // The arena last: it may still be finished while the intro plays (see syncScenery).
  const paint = (left: () => number): void => {
    if (`${battle.level.id}:${scenery.stage}` !== key) return;
    do {
      if (paintAhead(scenery.stage, width, height, battle.groundY)) {
        bossReady = true;
        return;
      }
    } while (left() > 8);
    whenIdle(paint);
  };
  const kinds = battle.level.roster.flatMap(waveKinds);
  const pictures = [
    ...bentBoss(boss.kind),
    ...eclipsePictures(
      boss.kind,
      PARTY.map((c) => c.id),
    ),
    ...bentFoePictures(kinds, scenery.stage, OTHER_AURAS),
  ];
  const relight = (left: () => number): void => {
    do pictures.shift()?.();
    while (pictures.length > 0 && left() > 8);
    whenIdle(pictures.length > 0 ? relight : paint);
  };
  const sprites = (): void => {
    // Then the boss as each element strikes it, one picture per free moment: dark in a heavy hit first,
    // since that takes the longest and comes in the fullest frames, then lit up by a light one. Then
    // the frames of its idle loop, the boss bent by a heavy hit, and the shrine and the heroes in the
    // light of the eclipse.
    const lights = BLOW_LIGHTS;
    const darks = lights.length - 1;
    const frames = darks + lights.length + FOE_FRAMES;
    let k = 0;
    const bake = (left: () => number): void => {
      do {
        // A blow without an element, the last of the lights, throws no shadow.
        if (k < darks) foeSprite(boss.kind, "giant", 0, null, lights[k], true, "struck");
        else if (k < frames - FOE_FRAMES) foeSprite(boss.kind, "giant", 0, null, lights[k - darks]);
        else foeSprite(boss.kind, "giant", k - frames + FOE_FRAMES);
        k++;
      } while (k < frames && left() > 8);
      if (k < frames) return whenIdle(bake);
      whenIdle(relight);
    };
    whenIdle(bake);
  };
  // The heroes and the small foes come first in the fight, so they come first here.
  const small = [
    ...heroPictures(
      PARTY.map((c) => c.id),
      scenery.stage,
    ),
    ...smallFoePictures(kinds, scenery.stage),
    ...bentFoePictures(kinds, scenery.stage, FIRST_AURAS),
  ];
  whenIdle(function next(left) {
    do small.shift()?.();
    while (small.length > 0 && left() > 8);
    whenIdle(small.length > 0 ? next : step);
  });
}

/** Plays the boss intro for the current level, then shows the boss banner. */
function playBossIntro(): void {
  const boss = battle.level.boss;
  const view = bossIntroView();
  if (!boss || !view) return;
  bossIntro.play(view, () => {
    effects.showBanner(boss.title, TRAITS[ENEMIES[boss.kind].trait!].omen);
    lastTime = performance.now();
  });
}

const REWARD_KEY = "ec-prism-heart";
function rewardWon(): boolean {
  try {
    return localStorage.getItem(REWARD_KEY) === "1";
  } catch {
    return false;
  }
}
function saveReward(): void {
  try {
    localStorage.setItem(REWARD_KEY, "1");
  } catch {
    // Not saving is fine: the title just keeps its first line.
  }
}

installPixelFace();
const hud = new Hud(hudRoot, {
  onSelect: selectMember,
  onSkill: useSkill,
  onBurst: useBurst,
  onParry: useParry,
  onClear: () => {
    battle.clearField();
    audio.play("tap");
  },
  onToggleSound: toggleSound,
  onSkipTutorial: skipTutorial,
  onTogglePause: () => setPaused(!paused),
  onMenuMove: () => audio.tone({ freq: 620, duration: 0.07, type: "sine", volume: 0.035 }),
});

function skipTutorial(): void {
  tutorial.skip();
  hud.hideTutorialCard();
  rememberTutorial();
}

// A tutorial card freezes the game until the player closes it. It waits a moment first, so the
// level banner can finish, or so the player sees what their last action did.
const CARD_WAIT = { first: 150, next: 90 };
let waitingLesson: Lesson | null = null;
let cardWait = 0;

/** Called once per simulation step: opens the next lesson's card when its moment has come. */
function updateTutorialCard(): void {
  const lesson = battle.level.id === 1 && battle.phase === "fighting" ? tutorial.card : null;
  if (lesson !== waitingLesson) {
    waitingLesson = lesson;
    cardWait = lesson === "goal" ? CARD_WAIT.first : CARD_WAIT.next;
  }
  if (!lesson || hud.tutorialOpen) return;
  if (cardWait > 0) cardWait--;
  // Never in the middle of a drawing, and the skill and burst cards wait until they can be used.
  if (cardWait > 0 || strokePoints.length > 0 || bossIntro.open) return;
  if (lesson === "skill" && !abilities.skillReady) return;
  if (lesson === "burst" && !abilities.burstReady) return;
  held.clear();
  keyJump = false;
  battle.hero.dir = 0;
  hud.joystick.reset();
  audio.play("hint");
  hud.showTutorialCard(
    lesson,
    () => {
      audio.play("tap");
      hud.hideTutorialCard();
      tutorial.readCard();
    },
    skipTutorial,
  );
}

/** Starts the tutorial over, on the first level, where it lives. */
function replayTutorial(): void {
  tutorial.restart();
  waitingLesson = null;
  playLevel(1);
}

// Pause ----------------------------------------------------------------------------------------

let paused = false;
// A tutorial card already holds the game still, so there is no pausing on top of one.
const canPause = (): boolean =>
  !hud.tutorialOpen && (battle.phase === "fighting" || battle.phase === "intermission");

function setPaused(value: boolean): void {
  if (value === paused || (value && !canPause())) return;
  paused = value;
  if (paused) {
    audio.suspend();
    showPausePanel();
  } else {
    audio.resume();
    hud.hidePanel();
  }
}

/** The wave of the fight, as the bar at the top and the pause screen name it. */
const waveName = (): string =>
  battle.phase === "intermission"
    ? T.waveIncoming(battle.wave + 1)
    : battle.isBossWave && battle.level.boss
      ? T.bossWave(battle.level.boss.title)
      : T.wave(battle.wave, battle.waves);

/** The pause screen: back to the fight, the guides, and the way out to the main menu. */
function showPausePanel(): void {
  const resume = { label: T.resume, onClick: () => setPaused(false) };
  hud.showPause(cardOf(battle.level), waveName(), resume, [
    { label: T.guide, onClick: () => hud.showGuide(showPausePanel) },
    {
      label: T.shapes,
      onClick: () => hud.showShapes(SOLID_ELEMENT[abilities.active.id], showPausePanel),
    },
    { label: T.options, onClick: () => showOptions(showPausePanel) },
    { label: T.mainMenu, onClick: confirmLeave },
  ]);
}

/** Leaving drops the fight, so the pause screen asks once before it goes. */
function confirmLeave(): void {
  audio.play("tap");
  hud.showLeave(
    cardOf(battle.level),
    waveName(),
    { label: T.keepPlaying, onClick: showPausePanel },
    MENU_BUTTON,
  );
}

/** The main menu button: the fight is dropped and the title screen comes back, as at the start. */
const MENU_BUTTON = { label: T.mainMenu, onClick: () => backToMenu() };
function backToMenu(): void {
  bossIntro.finish(false);
  if (paused) {
    paused = false;
    audio.resume();
  }
  audio.play("tap");
  waitingLesson = null;
  cardWait = 0;
  battle.reset();
  abilities.reset();
  effects.clear();
  drawTime.reset();
  parryHints = 0;
  // The phase is "ready" again: the title screen and the menu music come back.
  syncPhase();
}

/**
 * The start screen. A new player begins with the first level; after that, the first line goes on
 * where the journey stands.
 */
function showTitlePanel(): void {
  const saved = rewardWon();
  const fresh = progress.unlocked <= 1 && !progress.stars[1];
  const at = levelById(Math.min(progress.unlocked, LEVELS.length));
  hud.showTitle({
    progress: saved ? 1 : (at.id - 1) / LEVELS.length,
    saved,
    items: [
      {
        label: fresh ? T.titleBegin : T.titleContinue,
        note: T.titleAt(at.id, at.name),
        color: "pyro",
        onClick: () => playLevel(at.id),
      },
      { label: T.titleJourney, note: T.titleJourneyNote, color: "geo", onClick: openLevels },
      {
        label: T.guide,
        note: T.titleHeroesNote,
        color: "hydro",
        onClick: () => openScreen(() => hud.showGuide(showTitlePanel, T.mainMenu)),
      },
      {
        label: T.shapes,
        note: T.titleShapesNote,
        color: "cryo",
        onClick: () =>
          openScreen(() =>
            hud.showShapes(SOLID_ELEMENT[abilities.active.id], showTitlePanel, T.mainMenu),
          ),
      },
      {
        label: T.tutorialReplay,
        note: T.titleTutorialNote,
        color: "geo",
        onClick: replayTutorial,
      },
      {
        label: T.options,
        note: T.titleOptionsNote,
        color: "electro",
        onClick: () => openScreen(() => showOptions(showTitlePanel, T.mainMenu)),
      },
    ],
  });
}

/** Opens one of the title's screens with a soft tap. */
function openScreen(show: () => void): void {
  audio.play("tap");
  show();
}

/** The options screen. Volume changes are heard at once, so the first touch also wakes the audio. */
function showOptions(onBack: () => void, backLabel?: string): void {
  hud.showOptions(
    {
      music: audio.volume("music"),
      effects: audio.volume("sfx"),
      fullscreenAvailable: fullscreenAvailable(),
      fullscreen: isFullscreen(),
      onMusic: (v) => audio.setVolume("music", v),
      onEffects: (v) => {
        audio.unlock();
        audio.setVolume("sfx", v);
        audio.play("tap");
      },
      onFullscreen: toggleFullscreen,
    },
    // From the title it is always the light of the first level, whatever was played last.
    lightOf(battle.phase === "ready" ? 1 : battle.level.id),
    onBack,
    backLabel,
  );
}

// Inside an embed such as itch.io, focus changes can scroll the page or a clipped box by a few
// pixels even with overflow hidden, which cuts off the edge of the HUD. Keep them pinned in place.
// Boxes that are meant to scroll (overflow auto, like a long panel) are left alone.
document.addEventListener(
  "scroll",
  (e) => {
    const t = e.target;
    if (t === document) window.scrollTo(0, 0);
    else if (t instanceof HTMLElement && getComputedStyle(t).overflowY === "hidden") {
      t.scrollTop = 0;
      t.scrollLeft = 0;
    }
  },
  { capture: true, passive: true },
);

// Leaving the tab or locking the phone pauses the fight.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) setPaused(true);
});

function selectMember(index: number): void {
  // A swap right after another one is refused (see CONFIG.party.swapGapSec).
  const changed = abilities.select(index);
  if (changed) battle.hero.hop();
  hud.setParty(abilities.activeIndex);
  // Say who just stepped in and how they fight, so a new player is never left guessing.
  if (changed && battle.phase === "fighting") effects.introduce(abilities.active, battle);
}
function useSkill(): void {
  if (paused || bossIntro.open || hud.tutorialOpen || !abilities.useSkill()) return;
  if (tutorial.onSkill()) audio.play("hint");
}
function useBurst(): void {
  if (paused || bossIntro.open || hud.tutorialOpen || !abilities.useBurst()) return;
  if (tutorial.onBurst()) {
    audio.play("hint");
    rememberTutorial();
  }
}
function useParry(): void {
  if (paused || bossIntro.open || hud.tutorialOpen || abilities.burstPending) return;
  if (battle.parry()) audio.play("swing");
}
function toggleSound(): void {
  audio.unlock();
  audio.setMuted(!audio.muted);
  hud.setSound(!audio.muted);
}
hud.setParty(abilities.activeIndex);
hud.setSound(!audio.muted);

const PAINT_SOUND: Partial<Record<ElementId, Sfx>> = {
  [Element.Fire]: "paintFire",
  [Element.Water]: "paintWater",
  [Element.Electro]: "paintElectro",
  [Element.Stone]: "paintStone",
  [Element.Ice]: "paintIce",
};

/** Where the mouse points, for the brush preview ring. */
let hover: { x: number; y: number } | null = null;

// The path of the stroke being drawn, and what it painted, so a closed shape can be turned into a
// solid when the finger lifts (see game/drawing/gesture.ts and game/drawing/solids.ts).
let strokePoints: Pt[] = [];
let strokeLog: StrokeLog = { cells: [], spent: 0 };
let strokeElement: ElementId = abilities.active.element;

/** The stroke is done: it becomes a shape or stays paint. Stone that stays is counted. */
function finishStroke(): void {
  const log = strokeLog;
  const element = strokeElement;
  settleStroke();
  // A stroke that became a solid was taken back, which empties its list of cells.
  if (element !== Element.Stone || log.cells.length === 0) return;
  const crumbled = battle.keepStone(log.cells);
  if (crumbled.length > 0) effects.crumble(crumbled);
}

/** If the stroke drew a shape, takes the paint back and raises the solid instead. */
function settleStroke(): void {
  const points = strokePoints;
  const log = strokeLog;
  const element = strokeElement;
  strokePoints = [];
  strokeLog = { cells: [], spent: 0 };
  // The drawing held still while the finger was down. Now it falls, flows, and fades as paint,
  // unless it becomes a solid below (then the cells are taken back anyway).
  releaseStroke(grid, log);
  if (paused || battle.phase !== "fighting") return;
  // A drawing that gives nothing returns its paint, minus a small fee, so it never empties the bar.
  const takeBack = (x: number, y: number): void => {
    const fee = Math.min(missedShapeInk(log.spent), log.spent);
    undoStroke(grid, ink, element, log);
    ink.drain(fee);
    effects.inkChange(-fee, x, y);
  };
  const shape = recognizeShape(points);
  if (!shape) {
    // A closed stroke meant as a shape but not readable is taken back. Walls and open strokes stay
    // as plain paint.
    if (missedShape(points)) {
      hud.flash("ink");
      let x = 0;
      let y = 0;
      for (const p of points) {
        x += p.x / points.length;
        y += p.y / points.length;
      }
      effects.refuse(T.missed, x, y - 6);
      takeBack(x, y + 2);
      audio.play("outOfInk");
    }
    return;
  }
  // A bigger drawing costs more ink. The strokes are refunded, so what counts is the ink the
  // player would have after taking them back.
  // A line is a slash when it cuts the enemy, a mirror when it does not, and a stone wall when
  // Terra draws it away from the enemy (then the paint simply stays).
  const cuts =
    shape.shape === "line" &&
    shape.ends !== undefined &&
    battle.clipToEnemy(...shape.ends) !== null;
  const kind = drawnSolid(shape.shape, cuts, element === Element.Stone);
  if (kind === null) return;
  // Each hero draws at their own price (see Perk.shapeInkScale).
  const cost = Math.round(solidInk(kind, shape.w, shape.h) * abilities.active.perk.shapeInkScale);
  if (ink.value + log.spent < cost) {
    audio.play("outOfInk");
    hud.flash("ink");
    effects.refuse(T.noInk, shape.cx, shape.cy);
    if (shape.shape !== "line") takeBack(shape.cx, shape.cy + 8);
    return;
  }
  const solid = battle.conjure(
    shape.shape,
    SOLID_ELEMENT[abilities.active.id],
    shape.cx,
    shape.cy,
    shape.w,
    shape.h,
    shape.angle,
    shape.ends,
  );
  if (!solid) {
    // Too soon after the last one: the player is told why, and a good drawing costs no more than a
    // missed one. A line stays as plain paint.
    effects.refuse(T.tooSoon, shape.cx, shape.cy);
    if (shape.shape !== "line") takeBack(shape.cx, shape.cy + 8);
    return;
  }
  effects.fuse(shape, points, SOLID_ELEMENT[abilities.active.id]);
  audio.play("hint");
  // A clean drawing pays off: its paint comes back, the solid costs its price, and the reward
  // refills a little on top (see SHAPE_INK_REWARD). A scribble that is not a shape keeps its paint.
  const before = ink.value + log.spent;
  undoStroke(grid, ink, element, log);
  ink.spend(cost);
  ink.refill(SHAPE_INK_REWARD);
  effects.inkChange(Math.round(ink.value - before), shape.cx, shape.cy + shape.h / 2 + 4);
  if (tutorial.onShape()) audio.play("hint");
}

attachStrokeInput(canvas, width, height, {
  onStrokeEnd: finishStroke,
  onStroke: (x0, y0, x1, y1) => {
    if (paused || bossIntro.open || hud.tutorialOpen) return;
    const element = abilities.active.element;
    const perk = abilities.active.perk;
    if (strokePoints.length === 0) {
      strokePoints.push({ x: x0, y: y0 });
      strokeElement = element;
    }
    strokePoints.push({ x: x1, y: y1 });
    // One endless stroke cannot hold more stone than can stand at all. Its path is still read,
    // so a big shape drawn with stone is still recognized.
    const full =
      element === Element.Stone && strokeLog.cells.length / 2 >= CONFIG.battle.maxPaintedStone;
    const placed = full
      ? 0
      : paintStroke(grid, brushRng, element, x0, y0, x1, y1, ink, perk, strokeLog);
    const sound = PAINT_SOUND[element];
    if (placed > 0) {
      effects.paintSparkle(x1, y1, abilities.active.id);
    }
    if (placed > 0 && sound) audio.play(sound);
    else if (placed === 0 && ink.value < inkCost(element) * perk.inkScale) {
      audio.play("outOfInk");
      hud.flash("ink");
    }
    if (placed > 0 && tutorial.onPaint(element, placed)) audio.play("hint");
  },
  onHover: (cell) => {
    hover = cell;
  },
});

// Browsers only start sound after a tap or key press.
function unlockAudio(): void {
  audio.unlock();
  music.start();
}
window.addEventListener("pointerdown", unlockAudio);
window.addEventListener("keydown", unlockAudio);

// Walking: A and D (or the arrow keys) move, W, Space, or Up jump. The joystick does the same.
const held = new Set<string>();
/** Which way the last pressed walking key points. */
let lastSide: -1 | 1 = 1;
let keyJump = false;
const LEFT_KEYS = ["a", "arrowleft"];
const RIGHT_KEYS = ["d", "arrowright"];
const JUMP_KEYS = ["w", "arrowup", " "];
window.addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => {
  held.clear();
  hud.joystick.reset();
});
function inputDir(): -1 | 0 | 1 {
  const left = LEFT_KEYS.some((k) => held.has(k));
  const right = RIGHT_KEYS.some((k) => held.has(k));
  if (left !== right) return left ? -1 : 1;
  // Both ways at once: the key pressed last wins, so turning around never stops the hero.
  if (left) return lastSide;
  return hud.joystick.dir;
}

// Desktop shortcuts: WASD move, 1-5 party, E skill, Q burst, R or Shift parry, C clear, M mute,
// P or Esc pause.
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (story.open) {
    // A story scene: Space or Enter goes on, Escape skips the rest.
    if (key === " " || key === "enter") story.advance();
    else if (key === "escape") story.finish();
    e.preventDefault();
    return;
  }
  if (bossIntro.open) {
    // The boss intro: any of these keys skips it.
    if (key === " " || key === "enter" || key === "escape") bossIntro.skip();
    e.preventDefault();
    return;
  }
  if (hud.tutorialOpen) {
    // These keys close a tutorial card too (a key held down from before does not count).
    if (!e.repeat && (key === " " || key === "enter" || key === "escape")) hud.nextTutorialCard();
    e.preventDefault();
    return;
  }
  if (hud.panelOpen && hud.panelKey(key, e.repeat)) {
    e.preventDefault();
    return;
  }
  if (battle.phase === "ready" && key !== "m" && key !== "f") {
    // The title menu, and Escape back to it from the screens it opens.
    if (hud.title.menuOpen) {
      if (hud.title.key(key, e.repeat)) e.preventDefault();
    } else if (key === "escape") hud.closePanel();
    return;
  }
  if (key === "p" || key === "escape") {
    setPaused(!paused);
    return;
  }
  if (paused || e.target instanceof HTMLInputElement) return;
  if ([...LEFT_KEYS, ...RIGHT_KEYS, ...JUMP_KEYS].includes(key)) {
    if (!held.has(key)) {
      if (LEFT_KEYS.includes(key)) lastSide = -1;
      else if (RIGHT_KEYS.includes(key)) lastSide = 1;
    }
    held.add(key);
    if (JUMP_KEYS.includes(key) && !e.repeat) keyJump = true;
    e.preventDefault();
    return;
  }
  const index = Number(e.key) - 1;
  if (index >= 0 && index < PARTY.length) selectMember(index);
  else if (e.key === "e" || e.key === "E") useSkill();
  else if (e.key === "q" || e.key === "Q") useBurst();
  else if ((key === "r" || key === "shift") && !e.repeat) useParry();
  else if (e.key === "c" || e.key === "C") battle.clearField();
  else if (e.key === "m" || e.key === "M") toggleSound();
  else if (e.key === "f" || e.key === "F") toggleFullscreen();
});

// Panels and music scenes follow the battle phase ----------------------------------------------

let shownPhase: Phase | null = null;
function syncPhase(): void {
  // The music follows every frame (setScene does nothing when the scene is the same), so the boss
  // theme starts even when a wave ends and the next begins between two frames.
  const scene: Scene =
    battle.phase === "ready"
      ? "menu"
      : battle.phase === "won" || battle.phase === "lost"
        ? "off"
        : battle.isBossWave && battle.phase === "fighting"
          ? "boss"
          : "battle";
  music.setScene(scene);
  if (battle.phase === shownPhase) return;
  shownPhase = battle.phase;
  if (battle.phase !== "fighting") hud.hideTutorialCard();
  hud.setMenuMode(battle.phase === "ready");
  switch (battle.phase) {
    case "ready":
      showTitlePanel();
      break;
    case "won":
      showLevelClear();
      break;
    case "lost":
      showDefeat();
      break;
    default:
      hud.hidePanel();
  }
}

// Levels ---------------------------------------------------------------------------------------

let progress = loadProgress();

/** A level as its window shows it. */
const cardOf = (l: LevelDef): LevelCard => ({
  id: l.id,
  name: l.name,
  subtitle: l.subtitle,
  boss: l.boss?.kind,
  locked: l.id > progress.unlocked,
  stars: progress.stars[l.id] ?? 0,
});

function openLevels(): void {
  audio.play("tap");
  hud.showLevels(
    LEVELS.map(cardOf),
    playLevel,
    // From the title the fight never started; after a fight, it is dropped on the way out.
    () => (battle.phase === "ready" ? showTitlePanel() : backToMenu()),
    T.mainMenu,
  );
}

function playLevel(id: number): void {
  battle.setLevel(levelById(id));
  abilities.reset();
  parryHints = 0;
  shownPhase = battle.phase;
  // The level's scene plays first (the prologue before level 1), then the fight starts.
  hud.hidePanel();
  story.play(sceneBefore(id), startBattle);
}

/** The shrine fell: how far the fight went, the hint a boss left behind, and another try. */
function showDefeat(): void {
  const hint = lossHint();
  hud.showResults(
    {
      title: T.lostTitle,
      place: battle.level.name,
      stars: null,
      lead: abilities.active.id,
      note: T.lostNote(battle.wave, battle.waves),
      words: hint ? T.lostHint(hint) : "",
      stats: resultStats(stats),
      stage: levelStage(),
    },
    { label: T.tryAgain, onClick: restart },
    [{ label: T.levels, onClick: openLevels }, MENU_BUTTON],
  );
}

/** Saves the result, celebrates, and offers the next level. */
function showLevelClear(): void {
  const level = battle.level;
  const stars = starsFor(battle.baseHp, CONFIG.base.hp);
  progress = recordWin(progress, level.id, stars);
  saveProgress(progress);
  effects.celebrate();
  effects.showBanner(T.levelClearTitle.replace("!", ""), level.name);
  const next = nextLevel(level.id);
  if (next) {
    const results = (): void =>
      hud.showResults(
        {
          title: T.levelClearTitle,
          place: level.name,
          stars,
          lead: abilities.active.id,
          note: T.nextStar(
            stars,
            Math.round((stars === 1 ? STAR_SHRINE.two : STAR_SHRINE.three) * 100),
          ),
          words: level.ending,
          stats: resultStats(stats),
          stage: levelStage(),
        },
        { label: T.nextLevel, onClick: () => playLevel(next.id) },
        [{ label: T.levels, onClick: openLevels }, MENU_BUTTON],
      );
    story.play(sceneAfter(level.id), results);
  } else {
    // The journey is over: the mask comes off, and the party wins the Prism Heart.
    saveReward();
    story.play(EPILOGUE, () =>
      hud.showReward(
        T.rewardTitle(REWARD.name),
        T.rewardBody(REWARD.text, starText(stars), stats.summary()),
        T.playAgain,
        restart,
        [{ label: T.levels, onClick: openLevels }, MENU_BUTTON],
      ),
    );
  }
}

function startBattle(): void {
  ink.value = ink.max;
  stats.reset();
  effects.clear();
  drawTime.reset();
  battle.start();
}
function restart(): void {
  battle.reset();
  abilities.reset();
  parryHints = 0;
  startBattle();
}

const BATTLE_SOUND: Partial<Record<BattleEvent["kind"], Sfx>> = {
  damage: "enemyHit",
  warning: "warning",
  projectileFired: "projectileFired",
  projectileBlocked: "projectileBlocked",
  shotStopped: "projectileBlocked",
  heroHurt: "projectileBlocked",
  enemyBlink: "switch",
  solidMade: "conjure",
  solidBroke: "solidBreak",
  solidHit: "projectileBlocked",
  shrineHit: "shrineHit",
  enemyDefeated: "enemyDefeated",
  waveStarted: "waveStart",
  shock: "chainShock",
  enemyBurst: "warning",
  blast: "overblast",
  hexWarn: "warning",
  hex: "thunder",
  armorBroke: "solidBreak",
  healed: "paintFire",
  split: "steamBurst",
  heroFrozen: "crystal",
  heroThawed: "paintFire",
  absoluteZero: "thunder",
  flashStep: "swing",
  signatureBroken: "parry",
  won: "levelClear",
  lost: "defeat",
};

/** What a boss's signature attack sounds like where it lands. */
const SIGNATURE_SOUND: Record<SignatureAttack, Sfx> = {
  erase: "shrineHit",
  thunder: "thunder",
  quake: "slam",
  scorch: "overblast",
  flash: "finisher",
  tide: "steamBurst",
  thread: "switch",
  snap: "freeze",
};

const REACTION_SOUND: Record<ReactionName, Sfx> = {
  Vaporize: "steamBurst",
  Overloaded: "overblast",
  "Electro-Charged": "chainShock",
  Crystallize: "crystal",
  Melt: "melt",
  Freeze: "freeze",
  Shatter: "shatter",
};

/** How dark and red the world is (see Renderer.setMood), eased toward its target each frame. */
let mood = 0;

/** Steps left in which a recent reaction keeps the music energetic. */
let reactionHeat = 0;
/** Parry hints shown this level, and whether the player has parried yet this session. */
let parryHints = 0;
let parryHintCool = 0;
let parriedOnce = false;
const TOUCH = matchMedia("(pointer: coarse)").matches;
let shownMember = abilities.activeIndex;
let wasBurstReady = false;

function simulateStep(): void {
  if (effects.waitForBlow()) return;
  // The player walks the hero; its weapon attacks by itself (see Battle.heroAttack).
  const hero = battle.hero;
  hero.dir = inputDir();
  if (keyJump || hud.joystick.takeJump()) hero.wantJump = true;
  keyJump = false;
  if (Math.abs(hero.x - hero.home) > 12 && tutorial.onMove()) audio.play("hint");
  // While a burst's cut-in plays, the world stands still: only the burst counts down to landing.
  const still = abilities.burstPending;
  if (!still) sim.step();
  const reactions = still ? [] : sim.drainEvents();
  if (!still) battle.update(reactions);
  const battleEvents = battle.drainEvents();
  abilities.observe(battleEvents);
  abilities.update();

  for (const r of reactions) {
    effects.handleReaction(r);
    audio.play(r.kind);
    reactionHeat = 4 * CONFIG.loop.simHz;
  }
  const casts = abilities.drainEvents();
  const skill = casts.find((a) => a.kind === "skill");
  if (skill) effects.drawBack(skill.character.id, battle);
  let reacted = reactions.length > 0;
  if (battle.phase === "fighting") stats.steps++;
  stats.reactions += reactions.length;
  for (const e of battleEvents) {
    effects.handleBattle(e, battle);
    const sound = BATTLE_SOUND[e.kind];
    if (sound) audio.play(sound);
    if (e.kind === "heroAttack") {
      audio.play(e.finisher ? "finisher" : e.weapon.melee ? "swing" : "shoot");
    } else if (e.kind === "reaction") {
      effects.withBlow(() => audio.play(REACTION_SOUND[e.name]));
      reactionHeat = 4 * CONFIG.loop.simHz;
      if (tutorial.onReaction()) audio.play("hint");
    }
    if (e.kind === "enemyBurst") audio.play("burst");
    if (e.kind === "bossUltimate") {
      audio.play("burst");
      audio.play("thunder");
    }
    if (e.kind === "damage") {
      if (e.impact.tier === "heavy" || e.impact.tier === "huge")
        effects.withBlow(() => audio.play("heavyHit"));
      const boss = battle.level.boss;
      if (e.weak && boss && battle.isBossWave && e.element === ENEMIES[boss.kind].weakness) {
        foundWeakness.add(boss.kind);
      }
      stats.damage += e.amount;
      if (e.reaction) {
        reacted = true;
        stats.reactions++;
      }
    } else if (e.kind === "shrineHit") {
      hud.flash("shrine");
    } else if (e.kind === "waveStarted") {
      const last = e.wave >= battle.waves;
      const foe = ENEMIES[e.enemy];
      // The first servants of a level say who sent them: the boss at the end of it.
      const master = e.enemies.map((k) => ENEMIES[k].serves).find((k) => k !== undefined);
      const boss = battle.level.boss;
      const line =
        boss && master === boss.kind && e.enemies.length === 1
          ? T.servantLine(foe.name, boss.title)
          : e.enemies.length > 1
            ? T.groupLine(e.enemies.map((k) => ENEMIES[k].name))
            : T.foeLine(foe.name, foe.tagline);
      if (e.boss) {
        // The boss gets its own entrance: a short cutscene, then its banner.
        playBossIntro();
      } else if (e.wave === 1) {
        effects.showBanner(T.levelBanner(battle.level.id), battle.level.story);
      } else {
        effects.showBanner(last ? T.finalWave : T.waveBanner(e.wave, battle.waves), line);
      }
    }
  }
  if (reacted && tutorial.onReaction()) audio.play("hint");
  for (const e of battleEvents) {
    if (e.kind === "parried") parriedOnce = true;
    if (
      e.kind === "warning" &&
      !parriedOnce &&
      parryHints < 3 &&
      parryHintCool === 0 &&
      battle.level.id >= 2 &&
      battle.phase === "fighting"
    ) {
      // The first few attacks of a level teach the parry, until the player has used it once.
      parryHints++;
      parryHintCool = 5 * CONFIG.loop.simHz;
      const text = TOUCH ? T.parryHintTouch : T.parryHintKeys;
      effects.addText(text, battle.hero.centerX + 10, battle.groundY - 48, "#e8c987", 80);
    }
    if (e.kind === "parried") audio.play(e.guardBreak ? "guardBreak" : "parry");
    else if (e.kind === "wallSplat") audio.play("solidBreak");
    else if (e.kind === "runeErupt") audio.play("slam");
    else if (e.kind === "signature") audio.play(SIGNATURE_SOUND[e.attack]);
    else if (e.kind === "bodyAttack" && e.attack === "slam") audio.play("slam");
  }

  for (const a of casts) {
    effects.handleAbility(a, battle);
    if (a.kind === "strike") {
      audio.play(a.character.id === "pyro" ? "heavyHit" : "thunder");
      if (a.character.id === "pyro") audio.play("overblast");
    } else if (a.kind === "burstLand") {
      audio.play("heavyHit");
      audio.play(a.character.id === "cryo" ? "freeze" : "burst");
    } else {
      audio.play(a.kind);
      audio.playVoice(`voice_${a.character.id}_${a.kind}`);
    }
    if (a.kind === "skill") stats.skills++;
    if (a.kind === "burst") stats.bursts++;
  }

  // Ambience and shot trails. In a boss fight red ash drifts instead.
  const bossFight = battle.isBossWave && battle.phase === "fighting";
  if (ambientRng.chance(bossFight ? 0.14 : 0.06)) {
    effects.mote(
      ambientRng.next() * width,
      battle.groundY - ambientRng.next() * (bossFight ? 90 : 36),
      bossFight ? (ambientRng.chance(0.5) ? "#ff5a6a" : "#3a1424") : scenery.moteColor,
    );
  }
  for (const p of battle.projectiles)
    effects.burst(p.x, p.y, 1, [SHOT_ROSE, "#ffffff"], 0.08, 10, 0);

  effects.step(battle);
  if (reactionHeat > 0) reactionHeat--;
  if (parryHintCool > 0) parryHintCool--;
  updateTutorialCard();
}

// Main loop -------------------------------------------------------------------------------------

// Add ?debug to the address to show the frame rate (useful when testing on a phone).
const showFps = CONFIG.debug.showFps || new URLSearchParams(location.search).has("debug");
// With ?debug the game objects are reachable from the browser console as `ec`, for example
// `ec.abilities.addEnergy(100)` to test a burst.
if (showFps) {
  Object.assign(window, {
    ec: { abilities, battle, effects, grid, tutorial, stats, hero: battle.hero },
  });
}
let fps = 60;
let lastTime = performance.now();

function hintFor(): { text: string; highlight: "geo" | "skill" | "burst" | null } | null {
  if (battle.phase !== "fighting" && battle.phase !== "intermission") return null;
  if (battle.level.id !== 1) return null; // the tutorial belongs to the first level
  const h = tutorial.hint;
  if (!h) return null;
  const text = {
    goal: "", // only a card: it never has a hint
    move: T.hintMove,
    wall: T.hintWall,
    shape: T.hintShape,
    react: T.hintReact,
    skill: T.hintSkill,
    burst: T.hintBurst,
  }[h.step];
  return { text, highlight: h.highlight };
}

/** One frame: run the simulation steps that are due, then draw. */
function tick(now: number): void {
  const elapsed = now - lastTime;
  lastTime = now;

  // Drawing slows the fight down for a moment (see game/drawing/drawtime.ts).
  const drawing = strokePoints.length > 0 && !paused && battle.phase === "fighting";
  const timeScale = drawTime.update(drawing, Math.min(elapsed, 250));
  let steps = stepper.advance(elapsed * timeScale);
  if (paused || bossIntro.open || hud.tutorialOpen) steps = 0;
  if (effects.hitStop > 0) {
    // Hit stop: freeze the simulation for a moment on big reactions.
    effects.hitStop = Math.max(0, effects.hitStop - steps);
    steps = 0;
  }
  // A tutorial card that opens in the middle of a frame stops the rest of its steps.
  for (let i = 0; i < steps && !hud.tutorialOpen; i++) simulateStep();

  if (!paused && !hud.tutorialOpen)
    ink.update((Math.min(elapsed, 250) * timeScale * battle.pace) / 1000);
  syncScenery();
  syncPhase();
  if (battle.phase === "ready" || battle.phase === "fighting") prepareBoss();
  prepareLands();
  if (paused && !canPause()) setPaused(false);
  hud.setPauseAvailable(canPause());

  // Brush preview ring for the mouse, in the active element's color.
  const perk = abilities.active.perk;
  renderer.setCursor(
    hover && !paused
      ? {
          x: hover.x,
          y: hover.y,
          radius: CONFIG.brush.radius + perk.radius,
          color: cssColor(abilities.active.tone.hi),
        }
      : null,
  );

  // The stroke being drawn, as a clean ink line over the paint, so its shape is easy to see.
  renderer.setTrail(
    strokePoints.length > 1 ? strokePoints : null,
    cssColor(abilities.active.tone.hi),
  );
  renderer.setFocus(drawTime.focus);

  // The world reacts: darker and redder in a boss fight, deepest during its ultimate, and a little
  // while any enemy winds up a burst.
  const fighting = battle.phase === "fighting";
  const moodTarget = bossIntro.open
    ? 0.55
    : effects.bossCutActive
      ? 1
      : battle.isBossWave && fighting
        ? 0.5
        : fighting && battle.foes.some((f) => battle.burstWarning(f))
          ? 0.3
          : 0;
  mood += (moodTarget - mood) * 0.04;
  renderer.setMood(mood);

  const s = effects.shake;
  renderer.setShake(s ? (Math.random() * 2 - 1) * s : 0, s ? (Math.random() * 2 - 1) * s : 0);
  // While the boss intro covers the screen the field is frozen and hidden: no need to draw it.
  // The same goes for the title, which has a picture of its own, and for the Journey over both.
  // Behind the pause the field stands still: the window of the level is painted first, in that time.
  const title = battle.phase === "ready" && hud.title.visible;
  const covered = hud.covering || (paused && journeyBusy()) || (!title && bossIntro.covering);
  if (title && !covered) hud.title.tick(performance.now());
  else if (!covered)
    renderer.draw(grid, battle, effects, {
      id: abilities.active.id,
      casting: effects.casting,
      blow: effects.blow,
      swing: effects.swing,
      drawnBack: effects.drawnBack,
    });

  music.setFinalWave(battle.wave >= battle.waves);
  // Each place has its own themes; their recordings load while the story before the fight plays.
  music.setRegion(battle.level.stage);
  if (battle.phase === "fighting") {
    music.setIntensity(
      musicIntensity({
        enemyFraction:
          battle.foes.reduce((a, f) => a + f.hp, 0) /
          Math.max(
            1,
            battle.foes.reduce((a, f) => a + f.maxHp, 0),
          ),
        shrineFraction: battle.baseHp / CONFIG.base.hp,
        recentReaction: reactionHeat > 0,
      }),
    );
  }

  hud.setInk(ink.fraction);
  let foeHp = 0;
  let foeMax = 0;
  for (const f of battle.foes) {
    foeHp += f.hp;
    foeMax += f.maxHp;
  }
  hud.setBattle({
    waveText: waveName(),
    boss: battle.isBossWave && battle.phase !== "intermission",
    enemy: foeMax > 0 ? foeHp / foeMax : 0,
    shrine: battle.baseHp / CONFIG.base.hp,
    aura: battle.enemy.aura,
    weakness: battle.phase === "fighting" ? shownWeakness(battle.enemy.kind) : null,
  });
  // Keep the party column in step with the active character, however it was changed.
  if (abilities.activeIndex !== shownMember) {
    shownMember = abilities.activeIndex;
    hud.setParty(shownMember);
  }
  hud.setMembers(
    PARTY.map((_, i) => ({ energy: abilities.energyFractionOf(i), sealed: abilities.isSealed(i) })),
  );
  hud.setSwapWait(abilities.swapWaitFraction);
  hud.setActions({
    sealed: abilities.isSealed(abilities.activeIndex),
    skillCooldown: abilities.skillCooldownFraction,
    skillSeconds: abilities.skillSecondsLeft,
    skillReady: abilities.skillReady,
    energy: abilities.energyFraction,
    burstReady: abilities.burstReady,
  });
  if (abilities.burstReady && !wasBurstReady) audio.play("energyFull");
  wasBurstReady = abilities.burstReady;

  // While a card is open its control already glows; the hint bar comes once it is closed.
  const hint = hintFor();
  const glow = hud.tutorialOpen && tutorial.card ? Tutorial.highlightOf(tutorial.card) : null;
  hud.setHint(hint?.text ?? null, hint?.highlight ?? glow);

  if (showFps && elapsed > 0) {
    fps += (1000 / elapsed - fps) * 0.1;
    hud.setFps(fps);
  }
}

function frame(now: number): void {
  tick(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// With ?debug, `ec.advance(steps)` runs the game forward by hand and draws the result. Handy when
// the page is in a background tab, where the browser stops calling requestAnimationFrame.
// `ec.bossIntro()` plays the current level's boss intro, to check how smooth it runs.
if (showFps) {
  Object.assign((window as unknown as { ec: object }).ec, {
    play: playLevel,
    bossIntro: playBossIntro,
    music,
    advance: (steps: number): void => {
      for (let i = 0; i < steps && !hud.tutorialOpen; i++) simulateStep();
      tick(performance.now());
    },
  });
}
