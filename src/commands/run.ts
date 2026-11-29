import { resolve, dirname } from "node:path";
import { mkdir } from "node:fs/promises";
import { loadConfig } from "../config.ts";
import { appendTicketNote } from "../tickets/store.ts";
import { runnerJournalNote, withTokensLine } from "../report/tokens.ts";
import { RunCancelledError, RunnerExecutionError, runConfiguredAgentDetailed, type RunOutcome, type TraceEvent } from "../runner/index.ts";
import { c, PACKS_ROOT } from "./common.ts";
import { findTicketByRef } from "./ticket-ref.ts";
import { arg } from "./args.ts";

function traceLine(event: TraceEvent): string {
  if (event.type === "agent-start") return `${"  ".repeat(event.depth)}→ ${event.agent} (${event.model})`;
  if (event.type === "agent-end") return `${"  ".repeat(event.depth)}← ${event.agent} (${event.turns} turn${event.turns === 1 ? "" : "s"})`;
  if (event.type === "tool-start") return `  ${"  ".repeat(1)}${event.agent}: ${event.tool}`;
  if (event.type === "tool-end") return "";
  if (event.type === "retry") {
    const request = event.requestId ? ` · ${event.requestId}` : "";
    return `  ${event.agent}: retry ${event.retry}/${event.maxRetries} after HTTP ${event.status} in ${event.delayMs}ms${request}`;
  }
  const cost = event.totalCostUsd === null ? "cost unknown" : `$${event.totalCostUsd.toFixed(6)}`;
  if (!event.usage) return `  ${event.agent}: usage unavailable · ${cost}`;
  return `  ${event.agent}: ${event.usage.input} in / ${event.usage.output} out · ${cost}`;
}

function usageLine(report: RunOutcome): string {
  const cost = report.usage.costUsd === null ? "cost unknown" : `$${report.usage.costUsd.toFixed(6)}`;
  return `${report.usage.requests} request${report.usage.requests === 1 ? "" : "s"} · ` +
    `${report.usage.input} input / ${report.usage.output} output tokens · ${cost}`;
}

export async function cmdRun(root: string, argv: string[]): Promise<number> {
  const agent = argv[1];
  if (!agent) throw new Error("Usage: litecode run <agent> --prompt <text>");
  const directPrompt = arg(argv, "--prompt");
  const promptFile = arg(argv, "--prompt-file");
  if (directPrompt && promptFile) throw new Error("Pass either --prompt or --prompt-file, not both");
  let prompt = directPrompt;
  if (promptFile) prompt = await Bun.file(resolve(root, promptFile)).text();
  if (!prompt && !process.stdin.isTTY) prompt = await Bun.stdin.text();
  if (!prompt?.trim()) throw new Error("Provide a prompt with --prompt, --prompt-file, or stdin");

  const { config } = await loadConfig(root);
  const trace = argv.includes("--trace")
    ? (event: TraceEvent) => {
        const line = traceLine(event);
        if (line) console.error(c.dim(line));
      }
    : undefined;
  const controller = new AbortController();
  const cancel = (signal: string) => controller.abort(new RunCancelledError(`Run cancelled by ${signal}`));
  const onSigint = () => cancel("SIGINT");
  const onSigterm = () => cancel("SIGTERM");
  process.once("SIGINT", onSigint);
  process.once("SIGTERM", onSigterm);
  let report: RunOutcome;
  try {
    report = await runConfiguredAgentDetailed({
      projectRoot: root,
      packsRoot: PACKS_ROOT,
      config,
      agent,
      prompt,
      trace,
      signal: controller.signal,
    });
  } catch (error) {
    if (!(error instanceof RunnerExecutionError)) throw error;
    report = error.report;
  } finally {
    process.off("SIGINT", onSigint);
    process.off("SIGTERM", onSigterm);
  }
  const ticketRef = arg(argv, "--ticket");
  if (ticketRef && report.usage.input + report.usage.output > 0) {
    const ticket = await findTicketByRef(root, config.project.tickets.dir, ticketRef);
    if (!ticket) console.error(c.red(`--ticket: no ticket matches ${ticketRef}; tokens not journaled`));
    else await appendTicketNote(root, ticket, runnerJournalNote(agent, report.usage, new Date().toISOString().slice(0, 10)));
  }
  const recordPath = arg(argv, "--record");
  if (recordPath) {
    const destination = resolve(root, recordPath);
    await mkdir(dirname(destination), { recursive: true });
    await Bun.write(destination, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else if (report.status === "completed") {
    console.log(agent === "implementer" ? withTokensLine(report.output, report.usage) : report.output);
  }
  else console.error(c.red(`\n${report.error.message}`));
  if (!argv.includes("--json") && (argv.includes("--usage") || argv.includes("--trace"))) {
    console.error(c.dim(usageLine(report)));
  }
  return report.status === "completed" ? 0 : 1;
}
