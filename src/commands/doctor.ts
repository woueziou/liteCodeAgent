import { loadConfig } from "../config.ts";
import { doctor as fullDoctor } from "../doctor.ts";
import { c, PACKS_ROOT } from "./common.ts";

export async function cmdDoctor(root: string, argv: string[]): Promise<number> {
  if (argv.includes("--fix")) {
    console.log(c.yellow("--fix was removed (ADR 0024): doctor only reports, and nothing it checks can be auto-fixed."));
  }
  const { config } = await loadConfig(root);
  const findings = await fullDoctor({ root, packsRoot: PACKS_ROOT, config });
  if (findings.length === 0) {
    console.log(c.green("Nothing to report: config, routing rules, tickets, worktrees, branches, PRs and install files are all consistent."));
    return 0;
  }
  for (const f of findings) {
    console.log(`  ${f.severity === "error" ? c.red("error") : c.yellow("warn ")} ${f.message}`);
  }
  return findings.some((f) => f.severity === "error") ? 1 : 0;
}
