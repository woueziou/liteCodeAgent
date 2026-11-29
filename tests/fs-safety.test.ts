import { expect, test } from "bun:test";
import { mkdtemp, mkdir, symlink, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertContained, isPathEscapeError, PathEscapeError } from "../src/fs-safety.ts";

async function tmp(): Promise<string> {
  return mkdtemp(join(tmpdir(), "lca-fs-safety-"));
}

test("assertContained returns the real path of a file inside the boundary", async () => {
  const root = await tmp();
  try {
    await writeFile(join(root, "a.md"), "x");
    const real = await assertContained(join(root, "a.md"), root);
    expect(real.endsWith("a.md")).toBe(true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("assertContained accepts the boundary itself", async () => {
  const root = await tmp();
  try {
    expect(await assertContained(root, root)).toBe(await assertContained(root, root));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("assertContained refuses a symlink that points outside the boundary", async () => {
  const root = await tmp();
  const outside = await tmp();
  try {
    await writeFile(join(outside, "secret.md"), "s");
    await mkdir(join(root, "dir"));
    await symlink(join(outside, "secret.md"), join(root, "dir", "link.md"));
    const err = await assertContained(join(root, "dir", "link.md"), join(root, "dir")).catch((e) => e);
    expect(err).toBeInstanceOf(PathEscapeError);
    expect(isPathEscapeError(err)).toBe(true);
    expect(err.message).toContain("resolves outside");
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("assertContained refuses a sibling directory sharing the boundary's name prefix", async () => {
  const root = await tmp();
  try {
    await mkdir(join(root, "tickets"));
    await mkdir(join(root, "tickets-evil"));
    await writeFile(join(root, "tickets-evil", "x.md"), "x");
    const err = await assertContained(join(root, "tickets-evil", "x.md"), join(root, "tickets")).catch((e) => e);
    expect(isPathEscapeError(err)).toBe(true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("assertContained follows a symlink that stays inside the boundary", async () => {
  const root = await tmp();
  try {
    await writeFile(join(root, "real.md"), "x");
    await symlink(join(root, "real.md"), join(root, "link.md"));
    const real = await assertContained(join(root, "link.md"), root);
    expect(real.endsWith("real.md")).toBe(true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("assertContained rejects with the fs error when the path does not exist", async () => {
  const root = await tmp();
  try {
    const err = await assertContained(join(root, "missing.md"), root).catch((e) => e);
    expect(isPathEscapeError(err)).toBe(false);
    expect(err.code).toBe("ENOENT");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("isPathEscapeError discriminates by type", () => {
  expect(isPathEscapeError(new PathEscapeError("/a", "/b"))).toBe(true);
  expect(isPathEscapeError(new Error("x"))).toBe(false);
  expect(isPathEscapeError("x")).toBe(false);
  expect(isPathEscapeError(null)).toBe(false);
});
