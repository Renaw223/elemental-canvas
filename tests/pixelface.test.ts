import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GLYPH_CODE, WRITES, buildFace, embolden, glyphRows, inkBoxes } from "../src/ui/pixelface";

describe("pixel typeface", () => {
  it("draws every glyph on an even grid that fits the em", () => {
    for (const [char, code] of Object.entries(GLYPH_CODE)) {
      const rows = glyphRows(code);
      expect(new Set(rows.map((r) => r.length)).size, char).toBe(1);
      expect(rows.join(""), char).toMatch(/^[#.]+$/);
      expect(rows.length, char).toBeLessThanOrEqual(14);
      if (/[A-Z0-9]/.test(char)) expect(rows.length, char).toBe(10);
    }
  });

  it("covers the ink with rectangles, each pixel once", () => {
    for (const code of Object.values(GLYPH_CODE)) {
      for (const rows of [glyphRows(code), embolden(glyphRows(code))]) {
        const seen = rows.map((r) => [...r].map(() => 0));
        for (const b of inkBoxes(rows))
          for (let y = b.y; y < b.y + b.h; y++)
            for (let x = b.x; x < b.x + b.w; x++) seen[y]![x]!++;
        expect(seen.map((r) => r.map((n) => (n ? "#" : ".")).join(""))).toEqual(rows);
        expect(Math.max(...seen.flat())).toBeLessThanOrEqual(1);
      }
    }
  });

  it("can write every letter, digit and mark of the game's words", () => {
    const files = [
      "src/ui/strings.ts",
      ...readdirSync("src/game", { recursive: true, encoding: "utf8" })
        .filter((f) => /(levels|script|characters)\.ts$/.test(f))
        .map((f) => `src/game/${f}`),
    ];
    expect(files.length).toBeGreaterThan(2);
    const missing = new Set<string>();
    for (const file of files)
      for (const [, , words] of readFileSync(file, "utf8").matchAll(
        /(["`])((?:(?!\1)[^\\\n])*)\1/g,
      ))
        for (const char of words!.replace(/\$\{[^}]*\}/g, ""))
          if (!WRITES.includes(char) && !"★☆_[]{}|#$*\\".includes(char)) missing.add(char);
    expect([...missing]).toEqual([]);
  });

  it("builds a TrueType file with every table in place", () => {
    for (const bold of [false, true]) {
      const view = new DataView(buildFace(bold));
      expect(view.getUint32(0)).toBe(0x10000);
      const tags: string[] = [];
      for (let i = 0; i < view.getUint16(4); i++) {
        const at = 12 + i * 16;
        tags.push(String.fromCharCode(...[0, 1, 2, 3].map((k) => view.getUint8(at + k))));
        const end = view.getUint32(at + 8) + view.getUint32(at + 12);
        expect(end).toBeLessThanOrEqual(view.byteLength);
      }
      expect(tags).toEqual(
        ["OS/2", "cmap", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "name", "post"].sort(),
      );
    }
  });
});
