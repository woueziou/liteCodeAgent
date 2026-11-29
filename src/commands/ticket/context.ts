import type { Config } from "../../config.ts";

/** What every `ticket` subcommand needs, resolved once by the dispatcher in `../ticket.ts`. */
export type TicketContext = { config: Config; dir: string };
