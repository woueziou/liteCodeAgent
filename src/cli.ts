#!/usr/bin/env bun
import { resolve } from "node:path";
import { RateLimitError } from "./gh.ts";
import { projectBehind } from "./version-notice.ts";
import { arg, stripFlag } from "./commands/args.ts";
import { c, readVersion } from "./commands/common.ts";
import { cmdConfig } from "./commands/config.ts";
import { cmdDashboard } from "./commands/dashboard.ts";
import { cmdDoctor } from "./commands/doctor.ts";
import { cmdGuardBranch } from "./commands/guard-branch.ts";
import { usage } from "./commands/help.ts";
import { cmdInit } from "./commands/init.ts";
import { cmdInstall } from "./commands/install.ts";
import { cmdIsolation } from "./commands/isolation.ts";
import { cmdPacks } from "./commands/packs.ts";
import { cmdResume } from "./commands/resume.ts";
import { cmdRun } from "./commands/run.ts";
import { cmdSetup } from "./commands/setup.ts";
import { cmdStatus } from "./commands/status.ts";
import { cmdTargets } from "./commands/targets.ts";
import { cmdTicket } from "./commands/ticket.ts";
import { cmdTokenReport } from "./commands/token-report.ts";
import { cmdUpgrade } from "./commands/upgrade.ts";
import { cmdVerifyReport } from "./commands/verify-report.ts";

const VERSION = await readVersion();

const argv = process.argv.slice(2);
// A `--project` with no usable value must never fall back to the cwd: an isolated
// implementer passing an unset/empty path would otherwise write its ticket changes into
// its own worktree copy while reporting success (ticket 0057, bug-hunter finding).
const projectArg = arg(argv, "--project");
if (argv.some((a) => a.startsWith("--project="))) {
  console.log(c.red("--project takes its value as a separate argument: --project <dir>"));
  process.exit(1);
}
if (argv.includes("--project") && (!projectArg?.trim() || projectArg.startsWith("--"))) {
  console.log(c.red("--project requires a non-empty directory path"));
  process.exit(1);
}
const root = resolve(projectArg ?? process.cwd());

// Quiet for commands that run in hooks or scripts, and for the ones that fix the lag.
const NO_NOTICE = new Set(["--version", "-v", "--help", "-h", "setup", "init", "upgrade", "guard-branch", undefined]);
if (!NO_NOTICE.has(argv[0])) {
  const behind = await projectBehind(root, VERSION).catch(() => null);
  if (behind) {
    console.error(c.yellow(`This project was installed with litecode ${behind}, behind the installed ${VERSION}. Run \`litecode upgrade\`.`));
  }
}

try {
  const code = await (async () => {
    switch (argv[0]) {
      case "--version":
      case "-v":
        console.log(VERSION);
        return 0;
      case "--help":
      case "-h":
        usage(VERSION);
        return 0;
      case "setup": return cmdSetup(root, argv);
      case "init": return cmdInit(root, argv);
      case "upgrade": return cmdUpgrade(root, argv);
      case "targets": return cmdTargets(root);
      case "packs": return cmdPacks(argv);
      case "install": return cmdInstall(root, argv);
      case "status": return cmdStatus(root);
      case "config": return cmdConfig(root, argv);
      case "run": return cmdRun(root, argv);
      case "ticket": return cmdTicket(root, stripFlag(argv, "--project"));
      case "guard-branch": return cmdGuardBranch(root, argv);
      case "isolation": return cmdIsolation(root, argv);
      case "dashboard": return cmdDashboard(root, argv);
      case "verify-report": return cmdVerifyReport(root, argv);
      case "doctor": return cmdDoctor(root, argv);
      case "resume": return cmdResume(root, argv);
      case "token-report": return cmdTokenReport(root, argv);
      default: usage(VERSION); return argv[0] ? 1 : 0;
    }
  })();
  process.exit(code);
} catch (err) {
  if (err instanceof RateLimitError) {
    console.error(c.yellow(`\n${err.message}`));
    process.exit(2);
  }
  console.error(c.red(`\n${(err as Error).message}`));
  process.exit(1);
}
