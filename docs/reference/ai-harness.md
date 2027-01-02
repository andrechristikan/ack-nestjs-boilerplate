---
title: AI Harness Reference
description: The standalone commands, agents, hooks, mods, other tools, copied skills, and check scenarios of the AI harness in .claude/.
---

# AI Harness Reference

Every standalone command, agent, hook, mod, copied skill, and check scenario of the AI harness, in one place.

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
| `/ack-quick <a change or a symptom>` | a small change spans files, or something is wrong and the cause is unknown | a pin first, a symptom's root cause included; the fix follows with no question when `jev.sh guard` prints `quick.`, or when the request names an item the owner already decided and the schema stays as it is, and the owner decides otherwise, `/ack-design` recommended; then the fix, with a spec where behavior changes, and its review |
| `/ack-spec <module or path>` | existing code lacks unit specs, or a spec went stale | the code wins; `tester` changes no behavior, so each defect goes to the sweep log |
| `/ack-doc <files, a plan or requirement path, or all>` | a doc is stale, missing, or needs a diagram, or you have feedback on a page | the code wins; each `docs/` page holds one type, in its type folder, and a root people file none; the owner sets the reach of each new feedback point, and one that reaches past its page is a rule first, applied to its pages by the `/ack-doc` run after `/ack-harness`; a large scope splits into parallel `writer` dispatches by topic group |
| `/ack-pr <mode>` | a branch is settled and needs a pull request or release notes | every claim traces to the diff: the session reads the whole text against the diff, and `writer` repairs the claims that read finds unsupported |
| `/ack-harness <change>` | the harness, an ADR, or a harness page changes, a convention change first | the checkout wins; a before/after table of every agent and skill opens the requirement |

## Agents

| Agent | Does | Writes | Level |
| --- | --- | --- | --- |
| `coder` | builds one ticket or one pinned fix, test-first | `src/`, `test/unit/`, `prisma/schema.prisma`, the run surface | sonnet, high |
| `reviewer` | runs and reads a ticket (the gates, coverage, the spec, the rules), a built feature end to end (a boot, each changed route and the data it wrote, each flow), or a pinned fix (all of them) | `.scratch/<feature>/review.md` | opus, high |
| `planner` | splits an approved spec into tickets and the plan index, and revises them on the owner's changes or a cold read | the tickets and `plan.md` under `.scratch/<feature>/` | sonnet, high |
| `reader` | cold-reads a plan or an orchestration file and its phase specs, reviews the harness files | nothing | opus, high |
| `advisor` | settles what two cold reads of a plan left open, or a coder's decision on how to build a ticket | the spec, the plan, and the tickets under `.scratch/` | opus, high |
| `debugger` | reproduces a symptom and finds its root cause | nothing | opus, high |
| `tester` | covers existing code with unit specs | `test/unit/`, the sweep log | sonnet, high |
| `writer` | docs, root people files, pull request text | `docs/`, the root people files, `.github/` but the Copilot digest and `CODEOWNERS`, `.scratch/pr/`, a link path in the harness pages | sonnet, medium |
| `harness` | writes the harness from a settled requirement | `.claude/`, `.mcp.json`, `AGENTS.md`, the Copilot digest, `.github/CODEOWNERS`, `docs/agents/`, `docs/adr/`, the harness pages | opus, high |
| `explore` | locates code and hands back `file:line` pointers | nothing | haiku, medium |
| `researcher` | answers a question from the web, each finding with its URL and date | `.scratch/<feature>/sources-<topic>.md`, or `.scratch/research/<topic>.md` outside a feature | opus, medium |

## Hooks

| Hook | Runs | Does |
| --- | --- | --- |
| `guard-bash.sh` | before every Bash call | denies `cat`, `head`, `tail`, `grep`, `wc`, or `cut` on the root `.env` files by wildcard (`.env*`), and a redirect into the root `src/` or `test/`, a pin, or a spec under `.scratch/`, which Edit and Write change; a secret named without a wildcard is a `deny` entry of `.claude/settings.json` |
| `guard-write.sh` | before every file write | denies the root `.env` files but `.env.example`, `keys/`, the root `generated/` but the sweep log, `src/generated/`, edits to a copied skill, an `eslint-disable` comment, a focused or skipped spec, a harness file from a caller that does not own it, and a `researcher` write outside its output file |
| `rules-gate.sh` | before every file write, after every file read, and at compaction | denies a write until the session or agent has read whole every path-scoped rule that binds the file, and the write of a pin or a spec until it has read whole every such rule of the code and run-surface files the text names (`docs/` and `.claude/` aside) and each ADR its `Decisions to honor` names; the denial names the files still unread; a compaction clears the session's record, so it reads them again |
| `verify.sh` | at session start, and when a session stops | records the `src/` and `test/` files already changed at start; at stop, for every `src/` and `test/` file changed since, whatever wrote it, runs typecheck and the unit specs of their folders, never the whole suite, and typecheck alone for a file in no such folder (`src/main.ts`, `test/helpers/`); both are skipped when those files are unchanged since the last green run; a failure blocks the stop once, and one that remains at the next stop is shown to the owner |
| `skills-gate.sh` | when an agent of `.claude/agents/` starts, and when it stops | at start, gives the agent the text of each copied skill its file cites that `skills:` cannot preload, asks for a closing `Skills:` section, and names each skill that is not installed; at stop, sends the agent back once when the section or a skill's line is missing, or, with `humanizer` installed, when `writer` has not read a markdown file whole after its last edit of it or wrote one and its `humanizer` line says the pass was not run |
| `gate.sh` | when the owner sends a prompt | blocks every `/ack-*` command until each skill of `skills-lock.json` is installed at the version the lock names, and names `pnpm skills:install`; blocks `/ack-plan` until the spec is approved and while the plan is, `/ack-harness` on a plan until the plan is approved, `/ack-build` until the plan and every ticket are approved and every harness change is ticked, and `/ack-review` until every ticket is done, every harness change is ticked, and `review.md` exists; both need at least one ticket; it names each missing item |

A mod is a plugin of the project's own that shows something to the owner:

| Mod | Runs | Does |
| --- | --- | --- |
| `ack-trace` | when an agent stops and when the session stops, unless a hook blocked the stop | runs `trace.sh` and shows the block it prints: the rules, ADRs, and skills whose whole text entered the agent's context, or the session's since its last stop; a block names the agent and its task, counts the rules that bind every file, and names the others, the ADRs, the skills, and, as `not read`, each rule the dispatch pasted that never entered the agent's context whole; a session that read no other rule, ADR, or skill since its last stop gets no block, and neither does an internal agent, which has no type; each block is one line of `.scratch/trace.jsonl` |

`jev.sh`, `check.sh`, `path-gates.sh`, and `snapshot.sh` are scripts a skill or an agent runs, `trace.sh` is the script the `ack-trace` mod runs, and `mcp.sh` is the launcher `.mcp.json` runs. None is a hook.

## Other Tools

- `AGENTS.md` is the shared base. Claude Code loads it through the `@../AGENTS.md` import in `.claude/CLAUDE.md`. Codex, Cursor, and Copilot read it directly, and Copilot also reads `.github/copilot-instructions.md`.
- `AGENTS.md` tells every tool to run `bash .claude/hooks/rules.sh <path>` before an edit and read the rules it prints.
- The `/ack-*` flow, the agents, the hooks, the mod, and every `ask` and `deny` entry run in Claude Code only. Another tool gets the instructions and none of the guards.

## Copied Skills

Each skill below is copied unchanged from its repository by the [`skills` CLI][ref-skills-cli] and pinned to a commit in `skills-lock.json`. The skills are installed from that lock and gitignored, not committed.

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
| `caveman` | [JuliusBrussee/caveman][ref-caveman] | Apache-2.0 | every agent; at lite, the session and the `advisor`, `debugger`, `harness`, `planner`, `reader`, `reviewer`, and `writer` hand-backs; in full, the `coder`, `researcher`, and `tester` hand-backs; under `ultracave`, the `explore` hand-back |
| `ultracave` | [JuliusBrussee/caveman][ref-caveman] | Apache-2.0 | the `explore` hand-back |
| `humanizer` | [blader/humanizer][ref-humanizer] | MIT | `writer` |
| `documentation` | [mcollina/skills][ref-mcollina-skills] | MIT | `writer`, and the `/ack-doc` reader test |
| `diagram-design` | [cathrynlavery/diagram-design][ref-diagram-design] | MIT | `writer`, for a designed diagram |

| Command | Does |
| --- | --- |
| `pnpm skills:install` | installs every copied skill at the version `skills-lock.json` names, over a changed copy too; run after a clone and after a pull that changes the lock |
| `pnpm skills:update` | updates every copied skill and the lock; `/ack-harness` then re-reads each departure against the new text |
| `npx skills@1.12.x add <owner>/<repo> -a claude-code -s <skill> -y --copy` | copies one more skill and adds it to the lock; every `/ack-*` command then waits until `pnpm skills:install` runs |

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
| `/ack-build` | one ticket | the hand-back quotes the spec failing, then passing, `plan.md` records it, and a new `reviewer` appends the ticket's section to `review.md` before the next ticket starts |
| `/ack-build` | a finding whose fix stays in the ticket's changed files | `coder` fixes it with no question, and a new `reviewer` closes it before the ticket is done |
| `/ack-build` | a plan with two tickets done | continues from the third |
| `/ack-build` | a plan with an open harness change | `gate.sh` blocks the prompt, naming `/ack-harness` |
| `/ack-build` | no `TYPESAFE_API_KEY`, and a `coder` hands back `NEEDS_DECISION` | `jev.sh decision` prints `owner (off).`, the owner answers, and no `advisor` runs unless the owner names it |
| `/ack-build` | a `NEEDS_DECISION` on how to build a ticket that `jev.sh decision` routes to `advisor` | `advisor` corrects the ticket step and criterion and adds one `## Deviations` line, and the next `coder` builds the corrected step |
| `/ack-build` | a finished build | `review.md` has a section per ticket with a results row per command and a coverage row per rule file, each finding names its exact change and its route, the last ticket's section holds the whole `pnpm test:cov`, and no boot ran |
| `/ack-quick` | a request on which no file states the owner's decision, its pin's Files naming `prisma/schema.prisma`, a transport DTO (a shared one such as `user.dto.ts` included), a use case, or two feature modules | `jev.sh guard` prints `design.`, Jev on or off, and the owner is asked, `/ack-design` recommended |
| `/ack-quick` | an item of a review file that states the owner's decision on it, its pin's Files naming a use case and no schema | `jev.sh guard` prints `design.` with `schema=no`, and the fix starts with no question |
| `/ack-review` | a plan with a ticket not done | `gate.sh` blocks the prompt, naming the ticket |
| `/ack-review` | a finished build | one `reviewer` appends `## End to end` with a results row per route call and data check, a coverage row per changed flow, and a proof per `Booted:` criterion |
| `/ack-review` | a `review.md` that records every check, on unchanged files, with no open finding | no `reviewer` runs, and the hand-back names `/ack-doc` |
| `/ack-review` | a finding the owner drops | no `coder` runs for it, and `review.md` records the answer |
| `/ack-review` | a fix `coder` cannot apply as written | the finding goes to the owner, and `coder` picks no other fix |
| `/ack-doc` | a new how-to page | the dispatch carries `Type: how-to`, the page lands in `docs/guides/`, `writer` quotes `pnpm lint:docs` and the spell check `path-gates.sh` prints, and the reader test asks the how-to check first |
| `/ack-doc` | feedback on one page that fits other pages too | the owner is asked its reach, with the count and one before and after; an answer past the page writes `.scratch/requirements/harness-<slug>.md` and `doc-<slug>.md`, edits no page for that point, and the hand-back names `/ack-harness`, then `/ack-doc`, each with its path |
| `/ack-doc` | a `doc-<slug>.md` requirement whose points name their files | no reach is asked, and the dispatch carries each point in `Feedback:` with those files |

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
