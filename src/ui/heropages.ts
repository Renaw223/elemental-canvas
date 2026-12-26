// The Heroes screen: one hero at a time, drawn large on a canvas painted in their element, with what
// they do in a frame beside them. Five portraits turn the pages.

import { PARTY, type Character, type CharacterId } from "../game/party/characters";
import { drawPortrait } from "../gfx/heroes";
import { THEME, cssColor } from "../gfx/palette";
import { el } from "./dom";
import { ARMS } from "./heroarms";
import { heroFrame } from "./heroframe";
import { FIGURE, weaponPoint } from "./herofigure";
import { heroView, paintAll } from "./heroland";
import { pixelIcon, type IconName } from "./herostage";
import { personOf } from "./storystage";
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

function figure(c: Character): HTMLElement {
  const box = el("div", "hero-stage");
  box.setAttribute("aria-hidden", "true");
  const { land, body } = heroView(c.id, c.tone);
  box.append(land, ...body);
  return box;
}

/** One thing a hero can do. `key` is the key that does it, if there is one. */
function ability(
  c: Character,
  picture: IconName,
  kind: string,
  text: string,
  more?: { key: string; name: string; cost: string },
): HTMLElement {
  const row = el("div", more ? "hero-ability" : "hero-ability small");
  const tile = el("div", "hero-tile");
  tile.append(pixelIcon(picture, c.tone));
  if (more) tile.append(el("span", "hero-key", more.key));
  const head = el("div", "hero-ability-head");
  if (more) head.append(el("span", "hero-ability-name", more.name));
  head.append(el("span", "hero-kind", kind));
  if (more) head.append(el("span", "hero-cost", more.cost));
  const words = el("div", "hero-ability-words");
  words.append(head, el("p", "hero-ability-text", text));
  row.append(tile, words);
  return row;
}

function heroPage(c: Character): HTMLElement[] {
  const words = el("div", "hero-words");
  const name = el("div", "hero-name", c.name);
  name.append(el("span", "hero-element", c.elementName));
  const banner = el("div", "hero-banner");
  banner.append(name, el("p", "hero-role", c.role));
  const small = el("div", "hero-smaller");
  small.append(
    ability(c, "charge", T.guideCharge, c.chargeText),
    ability(c, "brush", T.guideDrawing, c.perk.text),
  );
  const { frame, band } = heroFrame(c.id, c.tone);
  words.style.setProperty("--frame", frame);
  words.style.setProperty("--band", band);
  words.append(
    banner,
    ability(c, c.id, T.guideSkill, c.skillText, {
      key: "E",
      name: c.skillName,
      cost: T.guideSeconds(c.skillCooldownSec),
    }),
    ability(c, "burst", T.guideBurst, c.burstText, {
      key: "Q",
      name: c.burstName,
      cost: T.guideEnergy(c.burstCost),
    }),
    small,
  );
  return [figure(c), words];
}

/** The rows a hero fills, up to the tip of the weapon if that is higher than the head. */
export function rowsOf(id: CharacterId): number {
  const tips = ARMS[id].flatMap(([, ...shape]) => shape.map((p) => weaponPoint(id, p)[1]));
  return Math.max(personOf(id).height, Math.ceil(FIGURE.h - Math.min(...tips)));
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
    page.style.setProperty("--rows", String(rowsOf(c.id)));
    page.replaceChildren(...heroPage(c));
    // Then the land behind the hero, and while the page is read the other heroes.
    paintAll([c, ...PARTY.filter((other) => other !== c)], () => page.isConnected);
  };
  tabs.append(...buttons);
  turnTo(0);
  return [tabs, page];
}
