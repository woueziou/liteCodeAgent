import { loadConfig, selectedTargets } from "../config.ts";
import { buildPlan, applyPlan } from "../install.ts";
import { staleEntries } from "../install-stale.ts";
import { c, PACKS_ROOT, readVersion } from "./common.ts";

export async function cmdInstall(root: string, argv: string[]): Promise<number> {
  const VERSION = await readVersion();
  const { config } = await loadConfig(root);
  const plan = await buildPlan(root, PACKS_ROOT, config);
  const apply = argv.includes("--apply");

  const counts = { create: 0, update: 0, unchanged: 0, drift: 0, preexisting: 0 };
  for (const e of plan.entries) counts[e.status]++;
  if (plan.hook) counts[plan.hook.status]++;

  console.log(`${c.bold("Project")}  ${root}`);
  console.log(`${c.bold("Tools")}    ${selectedTargets(config).join(", ")}`);
  console.log(`${c.bold("Packs")}    ${Object.entries(plan.packVersions).map(([n, v]) => `${n}@${v}`).join(", ")}`);
  console.log("");
  for (const e of plan.entries) {
    const tag =
      e.status === "create" ? c.green("create  ")
      : e.status === "update" ? c.cyan("update  ")
      : e.status === "drift" ? c.red("DRIFT   ")
      : c.dim("ok      ");
    console.log(`  ${tag} ${e.rel} ${c.dim(`(${e.pack})`)}`);
  }
  if (plan.hook) {
    const tag =
      plan.hook.status === "create" ? c.green("create  ")
      : plan.hook.status === "update" ? c.cyan("update  ")
      : plan.hook.status === "drift" ? c.red("DRIFT   ")
      : plan.hook.status === "preexisting" ? c.yellow("skip    ")
      : c.dim("ok      ");
    console.log(`  ${tag} ${plan.hook.rel} ${c.dim(`(${plan.hook.pack}, git hook)`)}`);
  }
  for (const orphan of plan.orphans) {
    console.log(`  ${c.yellow("orphan  ")} ${orphan} ${c.dim("(no longer produced; left on disk, remove manually)")}`);
  }

  console.log(
    `\n${counts.create} to create, ${counts.update} to update, ${counts.unchanged} unchanged` +
      (counts.drift ? c.red(`, ${counts.drift} hand-edited`) : ""),
  );

  if (argv.includes("--check")) {
    const stale = staleEntries(plan);
    if (stale.length > 0 || counts.drift > 0) {
      console.log(c.red(`\n${stale.length} installed file(s) out of date with packs/, ${counts.drift} hand-edited. Run \`install --apply --force\`.`));
      return 1;
    }
    console.log(c.green("\nInstalled files match packs/."));
    return 0;
  }

  if (!apply) {
    console.log(c.dim("\nDry run. Re-run with --apply to write these files."));
    return counts.drift > 0 ? 1 : 0;
  }
  await applyPlan(root, plan, VERSION, {
    force: argv.includes("--force"),
    defaultBranch: config.project.defaultBranch,
    allowDefaultBranchCommits: config.project.allowDefaultBranchCommits,
  });
  console.log(c.green("\nInstalled."));
  return 0;
}
