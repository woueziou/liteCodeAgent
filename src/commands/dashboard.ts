import { resolve, dirname } from "node:path";
import { mkdir } from "node:fs/promises";
import { loadConfig } from "../config.ts";
import { buildDashboard } from "../dashboard/build.ts";
import { renderDashboard } from "../dashboard/render.ts";
import { startDashboardServer, DEFAULT_PORT, DEFAULT_HOST } from "../dashboard/serve.ts";
import { c, readVersion } from "./common.ts";
import { usage } from "./help.ts";
import { arg, repeatedArg } from "./args.ts";

/**
 * Two mutually-exclusive modes (ADR 0017): `--build` writes a committed, point-in-time
 * snapshot (`docs/dashboard.html`, browsable straight from GitHub); `--serve` starts a
 * local, read-only `Bun.serve` process that re-reads the ticket/ADR buffer on every
 * request instead. Passing both, or neither, is a usage error (exit 1) — this replaces the
 * old "dashboard requires --build ..." message; anything matching that old text now breaks
 * (documented breaking change, see ADR 0017 point 5 / release notes).
 */
export async function cmdDashboard(root: string, argv: string[]): Promise<number> {
  const wantsBuild = argv.includes("--build");
  const wantsServe = argv.includes("--serve");

  if (wantsBuild && wantsServe) {
    console.log(c.red("dashboard: --build and --serve are mutually exclusive, pass only one"));
    return 1;
  }
  if (!wantsBuild && !wantsServe) {
    usage(await readVersion());
    return 1;
  }

  const { config } = await loadConfig(root);
  const dir = config.project.tickets.dir;

  if (wantsServe) {
    const portArg = arg(argv, "--port");
    const hostArg = arg(argv, "--host");
    const port = portArg ? Number(portArg) : DEFAULT_PORT;
    if (portArg && (!Number.isInteger(port) || port <= 0 || port > 65535)) {
      console.log(c.red(`dashboard: invalid --port '${portArg}'`));
      return 1;
    }

    const configAllowHosts = config.project.dashboard?.allowedHosts ?? [];
    let cliAllowHosts: string[];
    try {
      cliAllowHosts = repeatedArg(argv, "--allow-host");
    } catch (e) {
      console.log(c.red(`dashboard: ${(e as Error).message}`));
      return 1;
    }
    const allowHosts = [...configAllowHosts, ...cliAllowHosts];
    const wildcard = allowHosts.find((h) => h.includes("*"));
    if (wildcard) {
      // Named its actual source (config vs --allow-host): a wildcard from litecode.config.json's
      // project.dashboard.allowedHosts would otherwise point the operator at a CLI flag they
      // never passed (bug-hunter finding on this PR).
      const source = cliAllowHosts.includes(wildcard) ? "--allow-host" : "project.dashboard.allowedHosts";
      console.log(c.red(`dashboard: '${wildcard}' (from ${source}) is a wildcard, which is never accepted (DNS-rebinding protection)`));
      return 1;
    }

    try {
      await startDashboardServer(root, dir, { port, host: hostArg ?? DEFAULT_HOST, allowHosts });
    } catch (e) {
      console.log(c.red(`dashboard: ${(e as Error).message}`));
      return 1;
    }
    // Stays alive: startDashboardServer registers its own SIGINT handler (exit 0) and
    // Bun.serve keeps the process running until then.
    return new Promise<number>(() => {});
  }

  const outArg = arg(argv, "--out");
  const outPath = resolve(root, outArg ?? "docs/dashboard.html");

  const data = await buildDashboard(root, dir);
  const html = renderDashboard(data);
  await mkdir(dirname(outPath), { recursive: true });
  await Bun.write(outPath, html);

  console.log(`${c.green("built")} ${outPath} (${data.total} ticket(s), ${data.blockedTickets.length} bloqué(s))`);
  if (data.loadErrors.length > 0) {
    console.log(c.yellow(`  ${data.loadErrors.length} fichier(s) en échec de lecture — voir \`litecode doctor\`.`));
  }
  if (data.adrLoadErrors.length > 0) {
    console.log(c.yellow(`  ${data.adrLoadErrors.length} ADR(s) en échec de lecture.`));
  }
  return 0;
}
