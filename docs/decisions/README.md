# Architecture decision records

One file per decision, named `NNNN-kebab-title.md`. They are the reasons behind the design; the code and `GLOSSARY.md` say what exists, an ADR says why. The dashboard's ADR screen reads only files matching that name, so this README is not listed there.

## Format

```markdown
# NNNN. Title stating the decision

Status: proposed | accepted | superseded by ADR NNNN | accepted, partly superseded by ADR NNNN
Date: YYYY-MM-DD

## Context
## Decision
## Consequences
```

The `# NNNN. Title` heading and the `Status:` and `Date:` lines are required: `src/decisions/store.ts` reports a file without them as a load error. Most ADRs use these sections, but not all do, and later sections vary (alternatives, open questions, measurements); look at a recent ADR such as [0027](0027-hand-the-tail-of-an-implementer-run-to-a-fresh-context-closer.md). A file may start with a `generated_by` / `task` front matter. When a decision is replaced, keep the old file and change its `Status:` line to point at the new one.

## Choosing the next number

Take the highest number found on `main` **and on every open branch** (`git branch -a`, then `git ls-tree` or `git log --all -- docs/decisions`), add 1, and never reuse a number, even one whose file was abandoned. Do not renumber existing ADRs: tickets, pull requests and comments cite them by number.

## Missing numbers

- **0003, 0004, 0005** were never written. Early tickets reserved them in their plan (an optional project language, the pre-flight check, a neutral state directory, init provider selection, a file-first status) but the decisions ended up under other numbers (0006 and 0011) or got no ADR. They are abandoned reservations, not deliberate gaps. Do not reuse them.
- **0026** exists, but not on `main`: `0026-litecode-uninstall-removes-only-what-a-lockfile-vouches-for.md` lives on the unmerged branch `restructure/0093-uninstall`. It will appear here when that branch merges. Do not reuse it.
- **0028** (GitHub issues as a second ticket backend, proposed) exists only on an open branch (local, not pushed) and is not on `main` yet. Update or remove these two bullets when 0026 or 0028 lands on `main`.

## Index

Kept by hand: add a row when an ADR lands on `main`, and update the status when it changes.

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-local-ticket-buffer-and-github-sync.md) | Local ticket buffer and GitHub sync | superseded by ADR 0015 (tickets are purely local; first marked superseded by ADR 0012) |
| [0002](0002-reject-derived-project-fields-in-board-planning.md) | Reject derived project fields in board planning | superseded by ADR 0015 (tickets are purely local; first marked superseded by ADR 0012) |
| [0006](0006-preflight-validate-required-config-paths.md) | Pre-flight validate required config paths, scoped to `agentSkills` | superseded by ADR 0024 |
| [0007](0007-degraded-panel-blocks-plan-output.md) | A degraded debate panel blocks `orchestrator`'s plan output, structurally | accepted |
| [0008](0008-adr-gate-resumes-from-durable-comment-manifest.md) | The ADR draft approval gate resumes from a durable comment manifest, not session memory | superseded by ADR 0018 |
| [0009](0009-unattended-ticket-sync-auto-trigger.md) | Unattended `ticket sync --auto`: trigger, conflict handling, anti-runaway | superseded by ADR 0015 (tickets are purely local; first marked superseded by ADR 0012) |
| [0010](0010-agent-initiated-status-push-through-sync.md) | Agent-initiated Status push through `sync` | superseded by ADR 0015 (tickets are purely local; first marked superseded by ADR 0012) |
| [0011](0011-optional-project-language-for-agent-prose.md) | Optional `project.language` for agent prose | accepted |
| [0012](0012-local-ticket-buffer-as-sole-source-of-truth.md) | Local ticket buffer as sole source of truth | accepted, partly superseded by ADR 0015 and ADR 0017 |
| [0013](0013-correctness-pass-as-a-dedicated-agent.md) | The correctness pass is a dedicated pack agent, invoked by `implementer` | accepted |
| [0014](0014-target-neutral-delegation-in-pack-prompts.md) | Pack prompts delegate through a per-target helper, with the runner as fallback | accepted |
| [0015](0015-tickets-are-purely-local.md) | Tickets are purely local: no GitHub issues, pull requests only | accepted |
| [0016](0016-one-command-project-upgrade.md) | `litecode upgrade` brings a project up to date in one command | accepted |
| [0017](0017-read-only-dashboard-server-supersedes-committed-build.md) | A read-only local server shows the dashboard live | accepted |
| [0018](0018-progress-journal-subsumes-the-resume-manifest.md) | The per-ticket progress journal subsumes the ADR gate's resume-manifest | accepted |
| [0019](0019-github-board-import-migration.md) | `ticket import-board`: a one-time exit from the GitHub Project board | accepted |
| [0020](0020-implementer-in-isolated-worktree-with-explicit-ticket-root.md) | Implementer in an isolated worktree, ticket writes rooted explicitly | accepted, partly superseded by ADR 0023 |
| [0021](0021-size-proportional-implementation-flow.md) | Size-proportional implementation flow, rare cases loaded on demand | accepted |
| [0022](0022-regenerate-installed-agents-on-main-not-in-prs.md) | Installed agents are regenerated on main after merge, not in each PR | accepted |
| [0023](0023-isolation-mode-chosen-from-the-install-target.md) | Isolation mode chosen from the install target | accepted |
| [0024](0024-drop-the-agentskills-override.md) | Drop the `agentSkills` override, nothing is preloaded | accepted |
| [0025](0025-token-control-in-layers.md) | Token control in layers: drift report, word caps, per-release measurement | accepted |
| [0027](0027-hand-the-tail-of-an-implementer-run-to-a-fresh-context-closer.md) | The tail of an implementer run is handed to a fresh-context `closer` | accepted |
