import { it } from "vitest";
import { LEVELS } from "../src/game/campaign/levels";
import { summarize, type Skill } from "./balance-harness";

// Prints a balance table for tuning, for the default fight and for every level. It only runs
// when asked:
//   $env:BALANCE_REPORT = "1"; npx vitest run tests/balance-report.test.ts --reporter=verbose
// The pass/fail guardrails are in balance.test.ts.
it.skipIf(!process.env.BALANCE_REPORT)(
  "prints the balance report",
  () => {
    const seeds = Array.from({ length: 8 }, (_, i) => i + 1);
    const lines: string[] = [];
    for (const level of LEVELS) {
      for (const skill of ["casual", "good"] as Skill[]) {
        const s = summarize(skill, seeds, level);
        lines.push(
          `L${level.id} ${level.name.padEnd(20)} ${skill.padEnd(7)} ` +
            `win ${(s.winRate * 100).toFixed(0).padStart(3)}%  wave ${s.avgWave.toFixed(2)}  ` +
            `shrine ${s.avgShrine.toFixed(0).padStart(3)}  time ${s.avgSeconds.toFixed(0)}s`,
        );
      }
    }
    console.log("\n" + lines.join("\n") + "\n");
  },
  600000,
);
