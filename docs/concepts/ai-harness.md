---
title: AI Harness
description: How the Claude Code and Copilot configuration in .claude/ takes a feature from design to pull request.
---

# AI Harness

The AI harness takes a feature from design to pull request with Claude Code, and gives other AI tools the same instructions. Start here before you run your first `/ack-*` command, or when a hook stops you.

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
- [Installation][ref-doc-installation]: the Compose dependencies a boot check needs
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
    B -->|reviewed tickets and review.md| V["/ack-review"]
    V -->|end-to-end review, approved fixes applied| DOC["/ack-doc"]
    DOC -->|proposed commit subject| C["Owner's commit"]
    C --> PR["/ack-pr"]
```

- The harness lives in `.claude/`, with `AGENTS.md` and `.github/copilot-instructions.md` beside it.
- Claude Code reads all of it. What GitHub Copilot and other tools read is in [Other Tools][ref-doc-ai-harness-reference-other-tools].
- The third-party skills the harness reuses are installed from `skills-lock.json`, not committed: [Copied Skills][ref-doc-ai-harness-reference-copied-skills].
- A feature moves through `/ack-design`, `/ack-plan`, `/ack-harness`, `/ack-build`, `/ack-review`, and `/ack-doc`, then the owner's commit and `/ack-pr`. Each command but `/ack-pr`, the last, ends by naming the next and what it does.
- A feature runs in one session: each command starts from the files the previous one wrote, so the owner can run `/compact` between two commands.
- The owner approves the spec, the plan, and the fix list of the review. Nothing is committed without the owner's word.
- `.claude/hooks/gate.sh` holds `/ack-plan`, `/ack-harness` on a plan, `/ack-build`, and `/ack-review` until the files before them are ready, and names each missing item. It holds every `/ack-*` command until the skills of `skills-lock.json` are installed.
- Every behavior is built test-first, at a seam agreed during design.
- A fact that has to hold every time is a hook or a `deny` entry in `.claude/settings.json`, not a sentence.
- The harness reuses published skills where one exists. The `ack-*` skills adapt them to this repository and stay thin.

## Flow

- The session designs, plans, and orchestrates: it assigns, asks the owner, and reads hand-backs. Gates, boots, and route calls are `reviewer`'s, and a symptom's are `debugger`'s. The session may read MongoDB, Redis, and the web itself.
- An agent cannot ask the owner. It hands the question back, and the session asks.
- `reviewer`, `harness`, and `writer` run the gates `.claude/hooks/path-gates.sh` prints for the paths they changed:
    - `src/` and `test/`: `pnpm typecheck`, `pnpm lint`, `pnpm deadcode`, `pnpm spell`, and the unit specs of each changed module.
    - Markdown under `docs/`, the root people files, and `.github/`: `pnpm lint:docs` and a spell check of the changed files.
    - `.claude/`, `.mcp.json`, `AGENTS.md`, `.github/CODEOWNERS`, and the Copilot digest: `.claude/hooks/check.sh`.
    - `.scratch/`: none.
    - Any other path, `package.json` and `prisma/` included: every gate. CI and the commit gates run every gate whatever the paths.
- The session answers first and skips ceremony, in full sentences: `.claude/CLAUDE.md` sets this voice, caveman lite.
- An agent's hand-back takes the voice its content needs, and keeps every hand-back field and each `file:line`, command, status word, exit code, and quoted line verbatim in each:
    - caveman lite, in full sentences, where someone weighs the reasons: `advisor`, `debugger`, `harness`, `planner`, `reader`, `reviewer`, and `writer`.
    - `caveman`, terse, for a mechanical result: `coder`, `researcher`, and `tester`.
    - `ultracave`, the tersest, for the pointers of `explore`.
- `ponytail`, the skill that asks for the smallest complete change, runs at its level `full`. Its level `ultra` also questions the request, so it runs only where the owner answers: in the reads `/ack-design` and `/ack-quick` make before their first question.
- Every hand-back ends with a `Skills:` section: one line per skill the agent loads, saying what the skill was applied to and the result. `.claude/hooks/skills-gate.sh` sends an agent back once when a line is missing, or, with `humanizer` installed, when `writer` has not read a markdown file whole after its last edit of it or wrote one and reports the `humanizer` pass as not run.
- A dispatch, a file, a commit, a ticket, and a spec stay in full prose.
- Each agent, what it writes, and its level are in [Agents][ref-doc-ai-harness-reference-agents].

### Design

- `/ack-design <the feature in one sentence>` runs in the session. Before its first question it reads the code, the rules binding it, the ADRs the request touches, the recent commits and earlier specs, pins, and tickets on the same paths, and the `docs/concepts/` pages on its scope, and looks up facts itself. `/ack-quick` runs the same reads; `/ack-plan` and `/ack-review` read the code, the rules, the ADRs, and the history.
- After the reads and before the first question, `/ack-design` writes the spec's paths in scope and decisions to honor, and `/ack-quick`, on a change the owner states, its pin's files and decisions to honor. `rules-gate.sh` denies the write until each rule binding the code and run-surface files among them (`docs/` and `.claude/` aside) and each of those ADRs is read whole.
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

- `/ack-build .scratch/<feature>/plan.md` runs until every ticket is built, reviewed, and done. An interrupted build resumes from the first ticket that is not done, at its review when its criteria are already ticked.
- `.claude/hooks/snapshot.sh` records the working tree as a git tree id, a `**Base:**` line: in `plan.md` before the first ticket, in each ticket before its first `coder`, and in a `/ack-quick` pin before the fix. A review compares with the one of its own scope, so uncommitted work the tree already held stays out of it.
- One `coder` builds one ticket, test-first: a failing unit spec, then the code that turns it green. Each dispatch carries the ticket's position, and the hand-back returns it (`DONE 3/10`).
- The session ticks the criteria the hand-back proves and records the evidence in `plan.md`. A criterion only the booted application proves opens with `Booted:` and waits for `/ack-review`.
- A choice the ticket, the spec, and the rules leave open stops the `coder`, which hands back `NEEDS_DECISION` with the options and its recommendation. The first route that fits answers it:
    - The spec, its owner decisions, or an ADR: the session answers.
    - Otherwise `.claude/hooks/jev.sh decision` asks TypeSafe's Jev whether the choice is what the product does or how to build it. When Jev is sure it is how to build, `advisor` answers, and passes to the owner what only the owner can answer.
    - Any other answer, an unsure or failed call included: the owner answers, and may hand the choice to `advisor`.
    - Each item `advisor` settles goes through `jev.sh answer`, as in [Plan](#plan). An item Jev flags or is unsure of goes to the owner before the next `coder` runs on the ticket.
- The answer corrects the ticket step, its acceptance criterion, and the spec. One line under the ticket's `## Deviations` records what differs, why, and who decided.
- A check that still fails after two attempts goes to `debugger` for a root cause.
- A new `reviewer` checks each ticket before the next one starts, on the files `coder` changed, and appends a section to `.scratch/<feature>/review.md`:
    - It runs the gates of the changed paths ([Flow](#flow)) and coverage per changed file. The review of the last ticket runs the whole unit suite, once per build.
    - It checks the ticket's acceptance criteria, the spec sections the ticket cites, and every rule binding the changed files.
    - It boots nothing: a route works only once every ticket it crosses is built.
- Each finding names its route. Each red result, and each finding `coder` can fix in the changed files, goes to `coder` at once as a pinned fix, and a new `reviewer` checks it again. A finding that needs the owner's choice waits in `review.md` for `/ack-review`, and the build goes on.
- A red result whose fix is a file `/ack-doc` owns gets no dispatch: it stays open in `review.md`, where `/ack-doc` reads it.
- A ticket with nothing left for `coder` is done. The session reports its position to the owner (`3/10`) and moves to the next ticket whose blockers are done.
- An owner answer that rejected a named alternative is listed as a decision candidate for `/ack-harness`.

### Review

- `/ack-review .scratch/<feature>/plan.md` runs once on every feature and reviews it end to end. It first finds what `review.md` does not record yet; a recorded check on unchanged files is not run again.
- One new `reviewer` runs what is left and appends an `## End to end` section. With nothing left, no `reviewer` runs.
    - It boots the application, calls each route the feature adds or changes, and reads through MCP the MongoDB rows, cache keys, and queue jobs the call wrote.
    - It follows each changed route and job across the tickets, beside the nearest flow of the same kind.
    - It proves each `Booted:` criterion.
- Each section of `review.md` holds a results table with a row per command, route call, and data check, an acceptance table, a coverage table with a row per rule file, ADR, and flow, and one entry per finding with the exact change to make.
- A red result goes to `coder` as in [Build](#build). The session puts each finding the build left open and each one of the end-to-end review to the owner, one at a time, with a recommendation. The owner keeps it, drops it, or changes it, and approves the fix list the session writes into `review.md`.
- `coder` applies each kept finding as written, a defect outside the feature that a pinned fix repairs included. A finding about the spec goes to `/ack-design`, one about a rule to `/ack-harness`, and a defect outside the feature that needs a design, an owner-only command, or held work to the sweep log.
- Another new `reviewer` runs the gates again, reads the fixed findings, and calls again each route whose flow passes a fixed file. A finding still open goes to the owner.
- `/ack-doc` follows: it brings the docs in line with the code and ends by proposing the commit subject. A scope one `writer` cannot verify whole runs parallel `writer` dispatches, one per topic group. Each code bug and each thing noticed outside its scope goes to the owner with a recommended fix, and the doc keeps a claim a code bug breaks until `/ack-quick` fixes the code and `/ack-doc` runs on the page again, before the next phase starts.
- `/ack-doc` also takes the owner's feedback on a page:
    - It splits the feedback into points and asks the reach of each one. For a `docs/` page that is this page, the pages of its type, or every page. For a root people file it is this file, the root people files, or every page. Every page includes the root people files.
    - A point only its page can hold, or one a `doc-<slug>.md` requirement already settled, needs no question.
    - A settled point, or one that stays on its page, goes to `writer`, which applies it to the files the point names and reports any other place it fits.
    - A new point that reaches further, or that a rule contradicts, becomes two requirements, and the run goes on with the other points. `/ack-harness` changes the rule from the first, then another `/ack-doc` run applies the point to its pages from the second.

## Work Artifacts

`.scratch/` is gitignored. It holds one folder per feature, and the `quick/`, `requirements/`, `research/`, `plans/`, and `pr/` folders. `.claude/references/issue-tracker.md` holds its conventions:

- `.scratch/<feature>/spec.md`: the approved spec.
- `.scratch/<feature>/plan.md`: the index: approval, order, status, evidence.
- `.scratch/<feature>/issues/<NN>-<slug>.md`: one ticket per file.
- `.scratch/<feature>/sources-<topic>.md`, or `.scratch/research/<topic>.md` outside a feature: the findings `researcher` writes, each with its URL and date.
- `.scratch/<feature>/review.md`: the reviews: one section per ticket and one end to end, each with its results, acceptance, coverage, and findings, then the owner's answers and the fix list.
- `.scratch/quick/<slug>.md`: a `/ack-quick` pin.
- `.scratch/requirements/harness-<slug>.md` and `doc-<slug>.md`: a requirement settled for a later `/ack-harness` or `/ack-doc` run.
- `.scratch/pr/pr-<slug>.md`, `pr-comment-<slug>.md`, and `version-<slug>.md`: a pull request description, a pull request comment or review reply, and release notes.
- `.scratch/trace.jsonl`: one JSON line per block the `ack-trace` mod shows ([Rules and Hooks](#rules-and-hooks)).

The first line of a spec, a plan, and a ticket is `Status: ready-for-agent`, then `Status: approved` on the owner's yes; a built ticket's is `Status: done`. A platform issue is created only when the owner asks for one.

## Model and Effort

- Every agent runs at the `model` and `effort` in its own file, and no skill or hook sets a level per dispatch.
- `.claude/settings.json` sets `fallbackModel` to `opus`.
- TypeSafe's Jev is optional. It answers yes-or-no questions worded in `.claude/hooks/jev.json`, and `.claude/hooks/jev.sh` holds every route:
    - It routes a build decision ([Build](#build)) and checks each item `advisor` settles ([Plan](#plan)).
    - It gives each orchestration phase its next command ([Design](#design)).
- Code, never Jev, reads what it reads exactly: the files a pin names, the changed paths, the gate table. `jev.sh guard` routes a `/ack-quick` pin by its files alone ([Standalone Commands][ref-doc-ai-harness-reference-standalone-commands]).
- Each call that sends Jev a request, `eval` aside, appends one JSON line to `jev.jsonl` in the folder of the file it reads: the questions sent, the answers, and the printed route.
- `jev.sh eval` sends each case of `.claude/evals/jev.jsonl` again with the current questions and model and prints, per case, the expected route, the new route, and a mismatch marker, then the mismatch count. Held-out cases, which no wording is tuned on, are counted apart, and so is a case whose call failed, which makes the run exit 1. It routes nothing, and with Jev off it prints `off.` alone.
- A change to `jev.json`, a wording or the model, runs `jev.sh eval` live, and the hand-back quotes the tuned and held-out mismatch counts of a run with no unavailable case.
- Tuning a wording has no request cap and runs in rounds:
    - A round changes one question's wording, then runs `jev.sh eval` live.
    - A question gets at most three rounds, and stops earlier when a round leaves its mode's tuned mismatch count where it was.
    - A held-out case never changes a wording.
- Set `TYPESAFE_API_KEY` in `.env.harness` at the repository root to turn Jev on. Remove the key or add `JEV_ROUTER_ENABLED=false` there to turn it off. Off, or after a failed call, the owner answers, and a phase takes `/ack-design`.
- `.env.harness` is gitignored, and no agent reads it.

## Rules and Hooks

- `.claude/rules/*.md` state what the code must do. Each loads by file path; five bind every file.
- `bash .claude/hooks/rules.sh <path>...` prints the rules that bind a path.
- Each hook and mod, when it runs, and what it does is in [Hooks][ref-doc-ai-harness-reference-hooks].
- The `ack-trace` mod, the project's own plugin in `.claude/skills/ack-trace/`, shows the owner which rules, ADRs, and skills each agent, and the session itself, had whole in context:
    - It runs `.claude/hooks/trace.sh` when an agent stops and when the session stops, and shows the block the script prints as a row of its own.
    - `trace.sh` builds the record from the transcript, not from the agent's own report.
    - The block shows once the other hooks of that stop have passed, for a background agent too. A stop that a hook blocks shows nothing, and the next stop that passes shows the block.
    - A terminal draws the block whole. Another surface shows it as a plain notice.
    - Claude Code loads the mod at session start, once the person has trusted the repository folder.
    - A rule the dispatch pasted that the agent did not read whole is listed as `not read`. It blocks nothing.
    - The record proves that a text was read, not that it was followed: `reviewer` judges that.
- `harness` alone writes `.claude/`, `.mcp.json`, `AGENTS.md`, the Copilot digest, `.github/CODEOWNERS`, and `docs/adr/`, and `harness` and `writer` alone write the harness pages: `guard-write.sh` denies an Edit or Write from every other caller.
- `.claude/settings.json` turns off the user-level plugins, `caveman` included: the project depends on none of them, its one mod is its own `ack-trace`, and the `/ack-*` flow is the only workflow.
- `.claude/settings.json` also denies `npm`, `yarn`, `git stash`, `gh auth token`, the `Monitor` and `Workflow` tools, and the built-in `Explore` agent, whose place the project's `explore` takes.
- Its `ask` list holds what other people see (`git push`, creating, merging, or commenting on a pull request, creating an issue, a `gh release` command, and a `gh api` call that writes) and every edit of `.claude/rules/discipline.md`.

## Permission Mode

- The harness is built for the `default` permission mode: `.claude/settings.json` and the prompt of that mode hold what no guard denies. Running `bypassPermissions` is the choice and the responsibility of whoever starts it.
- `.claude/settings.json` starts a terminal session in `default`, whatever mode `~/.claude/settings.json` sets. The VS Code and Cursor extensions do not read the project's mode.
- In `default`, these run without a prompt:
    - reads inside the project, and read-only Bash commands such as `ls`, `grep`, and `git diff`
    - edits under `src/`, `test/`, `docs/`, and `.scratch/`, and of `prisma/schema.prisma` and the sweep log
    - the scripts `pnpm typecheck`, `pnpm test`, `pnpm test:cov`, `pnpm lint`, `pnpm lint:docs`, `pnpm deadcode`, `pnpm spell`, `pnpm build`, `pnpm generate`, `pnpm db:generate`, and `pnpm db:format`, which formats the Prisma schema
    - the spell check `pnpm exec cspell lint`, and the harness scripts `rules.sh`, `path-gates.sh`, `snapshot.sh`, and `check.sh`
    - web searches, web fetches, and agent dispatches
- Every other edit and command asks first, `git commit` and `pnpm add` included, and so does every MCP call.
- `claude --permission-mode auto` starts a terminal session in `auto`. A project file cannot set that mode.
- The `ask` and `deny` entries and the guards hold in either mode.
- The `allow` list reduces prompts and is no sandbox: `pnpm test` runs whatever code the specs hold.
- The Bash sandbox stays off: it is incompatible with the Docker commands a boot check runs.

## Database and Redis Reads

`.mcp.json` declares three MCP servers that read MongoDB and the two Redis instances of `docker-compose.yml`. Each starts through `.claude/hooks/mcp.sh`, which reads its URL from `.env.harness` at the repository root and uses it as written:

- `mongodb` reads the MongoDB replica set in read-only mode, from `MCP_MONGODB_URL`.
- `redis-cache` reads the `redis-cache` instance, `db:0`, the cache, from `MCP_REDIS_CACHE_URL`.
- `redis-queue` reads the `redis-queue` instance, `db:0`, the BullMQ queues, from `MCP_REDIS_QUEUE_URL`.
- No URL is written in a tracked file, and none reaches the session.
- Each value is the URL the host reaches the container at: `localhost` with the port `docker-compose.yml` publishes, and `directConnection=true` for MongoDB. `DATABASE_URL`, `REDIS_CACHE_URL`, and `REDIS_QUEUE_URL` hold the same URLs for a local setup.
- The MongoDB server runs through `npx`, the Redis servers through `uvx`, which needs [uv][ref-uv]. Each runs at the version `mcp.sh` names.
- The session, `debugger`, and `reviewer` have the tools. The other agents do not.
- The Redis server has no read-only mode, so its writing tools are refused at the prompt.
- `mongosh`, `redis-cli`, and every command that writes to a database are the owner's. `.claude/settings.json` denies them by name, and the `default` mode asks before any other form, such as one inside a container.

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
[ref-doc-domain]: ../../.claude/references/domain.md
[ref-uv]: https://docs.astral.sh/uv/

<!-- cspell:words evals -->
