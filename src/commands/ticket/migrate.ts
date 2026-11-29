import { listTicketsDetailed, writeTicket } from "../../tickets/store.ts";
import { CURRENT_SCHEMA_VERSION, migrateTicket } from "../../tickets/spec.ts";
import { c } from "../common.ts";
import type { TicketContext } from "./context.ts";

export async function ticketMigrate(root: string, argv: string[], { dir }: TicketContext): Promise<number> {
  const { tickets, errors } = await listTicketsDetailed(root, dir);
  for (const e of errors) console.log(`  ${c.red("error ")} ${e.path}: ${e.error}`);
  const legacy = tickets.filter((t) => t.schemaVersion < CURRENT_SCHEMA_VERSION);
  if (legacy.length === 0) {
    console.log(c.green(`Every ticket in ${dir} is already schema v${CURRENT_SCHEMA_VERSION}.`));
    return errors.length > 0 ? 1 : 0;
  }
  // `serializeTicket` now carries an *already-parsed* unknown key through any rewrite
  // (ticket 0042) — a strict improvement for `ticket move`, though not a full round-trip
  // guarantee for every possible value (see `Ticket.extraFrontmatter`'s doc comment).
  // Migrating a v1 ticket is treated as higher-stakes here, since it's the one place a
  // legacy file gets permanently locked into schema v2: this parser is a flat
  // `key: value`-per-line reader with no notion of YAML lists/maps/comments, so a
  // hand-written non-scalar shape (`tags: [a, b]`, a value with a trailing `# comment`, a
  // nested map whose indented lines get read as bogus top-level keys) is already misread
  // by the time it reaches `t.extraFrontmatter` — writing it back out would silently bake
  // that misreading into the file, permanently, where leaving a v1 ticket alone left the
  // original (correctly YAML-shaped) file untouched instead. So this keeps the same
  // refuse-unless-`--force` gate `ticket migrate` always had for unknown keys, just built
  // from the ticket already parsed above instead of re-reading the file.
  const dropped = new Map<string, string[]>();
  for (const t of legacy) {
    console.log(`  ${c.yellow("migrate")} ${t.path} ${c.dim(`(v${t.schemaVersion} → v${CURRENT_SCHEMA_VERSION})`)}`);
    const extra = Object.keys(t.extraFrontmatter);
    if (extra.length > 0) {
      dropped.set(t.path, extra);
      console.log(`    ${c.yellow("unsure about")} unknown frontmatter key(s): ${extra.join(", ")}`);
    }
  }
  if (dropped.size > 0 && !argv.includes("--force")) {
    console.log(
      c.red(`\n${dropped.size} ticket(s) carry frontmatter keys v2 doesn't know; migrating might misread them.`) +
        c.dim(
          "\nCheck they're plain scalars (not a list/map/comment) by hand, then re-run with --force to migrate them too.",
        ),
    );
    return 1;
  }
  if (!argv.includes("--apply")) {
    console.log(c.dim(`\nDry run. Re-run with --apply to rewrite ${legacy.length} ticket(s).`));
    return 0;
  }
  for (const t of legacy) await writeTicket(root, migrateTicket(t));
  console.log(c.green(`\nMigrated ${legacy.length} ticket(s).`));
  return errors.length > 0 ? 1 : 0;
}
