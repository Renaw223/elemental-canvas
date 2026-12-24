import { it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { summarize, type Skill } from "./balance-harness";

// Prints a balance table for tuning, for every level. It only runs when asked:
//   $env:BALANCE_REPORT = "1"; npx vitest run tests/balance-report.test.ts --reporter=verbose
// BALANCE_SEEDS sets how many games each bot plays (8 by default), BALANCE_BOTS which bots
// (comma separated, all four by default), BALANCE_LEVELS which level ids (all by default).
// The pass/fail guardrails are in balance-start, balance-long, balance-skill and balance-turns.
it.skipIf(!process.env.BALANCE_REPORT)(
  "prints the balance report",
  () => {
    const count = Number(process.env.BALANCE_SEEDS ?? 8);
    const seeds = Array.from({ length: count }, (_, i) => i + 1);
    const bots = (process.env.BALANCE_BOTS ?? "idle,mash,casual,good").split(",") as Skill[];
    const only = process.env.BALANCE_LEVELS?.split(",").map(Number);
    const lines: string[] = [];
    for (const level of LEVELS.filter((l) => !only || only.includes(l.id))) {
      for (const skill of bots) {
        const s = summarize(skill, seeds, level);
        lines.push(
          `L${level.id} ${level.name.padEnd(15)} ${skill.padEnd(6)} ` +
            `win ${(s.winRate * 100).toFixed(0).padStart(3)}%  wave ${s.avgWave.toFixed(1)}  ` +
            `shrine ${s.avgShrine.toFixed(0).padStart(3)}  time ${s.avgSeconds.toFixed(0).padStart(3)}s  ` +
            `skill/min ${s.skillsPerMin.toFixed(1).padStart(4)}  burst/min ${s.burstsPerMin.toFixed(1).padStart(4)}  ` +
            `enemy/min ${s.attacksPerMin.toFixed(1).padStart(4)}  gap ${s.shortestAttackGap.toFixed(2)}s  ` +
            `in2s ${s.busiestTwoSeconds}`,
        );
      }
    }
    console.log("\n" + lines.join("\n") + "\n");
  },
  1800000,
);
