import { afterAll, expect, spyOn, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arg, parseTargets, repeatedArg, stripFlag } from "../src/commands/args.ts";
import { cmdTargets } from "../src/commands/targets.ts";
import { cmdStatus } from "../src/commands/status.ts";
import { cmdTicket } from "../src/commands/ticket.ts";
import { usage } from "../src/commands/help.ts";
import { readVersion } from "../src/commands/common.ts";

// Ticket 0101: every command lives in its own module under src/commands/, importable without
// running the CLI (no argv parsing, no process.exit at load), so a test can call it directly.

const scratch: string[] = [];
afterAll(async () => {
  await Promise.all(scratch.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function emptyDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "litecode-cmd-"));
  scratch.push(dir);
  return dir;
}

/** Runs `fn` with console.log captured; returns the ANSI-stripped output. */
async function captured<T>(fn: () => Promise<T>): Promise<{ result: T; out: string }> {
  const lines: string[] = [];
  const spy = spyOn(console, "log").mockImplementation((...a: unknown[]) => void lines.push(a.join(" ")));
  try {
    const result = await fn();
    return { result, out: lines.join("\n").replace(/\x1b\[[0-9;]*m/g, "") };
  } finally {
    spy.mockRestore();
  }
}

test("every module under src/commands can be imported without side effects", async () => {
  const exit = spyOn(process, "exit").mockImplementation((() => {
    throw new Error("process.exit called while importing a command module");
  }) as never);
  try {
    const glob = new Bun.Glob("**/*.ts");
    const files = [...glob.scanSync({ cwd: join(import.meta.dir, "..", "src", "commands") })];
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) await import(join(import.meta.dir, "..", "src", "commands", file));
    expect(exit).not.toHaveBeenCalled();
  } finally {
    exit.mockRestore();
  }
  expect((await readdir(join(import.meta.dir, "..", "src", "commands"))).includes("ticket")).toBe(true);
});

test("argument helpers", () => {
  expect(arg(["a", "--x", "1"], "--x")).toBe("1");
  expect(arg(["a"], "--x")).toBeUndefined();
  expect(stripFlag(["ticket", "--project", "/p", "move"], "--project")).toEqual(["ticket", "move"]);
  expect(repeatedArg(["--h", "a", "--h", "b"], "--h")).toEqual(["a", "b"]);
  expect(() => repeatedArg(["--h", "--x"], "--h")).toThrow("--h requires a value");
  expect(parseTargets("pi, codex,pi")).toEqual(["pi", "codex"]);
  expect(() => parseTargets("nope")).toThrow("Unknown target(s): nope");
});

test("cmdTargets is callable directly and reports no config in an empty project", async () => {
  const root = await emptyDir();
  const { result, out } = await captured(() => cmdTargets(root));
  expect(result).toBe(0);
  expect(out).toContain("litecode init");
});

test("cmdStatus is callable directly: exit 1 when nothing is installed", async () => {
  const root = await emptyDir();
  const { result, out } = await captured(() => cmdStatus(root));
  expect(result).toBe(1);
  expect(out).toContain("No LiteCodeAgent install found");
});

test("usage takes the version as a parameter instead of reading it at load", async () => {
  const { out } = await captured(async () => usage("9.9.9"));
  expect(out).toContain("litecode v9.9.9");
  expect(await readVersion()).toMatch(/^\d+\.\d+\.\d+/);
});

test("cmdTicket subcommands run in-process: new, list, move, note", async () => {
  const root = await emptyDir();
  await Bun.write(
    join(root, "litecode.config.json"),
    JSON.stringify({ packs: ["core"], project: { name: "demo", stack: ["node"], defaultBranch: "main" } }),
  );
  const created = await captured(() => cmdTicket(root, ["ticket", "new", "--title", "Alpha thing", "--label", "chore"]));
  if (created.result !== 0) throw new Error(`ticket new failed: ${created.out}`);
  expect(created.out).toContain("created");

  const listed = await captured(() => cmdTicket(root, ["ticket", "list"]));
  expect(listed.result).toBe(0);
  expect(listed.out).toContain("alpha-thing");

  const bad = await captured(() => cmdTicket(root, ["ticket", "move", "0001", "review"]));
  expect(bad.result).toBe(1);
  expect(bad.out).toContain("not an allowed transition");

  const noteFile = join(root, "note.md");
  await Bun.write(noteFile, "### note\nhello\n");
  const noted = await captured(() => cmdTicket(root, ["ticket", "note", "0001", "--file", noteFile]));
  expect(noted.result).toBe(0);
  expect(noted.out).toContain("noted");
});
