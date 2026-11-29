import { createTicket, listTickets } from "../../tickets/store.ts";
import { PRIORITIES, SIZES, type Priority, type Size } from "../../tickets/spec.ts";
import { findDuplicate, localDedupeCandidates } from "../../tickets/dedupe.ts";
import { c } from "../common.ts";
import { arg } from "../args.ts";
import type { TicketContext } from "./context.ts";

export async function ticketNew(root: string, argv: string[], { dir }: TicketContext): Promise<number> {
  const title = arg(argv, "--title");
  const label = arg(argv, "--label") as "bug" | "feature" | "doc" | "chore" | undefined;
  const LABELS = ["bug", "feature", "doc", "chore"] as const;
  if (!title || !label) {
    console.log(c.red("ticket new requires --title <text> and --label <bug|feature|doc|chore>"));
    return 1;
  }
  if (!(LABELS as readonly string[]).includes(label)) {
    console.log(c.red(`--label must be one of ${LABELS.join(", ")}`));
    return 1;
  }
  const priority = arg(argv, "--priority") as Priority | undefined;
  const size = arg(argv, "--size") as Size | undefined;
  if (priority && !(PRIORITIES as readonly string[]).includes(priority)) {
    console.log(c.red(`--priority must be one of ${PRIORITIES.join(", ")}`));
    return 1;
  }
  if (size && !(SIZES as readonly string[]).includes(size)) {
    console.log(c.red(`--size must be one of ${SIZES.join(", ")}`));
    return 1;
  }
  if (!argv.includes("--force")) {
    const duplicate = findDuplicate(title, localDedupeCandidates(await listTickets(root, dir)));
    if (duplicate) {
      console.log(
        c.red(`Likely duplicate of local ticket ${duplicate.candidate.ref}: "${duplicate.candidate.title}" (${duplicate.reason}).`),
      );
      console.log(c.dim("If this is genuinely different work that just reads similarly, re-run with --force to create it anyway."));
      return 1;
    }
  }
  const body = arg(argv, "--body") ?? `${title}\n`;
  const epic = arg(argv, "--epic");
  if (argv.includes("--epic") && (!epic || epic.startsWith("--"))) {
    console.log(c.red("--epic requires a name"));
    return 1;
  }
  let ticket;
  try {
    ticket = await createTicket(root, dir, { title, label, body, priority, size, epic });
  } catch (e) {
    console.log(c.red((e as Error).message));
    return 1;
  }
  console.log(`${c.green("created")} ${ticket.path}`);
  return 0;
}
