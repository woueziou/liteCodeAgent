import { loadConfig, TARGETS, TARGET_INFO, selectedTargets } from "../config.ts";
import { listPacks, loadPack } from "../packs.ts";
import { applyConfigMutation } from "../config-edit.ts";
import { isInteractive, multiSelect } from "../prompt.ts";
import { cmdInstall } from "./install.ts";
import { c, PACKS_ROOT } from "./common.ts";

/** Turns `config targets` / `config packs` with no action into a pick-from-a-list prompt. */
async function chooseInteractively(
  root: string,
  kind: "targets" | "packs",
): Promise<string | null> {
  if (!isInteractive()) {
    console.error(
      `Usage: litecode config ${kind} <set|add|remove> <list>\n` +
        `Run it in a terminal to pick from a list instead, or see \`litecode ${kind}\`.`,
    );
    return null;
  }

  const { config } = await loadConfig(root);
  if (kind === "targets") {
    const enabled = selectedTargets(config);
    const picked = await multiSelect(
      "Which coding tools should LiteCodeAgent install into?",
      TARGETS.map((target) => ({
        label: TARGET_INFO[target].label,
        hint: `${TARGET_INFO[target].description} \u2192 ${TARGET_INFO[target].directory}`,
        value: target as string,
        selected: enabled.includes(target),
      })),
    );
    return picked.join(",");
  }

  const available = await listPacks(PACKS_ROOT);
  const picked = await multiSelect(
    "Which packs should be installed?",
    await Promise.all(
      available.map(async (name) => {
        const pack = await loadPack(PACKS_ROOT, name);
        return {
          label: name,
          hint: pack.manifest.description,
          value: name as string,
          selected: config.packs.includes(name),
        };
      }),
    ),
  );
  return picked.join(",");
}

export async function cmdConfig(root: string, argv: string[]): Promise<number> {
  const sub = argv[1];
  const apply = argv.includes("--apply");

  // An empty `config targets` used to be an error; now it opens the picker.
  if ((sub === "targets" || sub === "packs") && !argv[2]) {
    const chosen = await chooseInteractively(root, sub);
    if (chosen === null) return 1;
    if (!chosen) {
      console.log(c.dim("Nothing selected; leaving the config unchanged."));
      return 0;
    }
    argv = [argv[0] ?? "config", sub, "set", chosen, ...(apply ? ["--apply"] : [])];
  }

  const mutation = (() => {
    if (!sub || sub === "show") return { kind: "show" as const };
    if (sub === "edit") return { kind: "edit" as const };
    if (sub === "get") {
      const path = argv[2];
      if (!path) throw new Error("Usage: litecode config get <path>");
      return { kind: "get" as const, path };
    }
    if (sub === "set") {
      const path = argv[2];
      const value = argv[3];
      if (!path || value === undefined) throw new Error("Usage: litecode config set <path> <value>");
      return { kind: "set" as const, path, value };
    }
    if (sub === "targets" || sub === "packs") {
      const action = argv[2];
      const value = argv[3];
      if (!action || !value || !["set", "add", "remove"].includes(action)) {
        throw new Error(`Usage: litecode config ${sub} <set|add|remove> <list>`);
      }
      const verb = action as "set" | "add" | "remove";
      return sub === "targets"
        ? { kind: "targets" as const, action: verb, value }
        : { kind: "packs" as const, action: verb, value };
    }
    throw new Error(`Unknown config command: ${sub}`);
  })();

  const { config, path, changed } = await applyConfigMutation(root, PACKS_ROOT, mutation);
  if (mutation.kind === "set" && /^project\.agentSkills(\.|$)/.test(mutation.path)) {
    console.log(c.yellow(`warning: ${mutation.path} is ignored (ADR 0024): no agent preloads skills, name them in a routing rule instead.`));
  }
  if (changed) {
    console.log(`${c.green("Updated")} ${path}`);
    if (mutation.kind === "targets" || mutation.kind === "packs" || mutation.kind === "set") {
      console.log(`${c.bold("Tools")}    ${selectedTargets(config).join(", ")}`);
      console.log(`${c.bold("Packs")}    ${config.packs.join(", ")}`);
    }
  } else if (mutation.kind === "edit" && !changed) {
    console.log(c.dim("No changes."));
  }

  if (apply && changed) return cmdInstall(root, ["install", "--apply"]);
  if (apply && !changed) console.log(c.dim("Nothing to install."));
  if (changed && !apply) {
    console.log(c.dim("\nRe-run with --apply to render packs for the new settings."));
  }
  return 0;
}
