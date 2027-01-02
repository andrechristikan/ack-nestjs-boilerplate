---
name: ack-design
description: >-
    Settles a feature or a behavior change with the owner through rounds of questions, agrees the test seams, and writes the spec to the feature folder under .scratch/. Use first for any feature or cross-module change. Not for a small change or a bug (ack-quick), tickets and a plan from an existing spec (ack-plan), or building (ack-build).
disable-model-invocation: true
argument-hint: '<the feature or behavior change, in one sentence>'
---

# ack-design

Request: $ARGUMENTS

The session writes the spec itself. Write nothing under `src/`, `test/`, or `prisma/`.

Work too large for one spec takes one orchestration file, `.scratch/<work>/orchestration.md`: a table, one row per phase in order, its first cell the phase number `<N>`, then its scope, its feature folder `.scratch/<work>-p<N>/`, the phases it waits on, and its Next, what `bash .claude/hooks/jev.sh phase .scratch/<work>/orchestration.md <N>` prints: write the row with its Next cell empty, run that command, then fill the cell with what it prints. A `/ack-quick` row names the pin `.scratch/quick/<work>-p<N>.md` in place of a folder. A `/ack-design` phase's spec and plan are written in its folder once the phase before it is done, from the tree at that time. Dispatch `reader` with the orchestration file and the phase specs written so far.

## 1. Read first

Run `.claude/references/context-read.md` whole, and read the module closest to the request in shape, before offering any option. Then, before the first question, start `.scratch/<feature>/spec.md`, the feature slug kebab-case from the request:

- `Status: ready-for-agent`, its first line.
- `## Paths in scope`: each repository file the request touches, by its path from the repository root.
- `## Decisions to honor`: each ADR the context read named that binds the design, by number and title.

## 2. Question rounds

Follow `.claude/skills/grilling/SKILL.md`, with these departures:

- Ask each round with `AskUserQuestion`, the recommended answer first. A frontier larger than four questions takes several calls.
- A fact the code, a rule, or an ADR answers is yours to find: read it, or dispatch the `explore` agent. A fact from outside the repository comes from the `researcher` agent, dispatched with `Output: .scratch/<feature>/sources-<topic>.md`. Never ask the owner for either.
- When the owner says "you decide", decide and record it as an assumption.

The frontier covers what the owner has not named:

- Router scope: the route scope (`/public`, `/system`, `/admin`, `/user`, `/shared`), workspace scoping, who may call it (role, policy ability, term-policy, API key, feature flag).
- Shape: request and response fields, which are optional and which are nullable. For a list: pagination type, the search allow-list, the sort presets and the default one, filter defaults.
- Failures: each new failure, the module that owns its status code, its message key.
- Data: the Prisma delta (model, field, index, relation, soft delete), a seed and its remove pair, config keys.
- Flow: the checks that fail fast before the transaction, the transaction the use case opens and each module's `*InTx` participant, whether the flow carries an idempotency key.
- Side effects: the activity-log row, the notification kind and channel, the queue job (name, payload, retry), the cache key and what invalidates it.
- Scope: what is out, stated as a list.

## 3. Seams

Every behavior is built test-first, so each one needs its seam before step 4.

- A seam is the public boundary a unit spec asserts at: a use case's `execute`, a service method, a guard, a pipe, a zod schema, a queue class.
- Propose the seams, each with one line on what it catches and what it misses, and confirm them with `AskUserQuestion`.
- Specs are unit specs (`.claude/rules/testing.md`, `.claude/rules/test-doubles.md`).
- The rounds are not done while a behavior has no agreed seam.

## 4. Spec

Follow `.claude/skills/to-spec/SKILL.md`, with these departures:

- The tracker is `.claude/references/issue-tracker.md`. Complete the `spec.md` step 1 started.
- Its step 2 is step 3 of this file: the seams are already agreed.
- Bring `## Paths in scope` and `## Decisions to honor` in line with the answers, and add `## Owner decisions` (every owner answer, verbatim, one per line), all before `## Implementation Decisions`.
- `## Testing Decisions` lists each agreed seam and the behaviors asserted at it.
- Name every class, method, DTO field, status code, message key, and config key the change introduces.
- `## Harness changes` lists each rule the design needs changed or added and each decision candidate (an architecture choice closed with a named alternative rejected), one per line, or `none`.
- No compatibility, backfill, or migration section (`AGENTS.md`).

## 5. Approval

Ask the owner to approve the spec with `AskUserQuestion`. On the yes, set its first line to `Status: approved`. A change request revises the file and asks again.

## Hand back

- The spec path.
- The assumptions made for the owner.
- The spec's `## Harness changes` lines.

## Next

`/ack-plan .scratch/<feature>/spec.md`: breaks the spec into tickets and the plan index, then asks for approval.
