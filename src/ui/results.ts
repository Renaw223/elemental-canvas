// What the screen after a fight shows between its title and its buttons: the place, the stars, the
// whole party cheering (or on its knees after a loss), a line or two, and the numbers of the run.
// Stars and heroes are drawn at the same pixel size, so they read as one picture.

import type { CharacterId } from "../game/party/characters";
import { PARTY } from "../game/party/characters";
import { heroSprite } from "../gfx/heroes";
import { THEME, cssColor } from "../gfx/palette";
import { T } from "./strings";

export interface ResultStat {
  value: string;
  label: string;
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
    { value: run.clock, label: T.statTime },
    { value: n(run.reactions), label: T.statReactions },
    { value: n(run.bursts), label: T.statBursts },
    { value: n(run.damage), label: T.statDamage },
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

function starCanvas(radius: number, won: boolean): HTMLCanvasElement {
  const size = radius * 2 + 3;
  const canvas = document.createElement("canvas");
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

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A canvas drawn at two screen pixels for each of its own. */
function atTwo(canvas: HTMLCanvasElement, className: string): HTMLCanvasElement {
  canvas.className = className;
  canvas.style.width = `${canvas.width * 2}px`;
  canvas.style.height = `${canvas.height * 2}px`;
  return canvas;
}

function starRow(stars: number): HTMLElement {
  const row = el("div", "results-stars");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", T.starsWon(stars));
  [18, 23, 18].forEach((radius, i) => {
    const won = i < stars;
    const star = atTwo(starCanvas(radius, won), won ? "result-star won" : "result-star");
    star.style.setProperty("--i", String(i));
    row.append(star);
  });
  return row;
}

function partyRow(lead: CharacterId, won: boolean): HTMLElement {
  const row = el("div", won ? "results-party" : "results-party fallen");
  row.setAttribute("aria-hidden", "true");
  lineUp(lead).forEach((id, i) => {
    // The sprites are shared with the field, so each one is copied before it is placed here.
    const sprite = heroSprite(id, false, 0, 0, won ? "cheer" : "kneel");
    const copy = document.createElement("canvas");
    copy.width = sprite.width;
    copy.height = sprite.height;
    copy.getContext("2d")?.drawImage(sprite, 0, 0);
    const hero = atTwo(copy, id === lead ? "result-hero lead" : "result-hero");
    hero.style.setProperty("--i", String(i));
    row.append(hero);
  });
  return row;
}

/** Builds the middle of the results screen. */
export function resultsContent(view: ResultsView): HTMLElement[] {
  const stats = el("dl", "results-stats");
  for (const s of view.stats) {
    const tile = el("div", "result-stat");
    tile.append(el("dt", "result-label", s.label), el("dd", "result-value", s.value));
    stats.append(tile);
  }
  const cast = el("div", "results-cast");
  if (view.stars !== null) cast.append(starRow(view.stars));
  cast.append(partyRow(view.lead, view.stars !== null));
  const nodes = [el("div", "results-place", view.place), cast, el("p", "results-note", view.note)];
  if (view.words) nodes.push(el("p", "results-words", view.words));
  nodes.push(stats);
  return nodes;
}
