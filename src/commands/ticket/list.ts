import { listPendingAdrs } from "../../decisions/pending.ts";
import { listTicketsDetailed } from "../../tickets/store.ts";
import { parseJournalEntries } from "../../report/journal.ts";
import { formatTokens, ticketTokens } from "../../report/tokens.ts";
import { tokensPerEpic } from "../../dashboard/build.ts";
import { c } from "../common.ts";
import type { TicketContext } from "./context.ts";

export async function ticketList(root: string, _argv: string[], { dir }: TicketContext): Promise<number> {
  const { tickets, errors } = await listTicketsDetailed(root, dir);
  const pendingByTicket = new Map((await listPendingAdrs(root, tickets)).map((p) => [p.ticketId, p]));
  for (const t of tickets) {
    const tk = ticketTokens(t.body, parseJournalEntries);
    const tokens = tk === undefined ? "" : c.dim(` · ${formatTokens(tk)} tokens`);
    console.log(`  ${t.status.padEnd(12)} ${t.id.padEnd(52)} ${c.dim(`${t.priority}/${t.size}`)}${tokens}`);
    const pending = pendingByTicket.get(t.id);
    if (pending) {
      console.log(`    ${c.yellow("⚠ ADR en attente d'approbation")} ${pending.adrPath} — lire dans ${pending.ticketPath}`);
    }
  }
  for (const e of errors) {
    console.log(`  ${c.red("error ")} ${e.path}: ${e.error}`);
  }
  const perEpic = tokensPerEpic(tickets, dir);
  if (perEpic.length > 0) {
    console.log(c.dim("\n  tokens per epic: " + perEpic.map(([e, n]) => `${e} ${formatTokens(n)}`).join(" · ")));
  }
  if (tickets.length === 0 && errors.length === 0) {
    console.log(c.dim(`No tickets in ${dir}. Create one with \`litecode ticket new\`.`));
  }
  return errors.length > 0 ? 1 : 0;
}
