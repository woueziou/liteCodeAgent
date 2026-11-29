import { loadConfig, TARGETS, selectedTargets } from "../config.ts";
import { endInline, resolveIsolationMode, startInline, type IsolationTarget } from "../isolation.ts";
import { c } from "./common.ts";
import { arg } from "./args.ts";

/**
 * `isolation start <ticket> [--mode auto|worktree|inline] [--target <t>]` prints the
 * resolved Isolation mode (ADR 0023); for inline it also refuses on a dirty tree or a
 * running implementer, and takes the lock. `isolation end <ticket>` releases it.
 */
export async function cmdIsolation(root: string, argv: string[]): Promise<number> {
  const [, sub, ticket] = argv;
  if ((sub !== "start" && sub !== "end") || !ticket || ticket.startsWith("--")) {
    console.log(c.red("usage: litecode isolation start|end <ticket> [--mode auto|worktree|inline] [--target <target>]"));
    return 1;
  }
  if (sub === "end") {
    await endInline(root, ticket);
    return 0;
  }
  const mode = arg(argv, "--mode") ?? "auto";
  if (mode !== "auto" && mode !== "worktree" && mode !== "inline") {
    console.log(c.red(`--mode must be auto, worktree or inline, got '${mode}'`));
    return 1;
  }
  const { config } = await loadConfig(root);
  const known: readonly string[] = [...TARGETS, "runner"];
  let target: string | undefined = arg(argv, "--target");
  if (target === undefined) {
    const configured = selectedTargets(config);
    if (configured.length > 1) {
      console.log(c.red(`this project has several install targets (${configured.join(", ")}): pass --target <name>`));
      return 1;
    }
    target = configured[0];
  } else if (!known.includes(target)) {
    console.log(c.red(`--target must be one of ${known.join(", ")}, got '${target}'`));
    return 1;
  }
  const resolved = resolveIsolationMode(config.project, target as IsolationTarget, mode);
  if (resolved === "inline") {
    const refusal = await startInline(root, ticket, process.ppid);
    if (refusal) {
      console.log(c.red(refusal));
      return 1;
    }
  }
  console.log(resolved);
  return 0;
}
