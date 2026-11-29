import { afterEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConfigSchema } from "../src/config.ts";
import {
  addPacks,
  applyConfigMutation,
  configGet,
  configShow,
  parsePackList,
  parseSetValue,
  parseTargetList,
  removePacks,
  removeTargets,
  saveConfig,
  withPacks,
  withTargets,
} from "../src/config-edit.ts";

const PACKS = join(import.meta.dir, "..", "packs");

const base = () =>
  ConfigSchema.parse({
    packs: ["core"],
    targets: ["claude-code", "codex"],
    project: { name: "demo", repo: "demo/demo", checkCommand: "bun test" },
  });

async function project(content?: string): Promise<{ root: string; path: string }> {
  const root = await mkdtemp(join(tmpdir(), "litecode-config-edit-"));
  dirs.push(root);
  const path = join(root, "litecode.config.json");
  if (content !== undefined) await Bun.write(path, content);
  return { root, path };
}

const spies: { mockRestore(): void }[] = [];
const dirs: string[] = [];
afterEach(async () => {
  spies.splice(0).forEach((s) => s.mockRestore());
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});
function captureLog(): string[] {
  const lines: string[] = [];
  spies.push(spyOn(console, "log").mockImplementation((...a: unknown[]) => void lines.push(a.join(" "))));
  return lines;
}

test("parseTargetList and parsePackList validate, dedupe and force core", () => {
  expect(parseTargetList("codex, codex,pi")).toEqual(["codex", "pi"]);
  expect(() => parseTargetList("nope")).toThrow(/Unknown target/);
  expect(() => parseTargetList(" , ")).toThrow(/at least one AI coding tool/);
  expect(parsePackList("web")).toEqual(["core", "web"]);
  expect(parsePackList("web,core")).toEqual(["web", "core"]);
  expect(() => parsePackList("")).toThrow(/at least one pack/);
});

test("target and pack helpers refuse emptying the config and removing core", () => {
  const c = base();
  expect(() => withTargets(c, [])).toThrow(/At least one target/);
  expect(() => removeTargets(c, ["claude-code", "codex"])).toThrow(/Cannot remove every target/);
  expect(removeTargets(c, ["codex"]).targets).toEqual(["claude-code"]);
  expect(removeTargets(c, ["codex"]).target).toBe("claude-code");
  expect(() => removePacks(c, ["core"])).toThrow(/core pack cannot be removed/);
  expect(removePacks(addPacks(c, ["web"]), ["web", "x"]).packs).toEqual(["core"]);
  expect(withPacks(c, ["web"]).packs).toEqual(["core", "web"]);
});

test("parseSetValue coerces booleans, integers, JSON and keeps plain strings", () => {
  expect(parseSetValue("x", "true")).toBe(true);
  expect(parseSetValue("x", "false")).toBe(false);
  expect(parseSetValue("x", "-12")).toBe(-12);
  expect(parseSetValue("x", "[1,2]")).toEqual([1, 2]);
  expect(parseSetValue("x", '{"a":1}')).toEqual({ a: 1 });
  expect(parseSetValue("x", "hello")).toBe("hello");
  expect(parseSetValue("targets", "pi")).toEqual(["pi"]);
  expect(parseSetValue("packs", "web")).toEqual(["core", "web"]);
  expect(() => parseSetValue("x", "[oops]")).toThrow();
});

test("configShow and configGet print the summary and values by path", async () => {
  const lines = captureLog();
  const c = base();
  await configShow(c);
  expect(lines.join("\n")).toMatch(/targets\s+claude-code, codex/);
  expect(lines.join("\n")).toMatch(/runner\s+\(not configured\)/);
  lines.length = 0;
  await configShow({ ...c, runner: { provider: "anthropic" } as never, project: { ...c.project, web: { framework: "next", appDir: "app" } as never } });
  expect(lines.join("\n")).toMatch(/web\s+next @ app/);
  expect(lines.join("\n")).toMatch(/runner\s+anthropic/);
  lines.length = 0;
  await configGet(c, "project.name");
  await configGet(c, "packs");
  expect(lines[0]).toBe("demo");
  expect(JSON.parse(lines[1]!)).toEqual(["core"]);
  await expect(configGet(c, "project.nope")).rejects.toThrow(/Unknown config path/);
  await expect(configGet(c, "project.name.deeper")).rejects.toThrow(/Unknown config path/);
});

test("a missing config file is an error that points at init", async () => {
  const { root } = await project();
  await expect(applyConfigMutation(root, PACKS, { kind: "show" })).rejects.toThrow(/No litecode.config.json.*init/s);
});

test("invalid JSON, schema violations and TODO placeholders are refused without touching the file", async () => {
  const bad = await project("{ not json");
  await expect(applyConfigMutation(bad.root, PACKS, { kind: "show" })).rejects.toThrow();
  expect(await Bun.file(bad.path).text()).toBe("{ not json");

  const invalid = await project(JSON.stringify({ packs: [], project: {} }));
  await expect(applyConfigMutation(invalid.root, PACKS, { kind: "show" })).rejects.toThrow(/is invalid:\n.*packs/s);

  const todo = await project(JSON.stringify({ ...base(), project: { ...base().project, name: "TODO" } }));
  await expect(applyConfigMutation(todo.root, PACKS, { kind: "show" })).rejects.toThrow(/unfilled placeholders/);
});

test("set writes the validated config with two-space indent and a trailing newline", async () => {
  const { root, path } = await project(JSON.stringify(base()));
  const r = await applyConfigMutation(root, PACKS, { kind: "set", path: "project.defaultBranch", value: "trunk" });
  expect(r.changed).toBe(true);
  const text = await Bun.file(path).text();
  expect(text.endsWith("}\n")).toBe(true);
  expect(text).toContain('\n  "packs"');
  expect(JSON.parse(text).project.defaultBranch).toBe("trunk");
  await expect(applyConfigMutation(root, PACKS, { kind: "set", path: "", value: "x" })).rejects.toThrow(/path is required/);
  await expect(applyConfigMutation(root, PACKS, { kind: "set", path: "packs.x.y", value: "1" })).rejects.toThrow(/not an object/);
  await expect(applyConfigMutation(root, PACKS, { kind: "set", path: "project.name", value: "5" })).rejects.toThrow();
  expect(JSON.parse(await Bun.file(path).text()).project.defaultBranch).toBe("trunk");
});

test("targets and packs mutations report changed only when something changed, and are idempotent on disk", async () => {
  const { root, path } = await project(JSON.stringify(base()));
  const add = (action: "add" | "remove" | "set", value: string) =>
    applyConfigMutation(root, PACKS, { kind: "targets", action, value });
  expect((await add("add", "codex")).changed).toBe(false);
  expect((await add("add", "pi")).changed).toBe(true);
  const once = await Bun.file(path).text();
  expect((await add("add", "pi")).changed).toBe(false);
  expect(await Bun.file(path).text()).toBe(once);
  expect((await add("remove", "pi")).changed).toBe(true);
  expect((await add("set", "codex")).changed).toBe(true);
  expect(JSON.parse(await Bun.file(path).text()).targets).toEqual(["codex"]);

  const pack = (action: "add" | "remove" | "set", value: string) =>
    applyConfigMutation(root, PACKS, { kind: "packs", action, value });
  expect((await pack("add", "web")).changed).toBe(true);
  expect((await pack("add", "web")).changed).toBe(false);
  expect((await pack("set", "web,core")).changed).toBe(true);
  expect(JSON.parse(await Bun.file(path).text()).packs).toEqual(["web", "core"]);
});

test("packs remove drops the named pack and keeps core; removing core is still refused", async () => {
  const { root, path } = await project(JSON.stringify({ ...base(), packs: ["core", "web"] }));
  const pack = (value: string) => applyConfigMutation(root, PACKS, { kind: "packs", action: "remove", value });
  await expect(pack("core")).rejects.toThrow(/core pack cannot be removed/);
  expect((await pack("web")).changed).toBe(true);
  expect(JSON.parse(await Bun.file(path).text()).packs).toEqual(["core"]);
  expect((await pack("web")).changed).toBe(false);
});

test("show and get through applyConfigMutation never write", async () => {
  captureLog();
  const { root, path } = await project(JSON.stringify(base()));
  const before = await Bun.file(path).text();
  expect((await applyConfigMutation(root, PACKS, { kind: "show" })).changed).toBe(false);
  expect((await applyConfigMutation(root, PACKS, { kind: "get", path: "packs" })).changed).toBe(false);
  expect(await Bun.file(path).text()).toBe(before);
});

test("saveConfig rejects an invalid config before writing", async () => {
  const { path } = await project();
  await expect(saveConfig(path, { ...base(), packs: [] })).rejects.toThrow();
  expect(await Bun.file(path).exists()).toBe(false);
});

test("a rewrite keeps the configured values of every known key", async () => {
  const full = ConfigSchema.parse({
    ...base(),
    outDir: ".custom",
    tiers: { fast: "a", balanced: "b", reasoning: "c" },
    project: { ...base().project, defaultBranch: "trunk" },
  });
  const { root, path } = await project(JSON.stringify(full));
  await applyConfigMutation(root, PACKS, { kind: "targets", action: "add", value: "pi" });
  const after = await Bun.file(path).json();
  expect(after.outDir).toBe(".custom");
  expect(after.tiers).toEqual({ fast: "a", balanced: "b", reasoning: "c" });
  expect(after.project.defaultBranch).toBe("trunk");
});

test("interactive edit refuses to run without a TTY", async () => {
  const { root } = await project(JSON.stringify(base()));
  const had = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
  Object.defineProperty(process.stdin, "isTTY", { value: false, configurable: true });
  try {
    await expect(applyConfigMutation(root, PACKS, { kind: "edit" })).rejects.toThrow(/requires a TTY/);
  } finally {
    if (had) Object.defineProperty(process.stdin, "isTTY", had);
    else delete (process.stdin as { isTTY?: boolean }).isTTY;
  }
});
