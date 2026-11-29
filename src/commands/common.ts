import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PACKS_ROOT = join(KIT_ROOT, "packs");

/** Read lazily (not at load) so a command module can be imported without touching the disk. */
export async function readVersion(): Promise<string> {
  return (await Bun.file(join(KIT_ROOT, "package.json")).json()).version as string;
}

export const c = {
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
};
