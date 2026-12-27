// What the screen after a won fight shows between its title and its buttons: the place, the stars, the
// whole party cheering in the world they fought for, and a band with a line or two and the numbers of
// the run. World, stars and heroes share one pixel size (--px in style.css), so they read as one
// picture. After a loss it is another screen: see fallen.ts.

import type { CharacterId } from "../game/party/characters";
import { PARTY } from "../game/party/characters";
import { THEME, cssColor, type Tone } from "../gfx/palette";
import { cheerSprite, type Raised, type Step } from "./cheer";
import { el, spriteCopy } from "./dom";
import { paintRain, paintStage, sunEdge, type StageView } from "./resultsstage";
import { iconCanvas, type StatIcon } from "./staticons";
import { T } from "./strings";

export interface ResultStat {
  value: string;
  label: string;
  icon: StatIcon;
}

export interface ResultsView {
  title: string;
  /** The name of the level. */
  place: string;
  /** Stars won, 1 to 3, or null after a loss. */
  stars: number | null;
  /** The hero who was fighting: they stand in the middle. */
  lead: CharacterId;
  /** One line: what the next star asks for, or how far the fight went. */
  note: string;
  /** The closing words of the level, or the hint after a loss. */
  words: string;
  stats: readonly ResultStat[];
  /** The world behind the party. */
  stage: StageView;
}

/** The numbers of a run, ready to be shown side by side. */
export function resultStats(run: {
  clock: string;
  reactions: number;
  bursts: number;
  damage: number;
}): ResultStat[] {
  const n = (value: number): string => Math.round(value).toLocaleString("en-US");
  return [
    { value: run.clock, label: T.statTime, icon: "time" },
    { value: n(run.reactions), label: T.statReactions, icon: "reactions" },
    { value: n(run.bursts), label: T.statBursts, icon: "bursts" },
    { value: n(run.damage), label: T.statDamage, icon: "damage" },
  ];
}

/** The party with `lead` in the middle and the others in their usual order around them. */
export function lineUp(lead: CharacterId): CharacterId[] {
  const others = PARTY.map((c) => c.id).filter((id) => id !== lead);
  const half = Math.floor(others.length / 2);
  return [...others.slice(0, half), lead, ...others.slice(half)];
}

/**
 * Which facet of a five-pointed star the point (x, y) lies on, seen from its centre: 0 to 9
 * clockwise from the top, or -1 outside. The star is ten triangles that meet in the middle; each
 * goes from a tip (at `radius`) to the notch beside it.
 */
export function starFacet(x: number, y: number, radius: number): number {
  const step = Math.PI / 5;
  const angle = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
  const facet = Math.floor(angle / step) % 10;
  // The angle away from the nearest tip, 0 at the tip and `step` at the notch.
  const off = facet % 2 === 0 ? angle - facet * step : (facet + 1) * step - angle;
  const notch = radius * 0.46;
  // The outer edge is the line from the tip (radius, 0) to the notch; inside is left of it.
  const px = Math.hypot(x, y) * Math.cos(off);
  const py = Math.hypot(x, y) * Math.sin(off);
  const nx = notch * Math.cos(step);
  const ny = notch * Math.sin(step);
  return (nx - radius) * py - ny * (px - radius) >= 0 ? facet : -1;
}

/** Light on each facet, clockwise from the top: the light comes from the upper left. */
const FACET_LIGHT = [1, 0, 1, 0, 0, 0, 2, 1, 2, 1];

/** A star of gold, or a dark one, `radius` pixels from its middle to a tip. */
export function starCanvas(radius: number, won: boolean): HTMLCanvasElement {
  const size = radius * 2 + 3;
  const canvas = el("canvas", won ? "result-star won" : "result-star");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const shades = won
    ? [THEME.geo.deep, THEME.geo.main, THEME.geo.hi].map(cssColor)
    : ["#141a30", "#1b2340", "#232d4f"];
  const edge = won ? cssColor(THEME.ui.cream) : "#4d5478";
  const middle = radius + 1;
  const at = (x: number, y: number): number => starFacet(x - middle, y - middle - 1, radius);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const facet = at(x, y);
      if (facet < 0) continue;
      const rim = at(x - 1, y) < 0 || at(x + 1, y) < 0 || at(x, y - 1) < 0 || at(x, y + 1) < 0;
      ctx.fillStyle = rim ? edge : shades[FACET_LIGHT[facet]!]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

/** A canvas shown at `--px` screen pixels for each of its own. */
export function onGrid(canvas: HTMLCanvasElement): HTMLCanvasElement {
  canvas.classList.add("on-grid");
  canvas.style.setProperty("--w", String(canvas.width));
  canvas.style.setProperty("--h", String(canvas.height));
  return canvas;
}

function starRow(stars: number): HTMLElement {
  const row = el("div", "results-stars");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", T.starsWon(stars));
  [14, 19, 14].forEach((radius, i) => {
    const won = i < stars;
    const star = onGrid(starCanvas(radius, won));
    star.style.setProperty("--i", String(i));
    row.append(star);
  });
  return row;
}

/** The arms and legs at each place in the line: the five hold one chain of raised hands and dance. */
const POSES: readonly (readonly [Raised, Step])[] = [
  ["right", "left"],
  ["both", "wide"],
  ["both", "right"],
  ["both", "wide"],
  ["left", "right"],
];

function partyRow(lead: CharacterId): HTMLElement {
  const row = el("div", "results-party");
  row.setAttribute("aria-hidden", "true");
  lineUp(lead).forEach((id, i) => {
    const slot = el("div", id === lead ? "result-slot lead" : "result-slot");
    slot.style.setProperty("--i", String(i));
    const hero = spriteCopy(cheerSprite(id, ...POSES[i]!), "result-hero");
    slot.append(onGrid(sunEdge(hero, Math.sign(2 - i))));
    row.append(slot);
  });
  return row;
}

const toneOf = (id: CharacterId): Tone => PARTY.find((c) => c.id === id)!.tone;

/** The numbers of the run, each with its picture and its name. */
export function statTiles(list: readonly ResultStat[], className: string): HTMLElement {
  const stats = el("dl", className);
  for (const s of list) {
    const tile = el("div", "result-stat");
    tile.append(
      el("dt", "result-label", s.label),
      el("dd", "result-value", s.value),
      iconCanvas(s.icon),
    );
    stats.append(tile);
  }
  return stats;
}

/** Builds the middle of the screen after a win. */
export function resultsContent(view: ResultsView, stars: number): HTMLElement[] {
  const cast = el("div", "results-cast");
  const { scene, earth, grass } = paintStage(view.stage, "won");
  const world = el("div", "results-world");
  world.append(onGrid(scene));
  const tones = lineUp(view.lead).map(toneOf);
  world.append(onGrid(paintRain(tones, scene.width, 260)));
  cast.append(world, starRow(stars));
  const front = el("div", "results-front");
  front.append(onGrid(grass));
  cast.append(partyRow(view.lead), front);
  const ground = el("div", "results-earth");
  ground.append(onGrid(earth));

  const say = el("div", "results-say");
  say.append(el("div", "results-place", view.place), el("p", "results-note", view.note));
  if (view.words) say.append(el("p", "results-words", view.words));

  return [cast, ground, say, statTiles(view.stats, "results-stats")];
}
