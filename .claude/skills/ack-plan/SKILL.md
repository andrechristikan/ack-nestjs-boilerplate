---
name: ack-plan
description: >-
    Has planner break an approved spec into local tickets and the plan index a person reads, with the harness changes the build waits for, has a fresh reader confirm the tickets are executable, and waits for the owner's approval. Use with a spec path under .scratch/. Not for settling what to build (ack-design) or building (ack-build).
blurb: 'tickets, the plan index, cold read, approval'
disable-model-invocation: true
argument-hint: '<a .scratch/ spec path>'
---

!`git status --short`

# ack-plan

Input: $ARGUMENTS

`planner` writes the tickets and the plan index. One agent reads: `reader`, cold. One agent may edit them beside `planner`: `advisor`, as the last cold-read attempt. Write nothing under `src/`, `test/`, or `prisma/`.

A `planner` or `reader` hand-back whose rule files read leave out, or read only in part, a path-scoped rule its `bash .claude/hooks/rules.sh` run printed goes back once to that same agent, resumed with the rules it skipped and inside the same step or attempt: it reads each whole and amends its hand-back. A rule still skipped goes to the owner.

## 1. Read

Run steps 1 to 3 of `.claude/references/context-read.md` over the paths the spec names.

## 2. Tickets

1. Dispatch `planner`:

```
Agent: planner
Spec: <the spec path>
Sources: <the sources-<topic>.md files the spec names, or none>
```

2. Each outside fact `planner` hands back: dispatch `researcher` with `Question: <the fact>` and `Output: .scratch/<feature>/sources-<topic>.md`, then one `planner` dispatch with `Revise` and `Sources: <the new files>`.
3. Put its breakdown and to-tickets' quiz questions to the owner with `AskUserQuestion`. Each change the owner asks for goes to one `planner` dispatch with `Revise: <the changes>`.

## 3. Cold read

**Three attempts are a ceiling, not a quota.** An attempt that leaves no question and no mismatch ends the cold read, the first included. Another runs only when the reader did not understand the spec and the tickets.

1. Dispatch `reader` with the spec path, the plan path, and the tickets folder. Paste nothing else from this session. No ticket lint or Jev readiness check runs before it.
2. Compare its one-line restatement of each ticket with what the ticket means. A mismatch is a ticket defect, on `READY` too.
3. Send every question and every mismatch, with its answer, to one `planner` dispatch as `Revise`, and record the round under the plan's `## Cold read`: each mismatch and question, and what `Revise` changed. An answer only the owner has goes to the owner with `AskUserQuestion` and joins the spec's `## Owner decisions` verbatim.
4. After a fix, dispatch a new `reader` on the fixed files. It has no memory of the round before.
5. A second `reader` that still has a question or a mismatch: the third attempt is `advisor`, dispatched once. Write nothing until it hands back, then read again each file it edited.

```
Agent: advisor
Spec: <the spec path>
Plan: <the plan path>
Tickets: <the tickets folder>
Open: <each question and mismatch of both rounds, with the fix tried>
```

6. Record under `## Cold read` what `advisor` edited and what it left open. No reader runs after it.
7. Take each item `advisor` settled one at a time: write it to `.scratch/<feature>/answer.json`, `{ "question", "answer" }`, run `bash .claude/hooks/jev.sh answer <the ticket that item changed> .scratch/<feature>/answer.json`, then the next item.

## 4. Approval

- Present, with `AskUserQuestion`, each item `jev.sh answer` did not print `apply.` for, first, then the plan path, what the cold read changed, what `advisor` left open, and each decision made beyond the spec.
- On the yes, set the first line of `plan.md` and of each ticket to `Status: approved`; the table rows stay as they are.
- A change request goes to `planner` as `Revise`, then one `reader` reads the tickets cold. Ask again with whatever it leaves open; `advisor` is not dispatched a second time.

## Hand back

- The plan path and the ticket count.
- The plan's `## Harness changes`.
- What the cold read changed.

## Next

`/ack-harness .scratch/<feature>/plan.md` when `## Harness changes` holds an item: writes the rule and decision changes. Otherwise `/ack-build .scratch/<feature>/plan.md`: builds every ticket test-first.
