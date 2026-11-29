import { resolve } from "node:path";
import { loadConfig, CONFIG_FILENAME, TARGETS, TARGET_INFO, selectedTargets, type InstallTarget } from "../config.ts";
import { c } from "./common.ts";

/**
 * Reads the configured tools for display. Returns null only when the project has no
 * config at all: a config that exists but still has `TODO` placeholders makes
 * `loadConfig` throw, and reporting that as "not configured" would be a lie.
 */
async function currentTargets(root: string): Promise<InstallTarget[] | null> {
  const file = Bun.file(resolve(root, CONFIG_FILENAME));
  if (!(await file.exists())) return null;
  try {
    const { config } = await loadConfig(root);
    return selectedTargets(config);
  } catch {
    const raw = (await file.json().catch(() => null)) as { target?: string; targets?: string[] } | null;
    const listed = raw?.targets ?? (raw?.target ? [raw.target] : []);
    return listed.filter((t): t is InstallTarget => (TARGETS as readonly string[]).includes(t));
  }
}

export async function cmdTargets(root: string): Promise<number> {
  const enabled = await currentTargets(root);
  console.log(`${c.bold("Coding tools LiteCodeAgent can install into")}\n`);
  for (const target of TARGETS) {
    const info = TARGET_INFO[target];
    const on = enabled?.includes(target) ?? false;
    const mark = enabled === null ? c.dim("·") : on ? c.green("\u25cf") : c.dim("\u25cb");
    const state = enabled === null ? "" : on ? c.green("  on") : c.dim("  off");
    console.log(`  ${mark} ${c.bold(info.label.padEnd(12))} ${c.dim(target.padEnd(12))}${state}`);
    console.log(`      ${info.description}`);
    console.log(`      ${c.dim(`installs into ${info.directory}`)}\n`);
  }
  if (enabled === null) {
    console.log(c.dim(`No ${CONFIG_FILENAME} here yet. Run \`litecode init\` to choose.`));
  } else {
    console.log(c.dim("Change them with `litecode config targets` (interactive)"));
    console.log(c.dim("or `litecode config targets set claude-code,pi`."));
  }
  return 0;
}
