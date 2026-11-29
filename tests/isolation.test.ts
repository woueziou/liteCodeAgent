import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { endInline, resolveIsolationMode, startInline } from "../src/isolation.ts";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((r) => rm(r, { recursive: true, force: true })));
});

async function git(cwd: string, ...args: string[]): Promise<string> {
  const proc = Bun.spawn(["git", "-c", "commit.gpgsign=false", "-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return out;
}

/** A committed repo in a temp dir; signing is disabled per call, never in a config. */
async function repo(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "litecode-isolation-unit-"));
  roots.push(root);
  await git(root, "init", "-q", "-b", "main");
  await Bun.write(join(root, "a.txt"), "a\n");
  await git(root, "add", ".");
  await git(root, "commit", "-qm", "init");
  return root;
}

const lockFile = async (root: string) =>
  Bun.file(join((await git(root, "rev-parse", "--path-format=absolute", "--git-common-dir")).trim(), "litecode-implementer.lock"));

/** A pid that is certainly dead: a child that has already exited. */
async function deadPid(): Promise<number> {
  const p = Bun.spawn(["true"]);
  await p.exited;
  return p.pid;
}

test("an explicit call mode wins over the project's; auto defers to it", () => {
  const project = { isolation: "inline", worktreeSupport: {} } as const;
  expect(resolveIsolationMode(project, "claude-code", "worktree")).toBe("worktree");
  expect(resolveIsolationMode({ ...project, isolation: "worktree" }, "codex", "inline")).toBe("inline");
  expect(resolveIsolationMode(project, "claude-code", "auto")).toBe("inline");
  expect(resolveIsolationMode(project, "claude-code")).toBe("inline");
});

test("auto reads the capability table, and the project's worktreeSupport overrides it", () => {
  const auto = { isolation: "auto", worktreeSupport: {} } as const;
  expect(resolveIsolationMode(auto, "claude-code")).toBe("worktree");
  expect(resolveIsolationMode(auto, "codex")).toBe("inline");
  expect(resolveIsolationMode({ ...auto, worktreeSupport: { codex: true } }, "codex")).toBe("worktree");
  expect(resolveIsolationMode({ ...auto, worktreeSupport: { "claude-code": false } }, "claude-code")).toBe("inline");
});

test("startInline on a clean tree takes the lock and records ticket and pid", async () => {
  const root = await repo();
  expect(await startInline(root, "0001", process.pid)).toBeNull();
  const lock = await lockFile(root);
  expect(await lock.json()).toEqual({ ticket: "0001", pid: process.pid });
});

test("startInline refuses a dirty tree, with untracked or modified files, and takes no lock", async () => {
  const root = await repo();
  await Bun.write(join(root, "stray.txt"), "x\n");
  expect(await startInline(root, "0001", process.pid)).toMatch(/working tree is dirty/);
  expect(await (await lockFile(root)).exists()).toBe(false);
  await rm(join(root, "stray.txt"));
  await Bun.write(join(root, "a.txt"), "changed\n");
  expect(await startInline(root, "0001", process.pid)).toMatch(/dirty/);
});

test("a second implementer is refused while the first process is alive, naming its ticket and pid", async () => {
  const root = await repo();
  expect(await startInline(root, "0001", process.pid)).toBeNull();
  const refusal = await startInline(root, "0002", process.pid);
  expect(refusal).toContain("another implementer is already running");
  expect(refusal).toContain(`ticket 0001, pid ${process.pid}`);
  expect((await (await lockFile(root)).json()).ticket).toBe("0001");
});

test("a stale lock (dead pid) or a corrupt lock does not block a new implementer", async () => {
  const root = await repo();
  const lock = await lockFile(root);
  await Bun.write(lock, JSON.stringify({ ticket: "0001", pid: await deadPid() }));
  expect(await startInline(root, "0002", process.pid)).toBeNull();
  expect((await lock.json()).ticket).toBe("0002");
  await Bun.write(lock, "not json");
  expect(await startInline(root, "0003", process.pid)).toBeNull();
  expect((await lock.json()).ticket).toBe("0003");
});

test("endInline removes the lock for its ticket, leaves another ticket's alone, and tolerates none", async () => {
  const root = await repo();
  await endInline(root, "0001");
  expect(await startInline(root, "0001", process.pid)).toBeNull();
  await endInline(root, "0002");
  expect(await (await lockFile(root)).exists()).toBe(true);
  await endInline(root, "0001");
  expect(await (await lockFile(root)).exists()).toBe(false);
  expect(await startInline(root, "0002", process.pid)).toBeNull();
});

test("endInline clears a stale lock whatever its ticket", async () => {
  const root = await repo();
  const lock = await lockFile(root);
  await Bun.write(lock, JSON.stringify({ ticket: "0001", pid: await deadPid() }));
  await endInline(root, "0002");
  expect(await lock.exists()).toBe(false);
});

test("the lock lives in the shared git dir, so a linked worktree sees it", async () => {
  const root = await repo();
  const wt = join(root, "..", `${root.split("/").pop()}-wt`);
  roots.push(wt);
  await git(root, "worktree", "add", "-q", "-b", "other", wt);
  expect(await startInline(root, "0001", process.pid)).toBeNull();
  expect(await startInline(wt, "0002", process.pid)).toMatch(/already running/);
});
