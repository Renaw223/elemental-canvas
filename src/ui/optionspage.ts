import { el } from "./dom";
import { lightBy } from "./journey";
import { iconCanvas, type StatIcon } from "./staticons";
import { T } from "./strings";

export interface OptionsView {
  /** 0..1 */
  music: number;
  /** 0..1 */
  effects: number;
  fullscreenAvailable: boolean;
  fullscreen: boolean;
  onMusic(value: number): void;
  onEffects(value: number): void;
  onFullscreen(): void;
}

/** The words of a line of keys, taken apart: what stands on a key, and the words in between. */
export const keysOf = (line: string): { key: boolean; text: string }[] =>
  (line.match(/[^\s,]+|,/g) ?? []).map((text) => ({
    key: ![",", "or", "to"].includes(text),
    text,
  }));

/** One volume: its picture, its name, a gauge of ten cells to pull, and the number. */
function gauge(
  icon: StatIcon,
  label: string,
  value: number,
  onInput: (v: number) => void,
): HTMLElement {
  const row = el("label", "option-row");
  const input = el("input", "option-gauge");
  const number = el("span", "option-number");
  number.setAttribute("aria-hidden", "true");
  input.type = "range";
  input.min = "0";
  input.max = "100";
  input.value = String(Math.round(value * 100));
  input.setAttribute("aria-label", label);
  const show = (): void => {
    input.style.setProperty("--at", String(Number(input.value) / 100));
    number.textContent = input.value;
  };
  show();
  input.addEventListener("input", () => {
    show();
    onInput(Number(input.value) / 100);
  });
  row.append(iconCanvas(icon, "option-icon"), el("span", "option-name", label), number, input);
  return row;
}

function card(title: string, name: string, rows: readonly HTMLElement[]): HTMLElement {
  const box = el("section", `option-card ${name}`);
  box.append(el("h2", "option-title", title), ...rows);
  return box;
}

/** What each key does, with the keys as they lie on the keyboard. */
function keyRow(label: string, line: string): HTMLElement {
  const row = el("p", "option-keys");
  const keys = el("span", "key-line");
  for (const { key, text } of keysOf(line)) keys.append(el(key ? "kbd" : "span", "", text), " ");
  row.append(el("span", "option-name", label), " ", keys);
  return row;
}

/** Two cards side by side, the sound and the keys, in the light of the level the party stands in. */
export function optionParts(view: OptionsView, light: number): HTMLElement[] {
  const cards = [
    card(T.soundTitle, "sound", [
      gauge("music", T.music, view.music, view.onMusic),
      gauge("effects", T.effects, view.effects, view.onEffects),
    ]),
    card(
      T.controlsTitle,
      "keys",
      T.controls.map(([label, line]) => keyRow(label, line)),
    ),
  ];
  for (const box of cards) lightBy(light, box);
  if (!view.fullscreenAvailable) return cards;
  const full = el(
    "button",
    "panel-secondary option-full",
    view.fullscreen ? T.exitFullscreen : T.fullscreen,
  );
  full.type = "button";
  full.addEventListener("click", () => {
    view.onFullscreen();
    full.textContent = document.fullscreenElement ? T.fullscreen : T.exitFullscreen;
  });
  return [...cards, full];
}
