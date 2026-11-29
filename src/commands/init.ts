import { init, summarize } from "../init.ts";
import { isInteractive } from "../prompt.ts";
import { PACKS_ROOT } from "./common.ts";
import { arg, parseTargets } from "./args.ts";

export async function cmdInit(root: string, argv: string[]): Promise<number> {
  const packsArg = arg(argv, "--packs");
  const yes = argv.includes("--yes") || argv.includes("-y");
  const path = await init(root, {
    packs: packsArg ? packsArg.split(",").map((s) => s.trim()) : undefined,
    targets: parseTargets(arg(argv, "--targets")),
    yes,
    packsRoot: PACKS_ROOT,
  });
  console.log(`\n${summarize(path, !yes && isInteractive())}`);
  return 0;
}
