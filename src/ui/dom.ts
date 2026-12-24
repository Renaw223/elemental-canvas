// Small helpers for building the interface.

/** A new element with a class, and text if there is any. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A copy of a sprite for the page. Sprites are shared with the field, so they never leave it. */
export function spriteCopy(sprite: HTMLCanvasElement, className: string): HTMLCanvasElement {
  const copy = el("canvas", className);
  copy.width = sprite.width;
  copy.height = sprite.height;
  copy.getContext("2d")?.drawImage(sprite, 0, 0);
  return copy;
}
