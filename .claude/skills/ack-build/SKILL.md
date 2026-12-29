---
name: ack-build
description: >-
    Builds every ticket of an approved plan, one ticket per coder dispatch and test-first, each reviewed by a new reviewer before the next starts, and does not stop until every ticket is done. Use with a plan path under .scratch/, also to resume a build. Not for a plan the owner has not approved (ack-plan) or a bug whose cause is unknown (ack-quick).
disable-model-invocation: true
argument-hint: '<a .scratch/ plan path>'
---

!`git status --short`

# ack-build

Input: $ARGUMENTS

Who does what: `.claude/CLAUDE.md`, Agents; the session writes no file under `src/` or `test/`. Read each hand-back before the next step.

## Start

- No ticket `done` and no `**Base:**` line in the plan: run `bash .claude/hooks/snapshot.sh` and write the tree id it prints under the plan's `**Spec:**` line as `**Base:** <id>`. `/ack-review` then covers this build alone, not uncommitted work the tree already holds.
- Continue from the first ticket that is not `done`, and name it. With its criteria ticked, `Booted:` ones aside, and its section in `review.md` missing or holding an open item, continue from Review, not from its `coder` dispatch; with its `coder` hand-backs gone, `Changed paths` is every path that differs over `Base`.

## 1. Build

Work the frontier until every ticket is `done`. One ticket at a time: two coders in one working tree collide.

For each ticket whose blockers are `done`, in number order:

1. With no `**Base:**` line in the ticket, run `bash .claude/hooks/snapshot.sh` and write the id under the ticket's first line as `**Base:** <id>`. Then dispatch `coder`:

```
Agent: coder
Ticket: <the ticket path>
Position: <n>/<total>
Spec: <the spec path>
Seam: <the ticket's Seam line>
First failing spec: <the ticket's line>
Procedure: <the ticket's add-<topic>.md, or none>
Decisions to honor: <the plan's line>
```

`Position` counts the tickets `done` plus this one, over every ticket of the plan; a second dispatch on a ticket repeats its `Position`.

2. A `DONE <n>/<total>` hand-back that quotes each spec failing, then passing: record each deviation it names (step 3), tick each criterion it proves, set the plan row's `Evidence` to the command and its decisive line, and run Review on it before the next ticket. A `Booted:` criterion stays `- [ ]` for `/ack-review`.
3. `NEEDS_CONTEXT`, `NEEDS_DECISION`, `BLOCKED`, `DONE_WITH_CONCERNS`, or a line that is not green: route each open item, the first match only.
    - The spec, its `## Owner decisions`, or an ADR `Decisions to honor` names answers it: answer it.
    - Otherwise write the item as the coder gave it to `.scratch/<feature>/decision.json`, `{ "question", "options": [], "recommendation" }`, with the Write tool and run `bash .claude/hooks/jev.sh decision <the ticket path> .scratch/<feature>/decision.json`. A block that says `advisor`: dispatch `advisor` (below), and ask the owner each item it leaves for the owner (its status `NEEDS_OWNER` is the whole hand-back's). Any other block: ask the owner with `AskUserQuestion`; the owner may name `advisor`. An owner answer joins the spec's `## Owner decisions`.

    After an `advisor` hand-back, take each item it settled one at a time: write it to `.scratch/<feature>/answer.json`, `{ "question", "answer" }`, run `bash .claude/hooks/jev.sh answer <the ticket path> .scratch/<feature>/answer.json`, then the next item. `apply.`: record it as below. Any other block: ask the owner with `AskUserQuestion` before the next `coder` dispatch on the ticket.

    Then, before the next dispatch on the ticket and before it is set `done`, record each decision answered and each deviation a hand-back names, a rule-wins one included:
    - Correct the ticket step and the acceptance criterion it changes. The next coder builds them, and step 2 ticks them.
    - Correct the spec section it changes.
    - Add one line under the ticket's `## Deviations`: what differs, why, who decided (rule, session, advisor, or owner). Add the heading at the end of the ticket when it is absent.
    - An item `advisor` settled: `advisor` has written these three. Add no second line.
    - Change the plan row only when a blocker or a seam moved.

The `advisor` dispatch:

```
Agent: advisor
Spec: <the spec path>
Plan: <the plan path>
Tickets: <the ticket path>
Open: <the coder's question, options, and recommendation>
```

4. One check still failing after two coder dispatches: dispatch `debugger` in the shape `.claude/skills/ack-quick/SKILL.md`, Diagnose, gives, the failing check as its symptom, then one `coder` with its pin. A `NEEDS_DECISION` goes to the owner with `AskUserQuestion`. Stop with the evidence when the cause stays unknown.
5. Every owner command a coder hand-back names (`pnpm db:migrate` for a schema delta; for a seed change, the command that runs it: `pnpm migration:fresh` (its order in the container: `.claude/rules/seeding.md`, Running the scripts), or `pnpm migration <name> --type seed` for a seed outside `migration:seed`) joins the plan's `## Owner commands`.

Stop before the last ticket only when:

- The spec has a defect that changes behavior and one owner answer does not settle.
- The work reaches a module or a dependency no ticket names.
- A rule has to change first: a plan defect, since `## Harness changes` missed it. Add the line there and name `/ack-harness <the plan path>`.

## 2. Review

Dispatch one new `reviewer` on the ticket:

```
Agent: reviewer
Requirement: <the ticket path>, <the spec path>
Position: <n>/<total>
Base: <the ticket's Base id> <the id bash .claude/hooks/snapshot.sh prints now>
Changed paths: <the files changed that every coder hand-back on the ticket names>
Unlisted: <each path that differs over the two ids of Base and that no hand-back names, or none>
Rules to read: <the output of bash .claude/hooks/rules.sh over the changed paths, pasted>
Decisions to honor: <the plan's line>
Output: .scratch/<feature>/review.md
```

1. Read the ticket's section against `.claude/references/review-file.md`. A rule file `rules.sh` printed with no coverage row, or a finding that leaves `coder` a choice: one new `reviewer` with the same lines and `Missing:` naming each.
2. Each red result, and each finding whose **Route** reads `coder`, goes to one `coder` dispatch as a pin, in number order.
    - A **Cause** that reads `unknown` takes Build step 4's `debugger` route instead.
    - A red result whose fix is a file `/ack-doc` owns (`.claude/skills/ack-doc/SKILL.md`, 1. Scope) gets no dispatch: it stays open in `review.md` for `/ack-doc`.
    - Any `coder` status but `DONE` goes to the owner with `AskUserQuestion`.

```
Agent: coder
Pin: <the item's files, cause, and change, copied from review.md>
First failing spec: <the item's line, or none>
Decisions to honor: <the plan's line>
```

3. Then one new `reviewer` takes the same lines filled in again, `snapshot.sh` run again for the second id of `Base`, and `Fixed: <the numbers>`. A check still red repeats step 2, and after two `coder` dispatches takes Build step 4's `debugger` route. A finding still open goes to the owner with `AskUserQuestion`: the answer is its `**Owner:**` line, and one kept or changed repeats step 2.
4. A finding whose **Route** reads `owner` stays open for `/ack-review`, and the build goes on.
5. With no open red result in the ticket's section, one for `/ack-doc` aside, and no open `coder` finding, set the ticket's first line to `Status: done` and its plan row's `Status` to `done`, and tell the owner `<n>/<total>`.

## Hand back

- The acceptance criteria as a table: ticket, criterion, proof from `review.md`, status. A `Booted:` criterion reads as waiting for `/ack-review`.
- Each finding fixed in the build, and each one waiting for the owner.
- Each deviation from the spec, with its reason.
- Each decision and assumption made during the build.
- Each owner answer that rejected a named alternative, as a decision candidate (the choice, the rejected option, the owner's reason): name `/ack-harness`.
- A new command, path pattern, or convention the harness does not describe: name `/ack-harness`.

## Next

`/ack-review .scratch/<feature>/plan.md`: runs the feature end to end and settles the findings left for the owner.
