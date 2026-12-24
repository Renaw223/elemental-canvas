// The Heroes screen: one hero at a time, drawn large in front of a ring painted in their element, with
// what they do beside them. Five portraits on top turn the pages.

import { PARTY, type Character } from "../game/party/characters";
import { drawPortrait, heroSprite } from "../gfx/heroes";
import { THEME, cssColor } from "../gfx/palette";
import { brushStroke } from "../gfx/titleart";
import { el, spriteCopy } from "./dom";
import { T } from "./strings";

/** The head and shoulders of a hero on their element's color. */
export function portraitCanvas(c: Character, className: string): HTMLCanvasElement {
  const canvas = el("canvas", className);
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = cssColor(THEME.ui.navy);
    ctx.fillRect(0, 0, 48, 48);
    ctx.fillStyle = cssColor(c.tone.deep);
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 24, 48, 24);
    ctx.globalAlpha = 1;
    drawPortrait(ctx, c.id, 0, 2, 48);
  }
  return canvas;
}

const RING = 88;

/**
 * A circle painted in one sweep of the brush, in the hero's colors and at their pixel size. The
 * stroke of the title (`brushStroke`) is bent around the centre: `u` runs along the circle and `v`
 * across it, and the brush gets thinner as it runs out of paint.
 */
function ringCanvas(c: Character): HTMLCanvasElement {
  const canvas = el("canvas", "hero-ring");
  canvas.width = RING;
  canvas.height = RING;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const middle = (RING - 1) / 2;
  const turn = Math.PI * 2;
  for (let y = 0; y < RING; y++) {
    for (let x = 0; x < RING; x++) {
      const dx = x - middle;
      const dy = y - middle;
      // The sweep starts at the upper right and goes clockwise.
      const u = ((Math.atan2(dy, dx) + turn * 1.12) % turn) / turn;
      const width = 17 - 9 * u;
      const v = (Math.hypot(dx, dy) - (35 - width / 2)) / width;
      if (v < 0 || v >= 1) continue;
      const paint = brushStroke(u, v);
      if (paint <= 0) continue;
      // Each bristle runs from the light tone to the deep one at a point of its own.
      const bristle = (Math.floor(v * 14) * 5) % 7;
      const tone =
        bristle === 3 && u < 0.4 ? c.tone.hi : u < 0.4 + bristle * 0.05 ? c.tone.main : c.tone.deep;
      ctx.globalAlpha = Math.min(1, 0.25 + paint * 0.75);
      ctx.fillStyle = cssColor(tone);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

function figure(c: Character): HTMLElement {
  const box = el("div", "hero-figure");
  box.setAttribute("aria-hidden", "true");
  box.append(
    ringCanvas(c),
    spriteCopy(heroSprite(c.id, true, 0), "hero-body"),
    spriteCopy(heroSprite(c.id, true, 1), "hero-body breathe"),
  );
  return box;
}

/** One thing a hero can do. `key` is the key that does it, if there is one. */
function ability(kind: string, key: string, name: string, cost: string, text: string) {
  const row = el("div", "hero-ability");
  const head = el("div", "hero-ability-head");
  head.append(el("span", "hero-kind", kind));
  if (name) head.append(el("span", "hero-ability-name", name));
  if (cost) head.append(el("span", "hero-cost", cost));
  const words = el("div", "hero-ability-words");
  words.append(head, el("p", "hero-ability-text", text));
  row.append(el("span", "hero-key", key), words);
  return row;
}

function heroPage(c: Character): HTMLElement[] {
  const words = el("div", "hero-words");
  const name = el("div", "hero-name", c.name);
  name.append(el("span", "hero-element", c.elementName));
  words.append(
    name,
    el("p", "hero-role", c.role),
    ability(T.guideSkill, "E", c.skillName, T.guideSeconds(c.skillCooldownSec), c.skillText),
    ability(T.guideBurst, "Q", c.burstName, T.guideEnergy(c.burstCost), c.burstText),
    ability(T.guideCharge, "", "", "", c.chargeText),
    ability(T.guideDrawing, "", "", "", c.perk.text),
  );
  return [figure(c), words];
}

/** The tabs and the page under them. Moving the focus along the tabs turns the pages too. */
export function heroPages(): HTMLElement[] {
  const tabs = el("div", "hero-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", T.guideTitle);
  const page = el("div", "hero-page");
  page.setAttribute("role", "tabpanel");
  let shown = -1;
  const buttons = PARTY.map((c, i) => {
    const tab = el("button", "hero-tab");
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.style.setProperty("--tone", cssColor(c.tone.main));
    tab.append(portraitCanvas(c, "hero-tab-face"), el("span", "hero-tab-name", c.name));
    const show = (): void => turnTo(i);
    tab.addEventListener("click", show);
    tab.addEventListener("focus", show);
    return tab;
  });
  const turnTo = (i: number): void => {
    if (i === shown) return;
    shown = i;
    const c = PARTY[i]!;
    buttons.forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
    page.setAttribute("aria-label", c.name);
    page.style.setProperty("--tone", cssColor(c.tone.main));
    page.style.setProperty("--tone-hi", cssColor(c.tone.hi));
    page.replaceChildren(...heroPage(c));
  };
  tabs.append(...buttons);
  turnTo(0);
  return [tabs, page];
}
