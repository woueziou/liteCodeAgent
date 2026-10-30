# GitHub capabilities for the tickets backend: spike results

Spike of ticket 0093, input to [ADR 0028](../../decisions/0028-github-issues-as-a-second-ticket-backend.md). Run on 2026-10-30 with `gh` 2.103.0 and a token with scopes `gist, project, read:org, repo, workflow, write:packages`.

Method: introspection of the public GraphQL schema (read-only), then one throwaway user-level Project holding draft items (no repository touched). The Project was deleted afterwards; the node no longer resolves.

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
| f | Dependencies and sub-issues | Mutations `addBlockedBy`, `removeBlockedBy`, `addSubIssue`, `removeSubIssue`, `reprioritizeSubIssue` exist. Availability per plan and behaviour were not exercised (it needs a repository with issues). | verified in the schema |
| g | Issue body size limit | Not measured. | unverified |
| h | Optimistic concurrency on a body edit | Not measured. A re-read just before write (compare, then retry) is the fallback the ADR assumes. | unverified |
| i | Rate limit | The GraphQL budget was 5,000 points per hour (4,699 left at the start). Cost of a project-items read not measured. | partly verified |
| j | Draft items | `addProjectV2DraftIssue` and `updateProjectV2ItemFieldValue` work without a repository. Useful for tests, not a ticket model (a draft has no number). | verified live |

## What this changes in the plan

- **Views can be created**, contrary to the orchestrator's recollection. What cannot be done is configuring them: Board groups by Status by default, but a Table grouping, a sort, or the Roadmap date fields stay manual. The setup should create Board, Table and Roadmap if missing, then print the manual steps that remain.
- **Option updates are dangerous.** Setup must read, merge by name and resend ids, never send a bare list.
- Project setup is idempotent by name for fields and must be made so by hand for views.

## Still to measure before the slices that depend on it

Run in a throwaway **repository** (needs a repo, which the spike did not create): items linked to real issues, `addBlockedBy`, `addSubIssue`, body size limit, concurrent body edits, the missing-scope error message, the cost of a project-items read, and an org-owned Project.
