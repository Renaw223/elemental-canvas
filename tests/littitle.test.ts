import { describe, expect, it } from "vitest";
import { setLine } from "../src/ui/littitle";
import { WRITES, buildFace } from "../src/ui/pixelface";
import { T } from "../src/ui/strings";

/** The width of a line in the built bold face, read back from its table of advances. */
function wideInFace(words: string): number {
  const face = new DataView(buildFace(true));
  const tables = face.getUint16(4);
  let hmtx = 0;
  for (let i = 0; i < tables; i++) {
    const at = 12 + i * 16;
    const tag = [0, 1, 2, 3].map((k) => String.fromCharCode(face.getUint8(at + k))).join("");
    if (tag === "hmtx") hmtx = face.getUint32(at + 8);
  }
  const chars = [...WRITES].sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0));
  return [...words].reduce(
    (sum, c) => sum + face.getUint16(hmtx + (chars.indexOf(c) + 1) * 4) / 64,
    0,
  );
}

describe("The painted titles", () => {
  it("cover the words exactly: as wide as the same words in the typeface", () => {
    for (const words of [T.levelsTitle, T.guideTitle]) {
      expect(setLine(words).wide).toBe(wideInFace(words));
      for (const c of words) expect(WRITES).toContain(c);
    }
  });

  it("keep their ink inside the line", () => {
    const { boxes, wide } = setLine(T.levelsTitle);
    expect(Math.min(...boxes.map((b) => b.x))).toBe(0);
    expect(Math.max(...boxes.map((b) => b.x + b.w))).toBeLessThan(wide);
    // Ten rows of capitals and at most four below the line.
    expect(Math.max(...boxes.map((b) => b.y + b.h))).toBeLessThanOrEqual(14);
  });
});
