import { type InstallTarget } from "../config.ts";
import { readLockfile } from "../lockfile.ts";
import { c } from "./common.ts";

export async function cmdStatus(root: string): Promise<number> {
  const lockPaths: [InstallTarget, string][] = [
    ["claude-code", ".claude/.litecode-lock.json"],
    ["codex", ".codex/.litecode-lock.json"],
    ["pi", ".pi/.litecode-lock.json"],
    ["opencode", ".opencode/.litecode-lock.json"],
    ["kilo-code", ".kilo/.litecode-lock.json"],
  ];
  const locks = (await Promise.all(lockPaths.map(async ([target, path]) => [target, await readLockfile(root, path)] as const)))
    .filter((entry): entry is readonly [InstallTarget, NonNullable<(typeof entry)[1]>] => entry[1] !== null);
  if (locks.length === 0) {
    console.log("No LiteCodeAgent install found in this repo.");
    return 1;
  }
  for (const [target, lock] of locks) {
    console.log(`${c.bold(target)} · litecode v${lock.litecodeVersion}  ${c.dim(lock.installedAt)}`);
    for (const [name, version] of Object.entries(lock.packs)) console.log(`  ${name}@${version}`);
    console.log(`  ${Object.keys(lock.files).length} managed files`);
  }
  console.log(c.dim("\nFiles not listed in LiteCodeAgent lockfiles remain project-owned and are never touched."));
  return 0;
}
