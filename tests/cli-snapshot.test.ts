import { afterAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Freezes the observable surface of the CLI (help text, exit codes, a few output lines) so
// the split of src/cli.ts into src/commands/* (ticket 0101) can be proven behaviour-neutral.
// Regenerate the fixtures only for an intentional CLI change: UPDATE_CLI_SNAPSHOT=1 bun test tests/cli-snapshot.test.ts

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const FIXTURES = join(import.meta.dir, "fixtures", "cli-snapshot");
const scratch: string[] = [];
afterAll(async () => {
  await Promise.all(scratch.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function project(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "litecode-snap-"));
  scratch.push(root);
  await Bun.write(join(root, "package.json"), JSON.stringify({ name: "demo" }));
  await Bun.spawn(["git", "init", "-b", "main"], { cwd: root, stdout: "ignore", stderr: "ignore" }).exited;
  return root;
}

async function cli(root: string, args: string[]) {
  const proc = Bun.spawn([process.execPath, CLI, ...args], {
    cwd: root,
    env: { ...process.env, PATH: dirname(Bun.which("git")!) },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { stdout, stderr, exitCode: await proc.exited };
}

const cases: { name: string; args: (root: string) => string[]; exitCode: number }[] = [
  { name: "help", args: () => ["--help"], exitCode: 0 },
  { name: "help-short", args: () => ["-h"], exitCode: 0 },
  { name: "no-args", args: () => [], exitCode: 0 },
  { name: "unknown-command", args: () => ["nope"], exitCode: 1 },
  { name: "project-equals", args: () => ["--project=x", "status"], exitCode: 1 },
  { name: "project-empty", args: () => ["status", "--project", ""], exitCode: 1 },
  { name: "project-flag-as-value", args: () => ["status", "--project", "--yes"], exitCode: 1 },
  { name: "ticket-no-subcommand", args: (r) => ["ticket", "--project", r], exitCode: 1 },
  { name: "ticket-unknown", args: (r) => ["ticket", "bogus", "--project", r], exitCode: 1 },
  { name: "guard-branch-no-args", args: (r) => ["guard-branch", "--project", r], exitCode: 1 },
  { name: "isolation-no-args", args: (r) => ["isolation", "--project", r], exitCode: 1 },
  { name: "config-no-args", args: (r) => ["config", "--project", r], exitCode: 1 },
  { name: "run-no-args", args: (r) => ["run", "--project", r], exitCode: 1 },
  { name: "token-report-no-args", args: (r) => ["token-report", "--project", r], exitCode: 1 },
];

const normalize = (s: string, root: string) =>
  s
    .replace(/(litecode\S* \S*v)\d+\.\d+\.\d+\S*/, "$1<version>")
    .replaceAll(root, "<root>")
    .replaceAll(root.replace(/^\/private/, ""), "<root>")
    .replaceAll(root.replace(/[^a-zA-Z0-9]/g, "-"), "<root-slug>")
    .replaceAll(homedir(), "<home>");

for (const tc of cases) {
  test(`cli snapshot: ${tc.name}`, async () => {
    const root = await project();
    const run = await cli(root, tc.args(root));
    const actual = `exit: ${run.exitCode}\n--- stdout\n${normalize(run.stdout, root)}\n--- stderr\n${normalize(run.stderr, root)}`;
    const file = join(FIXTURES, `${tc.name}.txt`);
    if (process.env.UPDATE_CLI_SNAPSHOT) await Bun.write(file, actual);
    expect(run.exitCode).toBe(tc.exitCode);
    expect(actual).toBe(await Bun.file(file).text());
  });
}

test("cli snapshot: --version prints the package version", async () => {
  const root = await project();
  const run = await cli(root, ["--version"]);
  const pkg = await Bun.file(join(import.meta.dir, "..", "package.json")).json();
  expect(run.exitCode).toBe(0);
  expect(run.stdout.trim()).toBe(pkg.version);
});
