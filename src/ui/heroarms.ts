// The weapons of the Heroes screen, drawn larger in detail than in the fight: lying along the x axis
// with the hand at the origin, in pixels of the hero. Poles are long enough to stand on the ground.

import type { CharacterId } from "../game/party/characters";
import { THEME, cssColor } from "../gfx/palette";
import { box, disc, type Part } from "../gfx/weaponfx";

const BRASS = "#c88a34";
const BRASS_HI = "#ffdf9a";
const BRASS_LOW = "#7d4a1f";
const tone = (id: CharacterId, k: "main" | "hi" | "deep"): string => cssColor(THEME[id][k]);

/** How far the poles reach below the hand. */
export const POLE = 54;

/** A round pole from its foot to `to`: lit, plain and dark along its length, bound twice. */
const pole = (to: number, hi: string, main: string, low: string): Part[] => [
  [main, ...box(-POLE, -1, to, 1)],
  [hi, [-POLE, -1], [to, -1]],
  [low, [-POLE, 1], [to, 1]],
  [BRASS, ...box(-POLE, -2, -POLE + 5, 2)],
  [BRASS_HI, [-POLE, -2], [-POLE + 5, -2]],
  [BRASS_LOW, [-POLE, 2], [-POLE + 5, 2]],
  ...[-24, 12].flatMap((x): Part[] => [
    [BRASS, ...box(x, -2, x + 2, 2)],
    [BRASS_HI, [x, -2], [x + 2, -2]],
  ]),
];

export const ARMS: Record<CharacterId, readonly Part[]> = {
  // A broad blade, hot along its groove.
  pyro: [
    ["#3a2028", ...box(-9, -1, 3, 1)],
    ...[-8, -5, -2].map((x): Part => ["#7a4a48", [x, -1], [x + 1, 1]]),
    [BRASS, ...disc(-11, 3)],
    [BRASS_HI, [-12, -2], [-10, -2]],
    ["#8fa0c0", [6, 0], [43, 0], [43, 4], [6, 5]],
    ["#dbe4f2", [6, -5], [43, -4], [43, 0], [6, 0]],
    ["#8fa0c0", [43, 0], [53, 0], [43, 4]],
    ["#ffffff", [43, -4], [53, 0], [43, 0]],
    ["#ffffff", [8, -5], [42, -4]],
    ["#5d6c90", [8, 5], [42, 4]],
    ["#5d6c90", ...box(8, -1, 37, 1)],
    [tone("pyro", "deep"), ...box(8, 0, 34, 1)],
    [tone("pyro", "main"), ...box(8, 0, 27, 0)],
    [tone("pyro", "hi"), [8, 0], [17, 0]],
    ["#a9b7d2", [20, -5], [22, -3]],
    ["#a9b7d2", [31, 4], [33, 3]],
    [BRASS_LOW, [2, -8], [6, -9], [6, 9], [2, 8]],
    [BRASS, [3, -8], [5, -8], [5, 7], [3, 7]],
    [BRASS_HI, [3, -8], [3, 0]],
    [tone("pyro", "main"), ...box(2, -2, 6, 2)],
    [tone("pyro", "hi"), ...box(3, -1, 4, 0)],
  ],
  // A flintlock with a glass of water in its barrel.
  hydro: [
    ["#5c331c", [-3, -2], [6, -2], [2, 11], [-6, 12]],
    ["#8f5730", [-2, -1], [2, -1], [-2, 10], [-5, 10]],
    [BRASS, ...box(-7, 10, 1, 12)],
    ["#67718a", ...box(0, -7, 32, 0)],
    ["#b9c4d8", ...box(0, -7, 32, -4)],
    ["#ffffff", [2, -7], [30, -7]],
    ["#3f485e", [2, 0], [31, 0]],
    [tone("hydro", "deep"), ...box(8, -4, 23, -1)],
    [tone("hydro", "main"), ...box(9, -4, 21, -2)],
    [tone("hydro", "hi"), [9, -4], [15, -4]],
    [BRASS, ...box(27, -8, 32, 1)],
    [BRASS_HI, [27, -8], [32, -8]],
    [BRASS, ...box(4, -8, 6, 0)],
    [BRASS_LOW, [0, -12], [4, -10], [4, -7], [0, -7]],
  ],
  // A block of rough stone, bound in brass, with a lit rune cut into it.
  geo: [
    ...pole(24, "#c09a62", "#8a6438", "#4f3519"),
    ["#5b4c3c", [20, -13], [23, -16], [40, -16], [43, -13], [43, 13], [40, 16], [23, 16], [20, 13]],
    ["#8f7c62", [21, -13], [23, -15], [40, -15], [42, -13], [42, 8], [21, 8]],
    ["#c2ae8c", [37, -15], [40, -15], [42, -13], [42, 8], [38, 8]],
    ["#c2ae8c", ...box(22, -15, 38, -13)],
    ["#73624c", [25, 3], [29, 6]],
    ["#73624c", [34, -3], [31, 1]],
    [BRASS_LOW, ...box(21, -11, 42, -7)],
    [BRASS, ...box(21, -11, 42, -9)],
    [BRASS_LOW, ...box(21, 8, 42, 12)],
    [BRASS, ...box(21, 8, 42, 10)],
    [tone("geo", "main"), [27, 0], [32, -5], [37, 0], [32, 5]],
    ["#73624c", [30, 0], [32, -2], [34, 0], [32, 2]],
    [tone("geo", "hi"), [32, -5], [37, 0]],
  ],
  // A dark staff with a charged orb between two horns of brass.
  electro: [
    ...pole(30, "#6d5a8c", "#3a2e50", "#1c1428"),
    [BRASS_LOW, [27, -3], [32, -9], [44, -12], [54, -7], [44, -8], [35, -5], [33, 0]],
    [BRASS_LOW, [27, 3], [32, 9], [44, 12], [54, 7], [44, 8], [35, 5], [33, 0]],
    [BRASS, [27, -3], [33, -9], [44, -12], [52, -8], [44, -10], [34, -6]],
    [BRASS, [28, 2], [33, 8], [44, 10], [50, 8], [44, 9], [34, 6]],
    [tone("electro", "deep"), ...disc(43, 7)],
    [tone("electro", "main"), ...disc(43, 5)],
    [tone("electro", "hi"), ...disc(44, 3)],
    ["#ffffff", ...box(45, -2, 46, -1)],
  ],
  // A pale lance: a long crystal of ice between two short ones.
  cryo: [
    ...pole(26, "#ffffff", "#c3d2ea", "#7f93b8"),
    [tone("cryo", "deep"), [22, -2], [32, -9], [36, -8], [29, 0]],
    [tone("cryo", "deep"), [22, 2], [32, 9], [36, 8], [29, 0]],
    [tone("cryo", "hi"), [24, -2], [32, -8], [34, -8], [28, 0]],
    [tone("cryo", "deep"), [28, 0], [38, 6], [58, 0]],
    [tone("cryo", "main"), [28, 0], [38, 3], [58, 0]],
    [tone("cryo", "hi"), [28, 0], [38, -6], [58, 0]],
    ["#ffffff", [32, -1], [39, -4], [52, -1]],
  ],
};
