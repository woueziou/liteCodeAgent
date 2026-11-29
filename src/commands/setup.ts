import { resolve } from "node:path";
import { CONFIG_FILENAME } from "../config.ts";
import { init } from "../init.ts";
import { cmdInstall } from "./install.ts";
import { c, PACKS_ROOT } from "./common.ts";
import { arg, parseTargets } from "./args.ts";

export async function cmdSetup(root: string, argv: string[]): Promise<number> {
  const configPath = resolve(root, CONFIG_FILENAME);
  if (!(await Bun.file(configPath).exists())) {
    const packsArg = arg(argv, "--packs");
    const yes = argv.includes("--yes") || argv.includes("-y");
    const path = await init(root, {
      packs: packsArg ? packsArg.split(",").map((s) => s.trim()) : undefined,
      targets: parseTargets(arg(argv, "--targets")),
      yes,
      packsRoot: PACKS_ROOT,
    });
    console.log(`\n${c.green("Wrote")} ${path}\n`);
  }
  const code = await cmdInstall(root, argv);
  if (code === 0 && argv.includes("--apply")) {
    console.log(`\nAfter each new release, run ${c.bold("litecode upgrade")} to bring this project up to date.`);
  }
  return code;
}
