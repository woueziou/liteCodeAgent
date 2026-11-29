import { listTicketsDetailed, setTicketStatus } from "../../tickets/store.ts";
import { ALLOWED_TRANSITIONS, CLARIFICATION_MARKER, PENDING_ADR_HEADING, hasPendingAdr, hasUnresolvedClarification, isTransitionAllowed, TICKET_STATUSES, type StatusRole } from "../../tickets/spec.ts";
import { c } from "../common.ts";
import type { TicketContext } from "./context.ts";

export async function ticketMove(root: string, argv: string[], { dir }: TicketContext): Promise<number> {
  const id = argv[2];
  const to = argv[3] as StatusRole | undefined;
  if (!id || !to) {
    console.log(c.red("ticket move requires <id> <status>"));
    return 1;
  }
  if (!(TICKET_STATUSES as readonly string[]).includes(to)) {
    console.log(c.red(`--status must be one of ${TICKET_STATUSES.join(", ")}`));
    return 1;
  }
  const { tickets } = await listTicketsDetailed(root, dir);
  // Accepts either the full id (`0033-slug`) or just its leading `NNNN` — worktree
  // paths and ticket numbers elsewhere in this workflow are bare `NNNN`, so agents
  // following that convention would otherwise plausibly pass a number that only ever
  // matches the wrong argument.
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
  if (!isTransitionAllowed(ticket.status, to)) {
    console.log(
      c.red(`Refusing ${ticket.status} -> ${to} for ${ticket.id}: not an allowed transition.`) +
        c.dim(`\nAllowed from ${ticket.status}: ${ALLOWED_TRANSITIONS[ticket.status].join(", ") || "(none — terminal status)"}`),
    );
    return 1;
  }
  // Ticket 0035: a ticket carrying an unresolved `[À CLARIFIER]` marker never reaches
  // `planned` through this command — the one write both `dispatcher` and `triage` use to
  // move a ticket there, so gating it here covers both callers without duplicating the
  // rule in each agent's prose.
  if (to === "planned" && hasUnresolvedClarification(ticket.body)) {
    console.log(
      c.red(`Refusing ${ticket.status} -> planned for ${ticket.id}: body still carries an unresolved ${CLARIFICATION_MARKER} marker.`) +
        c.dim("\nResolve the open question and remove the marker before planning this ticket."),
    );
    return 1;
  }
  // Ticket 0067: same gate for an ADR draft nobody approved yet.
  if (to === "planned" && hasPendingAdr(ticket.body)) {
    console.log(
      c.red(`Refusing ${ticket.status} -> planned for ${ticket.id}: an "${PENDING_ADR_HEADING}" section awaits approval.`) +
        c.dim(`\nApprove the ADR, then rename that heading to "## ADR approuvé : NNNN" before planning this ticket.`),
    );
    return 1;
  }
  await setTicketStatus(root, ticket, to);
  console.log(`${c.green("moved")} ${ticket.id}: ${ticket.status} -> ${to}`);
  return 0;
}
