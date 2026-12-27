---
title: AI Harness
description: How the Claude Code and Copilot configuration in .claude/ takes a feature from design to pull request.
---

# AI Harness

This page explains how the AI harness works, for a contributor who runs Claude Code or another AI tool on this repository.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Flow](#flow)
    - [Design](#design)
    - [Plan](#plan)
    - [Harness](#harness)
    - [Build](#build)
    - [Review](#review)
- [Work Artifacts](#work-artifacts)
- [Model and Effort](#model-and-effort)
- [Rules and Hooks](#rules-and-hooks)
- [Permission Mode](#permission-mode)
- [Database and Redis Reads](#database-and-redis-reads)

## Related Documents

- [AI Harness Reference][ref-doc-ai-harness-reference]: each agent and hook this flow names, and the standalone commands beside it
- [AI Harness Guide][ref-doc-ai-harness-guide]: adapting this flow after a fork
- [Architecture][ref-doc-project-structure]: the module layout the rules describe
- [Installation][ref-doc-installation]: the local stack a boot check runs against
- [Domain Docs][ref-doc-domain]: how the flow reads the ADRs in `docs/adr/`, which `/ack-harness` writes, one decision per file

## Overview

The diagram shows the commands a feature runs through, in order, and what each hands the next.

```mermaid
flowchart TB
    R["Feature request"] --> D["/ack-design"]
    D -->|approved spec.md| P["/ack-plan"]
    P -->|approved plan.md, harness changes| H["/ack-harness"]
    P -->|approved plan.md, no harness change| B["/ack-build"]
    H -->|rules and decisions| B
    B -->|working tree and review.md| V["/ack-review"]
    V -->|approved fix list, applied| DOC["/ack-doc"]
    DOC -->|proposed commit subject| C["Owner's commit"]
    C --> PR["/ack-pr"]
```

- The harness lives in `.claude/`, with `AGENTS.md` and `.github/copilot-instructions.md` beside it.
- Claude Code reads all of it. What GitHub Copilot and other tools read is in [Other Tools][ref-doc-ai-harness-reference-other-tools].
- The third-party skills the harness reuses are in [Copied Skills][ref-doc-ai-harness-reference-copied-skills].
- A feature moves through `/ack-design`, `/ack-plan`, `/ack-harness`, `/ack-build`, `/ack-review`, and `/ack-doc`, then the owner's commit and `/ack-pr`. Each command but `/ack-pr`, the last, ends by naming the next and what it does.
- A feature runs in one session: each command starts from the files the previous one wrote, and the session suggests `/compact` at a command boundary once its context is large.
- The owner approves the spec, the plan, and the fix list of the review. Nothing is committed without the owner's word.
- `.claude/hooks/gate.sh` holds `/ack-plan`, `/ack-harness` on a plan, `/ack-build`, and `/ack-review` until the files before them are ready, and names each missing item.
- Every behavior is built test-first, at a seam agreed during design.
- A fact that has to hold every time is a hook or a `deny` entry in `.claude/settings.json`, not a sentence.
- The harness reuses published skills where one exists. The `ack-*` skills adapt them to this repository and stay thin.

## Flow

- The session designs, plans, and orchestrates: it assigns, asks the owner, and reads hand-backs. Gates, boots, route calls, and data reads are `reviewer`'s, and a symptom's are `debugger`'s.
- An agent cannot ask the owner. It hands the question back, and the session asks.
- `reviewer`, `harness`, and `writer` run the gates `.claude/hooks/path-gates.sh` prints for the paths they changed:
    - `src/` and `test/`: `pnpm typecheck`, `pnpm lint`, `pnpm deadcode`, `pnpm spell`, and the unit specs of each changed module.
    - Markdown under `docs/`, the root people files, and `.github/`: `pnpm lint:docs` and a spell check of the changed files.
    - `.claude/`, `AGENTS.md`, and the Copilot digest: `.claude/hooks/check.sh`.
    - `.scratch/`: none.
    - Any other path, `package.json` and `prisma/` included: every gate. CI and the commit gates run every gate whatever the paths.
- The session answers first and skips ceremony, in full sentences: `.claude/hooks/caveman.sh` sets this voice, caveman lite, at every session start.
- An agent hands back in `ultracave`, the copied skill's tersest voice, and keeps every hand-back field and each `file:line`, command, status word, exit code, and quoted line verbatim. `harness` and `writer` hand back in caveman lite.
- Every hand-back ends with a `Skills:` section: one line per skill the agent loads, saying what the skill was applied to and the result. `.claude/hooks/skills-gate.sh` sends an agent back once when a line is missing, when `writer` has not read a markdown file whole after its last edit of it, or when `writer` wrote one and reports the `humanizer` pass as not run.
- A dispatch, a file, a commit, a ticket, and a spec stay in full prose.
- Each agent, what it writes, and its level are in [Agents][ref-doc-ai-harness-reference-agents].

### Design

- `/ack-design <the feature in one sentence>` runs in the session. Before its first question it reads the code, the rules binding it, the ADRs the request touches, the recent commits and earlier specs, pins, and tickets on the same paths, and the `docs/concepts/` pages on its scope, and looks up facts itself. `/ack-quick` runs the same reads; `/ack-plan` and `/ack-review` read the code, the rules, the ADRs, and the history.
- A fact from outside the repository comes from `researcher`, which writes its findings to a file under `.scratch/`.
- The owner answers rounds of multiple-choice questions until no decision is left open, and agrees the test seams: the public boundaries the unit specs assert at.
- The approved `.scratch/<feature>/spec.md` carries the rule changes and decision candidates the design needs, and the plan starts from it.
- Work too large for one spec takes one orchestration file, `.scratch/<work>/orchestration.md`, one table row per phase. `.claude/hooks/jev.sh phase` gives each row its next command: `/ack-quick` when Jev is sure the phase needs no schema edit, no request or response DTO edit, no edits across modules, no change to a `src/common/` kit module or to a compiler or lint setting, and no change to a use case's steps, transaction, or outbox effects; `/ack-design` otherwise, an unsure or failed call included. A `/ack-design` phase gets its feature folder `.scratch/<work>-p<N>/`, and a `/ack-quick` phase its pin `.scratch/quick/<work>-p<N>.md`, its row done once the pin's review is green. A phase's spec and plan are written once the phase before it is done, and a `reader` cold-reads the set for contradictions between specs, facts the code contradicts, and the phase order with the least rework.

### Plan

- `/ack-plan .scratch/<feature>/spec.md` has `planner` break the spec into tickets, one file each, with the tickets that block it, its seam, its first failing spec, and its acceptance criteria. The owner's changes to the breakdown go back to `planner`.
- `plan.md` is the index a person reads: ticket order, harness changes, status, evidence.
- A fresh `reader` reads the tickets cold and reports every guess a builder would have to make. A read with no question and no mismatch settles the tickets.
- A `planner` or `reader` hand-back that names a rule it did not read whole goes back to that agent once.
- After `planner` fixes the tickets, a second fresh `reader` reads them. A question or mismatch it still has goes to `advisor`, the third and last attempt, which edits the files itself.
- `.claude/hooks/jev.sh answer` asks Jev whether each item `advisor` settled changes what the API consumer sees: a status code, a request or response body, which callers see a field, a message, or a limit. The approval question names first each item Jev flags or is unsure of.
- The owner's approval of the plan opens the build.

### Harness

- `/ack-harness .scratch/<feature>/plan.md` runs when the plan lists a harness change. The session settles each change with the owner, then shows a before/after table, one row per agent and per `ack-*` skill, and `harness` writes each rule change, and an ADR for each decision candidate that is hard to reverse, surprising without context, and a real trade-off, or that the owner asks to record.
- The session ticks each change in `plan.md`, and `/ack-build` waits while one is open.
- A convention change outside a feature runs `/ack-harness` first, and the code follows the new rule.

### Build

- `/ack-build .scratch/<feature>/plan.md` runs until every ticket is done and the gates are green. An interrupted build resumes from the first ticket that is not done.
- One `coder` builds one ticket, test-first: a failing unit spec, then the code that turns it green. Each dispatch carries the ticket's position, and the hand-back returns it (`DONE 3/10`).
- The session ticks the ticket, records the evidence in `plan.md`, reports the position to the owner (`3/10`), and moves to the next ticket whose blockers are done.
- A choice the ticket, the spec, and the rules leave open stops the `coder`, which hands back `NEEDS_DECISION` with the options and its recommendation. The first route that fits answers it:
    - The spec, its owner decisions, or an ADR: the session answers.
    - Otherwise `.claude/hooks/jev.sh decision` asks TypeSafe's Jev whether the choice is what the product does or how to build it. When Jev is sure it is how to build, `advisor` answers, and passes to the owner what only the owner can answer.
    - Any other answer, an unsure or failed call included: the owner answers, and may hand the choice to `advisor`.
    - Each item `advisor` settles goes through `jev.sh answer`, as in [Plan](#plan). An item Jev flags or is unsure of goes to the owner before the next `coder` runs on the ticket.
- The answer corrects the ticket step, its acceptance criterion, and the spec. One line under the ticket's `## Deviations` records what differs, why, and who decided.
- A check that still fails after two attempts goes to `debugger` for a root cause.
- One `reviewer` checks the whole build and writes `.scratch/<feature>/review.md`:
    - It runs the gates of the changed paths ([Flow](#flow)) and coverage per changed file.
    - When wiring changed, it boots the application, calls each changed route, and reads through MCP the MongoDB rows, cache keys, and queue jobs the call wrote.
    - It checks every acceptance criterion, every rule binding the changed files, and each changed route and job beside the nearest flow of the same kind.
- Each red result goes to `coder` as a pinned fix, and a `reviewer` checks it again. A red result whose fix is a file `/ack-doc` owns gets no dispatch: it stays open in `review.md`, where `/ack-doc` reads it. The findings wait in `review.md` for `/ack-review`.
- An owner answer that rejected a named alternative is listed as a decision candidate for `/ack-harness`.

### Review

- `/ack-review .scratch/<feature>/plan.md` runs once on every feature, from the `review.md` the build wrote: a results table with a row per command, route call, and data check, a coverage table with a row per rule file, ADR, and flow, and one section per finding with the exact change to make.
- The session puts each finding to the owner, one at a time, with a recommendation. The owner keeps it, drops it, or changes it, and approves the fix list the session writes into `review.md`.
- `coder` applies each kept finding as written, a defect outside the feature that a pinned fix repairs included. A finding about the spec goes to `/ack-design`, one about a rule to `/ack-harness`, and a defect outside the feature that needs a design, an owner-only command, or held work to the sweep log.
- A second `reviewer` runs the gates again and reads the fixed findings. A finding still open goes to the owner.
- `/ack-doc` follows: it brings the docs in line with the code and ends by proposing the commit subject. A scope one `writer` cannot verify whole runs parallel `writer` dispatches, one per topic group. Each code bug and each thing noticed outside its scope goes to the owner with a recommended fix, and the doc keeps a claim a code bug breaks until `/ack-quick` fixes the code and `/ack-doc` runs on the page again, before the next phase starts.

## Work Artifacts

`.scratch/` is gitignored. It holds one folder per feature, and the `quick/`, `requirements/`, `research/`, `plans/`, and `pr/` folders. `docs/agents/issue-tracker.md` holds its conventions:

- `.scratch/<feature>/spec.md`: the approved spec.
- `.scratch/<feature>/plan.md`: the index: approval, order, status, evidence.
- `.scratch/<feature>/issues/<NN>-<slug>.md`: one ticket per file.
- `.scratch/<feature>/sources-<topic>.md`, or `.scratch/research/<topic>.md` outside a feature: the findings `researcher` writes, each with its URL and date.
- `.scratch/<feature>/review.md`: the review: results, coverage, findings, the owner's answers, the fix list.
- `.scratch/quick/<slug>.md`: a `/ack-quick` pin.
- `.scratch/requirements/harness-<slug>.md` and `doc-<slug>.md`: a requirement settled for a later `/ack-harness` or `/ack-doc` run.
- `.scratch/pr/pr-<slug>.md`, `pr-comment-<slug>.md`, and `version-<slug>.md`: a pull request description, a pull request comment or review reply, and release notes.

The first line of a spec, a plan, and a ticket is `Status: ready-for-agent`, then `Status: approved` on the owner's yes; a built ticket's is `Status: done`. A platform issue is created only when the owner asks for one.

## Model and Effort

- Every agent runs at the `model` and `effort` in its own file, and no skill or hook sets a level per dispatch.
- `.claude/settings.json` sets `fallbackModel` to `opus`.
- TypeSafe's Jev is optional. It answers yes-or-no questions worded in `.claude/hooks/jev.json`, and `.claude/hooks/jev.sh` holds every route:
    - It routes a build decision ([Build](#build)) and checks each item `advisor` settles ([Plan](#plan)).
    - It gives each orchestration phase its next command ([Design](#design)).
    - It lets a `/ack-quick` pin go on to its fix with no question ([Standalone Commands][ref-doc-ai-harness-reference-standalone-commands]).
    - It flags each claim of a pull request text that no hunk of the diff shows. The session reads each flagged claim and the whole text against the diff, and only a claim its read finds unsupported goes back to `writer`.
- Code, never Jev, reads what it reads exactly: the files a pin names, the changed paths, the gate table.
- Each call that sends Jev a request, `eval` aside, appends one JSON line to `jev.jsonl` in the folder of the file it reads: the questions sent, the answers, and the printed route.
- `jev.sh eval` sends each case of `.claude/evals/jev.jsonl` again with the current questions and model and prints, per case, the expected route, the new route, and a mismatch marker, then the mismatch count. Held-out cases, which no wording is tuned on, are counted apart. It routes nothing, and with Jev off it prints `off.` alone.
- A change to `jev.json`, a wording or the model, runs `jev.sh eval` live, and the hand-back quotes the tuned and held-out mismatch counts.
- Tuning a wording has no request cap and runs in rounds:
    - A round changes one question's wording, then runs `jev.sh eval` live.
    - A question gets at most three rounds, and stops earlier when a round leaves its mode's tuned mismatch count where it was.
    - A held-out case never changes a wording.
- Set `TYPESAFE_API_KEY` in `.env.harness` at the repository root to turn Jev on. Remove the key or add `JEV_ROUTER_ENABLED=false` there to turn it off. Off, or after a failed call, the owner answers, a phase takes `/ack-design`, and the session reads a PR document against the diff on its own.
- `.env.harness` is gitignored, and no agent reads it.

## Rules and Hooks

- `.claude/rules/*.md` state what the code must do. Each loads by file path; five bind every file.
- `bash .claude/hooks/rules.sh <path>...` prints the rules that bind a path.
- Each hook, when it runs, and what it does is in [Hooks][ref-doc-ai-harness-reference-hooks].
- `harness` alone writes `.claude/`, `AGENTS.md`, the Copilot digest, `.github/CODEOWNERS`, `docs/agents/`, and `docs/adr/`, and `harness` and `writer` alone write the harness pages: `guard-write.sh` and `guard-bash.sh` deny every other caller.
- `writer` changes markdown with Edit and Write, which `skills-gate.sh` follows: `guard-bash.sh` denies it a Bash command that writes the content of a `.md` file in the repository. `rm`, `mv`, and reads stay in Bash.
- `.claude/settings.json` turns off the user-level plugins, `caveman` included: the project depends on none, and the `/ack-*` flow is the only workflow.
- `.claude/settings.json` also denies `git stash` and `gh auth token`, asks before the git commands its `ask` list names (`git commit` and `git push` among them), before `pnpm add`, `remove`, or `up`, before a `gh` command that writes, and before every edit of `.claude/rules/discipline.md`, which `guard-bash.sh` keeps out of Bash.

## Permission Mode

- `.claude/settings.json` starts a terminal session in `default`, whatever mode `~/.claude/settings.json` sets. The VS Code and Cursor extensions do not read the project's mode.
- In `default`, these run without a prompt:
    - reads inside the project, and read-only Bash commands such as `ls`, `grep`, and `git diff`
    - edits under `src/`, `test/`, `docs/`, and `.scratch/`, and of `prisma/schema.prisma` and the sweep log
    - the typecheck, test, lint, deadcode, spell, build, and generate scripts of `package.json`, and the harness scripts `rules.sh`, `path-gates.sh`, and `check.sh`
    - web searches, agent dispatches, and the MongoDB and Redis reads
- Every other edit, command, and web fetch asks first.
- `claude --permission-mode auto` starts a terminal session in `auto`. A project file cannot set that mode.
- The `ask` and `deny` entries and the guards hold in either mode.
- The `allow` list reduces prompts and is no sandbox: `pnpm test` runs whatever code the specs hold.
- The Bash sandbox stays off: it is incompatible with the Docker commands a boot check runs.

## Database and Redis Reads

`.mcp.json` declares three read-only MCP servers for the local compose containers. Each starts through `.claude/hooks/mcp.sh`, which reads its URL from `.env.harness` at the repository root:

- `mongodb` reads the MongoDB replica set in read-only mode, from `MCP_MONGODB_URL`.
- `redis-cache` reads the `redis-cache` instance, `db:0`, the cache, from `MCP_REDIS_CACHE_URL`.
- `redis-queue` reads the `redis-queue` instance, `db:0`, the BullMQ queues, from `MCP_REDIS_QUEUE_URL`.
- No URL is written in a tracked file, and none reaches the session.
- Each value is the URL the host reaches the container at: the same as `DATABASE_URL`, `REDIS_CACHE_URL`, and `REDIS_QUEUE_URL` for a local setup.
- The MongoDB server runs through `npx`, the Redis servers through `uvx`, which needs [uv][ref-uv].
- `debugger` and `reviewer` have the tools. The other agents do not.
- `guard-session.sh` denies the session's own call to any of the three servers: the session dispatches `reviewer` to check a change's data, or `debugger` to trace a symptom's.
- The Redis server has no read-only mode, so `.claude/settings.json` denies each of its writing tools by name.
- `mongosh`, `redis-cli`, and every command that writes to a database stay denied and owner-only.

<!-- REFERENCES -->

[ref-doc-ai-harness-reference]: ../reference/ai-harness.md
[ref-doc-ai-harness-reference-other-tools]: ../reference/ai-harness.md#other-tools
[ref-doc-ai-harness-reference-copied-skills]: ../reference/ai-harness.md#copied-skills
[ref-doc-ai-harness-reference-agents]: ../reference/ai-harness.md#agents
[ref-doc-ai-harness-reference-standalone-commands]: ../reference/ai-harness.md#standalone-commands
[ref-doc-ai-harness-reference-hooks]: ../reference/ai-harness.md#hooks
[ref-doc-ai-harness-guide]: ../guides/ai-harness.md
[ref-doc-project-structure]: ../concepts/architecture.md
[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-domain]: ../agents/domain.md
[ref-uv]: https://docs.astral.sh/uv/

<!-- cspell:words evals -->
