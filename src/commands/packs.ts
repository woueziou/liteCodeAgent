import { join } from "node:path";
import { listPacks, loadPack } from "../packs.ts";
import { compareSizes, formatDriftReport, measurePackSizes, readSnapshot, renderedWords, writeSnapshot } from "../pack-sizes.ts";
import { c, KIT_ROOT, PACKS_ROOT } from "./common.ts";
import { arg } from "./args.ts";

const SIZES_SNAPSHOT = join(KIT_ROOT, "docs", "token-sizes.json");

/** Maintainer drift report (ticket 0089, ADR 0025): advisory, always exits 0. */
async function cmdPackSizes(argv: string[]): Promise<number> {
  const snapshotPath = arg(argv, "--snapshot") ?? SIZES_SNAPSHOT;
  const now = await measurePackSizes(PACKS_ROOT);
  const before = await readSnapshot(snapshotPath);
  console.log(formatDriftReport(compareSizes(now, before ?? {}), before !== undefined));
  if (argv.includes("--update")) {
    const recorded = renderedWords(now);
    await writeSnapshot(snapshotPath, recorded);
    console.log(`\nRecorded ${Object.keys(recorded).length} sizes in ${snapshotPath}`);
  }
  return 0;
}

export async function cmdPacks(argv: string[]): Promise<number> {
  if (argv.includes("--sizes")) return cmdPackSizes(argv);
  if (argv.includes("--update") || argv.includes("--snapshot")) {
    console.error("--update and --snapshot only work with `litecode packs --sizes`.");
    return 1;
  }
  for (const name of await listPacks(PACKS_ROOT)) {
    const pack = await loadPack(PACKS_ROOT, name);
    const agents = pack.files.filter((f) => f.rel.startsWith("agents/")).length;
    const skills = pack.files.filter((f) => f.rel.startsWith("skills/")).length;
    console.log(
      `${c.bold(pack.manifest.name.padEnd(10))} ${c.dim(`v${pack.manifest.version}`)}  ` +
        `${agents} agents, ${skills} skills`,
    );
    console.log(`  ${c.dim(pack.manifest.description)}`);
  }
  return 0;
}
