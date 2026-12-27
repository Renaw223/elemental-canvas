// Before the first fight, the great effects are painted once on a canvas that nobody sees. What they
// share (noise, streaks of water, the light of a blow, pools of mist) is then worked out already, and
// the browser has had time to compile the code that paints them. Without this the first blows of a
// fight would pay for all of it at once, and a phone would stutter just there.

import { REACTIONS, type ReactionName } from "../game/battle/reactions";
import { PARTY } from "../game/party/characters";
import { Blasts } from "./blast";
import { WIND_UP, blowArm } from "./blowpose";
import { castLight } from "./castlight";
import { pathTo } from "./flameswing";
import { paintTomb } from "./icetomb";
import type { Stage } from "./scenery";
import { SkillShapes } from "./skillshapes";
import { pool } from "./standout";
import { KINDLINGS, Strikes, kindling } from "./strike";
import { SWORD_LENGTH } from "./weaponfx";

/** The ages at which an effect is looked at, in steps: as it opens, at its height, as it fades. */
const LOOKS = 3;
const APART = 7;

/** The pieces of the rehearsal, each a few milliseconds of work. `ground` is in cells. */
export function rehearsal(stages: readonly Stage[], ground: number): (() => void)[] {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return [];
  const acts: (() => void)[] = PARTY.map((c) => () => void castLight(c.id));
  const play = (start: () => { step(): void; drawBehind(ctx: CanvasRenderingContext2D): void }) => {
    let scene: ReturnType<typeof start> | null = null;
    for (let k = 0; k < LOOKS; k++)
      acts.push(() => {
        scene ??= start();
        scene.drawBehind(ctx);
        for (let i = 0; i < APART; i++) scene.step();
      });
  };
  for (const name of Object.keys(REACTIONS) as ReactionName[])
    play(() => {
      const blasts = new Blasts();
      blasts.add(name, 90, 60, 24, 24, 7);
      return {
        step: () => blasts.step(),
        drawBehind: (to) => {
          blasts.drawBehind(to);
          blasts.draw(to);
        },
      };
    });
  play(() => {
    const strikes = new Strikes();
    strikes.burst(90, 60, 20, "pyro", 7);
    return strikes;
  });
  for (let left = WIND_UP; left > 0; left--)
    acts.push(() => {
      const angle = blowArm({ who: "pyro", step: "wind", aim: 0 });
      for (let k = 0; k < KINDLINGS; k++) kindling(left, k, angle, SWORD_LENGTH);
    });
  play(() => {
    const strikes = new Strikes();
    strikes.cut(strikes.lay(pathTo(100, 250, 60, 420, 280), 42, 7).done());
    return strikes;
  });
  play(() => {
    const shapes = new SkillShapes();
    shapes.downpour([120], 14, ground, 7);
    return shapes;
  });
  for (const stone of [true, false])
    play(() => {
      const shapes = new SkillShapes();
      shapes.cluster(stone, 120, ground, 60, 7);
      return shapes;
    });
  acts.push(() => void paintTomb(120, 160, 0, 2, false));
  for (const stage of stages)
    for (const pale of [true, false]) acts.push(() => void pool(stage, pale));
  return acts;
}
