---
name: ack-doc
description: >-
    Checks docs/**/*.md, README.md, SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, LICENSE.md, and .github/** except copilot-instructions.md and CODEOWNERS against the checkout through writer and repairs what is stale. Use when the owner asks to update, verify, or extend the docs, or for an architecture diagram. Not for a PR description (ack-pr), src/ (ack-design), or .claude/**, docs/agents/, docs/adr/, and docs/*/ai-harness.md (ack-harness).
disable-model-invocation: true
argument-hint: "<named doc files, a .scratch/ plan or requirement path, or 'all'> [what changed recently] [feedback on a page] [diagram: <name and subject>]"
---

!`git status --short` !`git diff --name-only HEAD`

# ack-doc

Input: $ARGUMENTS

The session edits no doc itself. The code on disk wins over a doc. Final state only: `.claude/rules/authoring.md`.

## 1. Scope

- The argument names the files, a `.scratch/<feature>/plan.md` whose build's changed modules are the scope, with each red result still open in that folder's `review.md` whose fix is a file this skill owns, a `.scratch/requirements/doc-<slug>.md` naming its own scope, or `all` for every `docs/**/*.md`.
- A `.scratch/requirements/doc-restructure-p<N>.md` scope file also names the pages to create, split, and delete; deleting a replaced page and repointing every link into it are in scope.
- Every run also covers the root people files and `.github/**` except `copilot-instructions.md` and `CODEOWNERS`.
- `docs/agents/`, `docs/adr/`, and `docs/*/ai-harness.md` belong to `/ack-harness`, outside `all` and the type check below; a link in `docs/*/ai-harness.md` into a page the run deletes goes to `writer` in the scope, path only.
- Each `docs/**/*.md` page in scope takes a type (`.claude/rules/authoring.md`, Page types): an existing page the type it holds or Page types gives it, a page being created the type its folder or scope file names. A page with neither, or one holding two types, `production.md` aside, is a question to the owner with `AskUserQuestion` before the dispatch.
- A missing or ambiguous file list, or a diagram without a clear subject, is asked the same way.

| File | Checkable claims |
| --- | --- |
| `README.md` | version table, prerequisites, Quick Start commands |
| `SECURITY.md` | supported version line against `package.json` `version`, advisory URL, maintainer contact, response and disclosure times |
| `CONTRIBUTING.md` | `engines` and `packageManager`, setup scripts against `package.json` `scripts`, CoC link |
| `CODE_OF_CONDUCT.md` | text against the Contributor Covenant 3.0, its license line, maintainer contact aligned with `SECURITY.md` |
| `LICENSE.md` | text against the MIT License, `license` in `package.json` |
| `.github/workflows/*.yml` | `pnpm` scripts, `engines`, `packageManager` against `package.json` |
| `.github/pull_request_template.md` | `src/modules/*` names, commit types against `.commitlintrc` |
| `.github/ISSUE_TEMPLATE/*` | advisory URL, contributing path, docs path |
| `.github/dependabot.yml` | lockfile ecosystem against `package.json` |

When `CODE_OF_CONDUCT.md` or `LICENSE.md` differs from `HEAD`, or the owner asks, save its source (linked in `.claude/rules/authoring.md`) with `curl` to a file outside the checkout and name it in `Context`; `writer` compares the text with that file. Otherwise the text needs no comparison.

The owner's feedback on a page, in the argument or the conversation, is settled before the dispatch:

- A point in a `doc-<slug>.md` scope file is settled: it goes into the dispatch with the files it names, and no bullet below applies to it.
- Split the rest into points, one change each.
- A point only its page can hold (a contact link, the order of a section) needs no question.
- For any other point, count where else it fits, then ask its reach with `AskUserQuestion`, one point per question, showing the count and one before and after:
    - on a `docs/` page: this page, the pages of its type, or every page, the root people files included
    - on a root people file: this file, the root people files, or every page, those files included
- A point that reaches more than its page, or that a rule contradicts, is a rule first and joins no dispatch of this run. Write two files, then go on with the other points:
    - `.scratch/requirements/harness-<slug>.md`: the rule change (shape: `.claude/skills/ack-harness/references/example-requirement.md`).
    - `.scratch/requirements/doc-<slug>.md`: the pages the point reaches, with its before and after, for the `/ack-doc` run after `/ack-harness`.

## 2. Dispatch `writer`

A scope one `writer` cannot verify whole (`all`) splits into parallel dispatches, all in one message, one per group taken from `docs/readme.md`'s index: each topic's concept, guide, and reference pages; the index pages (`readme.md`, `features.md`, `contributors.md`); the run surface (the commands, production, installation, and dependencies pages) with the root people files and `.github/**`. Each dispatch edits only its group's files.

```
Agent: writer
Scope: <the files from step 1, each page to create, split, or delete, and each page linking into a deleted one>
Type: <file>: <tutorial | how-to | reference | explanation>, one line per page step 1 typed
Context: <what changed recently, when the owner said; each source file step 1 saved>
Feedback: <each point step 1 settled for this run: the files it binds, its before and after | none>
Diagram: <name and subject, when the owner asked for one | none>
Acceptance: every claim classified and handled as .claude/agents/writer.md gives.
Report: as .claude/agents/writer.md, Finish and hand back, gives
  (shape: .claude/skills/ack-doc/references/example-writer-report.md).
```

## 3. Reader test

When the report lists a page created or a section added, dispatch one fresh agent per such file, all in one message. Otherwise skip this step.

```
Agent: general-purpose
Read: <the one markdown file> and nothing else: no code, no other doc, no search
Questions: <first, for a docs/**/*.md page, the check for its type from .claude/skills/documentation/SKILL.md, Step 4;
  then the reader questions writer predicted for that file>
Task: answer each question from the file alone, citing the line that answers it.
Report: per question, the answer with its line, or "not answered"; every assumption you
  had to make; every ambiguous or contradictory passage, with its line.
```

- Open the doc and the code behind each unanswered question, assumption, and ambiguity. Confirm it, or reject with a reason.
- Confirmed findings go back to `writer` in one repair dispatch, split as step 2.

## 4. Settle each CONFLICT and outside-scope finding

- Put each CONFLICT to the owner with `AskUserQuestion`, the evidence for both sides as the context.
- The doc is wrong: one repair dispatch to `writer`, split as step 2.
- The code is wrong: name the bug and its fix to the owner. The doc keeps that claim in this run; the owner runs `/ack-quick`, then `/ack-doc` on the page again, before the next phase.
- Put each thing noticed outside the scope to the owner with `AskUserQuestion` and a recommended fix. The answer routes to `/ack-quick` for code, `/ack-harness` for the harness, another `/ack-doc` scope for a page outside this one, and otherwise a sweep row (`.claude/references/sweep-log.md`).

## Hand back

- Findings by class and the files repaired.
- Each feedback point with the reach the owner chose and its state: applied, open, or waiting for `/ack-harness` with its two requirement files.
- Every CONFLICT with its evidence, the owner's answer, and its route.
- The reader-test result per file, or the line that the step was skipped; each finding and its state (fixed, rejected with the reason, open).
- The diagram paths, when one was drawn.
- Each thing noticed outside the scope, with its recommended fix and the owner's answer.
- The proposed commit subject (`.claude/CLAUDE.md`, Etiquette); omit it when Next is `/ack-quick` or `/ack-harness`.

## Next

Each case that applies, in this order:

- `/ack-quick` for a code bug the owner settled, from a CONFLICT or an outside-scope finding: finds the root cause, fixes it test-first, and reviews the fix.
- `/ack-harness .scratch/requirements/harness-<slug>.md` for a feedback point step 1 wrote there: changes the rule. Then `/ack-doc .scratch/requirements/doc-<slug>.md`: applies the point to its pages.
- Otherwise the owner commits, then `/ack-pr`: writes the pull request text and opens it on the owner's word.
