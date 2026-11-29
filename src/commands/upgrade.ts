import { join } from "node:path";
import { loadConfig, CONFIG_FILENAME } from "../config.ts";
import { confirm, isInteractive } from "../prompt.ts";
import { upgrade } from "../upgrade.ts";
import { applyUpgrade, hasChanges, hasSkips, planUpgrade } from "../project-upgrade.ts";
import { c, KIT_ROOT, PACKS_ROOT, readVersion } from "./common.ts";

/**
 * One command from "new release available" to "project up to date" (ADR 0016). A legacy
 * git-clone install pulls itself first and hands over to a fresh process, so the project
 * is migrated by the code it just fetched rather than by the code already running.
 */
export async function cmdUpgrade(root: string, argv: string[]): Promise<number> {
  const VERSION = await readVersion();
  if (!argv.includes("--no-self-update")) {
    let self: Awaited<ReturnType<typeof upgrade>>;
    try {
      self = await upgrade(KIT_ROOT);
    } catch (e) {
      console.log(c.red(`Could not update litecode itself (${KIT_ROOT}):\n${(e as Error).message}`));
      console.log(c.dim("Fix that, or re-run with --no-self-update to upgrade this project with the version you have."));
      return 1;
    }
    if (self.updated) {
      for (const line of self.log) console.log(line ? `  ${line}` : "");
      console.log(c.dim("\nContinuing with the updated version…\n"));
      const proc = Bun.spawn([process.execPath, join(KIT_ROOT, "src", "cli.ts"), ...argv, "--no-self-update"], {
        cwd: process.cwd(),
        stdio: ["inherit", "inherit", "inherit"],
      });
      return await proc.exited;
    }
  }

  if (!(await Bun.file(join(root, CONFIG_FILENAME)).exists())) {
    console.log(`No ${CONFIG_FILENAME} in ${root}: nothing to upgrade here. Run \`litecode init\` to set up a project.`);
    return 0;
  }

  const { config } = await loadConfig(root);
  const plans = await planUpgrade({ root, config, packsRoot: PACKS_ROOT, litecodeVersion: VERSION });

  console.log(`${c.bold("Project")}  ${root}`);
  console.log(`${c.bold("Release")}  ${VERSION}\n`);
  for (const plan of plans) {
    if (plan.changes.length === 0 && plan.skipped.length === 0) continue;
    console.log(c.bold(plan.title));
    for (const change of plan.changes) {
      console.log(`  ${c.green("•")} ${change.summary}`);
      for (const detail of change.details ?? []) console.log(c.dim(`      ${detail}`));
    }
    for (const skip of plan.skipped) console.log(`  ${c.yellow("skip")} ${skip.summary} ${c.dim(`— ${skip.reason}`)}`);
  }

  // Exit code: 0 only when the project ends up fully current. Anything left pending —
  // a plan not applied, or items skipped that need a human — is 1, so CI can tell.
  const attention = () => {
    console.log(c.yellow('Some items were left alone and need your attention — see "skip" above.'));
    return 1;
  };

  if (!hasChanges(plans)) {
    if (hasSkips(plans)) return attention();
    console.log(c.green("Already up to date — nothing to change."));
    return 0;
  }

  if (!argv.includes("--yes") && !argv.includes("-y")) {
    if (!isInteractive()) {
      console.log(c.yellow("\nNot a terminal, so nothing was applied. Re-run with --yes to apply this plan."));
      return 1;
    }
    console.log("");
    if (!(await confirm("Apply these changes?", false))) {
      console.log(c.dim("Nothing changed."));
      return 1;
    }
  }

  await applyUpgrade(plans, () => {});
  const applied = plans.reduce((n, p) => n + p.changes.length, 0);
  console.log(c.green(`\nUpgraded: ${applied} change(s) applied.`));
  if (plans.some((p) => p.id === "tickets" && p.changes.length > 0)) {
    console.log(c.dim("Migrated tickets are uncommitted: review and commit them like any other change."));
  }
  return hasSkips(plans) ? attention() : 0;
}
