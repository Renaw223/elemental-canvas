import "./style.css";
import { CONFIG } from "./config";
import { Element, PAINTABLE, type ElementId } from "./core/elements";
import { Grid } from "./core/grid";
import { Rng } from "./core/rng";
import { Simulation } from "./core/simulation";
import { paintStroke } from "./game/brush";
import { Ink } from "./game/ink";
import { FixedStepper } from "./game/stepper";
import { Renderer } from "./gfx/renderer";
import { attachStrokeInput } from "./input/pointer";
import { Hud } from "./ui/hud";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const hudRoot = document.querySelector<HTMLElement>("#hud");
if (!canvas || !hudRoot) throw new Error("Missing #game or #hud in index.html");

const { width, height } = CONFIG.grid;
const grid = new Grid(width, height);
const sim = new Simulation(grid);
const renderer = new Renderer(canvas, width, height);
const stepper = new FixedStepper(CONFIG.loop.simHz, CONFIG.loop.maxCatchUpSteps);
const ink = new Ink();
const brushRng = new Rng(CONFIG.sim.seed + 1);

let selected: ElementId = Element.Fire;
const hud = new Hud(hudRoot, {
  onSelect: select,
  onClear: () => grid.clear(),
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
  const index = Number(e.key) - 1;
  const id = PAINTABLE[index];
  if (id !== undefined) select(id);
  else if (e.key === "c" || e.key === "C") grid.clear();
});

// Add ?debug to the address to show the frame rate (useful when testing on a phone).
const showFps = CONFIG.debug.showFps || new URLSearchParams(location.search).has("debug");
let fps = 60;
let lastTime = performance.now();

function frame(now: number): void {
  const elapsed = now - lastTime;
  lastTime = now;

  const steps = stepper.advance(elapsed);
  for (let i = 0; i < steps; i++) sim.step();
  sim.drainEvents(); // Nothing listens yet. Effects and sound will in a later step.

  ink.update(Math.min(elapsed, 250) / 1000);
  renderer.draw(grid);
  hud.setInk(ink.fraction);

  if (showFps && elapsed > 0) {
    fps += (1000 / elapsed - fps) * 0.1;
    hud.setFps(fps);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
