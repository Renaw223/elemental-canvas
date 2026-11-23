import "./style.css";
import { AudioEngine, type Sfx } from "./audio/engine";
import { musicIntensity } from "./audio/intensity";
import { MusicPlayer, type Scene } from "./audio/music";
import { CONFIG } from "./config";
import { Element, PAINTABLE, type ElementId } from "./core/elements";
import { Grid } from "./core/grid";
import { Rng } from "./core/rng";
import { Simulation } from "./core/simulation";
import { Battle, type BattleEvent, type Phase } from "./game/battle";
import { inkCost, paintStroke } from "./game/brush";
import { Ink } from "./game/ink";
import { FixedStepper } from "./game/stepper";
import { Effects } from "./gfx/effects";
import { Renderer } from "./gfx/renderer";
import { buildScenery, stageForWave, type Scenery, type Stage } from "./gfx/scenery";
import { THEME, cssColor } from "./gfx/palette";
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
const renderer = new Renderer(canvas, width, height, battle.groundY);
const stepper = new FixedStepper(CONFIG.loop.simHz, CONFIG.loop.maxCatchUpSteps);
const ink = new Ink();
const effects = new Effects();
const brushRng = new Rng(CONFIG.sim.seed + 1);
const ambientRng = new Rng(CONFIG.sim.seed + 4);

const SHOT_ROSE = cssColor(THEME.rose);

const audio = new AudioEngine();
const music = new MusicPlayer(audio);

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

let selected: ElementId = Element.Fire;
const hud = new Hud(hudRoot, {
  onSelect: (id) => {
    select(id);
    audio.play("tap");
  },
  onClear: () => {
    battle.clearField();
    audio.play("tap");
  },
  onToggleSound: toggleSound,
});
function select(id: ElementId): void {
  selected = id;
  hud.setSelected(id);
}
function toggleSound(): void {
  audio.unlock();
  audio.setMuted(!audio.muted);
  hud.setSound(!audio.muted);
}
select(selected);
hud.setSound(!audio.muted);

const PAINT_SOUND: Partial<Record<ElementId, Sfx>> = {
  [Element.Fire]: "paintFire",
  [Element.Water]: "paintWater",
  [Element.Electro]: "paintElectro",
  [Element.Stone]: "paintStone",
};

attachStrokeInput(canvas, width, height, {
  onStroke: (x0, y0, x1, y1) => {
    const placed = paintStroke(grid, brushRng, selected, x0, y0, x1, y1, ink);
    const sound = PAINT_SOUND[selected];
    if (placed > 0 && sound) audio.play(sound);
    else if (placed === 0 && ink.value < inkCost(selected)) audio.play("outOfInk");
  },
});

// Browsers only start sound after a tap or key press.
function unlockAudio(): void {
  audio.unlock();
  music.start();
}
window.addEventListener("pointerdown", unlockAudio);
window.addEventListener("keydown", unlockAudio);

// Desktop shortcuts: 1-4 pick an element, C clears the field, M mutes.
window.addEventListener("keydown", (e) => {
  const id = PAINTABLE[Number(e.key) - 1];
  if (id !== undefined) select(id);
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
      hud.showPanel(T.wonTitle, T.wonBody(CONFIG.battle.waves), T.playAgain, restart);
      break;
    case "lost":
      hud.showPanel(T.lostTitle, T.lostBody(battle.wave), T.tryAgain, restart);
      break;
    default:
      hud.hidePanel();
  }
}
function startBattle(): void {
  ink.value = ink.max;
  battle.start();
}
function restart(): void {
  battle.reset();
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

function simulateStep(): void {
  sim.step();
  const reactions = sim.drainEvents();
  battle.update(reactions);

  for (const r of reactions) {
    effects.handleReaction(r);
    audio.play(r.kind);
    reactionHeat = 4 * CONFIG.loop.simHz;
  }
  for (const e of battle.drainEvents()) {
    effects.handleBattle(e, battle);
    const sound = BATTLE_SOUND[e.kind];
    if (sound) audio.play(sound);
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
let fps = 60;
let lastTime = performance.now();

function frame(now: number): void {
  const elapsed = now - lastTime;
  lastTime = now;

  let steps = stepper.advance(elapsed);
  if (effects.hitStop > 0) {
    // Hit stop: freeze the simulation for a moment on big reactions.
    effects.hitStop = Math.max(0, effects.hitStop - steps);
    steps = 0;
  }
  for (let i = 0; i < steps; i++) simulateStep();

  ink.update(Math.min(elapsed, 250) / 1000);
  syncScenery();
  syncPhase();

  const s = effects.shake;
  renderer.setShake(s ? (Math.random() * 2 - 1) * s : 0, s ? (Math.random() * 2 - 1) * s : 0);
  renderer.draw(grid, battle, effects);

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

  if (showFps && elapsed > 0) {
    fps += (1000 / elapsed - fps) * 0.1;
    hud.setFps(fps);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
