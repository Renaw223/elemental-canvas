import { describe, expect, it } from "vitest";
import { recognizeShape, type Pt } from "../src/game/drawing/gesture";
import { SOLIDS, drawnSolid, type SolidKind } from "../src/game/drawing/solids";
import { strokeOf } from "../src/ui/shapepages";

/** The stroke of the picture, as a finger would report it: many points along its corners. */
function drawn(kind: SolidKind): Pt[] {
  const spots = strokeOf(kind);
  return spots.slice(1).flatMap(([x, y], i) => {
    const [fromX, fromY] = spots[i]!;
    const steps = Math.max(2, Math.round(Math.hypot(x - fromX, y - fromY)));
    return Array.from({ length: steps }, (_, k) => ({
      x: Math.round(60 + fromX + ((x - fromX) * k) / (steps - 1)),
      y: Math.round(50 + fromY + ((y - fromY) * k) / (steps - 1)),
    }));
  });
}

describe("the strokes on the Shapes screen", () => {
  const kinds = Object.keys(SOLIDS) as SolidKind[];

  it.each(kinds)("the game takes the stroke of the %s for what the screen says", (kind) => {
    const shape = recognizeShape(drawn(kind))?.shape;
    expect(shape).toBeDefined();
    expect(drawnSolid(shape!, kind === "slash", false)).toBe(kind);
  });

  it.each(kinds)("the stroke of the %s fits in its half of the window", (kind) => {
    for (const [x, y] of strokeOf(kind)) {
      expect(Math.abs(x)).toBeLessThanOrEqual(13);
      // A phone on its side shows 32 rows; the white start needs four over its middle.
      expect(Math.abs(y)).toBeLessThanOrEqual(12);
    }
  });
});
