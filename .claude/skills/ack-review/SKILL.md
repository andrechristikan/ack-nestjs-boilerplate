---
name: ack-review
description: >-
    Reviews a built feature end to end, once: one reviewer boots it and runs what review.md does not record yet, the session settles each open finding with the owner, coder applies the kept fixes as written, and one reviewer runs and reads the fixes again. Use with a plan path under .scratch/ whose tickets are all done. Not for a plan's cold read (ack-plan), a bug whose cause is unknown (ack-quick), or the harness files (ack-harness).
disable-model-invocation: true
argument-hint: '<a .scratch/ plan path>'
---

!`git status --short`

# ack-review

Input: $ARGUMENTS

Every feature takes this review, once. `reviewer` judges and decides, the owner keeps or drops each finding, `coder` executes. The session assigns, asks, and reads hand-backs; it writes the owner's answers and `## Fixes` into `review.md` and nothing under `src/` or `test/`.

## Start

- Read `.scratch/<feature>/review.md`. A `## Fixes` row not `done`: continue from it, at Fix. Every row `done` and a `coder` row with no `## Re-review`: continue at Re-review.
- Before the first question to the owner, run steps 1 to 3 of `.claude/references/context-read.md` over `Changed paths` (step 1). A review with no question skips them.

## 1. End to end

Find what is left before any dispatch:

- `Changed paths`: the union of every section's `**Paths:**` in `review.md`, and each file a `coder` hand-back of this run names.
- `Since`: `git diff --no-renames --name-only <the last **Tree:** in review.md> <the id bash .claude/hooks/snapshot.sh prints now>`, limited to `Changed paths`.
- Left to run:
    - Each route and job the feature adds or changes with no flow row in an `## End to end` section, or whose flow passes a path in `Since`.
    - The boot `.claude/agents/reviewer.md`, Run, step 3, asks for, with no `boot` row.
    - Each `Booted:` criterion and `held:` row with no proof.
    - Each path in `Since`.

A recorded check on unchanged files is not run again. With nothing left, no `reviewer` runs: continue at item 2 below. With something left, dispatch one new `reviewer`:

```
Agent: reviewer
Requirement: <the plan path>, <the spec path>, <the tickets folder>
Base: <the plan's Base id> <the id bash .claude/hooks/snapshot.sh prints now>
Changed paths: <as above>
Since: <as above, or none>
Rules to read: <the output of bash .claude/hooks/rules.sh over Since, pasted, or none>
Decisions to honor: <the plan's line>
Output: .scratch/<feature>/review.md
```

1. It appends `## End to end`. Read the section as `.claude/skills/ack-build/SKILL.md`, Review, step 1, reads a ticket's; a changed route or job with no flow row goes back with `Missing:` too.
2. Each open red result, one for `/ack-doc` aside, takes `.claude/skills/ack-build/SKILL.md`, Review, steps 2 and 3, with the `reviewer` lines above. A finding waits for Settle.
3. Tick each ticket's `Booted:` criterion that `review.md` proves.
4. With no finding to settle and no kept or changed finding still open outside `## Fixes`, go to Hand back.

## 2. Settle

A short form of `/ack-design` and `/ack-plan` over `review.md`.

1. Put each open finding with no `**Owner:**` line, those the build left and those of `## End to end`, to the owner with `AskUserQuestion`, one finding per question, in number order, in the shape `.claude/references/owner-questions.md` gives.
2. Write the answer into the finding in the shape `.claude/references/review-file.md`, What the session adds, gives. A changed finding is rewritten so its exact change matches the answer.
3. Write `## Fixes` in `review.md`, one row per kept or changed finding still open and not in it yet, in that shape.

| The finding | Route |
| --- | --- |
| the code departs from the spec or a rule, or a `src/` defect outside the feature that a pin fixes | `coder`, one dispatch with the finding as its pin |
| the spec or the plan is wrong | stop; name `/ack-design` |
| a rule is missing or wrong | a `- [ ]` line under the plan's `## Harness changes`; name `/ack-harness <the plan path>`, then this skill resumes |
| a `src/` defect outside the feature that needs a design, an owner-only command, or held work, and that no plan or spec covers | one row in `generated/report-src-sweep.md` (`.claude/references/sweep-log.md`) |

4. Ask the owner to approve `## Fixes` with `AskUserQuestion`. No dispatch runs before the yes.

## 3. Fix

One `coder` row at a time, in number order:

```
Agent: coder
Pin: <the finding's files, cause at file:line, and exact change, copied from review.md>
First failing spec: <the finding's line>
Decisions to honor: <the plan's line>
```

- `DONE` with the spec quoted failing, then passing: set the row's `Status` to `done`.
- `BLOCKED`: the pin cannot be executed as written. Take it to the owner with the finding; the session does not redesign the fix.
- Any status but `DONE` and `BLOCKED`: to the owner with `AskUserQuestion`.
- A row routed to `/ack-harness` is `done` once its line under `## Harness changes` is ticked, and one routed to the sweep log once its row is written.

## 4. Re-review

1. Dispatch one new `reviewer` with the lines of step 1 filled in again and `Fixed: <the finding numbers>`. It appends a `## Re-review` section to `review.md`.
2. A red result takes step 1, item 2.
3. A finding still open or a result still red goes to the owner with `AskUserQuestion`, a result left open for `/ack-doc` aside.

## Hand back

- The `review.md` path and its coverage table: rule files, ADRs, and flows read.
- Each check `reviewer` held, with its reason.
- Each finding: the owner's answer, its route, its state.
- Each owner answer that rejected a named alternative, as a decision candidate (the choice, the rejected option, the owner's reason): name `/ack-harness`.
- The `## Re-review` results after the fixes.

## Next

`/ack-doc .scratch/<feature>/plan.md`: brings the docs in line with the code. Then the owner commits, then `/ack-pr`: writes the pull request text and opens it on the owner's word.
