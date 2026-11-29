import { loadConfig } from "../config.ts";
import { realResumeProbes } from "../report/probes.ts";
import { primaryCheckoutRoot, resumeState } from "../resume.ts";
import { c } from "./common.ts";
import { findTicketByRef } from "./ticket-ref.ts";

export async function cmdResume(root: string, argv: string[]): Promise<number> {
  const ref = argv[1];
  if (!ref) {
    console.log(c.red("resume needs a ticket: `litecode resume <ticket>`"));
    return 1;
  }
  const { config } = await loadConfig(root);
  // Run from a linked worktree, `root`'s copy of the ticket is a stale snapshot: read the
  // primary checkout's, where every note and status change is actually written.
  const ticket = await findTicketByRef(await primaryCheckoutRoot(root), config.project.tickets.dir, ref);
  if (!ticket) {
    console.log(c.red(`no ticket found for '${ref}'`));
    return 1;
  }

  const result = await resumeState(
    ticket.body,
    realResumeProbes({ root, repo: config.project.repo, ticketsDir: config.project.tickets.dir, testChecks: config.project.ci.testChecks }),
  );

  if (argv.includes("--json")) {
    console.log(JSON.stringify({ ticket: ticket.id, ...result }, null, 2));
    return result.kind === "no-journal" || result.kind === "closer-in-flight" || result.findings.some((f) => f.severity === "error") ? 1 : 0;
  }

  if (result.kind === "no-journal") {
    console.log(c.yellow(`${ticket.id}: no progress journal found on this ticket — nothing to resume from.`));
    for (const f of result.findings) console.log(`  ${f.severity === "error" ? c.red("error") : c.yellow("warn ")} ${f.message}`);
    console.log(c.dim("Run `litecode doctor` to check for orphaned worktrees/branches instead."));
    return 1;
  }

  if (result.kind === "closer-in-flight") {
    console.log(c.yellow(`${ticket.id}: closer in flight — ${result.reason}`));
    return 1;
  }

  console.log(c.bold(`${ticket.id}`));
  console.log(`  step:     ${result.entry.step}`);
  if (result.entry.worktree) console.log(`  worktree: ${result.entry.worktree}`);
  if (result.entry.branch) console.log(`  branch:   ${result.entry.branch}`);
  if (result.entry.commit) console.log(`  commit:   ${result.entry.commit}`);
  if (result.entry.pr) console.log(`  pr:       ${result.entry.pr}`);
  if (result.findings.length > 0) {
    console.log("");
    for (const f of result.findings) console.log(`  ${f.severity === "error" ? c.red("error") : c.yellow("warn ")} ${f.message}`);
  }
  console.log(`\n${c.bold(result.findings.some((f) => f.severity === "error") ? c.red("=>") : c.green("=>"))} ${result.resumeAt}`);
  return result.findings.some((f) => f.severity === "error") ? 1 : 0;
}
