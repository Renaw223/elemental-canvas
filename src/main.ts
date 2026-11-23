import "./style.css";
import { AudioEngine, type Sfx } from "./audio/engine";
import { musicIntensity } from "./audio/intensity";
import { MusicPlayer, type Scene } from "./audio/music";
import { CONFIG } from "./config";
import { Element, type ElementId } from "./core/elements";
import { Grid } from "./core/grid";
import { Rng } from "./core/rng";
import { Simulation } from "./core/simulation";
import { Abilities } from "./game/abilities";
import { Battle, type BattleEvent, type Phase } from "./game/battle";
import { inkCost, paintStroke } from "./game/brush";
import { PARTY } from "./game/characters";
import { Ink } from "./game/ink";
import { RunStats } from "./game/stats";
import { FixedStepper } from "./game/stepper";
import { Tutorial } from "./game/tutorial";
import { Effects } from "./gfx/effects";
import { THEME, cssColor } from "./gfx/palette";
import { Renderer } from "./gfx/renderer";
import { buildScenery, stageForWave, type Scenery, type Stage } from "./gfx/scenery";
import { attachStrokeInput } from "./input/pointer";
import { Hud } from "./ui/hud";
import { T } from "./ui/strings";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const hudRoot = document.querySelector<HTMLElement>("#hud");
if (!canvas || !hudRoot) throw new Error("Missing #game or #hud in index.html");

const { width, height } = CONFIG.grid;
const grid = new Grid(width, height);
const sim = new Simulation(grid);
const battle = new Battle(grid);
const abilities = new Abilities(grid, battle);
const renderer = new Renderer(canvas, width, height, battle.groundY);
const stepper = new FixedStepper(CONFIG.loop.simHz, CONFIG.loop.maxCatchUpSteps);
const ink = new Ink();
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

// Add ?stage=day, ?stage=dusk, or ?stage=night to the address to preview a backdrop.
const forced = new URLSearchParams(location.search).get("stage");
const forcedStage = forced === "day" || forced === "dusk" || forced === "night" ? forced : null;
const currentStage = (): Stage => forcedStage ?? stageForWave(battle.wave, CONFIG.battle.waves);

let scenery: Scenery = buildScenery(currentStage(), width, height, battle.groundY);
renderer.setScenery(scenery);

function syncScenery(): void {
  const stage = currentStage();
  if (stage === scenery.stage) return;
  scenery = buildScenery(stage, width, height, battle.groundY);
  renderer.setScenery(scenery);
}

// HUD and input ---------------------------------------------------------------------------------

const hud = new Hud(hudRoot, {
  onSelect: selectMember,
  onSkill: useSkill,
  onBurst: useBurst,
  onClear: () => {
    battle.clearField();
    audio.play("tap");
  },
  onToggleSound: toggleSound,
  onSkipTutorial: () => {
    tutorial.skip();
    rememberTutorial();
  },
  onTogglePause: () => setPaused(!paused),
});

// Pause ----------------------------------------------------------------------------------------

let paused = false;
const canPause = (): boolean => battle.phase === "fighting" || battle.phase === "intermission";

function setPaused(value: boolean): void {
  if (value === paused || (value && !canPause())) return;
  paused = value;
  if (paused) {
    audio.suspend();
    hud.showPanel(T.pausedTitle, T.pausedBody, T.resume, () => setPaused(false));
  } else {
    audio.resume();
    hud.hidePanel();
  }
}

// Leaving the tab or locking the phone pauses the fight.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) setPaused(true);
});

function selectMember(index: number): void {
  abilities.select(index);
  hud.setParty(abilities.activeIndex);
}
function useSkill(): void {
  if (paused || !abilities.useSkill()) return;
  if (tutorial.onSkill()) audio.play("hint");
}
function useBurst(): void {
  if (paused || !abilities.useBurst()) return;
  if (tutorial.onBurst()) {
    audio.play("hint");
    rememberTutorial();
  }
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
};

/** Where the mouse points, for the brush preview ring. */
let hover: { x: number; y: number } | null = null;

attachStrokeInput(canvas, width, height, {
  onStroke: (x0, y0, x1, y1) => {
    if (paused) return;
    const element = abilities.active.element;
    const perk = abilities.active.perk;
    const placed = paintStroke(grid, brushRng, element, x0, y0, x1, y1, ink, perk);
    const sound = PAINT_SOUND[element];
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

// Desktop shortcuts: 1-4 party, E skill, Q burst, C clear, M mute, P or Esc pause.
window.addEventListener("keydown", (e) => {
  if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    setPaused(!paused);
    return;
  }
  if (paused) return;
  const index = Number(e.key) - 1;
  if (index >= 0 && index < PARTY.length) selectMember(index);
  else if (e.key === "e" || e.key === "E") useSkill();
  else if (e.key === "q" || e.key === "Q") useBurst();
  else if (e.key === "c" || e.key === "C") battle.clearField();
  else if (e.key === "m" || e.key === "M") toggleSound();
});

// Panels and music scenes follow the battle phase ----------------------------------------------

let shownPhase: Phase | null = null;
function syncPhase(): void {
  if (battle.phase === shownPhase) return;
  shownPhase = battle.phase;
  const scene: Scene =
    battle.phase === "ready"
      ? "menu"
      : battle.phase === "won" || battle.phase === "lost"
        ? "off"
        : "battle";
  music.setScene(scene);
  switch (battle.phase) {
    case "ready":
      hud.showPanel(T.title, T.intro, T.start, startBattle);
      break;
    case "won":
      hud.showPanel(
        T.wonTitle,
        T.wonBody(CONFIG.battle.waves, stats.summary()),
        T.playAgain,
        restart,
      );
      break;
    case "lost":
      hud.showPanel(T.lostTitle, T.lostBody(battle.wave, stats.summary()), T.tryAgain, restart);
      break;
    default:
      hud.hidePanel();
  }
}
function startBattle(): void {
  ink.value = ink.max;
  stats.reset();
  battle.start();
}
function restart(): void {
  battle.reset();
  abilities.reset();
  startBattle();
}

const BATTLE_SOUND: Partial<Record<BattleEvent["kind"], Sfx>> = {
  damage: "enemyHit",
  projectileFired: "projectileFired",
  projectileBlocked: "projectileBlocked",
  shrineHit: "shrineHit",
  enemyDefeated: "enemyDefeated",
  waveStarted: "waveStart",
  won: "victory",
  lost: "defeat",
};

/** Steps left in which a recent reaction keeps the music energetic. */
let reactionHeat = 0;
let shownMember = abilities.activeIndex;
let wasBurstReady = false;

function simulateStep(): void {
  sim.step();
  const reactions = sim.drainEvents();
  battle.update(reactions);
  const battleEvents = battle.drainEvents();
  abilities.observe(reactions, battleEvents);
  abilities.update();

  for (const r of reactions) {
    effects.handleReaction(r);
    audio.play(r.kind);
    reactionHeat = 4 * CONFIG.loop.simHz;
  }
  let reacted = reactions.length > 0;
  if (battle.phase === "fighting") stats.steps++;
  stats.reactions += reactions.length;
  for (const e of battleEvents) {
    effects.handleBattle(e, battle);
    const sound = BATTLE_SOUND[e.kind];
    if (sound) audio.play(sound);
    if (e.kind === "damage") {
      stats.damage += e.amount;
      if (e.reaction) {
        reacted = true;
        stats.reactions++;
      }
    } else if (e.kind === "shrineHit") {
      hud.flash("shrine");
    } else if (e.kind === "waveStarted") {
      const last = e.wave >= CONFIG.battle.waves;
      effects.showBanner(T.wave(e.wave, CONFIG.battle.waves), last ? T.finalWave : "");
    }
  }
  if (reacted && tutorial.onReaction()) audio.play("hint");

  for (const a of abilities.drainEvents()) {
    effects.handleAbility(a, battle);
    audio.play(a.kind);
    audio.playVoice(`voice_${a.character.id}_${a.kind}`);
    if (a.kind === "skill") stats.skills++;
    if (a.kind === "burst") stats.bursts++;
  }

  // Ambience and shot trails
  if (ambientRng.chance(0.06)) {
    effects.mote(
      ambientRng.next() * width,
      battle.groundY - ambientRng.next() * 36,
      scenery.moteColor,
    );
  }
  for (const p of battle.projectiles)
    effects.burst(p.x, p.y, 1, [SHOT_ROSE, "#ffffff"], 0.08, 10, 0);

  effects.step(battle);
  if (reactionHeat > 0) reactionHeat--;
}

// Main loop -------------------------------------------------------------------------------------

// Add ?debug to the address to show the frame rate (useful when testing on a phone).
const showFps = CONFIG.debug.showFps || new URLSearchParams(location.search).has("debug");
// With ?debug the game objects are reachable from the browser console as `ec`, for example
// `ec.abilities.addEnergy(100)` to test a burst.
if (showFps) Object.assign(window, { ec: { abilities, battle, effects, grid } });
let fps = 60;
let lastTime = performance.now();

function hintFor(): { text: string; highlight: "geo" | "skill" | "burst" | null } | null {
  if (battle.phase !== "fighting" && battle.phase !== "intermission") return null;
  const h = tutorial.hint;
  if (!h) return null;
  const text = { wall: T.hintWall, react: T.hintReact, skill: T.hintSkill, burst: T.hintBurst }[
    h.step
  ];
  return { text, highlight: h.highlight };
}

function frame(now: number): void {
  const elapsed = now - lastTime;
  lastTime = now;

  let steps = stepper.advance(elapsed);
  if (paused) steps = 0;
  if (effects.hitStop > 0) {
    // Hit stop: freeze the simulation for a moment on big reactions.
    effects.hitStop = Math.max(0, effects.hitStop - steps);
    steps = 0;
  }
  for (let i = 0; i < steps; i++) simulateStep();

  if (!paused) ink.update(Math.min(elapsed, 250) / 1000);
  syncScenery();
  syncPhase();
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

  const s = effects.shake;
  renderer.setShake(s ? (Math.random() * 2 - 1) * s : 0, s ? (Math.random() * 2 - 1) * s : 0);
  renderer.draw(grid, battle, effects, { id: abilities.active.id, casting: effects.casting });

  music.setFinalWave(battle.wave >= CONFIG.battle.waves);
  if (battle.phase === "fighting") {
    music.setIntensity(
      musicIntensity({
        enemyFraction: battle.enemy.hp / battle.enemy.maxHp,
        shrineFraction: battle.baseHp / CONFIG.base.hp,
        recentReaction: reactionHeat > 0,
      }),
    );
  }

  hud.setInk(ink.fraction);
  hud.setBattle({
    waveText:
      battle.phase === "intermission"
        ? T.waveIncoming(battle.wave + 1)
        : T.wave(battle.wave, CONFIG.battle.waves),
    enemy: battle.enemy.hp / battle.enemy.maxHp,
    shrine: battle.baseHp / CONFIG.base.hp,
    aura: battle.enemy.aura,
  });
  // Keep the party column in step with the active character, however it was changed.
  if (abilities.activeIndex !== shownMember) {
    shownMember = abilities.activeIndex;
    hud.setParty(shownMember);
  }
  hud.setActions({
    skillCooldown: abilities.skillCooldownFraction,
    skillSeconds: abilities.skillSecondsLeft,
    skillReady: abilities.skillReady,
    energy: abilities.energyFraction,
    burstReady: abilities.burstReady,
  });
  if (abilities.burstReady && !wasBurstReady) audio.play("energyFull");
  wasBurstReady = abilities.burstReady;

  const hint = hintFor();
  hud.setHint(hint?.text ?? null, hint?.highlight ?? null);

  if (showFps && elapsed > 0) {
    fps += (1000 / elapsed - fps) * 0.1;
    hud.setFps(fps);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
