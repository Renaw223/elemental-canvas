/**
 * A thumb joystick for phones: push left or right to walk, push up to jump. It is its own element
 * with its own pointer, so one thumb can walk while the other paints on the battlefield.
 */
export class Joystick {
  readonly element: HTMLElement;
  /** -1 left, 0 centered, 1 right. */
  dir: -1 | 0 | 1 = 0;
  private jumpQueued = false;
  private jumpLatched = false;
  private pointer: number | null = null;
  private readonly knob: HTMLElement;

  constructor() {
    this.element = document.createElement("div");
    this.element.className = "joystick";
    this.element.setAttribute("aria-label", "Move: push left or right, up to jump");
    this.knob = document.createElement("div");
    this.knob.className = "joystick-knob";
    this.element.append(this.knob);

    const el = this.element;
    el.addEventListener("pointerdown", (e) => {
      // A new touch always takes over: the last one may have ended unseen (the stick was hidden).
      this.pointer = e.pointerId;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // A pointer that is already gone cannot be captured; the stick still works without it.
      }
      this.update(e);
      e.preventDefault();
    });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerId === this.pointer) this.update(e);
    });
    const release = (e: PointerEvent): void => {
      if (e.pointerId !== this.pointer) return;
      this.pointer = null;
      this.reset();
    };
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("lostpointercapture", release);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** True once per upward push; reading it clears it. */
  takeJump(): boolean {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }

  /** Lets go of the stick (for example when the game pauses). */
  reset(): void {
    this.pointer = null;
    this.dir = 0;
    this.jumpLatched = false;
    this.knob.style.transform = "translate(0px, 0px)";
  }

  private update(e: PointerEvent): void {
    const box = this.element.getBoundingClientRect();
    const radius = box.width / 2;
    let dx = (e.clientX - (box.left + radius)) / radius;
    let dy = (e.clientY - (box.top + radius)) / radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    // The knob follows the thumb, but stays inside the ring.
    const travel = radius * 0.55;
    this.knob.style.transform = `translate(${(dx * travel).toFixed(1)}px, ${(dy * travel).toFixed(1)}px)`;
    this.dir = dx > 0.3 ? 1 : dx < -0.3 ? -1 : 0;
    if (dy < -0.55 && !this.jumpLatched) {
      this.jumpLatched = true;
      this.jumpQueued = true;
    } else if (dy > -0.3) {
      this.jumpLatched = false;
    }
  }
}
