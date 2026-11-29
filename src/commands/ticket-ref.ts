import { listTicketsDetailed } from "../tickets/store.ts";

/** A ticket is named by its id (`0030-slug`) or its number (`0030`, `30`, `#0030`), like `ticketStatus`. */
export async function findTicketByRef(root: string, dir: string, ref: string) {
  const { tickets } = await listTicketsDetailed(root, dir);
  const bare = ref.replace(/^#/, "");
  const key = /^\d{1,4}$/.test(bare) ? bare.padStart(4, "0") : bare;
  return tickets.find((t) => t.id === key || t.id.startsWith(`${key}-`));
}
