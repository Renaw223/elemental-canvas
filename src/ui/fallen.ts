// What the screen after a lost fight shows: the hero alone in their land (see fallenland.ts), the title and
// a line or two in the dark sky beside them, and under those a stone in the grass with the numbers of
// the run and the ways on.

import type { CharacterId } from "../game/party/characters";
import type { Tone } from "../gfx/palette";
import { el } from "./dom";
import { ECLIPSE, VIEW, fallenScene } from "./fallenland";
import { onGrid, statTiles, type ResultsView } from "./results";
import { paintRain } from "./resultsstage";
import { grassTone, paintSlab } from "./storyground";

/** The gray that falls. */
const ASH: Tone = { main: 0x5b4d68, hi: 0x85758f, deep: 0x3b3048 };

/** The picture: everything in it is placed from the point between the hero's feet. */
function castOf(lead: CharacterId, tone: readonly number[]): HTMLElement {
  const cast = el("div", "fallen-cast");
  cast.setAttribute("aria-hidden", "true");
  const point = el("div", "fallen-point");
  const place = (canvas: HTMLCanvasElement, x: number, up: number): void => {
    onGrid(canvas).style.setProperty("--x", String(x - canvas.width / 2));
    canvas.style.setProperty("--up", String(up));
    point.append(canvas);
  };
  const { land, hero } = fallenScene(lead, tone);
  // The ash falls around the hero only: before the words it would look like dirt.
  const ash = paintRain([ASH], VIEW.x + 105, 260);
  ash.className = "fallen-ash";
  place(land, VIEW.w / 2 - VIEW.x, VIEW.feet - VIEW.floor);
  place(ash, ash.width / 2 - VIEW.x, 0);
  hero.forEach((canvas, k) => {
    canvas.classList.add("fallen-hero");
    canvas.classList.toggle("breathe", k === 1);
    place(canvas, 0, 0);
  });
  cast.append(point);
  return cast;
}

/** The stone behind the numbers. It is painted as large as the page makes it. */
function stoneOf(tone: readonly number[]): HTMLElement {
  const stone = el("div", "fallen-stone");
  const slab = el("canvas", "");
  stone.append(slab);
  new ResizeObserver(() => {
    const bit = parseFloat(getComputedStyle(stone).getPropertyValue("--bit"));
    const [w, h] = [stone.offsetWidth, stone.offsetHeight].map((v) => Math.round(v / bit));
    if (w && h) paintSlab(slab, w, h, ECLIPSE, tone, null);
  }).observe(stone);
  return stone;
}

/** Builds the middle of the screen after a loss. */
export function fallenContent(view: ResultsView): HTMLElement[] {
  const { backdrop, ground } = view.stage;
  const tone = grassTone(backdrop, ground, true);
  const say = el("div", "fallen-say");
  say.append(el("p", "fallen-note", view.note));
  if (view.words) say.append(el("p", "fallen-words", view.words));
  return [
    castOf(view.lead, tone),
    stoneOf(tone),
    el("div", "fallen-place", view.place),
    say,
    statTiles(view.stats, "fallen-stats"),
  ];
}
