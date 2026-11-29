import { resolve } from "node:path";
import { loadConfig } from "../config.ts";
import { parseReport, verifyReport, type Finding as ReportFinding } from "../report/verify.ts";
import { realProbes } from "../report/probes.ts";
import { c } from "./common.ts";
import { arg } from "./args.ts";

/**
 * Never trusts the report on its own: every checkable claim is compared against the repo,
 * the PR and the ticket file (ticket 0017). Errors mean the report contradicts reality;
 * warnings mean a claim couldn't be checked, or something looks off but may be benign.
 */
export async function cmdVerifyReport(root: string, argv: string[]): Promise<number> {
  const file = arg(argv, "--file");
  if (!file && process.stdin.isTTY) {
    console.log(c.red("verify-report needs a report: pass --file <path>, or pipe the report on stdin"));
    return 1;
  }
  const text = file ? await Bun.file(resolve(root, file)).text() : await Bun.stdin.text();
  const { config } = await loadConfig(root);

  const parsed = parseReport(text);
  const findings: ReportFinding[] =
    "error" in parsed
      ? [parsed.error]
      : await verifyReport(
          parsed.report,
          realProbes({
            root,
            repo: config.project.repo,
            ticketsDir: config.project.tickets.dir,
            testChecks: config.project.ci.testChecks,
          }),
          { repo: config.project.repo },
        );
  const errors = findings.filter((f) => f.severity === "error").length;

  if (argv.includes("--json")) {
    console.log(JSON.stringify({ ok: errors === 0, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log(c.green("Report matches the repo, the PR and the ticket buffer."));
  } else {
    for (const f of findings) console.log(`  ${f.severity === "error" ? c.red("error") : c.yellow("warn ")} ${f.message}`);
  }
  return errors === 0 ? 0 : 1;
}
