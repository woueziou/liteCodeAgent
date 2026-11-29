import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { projectBehind } from "../src/version-notice.ts";
import { writeLockfile } from "../src/lockfile.ts";

const lock = (litecodeVersion: string) => ({ litecodeVersion, installedAt: "2026-01-01", packs: {}, files: {} });

async function withRoot(fn: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "lca-vnotice-"));
  try {
    await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("returns null when the project has no lockfile", async () => {
  await withRoot(async (root) => expect(await projectBehind(root, "1.0.0")).toBeNull());
});

test("returns the installed version when it is older than the running one", async () => {
  await withRoot(async (root) => {
    await writeLockfile(root, lock("0.9.0"));
    expect(await projectBehind(root, "1.0.0")).toBe("0.9.0");
  });
});

test("returns null when installed equals or exceeds the running version", async () => {
  await withRoot(async (root) => {
    await writeLockfile(root, lock("1.0.0"));
    expect(await projectBehind(root, "1.0.0")).toBeNull();
    await writeLockfile(root, lock("2.0.0"));
    expect(await projectBehind(root, "1.0.0")).toBeNull();
  });
});

test("compares numerically, not lexically", async () => {
  await withRoot(async (root) => {
    await writeLockfile(root, lock("0.9.0"));
    expect(await projectBehind(root, "0.10.0")).toBe("0.9.0");
    await writeLockfile(root, lock("0.10.0"));
    expect(await projectBehind(root, "0.9.0")).toBeNull();
  });
});

test("ignores a pre-release suffix and treats missing segments as zero", async () => {
  await withRoot(async (root) => {
    await writeLockfile(root, lock("1.0.0-beta.1"));
    expect(await projectBehind(root, "1.0.0")).toBeNull();
    await writeLockfile(root, lock("1.0"));
    expect(await projectBehind(root, "1.0.0")).toBeNull();
    await writeLockfile(root, lock("1.0"));
    expect(await projectBehind(root, "1.0.1")).toBe("1.0");
  });
});

test("reports the oldest version across harness lockfiles", async () => {
  await withRoot(async (root) => {
    await writeLockfile(root, lock("0.5.0"), ".codex/.litecode-lock.json");
    await writeLockfile(root, lock("0.3.0"), ".pi/.litecode-lock.json");
    await writeLockfile(root, lock("0.7.0"), ".claude/.litecode-lock.json");
    await writeLockfile(root, lock("2.0.0"), ".kilo/.litecode-lock.json");
    expect(await projectBehind(root, "1.0.0")).toBe("0.3.0");
  });
});

test("an up-to-date harness does not mask an outdated one", async () => {
  await withRoot(async (root) => {
    await writeLockfile(root, lock("1.0.0"), ".claude/.litecode-lock.json");
    await writeLockfile(root, lock("0.1.0"), ".opencode/.litecode-lock.json");
    expect(await projectBehind(root, "1.0.0")).toBe("0.1.0");
  });
});
