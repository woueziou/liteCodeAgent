import { TARGETS, type InstallTarget } from "../config.ts";

export function arg(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

/**
 * Removes a `--flag value` pair from anywhere in argv. `root` (from `--project`) is
 * already resolved once, globally, before any subcommand dispatch — but `ticket move`/
 * `ticket note` parse their remaining arguments positionally (`argv[2]`, `argv[3]`), so a
 * `--project <path>` left in place would shift those positions wherever an agent happened
 * to put it in the command line (ticket 0057 / ADR 0020: an isolated implementer needs
 * `--project` on every ticket-writing call, not just at the end). Stripping it here once,
 * before positional parsing, means every ticket subcommand accepts `--project` anywhere.
 */
export function stripFlag(argv: string[], name: string): string[] {
  const i = argv.indexOf(name);
  if (i === -1) return argv;
  return [...argv.slice(0, i), ...argv.slice(i + 2)];
}

/** Like `arg`, but collects every occurrence — for a repeatable flag such as `--allow-host`. */
export function repeatedArg(argv: string[], name: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== name) continue;
    const value = argv[i + 1];
    // A missing value, or the next option taken as the value, is a usage error: never
    // silently swallow a following `--flag` (ticket 0058).
    if (value === undefined || value.startsWith("--")) throw new Error(`${name} requires a value`);
    values.push(value);
    i++;
  }
  return values;
}

export function parseTargets(value: string | undefined): InstallTarget[] | undefined {
  if (!value) return undefined;
  const requested = value.split(",").map((part) => part.trim()).filter(Boolean);
  const invalid = requested.filter((target) => !(TARGETS as readonly string[]).includes(target));
  if (invalid.length) throw new Error(`Unknown target(s): ${invalid.join(", ")}. Choose from ${TARGETS.join(", ")}.`);
  return [...new Set(requested)] as InstallTarget[];
}
