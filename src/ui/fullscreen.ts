/** Full screen for the whole page. Some browsers (iPhone Safari) do not offer it: then hide the button. */
export function fullscreenAvailable(): boolean {
  return document.fullscreenEnabled === true;
}

export function isFullscreen(): boolean {
  return document.fullscreenElement !== null;
}

/** Enters or leaves full screen. A refusal (blocked by the page that embeds the game) is ignored. */
export function toggleFullscreen(): void {
  if (!fullscreenAvailable()) return;
  const task = isFullscreen()
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  task.catch(() => {});
}
