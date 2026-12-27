import { describe, expect, it } from "vitest";
import { PARTY } from "../src/game/party/characters";
import { GLYPH_CODE } from "../src/ui/pixelface";
import { SIGNS, SIZES, TAGS, filled, leftOf, pictureRows } from "../src/ui/fightbar";

describe("The controls of a fight", () => {
  it("shows an empty bar only at nothing and a full one only at all", () => {
    expect(filled(0, 20)).toBe(0);
    expect(filled(0.001, 20)).toBe(1);
    expect(filled(0.5, 20)).toBe(10);
    expect(filled(0.999, 20)).toBe(19);
    expect(filled(1, 20)).toBe(20);
    expect(filled(-1, 20)).toBe(0);
    expect(filled(2, 20)).toBe(20);
  });

  it("draws every picture on a square grid", () => {
    const names = ["burst", "shield", "clear", "pause", "sound", "mute"] as const;
    for (const name of [...names, ...PARTY.map((c) => c.id)]) {
      const rows = pictureRows(name);
      expect(rows.length, name).toBe(12);
      for (const row of rows) expect(row.length, `${name}: ${row}`).toBe(12);
    }
    for (const [id, sign] of Object.entries(SIGNS)) {
      const rows = sign.split("|");
      expect(rows.length, id).toBe(7);
      for (const row of rows) expect(row.length, `${id}: ${row}`).toBe(7);
    }
  });

  it("writes what is left without promising ink or taking the last of the shrine", () => {
    expect(leftOf("shrine", 0.0004, 200)).toBe(1);
    expect(leftOf("shrine", 0, 200)).toBe(0);
    expect(leftOf("shrine", 0.63, 200)).toBe(126);
    expect(leftOf("ink", 35.9 / 240, 240)).toBe(35);
    expect(leftOf("ink", 104 / 240, 240)).toBe(104);
    expect(leftOf("ink", 1, 240)).toBe(240);
  });

  it("has a tag for every key and a digit for every second", () => {
    const keys = [...PARTY.map((_, i) => String(i + 1)), "Q", "E", "R"];
    for (const key of keys) {
      const rows = TAGS[key]!.split("|");
      expect(rows.length, key).toBe(5);
      for (const row of rows) expect(row.length, key).toBe(rows[0]!.length);
    }
    for (const digit of "0123456789") expect(GLYPH_CODE[digit], digit).toBeTruthy();
  });

  it("gives a thumb at least 44 px on a touch screen", () => {
    // One painted pixel is two pixels of the page there.
    const { bench, tile, burst, skill, parry, corner } = SIZES.touch;
    for (const size of [bench, tile, burst, skill, parry, corner])
      expect(size * 2).toBeGreaterThanOrEqual(44);
    // The burst is the largest: it is the one to find without looking.
    expect(burst).toBeGreaterThan(skill);
    expect(skill).toBeGreaterThan(parry);
  });
});
