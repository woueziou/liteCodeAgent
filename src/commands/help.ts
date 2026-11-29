import { TICKET_STATUSES } from "../tickets/spec.ts";
import { c } from "./common.ts";

export function usage(version: string): void {
  console.log(`${c.bold("litecode")} ${c.dim(`v${version}`)}

${c.dim("First install: bunx litecodeagent setup. Afterwards the command is `litecode`.")}

${c.bold("Install")}
  ${c.bold("bunx litecodeagent setup")} [--apply] [--yes]
                                     initialize the project if needed, then render its packs
                                     ${c.dim("--targets claude-code,codex,pi,opencode,kilo-code (defaults to the tools found)")}
                                     ${c.dim("(dry-run by default; --apply writes)")}
                                     ${c.dim("--check exits 1 if installed files differ from packs/ (nothing written), for CI")}
  ${c.bold("litecode init")} [--yes] [--targets …]  detects your repo and tools, asks one question (routing rules), writes a minimal config
                                     ${c.dim("--yes skips the question and writes the rules deduced from your stack")}
  ${c.bold("litecode targets")}                    list the coding tools you can install into
  ${c.bold("litecode packs")} [--sizes [--update] [--snapshot <path>]]  list available packs
                                     ${c.dim("--sizes: maintainer drift report (rendered words per agent, skill and reference vs the snapshot), never fails")}
                                     ${c.dim("--update records the current sizes as the snapshot, at release time")}
                                     ${c.dim("--snapshot <path> compares with, and records to, another file (default docs/token-sizes.json)")}
  ${c.bold("litecode config")} [show|edit|get|set|targets|packs]
                                     view or change litecode.config.json from the CLI
                                     ${c.dim("targets/packs: run with no argument to pick from a list")}
                                     ${c.dim("or set|add|remove <list>  ·  --apply renders the packs")}
  ${c.bold("litecode upgrade")} [--yes]            bring this project up to date with the running release, in one go:
                                     re-render agents, remove files older versions generated (unedited ones only),
                                     migrate tickets, drop obsolete config keys and data files
                                     ${c.dim("shows the plan, then asks before applying; --yes applies without asking")}
                                     ${c.dim("a legacy git-clone install (install.sh) updates itself first; --no-self-update skips that")}
                                     ${c.dim("exits 0 only when the project is fully up to date, 1 when anything is left pending")}

${c.bold("Plan")}
  ${c.bold("litecode ticket new")} --title <t> --label <bug|feature|doc|chore> [--body <text>] [--priority ..] [--size ..] [--epic <name>] [--force]
                                     draft a ticket file; blocks if its title reads like an existing
                                     ticket's — pass --force to create anyway
  ${c.bold("litecode ticket list")}                list ticket files with their status, priority and size
  ${c.bold("litecode ticket migrate")} [--apply] [--force] rewrite schema-v1 (GitHub-synced) tickets as local-only v2
                                     ${c.dim("refuses to drop unknown frontmatter keys unless --force")}
                                     ${c.dim("(dry-run by default; --apply writes)")}
  ${c.bold("litecode ticket import-board")} [--apply] [--board <owner>/<number>]  one-time import of the old GitHub Project board's items as local tickets
                                     ${c.dim("read-only on GitHub; requires project.board.number, or --board if config was already cleaned; see ADR 0019")}
                                     ${c.dim("(dry-run by default; --apply writes)")}
  ${c.bold("litecode dashboard")} --build [--out <path>]
                                     regenerate the committed standalone HTML dashboard snapshot from the local
                                     ticket buffer and docs/decisions/ — goes stale as soon as either changes
                                     ${c.dim("--out defaults to docs/dashboard.html")}
  ${c.bold("litecode dashboard")} --serve [--port <n>] [--host <h>] [--allow-host <name[:port]>]...
                                     start a local, read-only server that re-reads the ticket buffer and
                                     docs/decisions/ on every request — always live, never writes to the repo
                                     ${c.dim("--port defaults to 4173, --host defaults to 127.0.0.1")}
                                     ${c.dim("--allow-host repeatable, allows extra Host header values (no wildcard); required to")}
                                     ${c.dim("  reach the server from another machine when --host 0.0.0.0 or :: is used")}
                                     ${c.dim("--build and --serve are mutually exclusive; one of the two is required")}

${c.bold("Implement")}
  ${c.bold("litecode run")} <agent> --prompt <text>
                                     run a pack agent through the configured API provider
                                     ${c.dim("--prompt-file <path>; --trace; --usage; --json; --record <path>; --ticket <id> (journal tokens)")}
  ${c.bold("litecode ticket move")} <id> <status>  validate and write a ticket's status transition
                                     ${c.dim(`refuses a transition the pipeline's status machine doesn't allow (e.g. planned -> review)`)}
                                     ${c.dim(`statuses: ${TICKET_STATUSES.join(", ")}`)}
  ${c.bold("litecode ticket note")} <id> --file <path>     append the file's contents as a note to a ticket's body
                                     ${c.dim("pair with --project <primary-checkout> to write there from an isolated worktree (ADR 0020)")}
  ${c.bold("litecode resume")} <ticket> [--json]   reconstruct where an implementer run left off, from the ticket's progress
                                     journal note, cross-checked against the worktree/branch/PR; prints the
                                     step to resume at, or the discrepancies blocking that
  ${c.bold("litecode verify-report")} [--file <path>] [--json]
                                     check an implementer's final report (STATUS/TICKET/BRANCH/PR/CHECK_OUTPUT)
                                     against git, gh and the ticket buffer; exits 1 on any contradiction
                                     ${c.dim("reads the report from stdin when --file is omitted")}
  ${c.bold("litecode guard-branch")}               refuse (exit 1) a commit on the default branch, unless it holds only ticket files
                                     ${c.dim("called from .githooks/pre-commit; not meant to be run by a human")}

${c.bold("Diagnose")}
  ${c.bold("litecode doctor")}                     the single diagnostic: config, routing rules (skills exist, stack covered),
                                     ticket files, stranded worktrees/branches, PR-less branches, stale
                                     review/readyToMerge tickets, lockfile drift
                                     ${c.dim("GitHub checks report 'non vérifié' without gh")}
  ${c.bold("litecode status")}                     show installed packs + drift
  ${c.bold("litecode token-report")} [--session <id>] [--project <path>]
                                     tokens per agent (main session and each sub-agent type) from the Claude Code
                                     transcripts in ~/.claude/projects, sorted by total; latest session by default

Global: --project <dir>   target repo (default: cwd)
`);
}
