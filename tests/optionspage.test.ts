import { describe, expect, it } from "vitest";
import { keysOf } from "../src/ui/optionspage";
import { iconRows } from "../src/ui/staticons";
import { T } from "../src/ui/strings";

const caps = (line: string): string[] =>
  keysOf(line)
    .filter((part) => part.key)
    .map((part) => part.text);

describe("the keys on the Options screen", () => {
  it("sets every key on a cap of its own, and the words between them as words", () => {
    expect(T.controls.map(([, line]) => caps(line))).toEqual([
      ["A", "D", "W", "Space"],
      ["1", "5"],
      ["E", "Q"],
      ["R", "Shift"],
      ["P", "Esc"],
    ]);
  });

  it("loses none of the words", () => {
    for (const [, line] of T.controls) {
      const said = keysOf(line).map((part) => part.text);
      expect(said.join(" ").replace(/ ,/g, ",")).toBe(line);
    }
  });

  it.each(["music", "effects"] as const)("the picture of the %s is eleven by eleven", (icon) => {
    const rows = iconRows(icon);
    expect(rows).toHaveLength(11);
    for (const row of rows) expect(row).toHaveLength(11);
  });
});
