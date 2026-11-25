export interface StrokeHandlers {
  /** A line segment in grid coordinates. A single tap gives a segment with equal ends. */
  onStroke(x0: number, y0: number, x1: number, y1: number): void;
  /** Where a mouse points (grid cells), or null when it leaves. Touch has no hover. */
  onHover?(cell: { x: number; y: number } | null): void;
  /** The finger or mouse button came up, so the stroke is complete. */
  onStrokeEnd?(): void;
}

/**
 * Turns mouse, touch, and pen input into strokes in grid coordinates.
 * Only the first pointer paints, so a second finger or a palm does not draw stray lines.
 * Returns a function that removes the listeners.
 */
export function attachStrokeInput(
  canvas: HTMLCanvasElement,
  gridWidth: number,
  gridHeight: number,
  handlers: StrokeHandlers,
): () => void {
  let activeId: number | null = null;
  let lastX = 0;
  let lastY = 0;

  const toGrid = (clientX: number, clientY: number): [number, number] => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((clientX - rect.left) / rect.width) * gridWidth);
    const y = Math.floor(((clientY - rect.top) / rect.height) * gridHeight);
    return [Math.min(gridWidth - 1, Math.max(0, x)), Math.min(gridHeight - 1, Math.max(0, y))];
  };

  const down = (e: PointerEvent) => {
    if (activeId !== null) return;
    activeId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    [lastX, lastY] = toGrid(e.clientX, e.clientY);
    handlers.onStroke(lastX, lastY, lastX, lastY);
    e.preventDefault();
  };

  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && handlers.onHover) {
      const [x, y] = toGrid(e.clientX, e.clientY);
      handlers.onHover({ x, y });
    }
    if (e.pointerId !== activeId) return;
    // Fast swipes arrive as several samples per event; using all of them keeps the line smooth.
    const samples = e.getCoalescedEvents?.() ?? [];
    for (const s of samples.length > 0 ? samples : [e]) {
      const [x, y] = toGrid(s.clientX, s.clientY);
      if (x === lastX && y === lastY) continue;
      handlers.onStroke(lastX, lastY, x, y);
      lastX = x;
      lastY = y;
    }
    e.preventDefault();
  };

  const up = (e: PointerEvent) => {
    if (e.pointerId !== activeId) return;
    activeId = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    handlers.onStrokeEnd?.();
  };

  const noMenu = (e: Event) => e.preventDefault();
  const leave = () => handlers.onHover?.(null);

  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("contextmenu", noMenu);

  return () => {
    canvas.removeEventListener("pointerleave", leave);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("contextmenu", noMenu);
  };
}
