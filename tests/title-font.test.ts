import { describe, expect, it } from "vitest";
import { TITLE_HEIGHT, drawTitle, titleWidth } from "../src/gfx/font";

/** A context that only notes where pixels were filled, in canvas pixels (one cell is 4). */
function recorder(): { ctx: CanvasRenderingContext2D; rects: number[][] } {
  const rects: number[][] = [];
  const ctx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push([x * 4, y * 4, w * 4, h * 4]);
    },
  } as unknown as CanvasRenderingContext2D;
  return { ctx, rects };
}

describe("Title font", () => {
  it("draws every capital and digit inside its box, with an edge of one pixel", () => {
    for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
      const { ctx, rects } = recorder();
      const px = 3;
      drawTitle(ctx, ch, 40, 20, px, 4, "#fff");
      expect(rects.length, ch).toBeGreaterThan(0);
      const w = titleWidth(ch, px);
      for (const [x, y, rw, rh] of rects) {
        expect(x, ch).toBeGreaterThanOrEqual(40 - 1);
        expect(x! + rw!, ch).toBeLessThanOrEqual(40 + w + 1);
        expect(y, ch).toBeGreaterThanOrEqual(20 - 1);
        expect(y! + rh!, ch).toBeLessThanOrEqual(20 + TITLE_HEIGHT * px + 1);
      }
    }
  });

  it("letters are as wide as their ink", () => {
    expect(titleWidth("I", 1)).toBeLessThan(titleWidth("M", 1));
    expect(titleWidth("", 2)).toBe(0);
    expect(titleWidth("AB", 2)).toBe(titleWidth("A", 2) + 2 + titleWidth("B", 2));
  });
});
