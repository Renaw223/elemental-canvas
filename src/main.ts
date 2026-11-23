import "./style.css";
import { CONFIG } from "./config";
import { Element, PAINTABLE, type ElementId } from "./core/elements";
import { Grid } from "./core/grid";
import { Rng } from "./core/rng";
import { Simulation } from "./core/simulation";
import { Battle, type Phase } from "./game/battle";
import { paintStroke } from "./game/brush";
import { Ink } from "./game/ink";
import { FixedStepper } from "./game/stepper";
import { Renderer } from "./gfx/renderer";
import { attachStrokeInput } from "./input/pointer";
import { T } from "./ui/strings";
import { Hud } from "./ui/hud";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const hudRoot = document.querySelector<HTMLElement>("#hud");
if (!canvas || !hudRoot) throw new Error("Missing #game or #hud in index.html");

const { width, height } = CONFIG.grid;
const grid = new Grid(width, height);
const sim = new Simulation(grid);
const battle = new Battle(grid);
const renderer = new Renderer(canvas, width, height);
const stepper = new FixedStepper(CONFIG.loop.simHz, CONFIG.loop.maxCatchUpSteps);
const ink = new Ink();
const brushRng = new Rng(CONFIG.sim.seed + 1);

let selected: ElementId = Element.Fire;
const hud = new Hud(hudRoot, {
  onSelect: select,
  onClear: () => battle.clearField(),
});
function select(id: ElementId): void {
  selected = id;
  hud.setSelected(id);
}
select(selected);

attachStrokeInput(canvas, width, height, {
  onStroke: (x0, y0, x1, y1) => paintStroke(grid, brushRng, selected, x0, y0, x1, y1, ink),
});

// Desktop shortcuts: 1-4 pick an element, C clears the field.
window.addEventListener("keydown", (e) => {
  const id = PAINTABLE[Number(e.key) - 1];
  if (id !== undefined) select(id);
  else if (e.key === "c" || e.key === "C") battle.clearField();
});

/** Shows the right panel when the battle phase changes. */
let shownPhase: Phase | null = null;
function syncPanel(): void {
  if (battle.phase === shownPhase) return;
  shownPhase = battle.phase;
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

// Add ?debug to the address to show the frame rate (useful when testing on a phone).
const showFps = CONFIG.debug.showFps || new URLSearchParams(location.search).has("debug");
let fps = 60;
let lastTime = performance.now();

function frame(now: number): void {
  const elapsed = now - lastTime;
  lastTime = now;

  const steps = stepper.advance(elapsed);
  for (let i = 0; i < steps; i++) {
    sim.step();
    battle.update(sim.drainEvents());
  }
  battle.drainEvents(); // Nothing listens yet. Effects and sound will in a later step.

  ink.update(Math.min(elapsed, 250) / 1000);
  renderer.draw(grid, battle);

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
  syncPanel();

  if (showFps && elapsed > 0) {
    fps += (1000 / elapsed - fps) * 0.1;
    hud.setFps(fps);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
