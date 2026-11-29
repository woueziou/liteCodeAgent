import { loadConfig } from "../config.ts";
import { c, readVersion } from "./common.ts";
import { usage } from "./help.ts";
import { ticketImportBoard } from "./ticket/import-board.ts";
import { ticketList } from "./ticket/list.ts";
import { ticketMigrate } from "./ticket/migrate.ts";
import { ticketMove } from "./ticket/move.ts";
import { ticketNew } from "./ticket/new.ts";
import { ticketNote } from "./ticket/note.ts";

/** `litecode ticket <sub>`: resolves the config once, then hands off to one module per subcommand. */
export async function cmdTicket(root: string, argv: string[]): Promise<number> {
  const sub = argv[1];
  const { config } = await loadConfig(root);
  const dir = config.project.tickets.dir;

  if (!config.project.tickets.enabled) {
    console.log(c.red("Ticket buffer is disabled: set project.tickets.enabled to true in config to use `litecode ticket`."));
    return 1;
  }

  const context = { config, dir };
  if (sub === "new") return ticketNew(root, argv, context);
  if (sub === "list") return ticketList(root, argv, context);
  if (sub === "migrate") return ticketMigrate(root, argv, context);
  if (sub === "import-board") return ticketImportBoard(root, argv, context);
  if (sub === "move") return ticketMove(root, argv, context);
  if (sub === "note") return ticketNote(root, argv, context);

  usage(await readVersion());
  return 1;
}
