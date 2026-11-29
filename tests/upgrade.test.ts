import { expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { upgrade } from "../src/upgrade.ts";

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
};

async function git(cwd: string, ...args: string[]): Promise<string> {
  const p = Bun.spawn(["git", "-c", "commit.gpgsign=false", ...args], { cwd, env: GIT_ENV, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (code !== 0) throw new Error(`git ${args.join(" ")} failed: ${err}`);
  return out.trim();
}

/** A local bare "origin" plus a clone of it holding a minimal package.json (no network). */
async function fixture(): Promise<{ base: string; origin: string; clone: string; push: (name: string) => Promise<void> }> {
  const base = await mkdtemp(join(tmpdir(), "lca-upgrade-"));
  const origin = join(base, "origin.git");
  const seed = join(base, "seed");
  const clone = join(base, "clone");
  await mkdir(origin);
  await git(origin, "init", "--bare", "-b", "main");
  await mkdir(seed);
  await git(seed, "init", "-b", "main");
  await writeFile(join(seed, "package.json"), JSON.stringify({ name: "kit", version: "1.0.0" }));
  await git(seed, "add", ".");
  await git(seed, "commit", "-m", "first");
  await git(seed, "remote", "add", "origin", origin);
  await git(seed, "push", "origin", "main");
  await git(base, "clone", origin, clone);
  const push = async (name: string) => {
    await writeFile(join(seed, name), name);
    await git(seed, "add", ".");
    await git(seed, "commit", "-m", `add ${name}`);
    await git(seed, "push", "origin", "main");
  };
  return { base, origin, clone, push };
}

test("a copy without a .git checkout is left alone and explained", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lca-upgrade-nogit-"));
  try {
    const res = await upgrade(dir);
    expect(res.updated).toBe(false);
    expect(res.log.join("\n")).toContain("package cache");
    expect(res.log.join("\n")).toContain("bunx litecodeagent@latest");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("reports already up to date when origin has nothing new", async () => {
  const f = await fixture();
  try {
    const res = await upgrade(f.clone);
    expect(res.updated).toBe(false);
    expect(res.log[0]).toMatch(/^already up to date \([0-9a-f]+\)$/);
  } finally {
    await rm(f.base, { recursive: true, force: true });
  }
});

test("fast-forwards to a newer commit, installs, and lists the new commits", async () => {
  const f = await fixture();
  try {
    const before = await git(f.clone, "rev-parse", "--short", "HEAD");
    await f.push("second.txt");
    const res = await upgrade(f.clone);
    const after = await git(f.clone, "rev-parse", "--short", "HEAD");
    expect(after).not.toBe(before);
    expect(res.updated).toBe(true);
    expect(res.log[0]).toBe(`updated ${before} -> ${after}`);
    expect(res.log.some((l) => l.includes("add second.txt"))).toBe(true);
    expect(await Bun.file(join(f.clone, "second.txt")).exists()).toBe(true);
  } finally {
    await rm(f.base, { recursive: true, force: true });
  }
});

test("refuses to pull over uncommitted changes and leaves them intact", async () => {
  const f = await fixture();
  try {
    await f.push("second.txt");
    await writeFile(join(f.clone, "package.json"), "edited");
    await expect(upgrade(f.clone)).rejects.toThrow(/uncommitted changes.*refusing to pull/s);
    expect(await Bun.file(join(f.clone, "package.json")).text()).toBe("edited");
    expect(await Bun.file(join(f.clone, "second.txt")).exists()).toBe(false);
  } finally {
    await rm(f.base, { recursive: true, force: true });
  }
});

test("surfaces the git error when the pull cannot fast-forward", async () => {
  const f = await fixture();
  try {
    await writeFile(join(f.clone, "local.txt"), "l");
    await git(f.clone, "add", ".");
    await git(f.clone, "commit", "-m", "local diverge");
    await f.push("remote.txt");
    await expect(upgrade(f.clone)).rejects.toThrow(/git pull --ff-only --quiet failed/);
  } finally {
    await rm(f.base, { recursive: true, force: true });
  }
});

test("a kit added as a git worktree (.git is a file) is recognised as a git checkout", async () => {
  const f = await fixture();
  try {
    const wt = join(f.base, "wt");
    await git(f.clone, "worktree", "add", wt, "-b", "kit-wt", "origin/main");
    expect((await Bun.file(join(wt, ".git")).text()).startsWith("gitdir:")).toBe(true);
    const res = await upgrade(wt);
    expect(res.log.join("\n")).not.toContain("package cache");
    expect(res.log[0]).toMatch(/^already up to date \([0-9a-f]+\)$/);
  } finally {
    await rm(f.base, { recursive: true, force: true });
  }
});
