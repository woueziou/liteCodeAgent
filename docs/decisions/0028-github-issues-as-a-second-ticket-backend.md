---
generated_by: claude
task: "0093"
---

# 0028. GitHub issues as a second ticket backend, local stays the default

Status: proposed
Date: 2026-10-30

Amends: ADR 0015 (does not supersede it).

## Context

ADR 0015 made tickets purely local files. It rejected GitHub issues for five reasons: a second copy of every ticket, a `synced` dirty flag, the issue number as the ticket's identity, an invariant ("only `sync` talks to gh") that could not be enforced, and the secondary rate limit.

The owner now wants teams that live in GitHub to be able to keep their tickets there, with status, priority and size in a GitHub Project (v2), and to choose at configuration time between the two. Local files stay the default: they work offline and cost no token to read.

Facts about GitHub were checked by the spike of ticket 0093 (`docs/specs/github-tickets-backend/capabilities.md`). The ones this ADR rests on:

- A Project, its single-select fields and its views can be created through the GraphQL API. A Board view groups by `Status` on its own. Grouping, sorting and roadmap dates cannot be configured through the API.
- Updating a single-select field replaces its option list. Options sent without their `id` are recreated and **lose the values already set on items**.
- Field names are unique per Project (a duplicate is refused). View names are not.
- Issue dependencies (`addBlockedBy`) and sub-issues (`addSubIssue`) work; a duplicate dependency is refused. An issue body is limited to 65,536 characters, and a body edit cannot be made conditional (`If-Match` is refused), so a lost update can only be detected by re-reading before writing. Closing an issue sets a Project item's Status to `Done` by itself on the default option; whether that survives renamed options, the message of a missing scope, and organisation-owned Projects were not measured.

## Decision

1. **Two backends, one seam.** `project.tickets.backend = local | github`, optional, default `local`. A `TicketBackend` interface (list, get, create, setStatus, appendNote, findDuplicates) returns the existing `Ticket`, `TicketMeta`, `TicketListing` and `NewTicket` types. `Ticket.path` becomes optional and a neutral `ref` is added, additively. Local behaviour and output do not change.
2. **One copy, never two.** In github mode there are no ticket files and nothing is mirrored to disk. There is no dirty flag and no sync command. `ticket sync` stays removed.
3. **Identity.** The issue number is authoritative. The id shown to agents is the zero-padded number plus a slug frozen at creation (`0093-add-backend`), kept in a hidden marker in the body. If the marker is lost, lookups by number still work. Issue numbers share a sequence with pull requests, so ids have gaps. Above 9999 the id pattern `^\d{4}-` must be widened first.
4. **Field mapping.** The type is an issue label. Status, Priority and Size are Project single-select fields, with the seven pipeline statuses as the Status options. `done` also closes the issue, and leaving `done` stays forbidden. `assignedAgent` and `dueDate` are Project fields, or body lines if that proves awkward.
5. **One authority on status: `litecode ticket move`.** The pull request references the issue with `Refs #n`, never `Closes #n`: closing on merge would race with `ticket move done` and bypass the status machine. Rejected: `Closes #n` plus a reconciliation job, which is a second writer, the very problem ADR 0015 named.
6. **Body contract.** The four sections, the `[À CLARIFIER]` marker and the pending-ADR heading live in the issue body and use the existing parsers. A human edit in the GitHub UI is tolerated: a missing section becomes a doctor warning, not a crash.
7. **Progress journal in the body**, appended by `ticket note`. GitHub offers no conditional write, so the body is re-read immediately before writing and a changed body aborts and retries; the window between the read and the write remains. The body cannot exceed 65,536 characters: past a threshold below that, `ticket note` moves the journal to comments instead of failing.
8. **Epics and blocked-by.** An epic is a label `epic:<name>` (sub-issues if confirmed). Blocked-by uses native dependencies if they behave, otherwise a `Blocked by #n` body line.
9. **Enforcement replaces "only sync talks to gh".** All `gh` access goes through `src/gh.ts` and the github backend modules. A test fails when any other source file spawns `gh`. Agents reach GitHub only through `litecode ticket *`, and the github pack variants forbid `gh issue`, `gh project` and `gh api` by test. Honest limit: this is enforced for CLI code and by pack text for agents. An agent with a shell could still run raw `gh`.
10. **Failure semantics.** No silent fallback to local files. Distinct errors, each with its fix: `gh` missing, not authenticated, missing `project` scope (`gh auth refresh -s project`), quota drained (with reset time), offline. Reads fail; `litecode doctor` degrades to warnings.
11. **Idempotent creation.** Issue creation and Project writes are separate calls. `create` stamps a key in the body, looks for it first, and resumes at the first missing step.
12. **Rate limits.** Batched GraphQL reads, one cache per command, spaced writes, and a duplicate check against one cached issue list.
13. **Project setup is opt-in and idempotent** (`litecode ticket github setup`), available only in github mode. It creates the Project or attaches an existing number. It reads the existing fields and options and **sends every existing option back with its `id`**; it never replaces a list blindly. It creates the Board, Table and Roadmap views only if no view of that name exists. What the API cannot configure (Table grouping, sorting, roadmap dates) is printed as manual steps and recorded as not done.
14. **The choice is offered at configuration.** The wizard asks "Where do tickets live?" and shows a pros and cons table first (offline use, speed, rate limits and token scopes, team visibility, one copy versus two, agent reliability, token cost, migration effort, reversibility). Enter accepts `local`. Choosing github runs the doctor check and offers the Project setup. Existing projects are never asked on upgrade; the upgrade summary mentions the option. Non-interactive runs take `--tickets-backend`.
15. **Mode switching.** Local to github is supported with a dry run, a log, resumability and an id mapping table. The reverse is a read-only import in the style of ADR 0019. Losses: epic directories and `importedFrom` going to github, comments coming back.
16. **What changes in ADR 0015.** In github mode only, the rule that agents commit ticket edits on the default branch is off, since there are no ticket files. `project.board.number` and `import-board` (ADR 0019) are untouched.

## Answers to ADR 0015's objections (github mode)

- **Double copy:** one copy, the issue; no file mirrors it.
- **`synced` dirty flag:** nothing to sync, so no flag.
- **Issue number as identity:** yes, deliberately, as the authoritative key, with a stable `NNNN-slug` display id so existing consumers keep working.
- **Unenforceable invariant:** replaced by a module boundary and an import test; the residual risk is stated in decision 9.
- **Secondary rate limit:** a call budget, write pacing and a per-command cache, with a drained quota and a secondary limit reported as distinct errors.

## Consequences

- Teams get shared visibility and a Project board. The costs are network dependence, rate limits, token scopes, more moving parts, and agent reliability tied to GitHub's availability.
- Local mode keeps offline use, speed and zero token cost for ticket reads.
- Migration is one-way in practice; going back is a read-only import.
- Two sets of pack wording exist, selected by a derived template flag, and the pack test is split per backend. With the flag off, the rendered pack is byte-identical to today's.
- Views are partly manual: the setup creates them, but the owner configures the rest in the GitHub UI.

## Alternatives rejected

- Supersede ADR 0015 and make github the only backend: loses offline use and forces every project onto GitHub.
- Mirror issues to files with a sync command: recreates the double copy and the dirty flag.
- Silent fallback to local files when GitHub is unreachable: recreates the double copy.
- Status as labels instead of a Project field: simpler API, but not what the owner asked for.

## Questions for the validation

1. Is `Refs #n` on pull requests acceptable in place of `Closes #n` (decision 5)?
2. If a human closes an issue or changes Status in the Project UI outside `litecode`, is that a legitimate transition, or drift that `doctor` reports?
3. May the committed `docs/dashboard.html` snapshot carry issue content for a private repository in github mode?
4. One Project per repository, or one shared across repositories?
5. Widen the id pattern beyond 9999 now, or leave it out of scope?
6. ADR number 0026 is not unused: `0026-litecode-uninstall-removes-only-what-a-lockfile-vouches-for.md` (commit 6859149) sits on the pushed, unmerged branch `origin/restructure/0093-uninstall`, so main has no 0026 yet. This ADR takes 0028 and leaves 0026 to that branch.
