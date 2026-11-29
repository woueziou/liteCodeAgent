# docs/ reading order

Start here if you are new to the repository. Read in this order; each step is short.

1. [`GLOSSARY.md`](../GLOSSARY.md): the vocabulary (ticket, epic, pack, install target).
2. The key decisions, then the rest of [`decisions/`](decisions/README.md) (format, numbering, index):
   - [0012](decisions/0012-local-ticket-buffer-as-sole-source-of-truth.md) local ticket buffer as the source of truth (accepted, partly superseded by 0015 and 0017)
   - [0015](decisions/0015-tickets-are-purely-local.md) tickets are purely local (accepted)
   - [0020](decisions/0020-implementer-in-isolated-worktree-with-explicit-ticket-root.md) implementer in an isolated worktree (accepted, partly superseded by 0023)
   - [0021](decisions/0021-size-proportional-implementation-flow.md) size-proportional implementation flow (accepted)
   - [0023](decisions/0023-isolation-mode-chosen-from-the-install-target.md) isolation mode chosen from the install target (accepted)
3. [`tickets/README.md`](tickets/README.md): the ticket contract and lifecycle.
4. `specs/`: specifications and measurements, e.g. [`closer-handoff-contract.md`](specs/closer-handoff-contract.md).
5. `agents/`: conventions the agents follow ([domain](agents/domain.md), [issue tracker](agents/issue-tracker.md), [triage labels](agents/triage-labels.md)).

Commands and conventions: [`CLAUDE.md`](../CLAUDE.md) and the [root README](../README.md). Run `bun run check` (tsc) and `bun test` before proposing a change.

Other material: [`design/litecode-design.pen`](design/litecode-design.pen) (the dashboard design file), [`upgrading-to-1.0.md`](upgrading-to-1.0.md).
