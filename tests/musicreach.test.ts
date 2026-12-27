import { describe, expect, it } from "vitest";
import { reachAhead } from "../src/audio/music";

describe("reachAhead", () => {
  it("keeps the short reach on a smooth page", () => {
    let reach = 0.3;
    for (let i = 0; i < 100; i++) reach = reachAhead(0.05, reach);
    expect(reach).toBe(0.3);
  });

  it("reaches further once the page stumbles, but never too far", () => {
    expect(reachAhead(0.2, 0.3)).toBeCloseTo(0.6);
    expect(reachAhead(2, 0.3)).toBe(0.7);
  });

  it("comes back to the short reach within some seconds", () => {
    let reach = reachAhead(1, 0.3);
    for (let i = 0; i < 100; i++) reach = reachAhead(0.05, reach); // five seconds
    expect(reach).toBe(0.3);
  });
});
