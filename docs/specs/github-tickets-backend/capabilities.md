# GitHub capabilities for the tickets backend: spike results

Spike of ticket 0093, input to [ADR 0028](../../decisions/0028-github-issues-as-a-second-ticket-backend.md). Run on 2026-10-30 with `gh` 2.103.0 and a token with scopes `gist, project, read:org, repo, workflow, write:packages`.

Method: introspection of the public GraphQL schema (read-only), then two throwaway user-level Projects (draft items first, then issues of a private throwaway repository). Both Projects were deleted afterwards.

Status of each claim: **verified live**, **verified in the schema** (the mutation exists, its behaviour was not exercised), or **unverified**.

## Findings

| # | Question | Result | Status |
|---|----------|--------|--------|
| a | Create a Project and single-select fields | `createProjectV2` and `createProjectV2Field` work. Creating a field whose name exists fails with `UNPROCESSABLE: Name has already been taken`, so a re-run cannot duplicate a field. Read before writing anyway. | verified live |
| b | Edit single-select options | `updateProjectV2Field` replaces the whole option list. Options passed **with their existing `id`** keep that id, and an item's value survives a rename (`Todo` became `backlog`, same id, value kept). Options passed **without `id`** get new ids and **an item's value is lost**. Always read the current options first and send them back with their ids. | verified live |
| c | Create views | `createProjectV2View` exists with layouts `BOARD_LAYOUT`, `TABLE_LAYOUT`, `ROADMAP_LAYOUT`. A Board view is grouped into columns by `Status` on its own (`verticalGroupByFields: Status`). `ProjectV2ViewConfigurationInput` only accepts `visibleFieldIds`: **no API to set grouping, sorting or the roadmap date fields on creation**. A filter can be set with `updateProjectV2View`. | verified live (create, Board grouping); filter and `visibleFieldIds` verified in the schema only |
| c2 | View names | Not unique. Creating `Board` twice produced two views. Check by name before creating. | verified live |
| d | Default Status field | A new Project comes with a single-select `Status` (Todo, In Progress, Done) and one Table view. It can be reused: rename its options and add ours, keeping the first option's id. | verified live |
| e | Token scopes | The `project` scope was present and enough for every call above. `gh auth refresh -s project` is the usual fix when it is missing. The error text of a missing scope was not captured. Org-owned Projects and SSO were not tested. | unverified for the missing-scope message and for orgs |
| f | Dependencies and sub-issues | `addSubIssue` and `addBlockedBy` work (a parent shows `subIssues.totalCount`, a child shows `blockedBy`). Adding the same dependency twice fails with `Target issue has already been taken`, so check before adding. Availability on other plans was not tested. | verified live |
| g | Issue body size limit | **65,536 characters** (a body of 65,537 is refused with `body is too long (maximum is 65536 characters)`). A long progress journal can hit it; comments are the escape hatch. | verified live |
| h | Optimistic concurrency on a body edit | **Not available.** A PATCH with `If-Match` is refused (`Conditional request headers are not allowed in unsafe requests`). The only protection is to re-read the body just before writing and compare. | verified live |
| i | Rate limit | The GraphQL budget is 5,000 points per hour. A read of a Project's items (first 100) cost 1 point. | verified live |
| j | Draft items | `addProjectV2DraftIssue` and `updateProjectV2ItemFieldValue` work without a repository. Useful for tests, not a ticket model (a draft has no number). | verified live |
| k | Issue in a Project | `addProjectV2ItemById` with an issue is idempotent: adding the same issue twice returns the same item id. Closing the issue sets the item's `Status` to `Done` by itself (a built-in Project workflow). With our own options (`done` in lower case, renamed from `Done`) it is **not known** whether that workflow still fires; measure before setup relies on it. | verified live (idempotence, auto-Done on the default option); unverified on renamed options |
| l | Reading items right after adding one | An `items(first:20)` read made immediately after `addProjectV2ItemById` returned zero items, while the item's field value was already readable. Treat the listing as eventually consistent; do not read-then-conclude inside one command. | observed once, cause unverified |

## What this changes in the plan

- **Views can be created**, contrary to the orchestrator's recollection. What cannot be done is configuring them: Board groups by Status by default, but a Table grouping, a sort, or the Roadmap date fields stay manual. The setup should create Board, Table and Roadmap if missing, then print the manual steps that remain.
- **Dependencies, sub-issues, the 65,536-character body limit and the absence of `If-Match`** are now measured: the ADR's re-read-before-write journal and the comments fallback stand.
- **Option updates are dangerous.** Setup must read, merge by name and resend ids, never send a bare list.
- Project setup is idempotent by name for fields and must be made so by hand for views.

## Still to measure before the slices that depend on it

- Whether the built-in "item closed" workflow still sets the Status when its options were renamed (row k).
- The error message when the `project` scope is missing (the spike token had it; removing a scope from a live token was not attempted).
- Organisation-owned Projects and SSO. The token sees ten organisations; nothing was created in any of them, because it would be visible to their teams.

The throwaway repository `woueziou/litecode-spike-delete-me` (private) holds three test issues and one with a 65,536-character body. The token has no `delete_repo` scope, so it must be deleted by hand: `gh auth refresh -s delete_repo && gh repo delete woueziou/litecode-spike-delete-me --yes`.
