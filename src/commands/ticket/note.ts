import { resolve } from "node:path";
import { appendTicketNote, listTicketsDetailed } from "../../tickets/store.ts";
import { c } from "../common.ts";
import { arg } from "../args.ts";
import type { TicketContext } from "./context.ts";

// `ticket note` (ticket 0057): the one sanctioned way to append a note to a ticket file
// from Bash instead of an Edit/Write on the file directly. Paired with `--project`
// (already the global root override, see `root` below), this lets an agent running
// inside its own isolated worktree still land the note on the primary checkout's copy
// of the ticket, on the default branch, without ever touching a relative path that
// would otherwise resolve inside the worktree.
export async function ticketNote(root: string, argv: string[], { dir }: TicketContext): Promise<number> {
  const id = argv[2];
  const file = arg(argv, "--file");
  if (!id || !file) {
    console.log(c.red("ticket note requires <id> --file <path>"));
    return 1;
  }
  const noteText = await Bun.file(resolve(file)).text();
  if (!noteText.trim()) {
    console.log(c.red(`ticket note: ${file} is empty`));
    return 1;
  }
  const { tickets } = await listTicketsDetailed(root, dir);
  const exact = tickets.find((t) => t.id === id);
  const byNumber = exact ? [exact] : tickets.filter((t) => t.id.startsWith(`${id}-`));
  if (byNumber.length === 0) {
    console.log(c.red(`No ticket with id ${id} in ${dir}.`));
    return 1;
  }
  if (byNumber.length > 1) {
    console.log(c.red(`"${id}" matches more than one ticket: ${byNumber.map((t) => t.id).join(", ")}. Use the full id.`));
    return 1;
  }
  const ticket = byNumber[0]!;
  await appendTicketNote(root, ticket, noteText);
  console.log(`${c.green("noted")} ${ticket.id}`);
  return 0;
}
