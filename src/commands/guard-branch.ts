import { loadConfig } from "../config.ts";
import { checkBranchGuard } from "../guard-branch.ts";
import { c } from "./common.ts";
import { arg } from "./args.ts";

export async function cmdGuardBranch(root: string, argv: string[]): Promise<number> {
  const { config } = await loadConfig(root);
  const git = async (...args: string[]): Promise<string> => {
    // Inside a pre-commit hook git exports GIT_INDEX_FILE, so `diff --cached` sees exactly
    // what this commit carries, including the temporary index of `git commit -- <paths>`.
    const proc = Bun.spawn(["git", ...args], { cwd: root, stdout: "pipe", stderr: "pipe" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    return out;
  };
  const branch = arg(argv, "--branch") ?? (await git("branch", "--show-current")).trim();
  // Paths from `diff --cached` are relative to the repo's top level; the project root may
  // be a subdirectory of it, so the tickets dir gets the same prefix.
  const prefix = (await git("rev-parse", "--show-prefix")).trim();
  const stagedPaths = (await git("diff", "--cached", "--name-only", "-z")).split("\0").filter(Boolean);
  const result = checkBranchGuard({
    branch,
    defaultBranch: config.project.defaultBranch,
    allowDefaultBranchCommits: config.project.allowDefaultBranchCommits,
    envOverride: process.env.LITECODE_ALLOW_DEFAULT_BRANCH_COMMIT,
    stagedPaths,
    ticketsDir: `${prefix}${config.project.tickets.dir.replace(/^\.\//, "")}`,
  });
  if (!result.allowed) {
    console.log(c.red(`guard-branch: ${result.reason}`));
    return 1;
  }
  return 0;
}
