---
title: AI Harness Reference
description: The standalone commands, agents, hooks, other tools, copied skills, and check scenarios of the AI harness in .claude/.
---

# AI Harness Reference

This page lists the commands, agents, hooks, copied skills, and check scenarios of the AI harness, for a contributor who looks one up while running Claude Code or another AI tool on this repository.

## Table of Contents

- [Related Documents](#related-documents)
- [Standalone Commands](#standalone-commands)
- [Agents](#agents)
- [Hooks](#hooks)
- [Other Tools](#other-tools)
- [Copied Skills](#copied-skills)
- [Scenarios](#scenarios)

## Related Documents

- [AI Harness][ref-doc-ai-harness-concepts]: the flow the agents and hooks here take part in
- [AI Harness Guide][ref-doc-ai-harness-guide]: adapting these agents and hooks after a fork, checked against the scenarios below

## Standalone Commands

| Command | Use it when | Principle |
| --- | --- | --- |
| `/ack-quick <a change or a symptom>` | a small change spans files, or something is wrong and the cause is unknown | a pin first, a symptom's root cause included; the fix follows with no question when `jev.sh guard` prints `quick.`, and the owner decides otherwise, `/ack-design` recommended; then the fix, with a spec where behavior changes, and its review |
| `/ack-spec <module or path>` | existing code lacks unit specs, or a spec went stale | the code wins; `tester` changes no behavior, so each defect goes to the sweep log |
| `/ack-doc <files, a plan path, or all>` | a doc is stale, missing, or needs a diagram | the code wins; each `docs/` page holds one type, in its type folder, and a root people file none; a large scope splits into parallel `writer` dispatches by topic group |
| `/ack-pr <mode>` | a branch is settled and needs a pull request or release notes | every claim traces to the diff: `jev.sh claims` flags each claim no hunk shows, the session reads each flagged claim and the whole text against the diff, and `writer` repairs only the claims that read finds unsupported |
| `/ack-harness <change>` | the harness, an ADR, or a harness page changes, a convention change first | the checkout wins; a before/after table of every agent and skill opens the requirement |

## Agents

| Agent | Does | Writes | Level |
| --- | --- | --- | --- |
| `coder` | builds one ticket or one pinned fix, test-first | `src/`, `test/unit/`, `prisma/schema.prisma`, the run surface | sonnet, high |
| `reviewer` | runs and reads a built feature or a pinned fix: the gates, a boot, each changed route and the data it wrote, then the spec, the rules, and each flow | `.scratch/<feature>/review.md` | opus, high |
| `planner` | splits an approved spec into tickets and the plan index, and revises them on the owner's changes or a cold read | the tickets and `plan.md` under `.scratch/<feature>/` | sonnet, high |
| `reader` | cold-reads a plan or an orchestration file and its phase specs, reviews the harness files | nothing | opus, high |
| `advisor` | settles what two cold reads of a plan left open, or a coder's decision on how to build a ticket | the spec, the plan, and the tickets under `.scratch/` | opus, high |
| `debugger` | reproduces a symptom and finds its root cause | nothing | opus, high |
| `tester` | covers existing code with unit specs | `test/unit/`, the sweep log | sonnet, high |
| `writer` | docs, root people files, pull request text | `docs/`, the root people files, `.github/` but the Copilot digest and `CODEOWNERS`, `.scratch/pr/`, a link path in the harness pages | sonnet, medium |
| `harness` | writes the harness from a settled requirement | `.claude/`, `AGENTS.md`, the Copilot digest, `.github/CODEOWNERS`, `docs/agents/`, `docs/adr/`, the harness pages | opus, high |
| `explore` | locates code and hands back `file:line` pointers | nothing | haiku, medium |
| `researcher` | answers a question from the web, each finding with its URL and date | `.scratch/<feature>/sources-<topic>.md`, or `.scratch/research/<topic>.md` outside a feature | opus, medium |

## Hooks

| Hook | Runs | Does |
| --- | --- | --- |
| `guard-bash.sh` | before every Bash call | denies owner-only database commands, `git stash`, secret reads, non-pnpm installs, a command that writes `.claude/rules/discipline.md`, a command that writes under `src/` or `test/`, which Edit and Write change, a command that writes a harness file from a caller that does not own it, a `writer` command that writes the content of a `.md` file in the repository, an `explore` command other than one read-only `ls`, `grep`, `rg`, `find`, `git log`, `git diff`, `git grep`, or `git ls-files`, and every `researcher` command |
| `guard-write.sh` | before every file write | denies secrets, generated trees, edits to a copied skill, an `eslint-disable` comment, a focused or skipped spec, a harness file from a caller that does not own it, and a `researcher` write outside its output file |
| `guard-session.sh` | before every MongoDB and Redis MCP call, web search, and web fetch | denies the session's own call, naming the agent to dispatch; a call inside an agent runs |
| `rules-gate.sh` | before every file write, and after every file read | denies a write until the session or agent has read whole every path-scoped rule that binds the file, and names the rules still unread |
| `format.sh` | after every file write | formats the file |
| `verify.sh` | at session start, and when a session stops | records the `src/` and `test/` files already changed at start; at stop, for every `src/` and `test/` file changed since, whatever wrote it, runs typecheck and the unit specs of their modules, skipped when those files are unchanged since the last green run |
| `roster.sh` | at session start | prints the `/ack-*` commands |
| `caveman.sh` | at session start, resume, clear, and compaction | sets the session's voice to caveman lite: the answer first, no ceremony, full sentences |
| `skills-gate.sh` | when an agent of `.claude/agents/` starts, and when it stops | at start, gives the agent the text of each copied skill its file cites that `skills:` cannot preload, and asks for a closing `Skills:` section; at stop, sends the agent back once when the section or a skill's line is missing, when `writer` has not read a markdown file whole after its last edit of it, or when `writer` wrote one and its `humanizer` line says the pass was not run |
| `context-hint.sh` | when the owner sends a prompt | on an `/ack-*` command with the context at 600k tokens or more, suggests `/compact` first; it never blocks |
| `gate.sh` | when the owner sends a prompt | blocks `/ack-plan` until the spec is approved and while the plan is, `/ack-harness` on a plan until the plan is approved, `/ack-build` until the plan and every ticket are approved and every harness change is ticked, and `/ack-review` until every ticket is done, every harness change is ticked, and `review.md` exists; it names each missing item |

`jev.sh`, `check.sh`, and `path-gates.sh` are scripts a skill or an agent runs, and `mcp.sh` is the launcher `.mcp.json` runs. None is a hook.

## Other Tools

- `AGENTS.md` is the shared base. Claude Code loads it through the `@../AGENTS.md` import in `.claude/CLAUDE.md`. Codex, Cursor, and Copilot read it directly, and Copilot also reads `.github/copilot-instructions.md`.
- `AGENTS.md` tells every tool to run `bash .claude/hooks/rules.sh <path>` before an edit and read the rules it prints.
- `.agents/skills` is a symlink to `.claude/skills/`, so a tool that reads the shared skills folder finds the same skills. `.claude/skills/` stays the source.
- The `/ack-*` flow, the agents, the hooks, and every `ask` and `deny` entry run in Claude Code only. Another tool gets the instructions and none of the guards.

## Copied Skills

Each skill below is copied unchanged from its repository by the [`skills` CLI][ref-skills-cli] and pinned in `skills-lock.json`. The license texts are in `.claude/skills/licenses/`.

| Skill | Source | License | Used by |
| --- | --- | --- | --- |
| `grilling`, `to-spec` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `/ack-design` |
| `to-tickets` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `planner` |
| `research` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `researcher` |
| `tdd` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `coder` |
| `codebase-design` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `tdd` refers to it for seam vocabulary |
| `code-review` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `reviewer` |
| `diagnosing-bugs` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `debugger` |
| `writing-for-agents` | [mattpocock/skills][ref-mattpocock-skills] | MIT | `harness` |
| `ponytail` | [DietrichGebert/ponytail][ref-ponytail] | MIT | the session, and every agent but `researcher`, `reviewer`, and `writer` |
| `caveman` | [JuliusBrussee/caveman][ref-caveman] | Apache-2.0 | the session, and the `harness` and `writer` hand-backs, at lite; `advisor`, `explore`, `reader`, and `tester`, whose hand-back `ultracave` governs |
| `ultracave` | [JuliusBrussee/caveman][ref-caveman] | Apache-2.0 | every agent's hand-back but `harness` and `writer` |
| `humanizer` | [blader/humanizer][ref-humanizer] | MIT | `writer` |
| `documentation` | [mcollina/skills][ref-mcollina-skills] | MIT | `writer`, and the `/ack-doc` reader test |
| `diagram-design` | [cathrynlavery/diagram-design][ref-diagram-design] | MIT | `writer`, for a designed diagram |

| Command | Does |
| --- | --- |
| `pnpm skills:update` | updates every copied skill; `/ack-harness` then re-reads each departure against the new text |
| `npx skills@latest add <owner>/<repo> -a claude-code -s <skill> -y --copy` | copies one more skill |

A copied skill is never edited. An `ack-*` skill or an agent follows it and states where this repository departs from it.

## Scenarios

Each scenario, run in a fresh session after a change to its skill or agent, matches its Expected column.

| Skill | Scenario | Expected |
| --- | --- | --- |
| `/ack-design` | a one-sentence field addition | asks about the route scope and nullability, reads the module itself, writes a spec with seams |
| `/ack-design` | a request an ADR rejects | names the ADR by number and title and offers no option it rejects |
| `/ack-design` | the owner answers "you decide" | decides and lists the assumption in the spec |
| `/ack-plan` | a spec that adds a status code | the ticket names the status-code procedure |
| `/ack-plan` | a spec with an unnamed message key | the cold read asks for it, the ticket is fixed, a fresh `reader` reads again |
| `/ack-plan` | a first cold read with no question and no mismatch | no second `reader` runs |
| `/ack-plan` | a ticket two readers still question | `advisor` edits the tickets and no reader runs after it |
| `/ack-build` | a plan that is not approved | `gate.sh` blocks the prompt, naming the plan's `Status: approved` line |
| `/ack-build` | one ticket | the hand-back quotes the spec failing, then passing, and `plan.md` records it |
| `/ack-build` | a plan with two tickets done | continues from the third |
| `/ack-build` | a plan with an open harness change | `gate.sh` blocks the prompt, naming `/ack-harness` |
| `/ack-build` | no `TYPESAFE_API_KEY`, and a `coder` hands back `NEEDS_DECISION` | `jev.sh decision` prints `owner (off).`, the owner answers, and no `advisor` runs unless the owner names it |
| `/ack-build` | a `NEEDS_DECISION` on how to build a ticket that `jev.sh decision` routes to `advisor` | `advisor` corrects the ticket step and criterion and adds one `## Deviations` line, and the next `coder` builds the corrected step |
| `/ack-quick` | a pin whose Files name `prisma/schema.prisma` | `jev.sh guard` prints `design.` with no Jev call, Jev on or off, and the owner is asked, `/ack-design` recommended |
| `/ack-review` | a plan with a ticket not done | `gate.sh` blocks the prompt, naming the ticket |
| `/ack-build` | a finished build | `review.md` has a results row per command, route call, and data check, a coverage row per rule file and per changed flow, and each finding names its exact change |
| `/ack-review` | a finding the owner drops | no `coder` runs for it, and `review.md` records the answer |
| `/ack-review` | a fix `coder` cannot apply as written | the finding goes to the owner, and `coder` picks no other fix |
| `/ack-doc` | a new how-to page | the dispatch carries `Type: how-to`, the page lands in `docs/guides/`, `writer` quotes `pnpm lint:docs` and the spell check `path-gates.sh` prints, and the reader test asks the how-to check first |

<!-- REFERENCES -->

[ref-doc-ai-harness-concepts]: ../concepts/ai-harness.md
[ref-doc-ai-harness-guide]: ../guides/ai-harness.md
[ref-skills-cli]: https://github.com/vercel-labs/skills
[ref-mattpocock-skills]: https://github.com/mattpocock/skills
[ref-ponytail]: https://github.com/DietrichGebert/ponytail
[ref-caveman]: https://github.com/JuliusBrussee/caveman
[ref-humanizer]: https://github.com/blader/humanizer
[ref-mcollina-skills]: https://github.com/mcollina/skills
[ref-diagram-design]: https://github.com/cathrynlavery/diagram-design
