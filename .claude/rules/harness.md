---
paths:
    - '.claude/**'
    - 'AGENTS.md'
    - '.github/copilot-instructions.md'
    - '.github/CODEOWNERS'
    - 'docs/adr/**'
    - 'docs/agents/**'
---

# Harness files

Where a sentence lives, final state only, and language: `authoring.md`.

`harness` alone writes `.claude/**`, `AGENTS.md`, `.github/copilot-instructions.md`, `.github/CODEOWNERS`, `docs/agents/**`, and `docs/adr/**`, and `harness` and `writer` alone write `docs/*/ai-harness.md`, whatever tool writes them (`.claude/hooks/guard-write.sh`, `.claude/hooks/guard-bash.sh`).

The Bash sandbox stays off, `sandbox.enabled` unset in `.claude/settings.json`: the boot's Docker commands cannot run inside it.

`.claude/**`, `AGENTS.md`, and `copilot-instructions.md` address the model: imperative, present tense, short sentences, bullets for parallel items, tables only for real lookups, no ALL-CAPS emphasis, one line per paragraph (`authoring.md`, Documentation prose). The copied skills (the folders `skills-lock.json` names) are third-party text: nothing here binds them. A `file:line` pointer replaces a snippet unless the snippet is the convention. A rule sentence states what a change could break: a convention, a prohibition, a choice, or a fact with the consequence it protects; one that only narrates what the code shows and a `docs/` page states is not a rule. `rules.sh` prints rule files only, never a `docs/` page. A census count, version number, or port list points at the file holding it. Anything ESLint, Prettier, `tsc`, commitlint, `engines`, or a hook enforces is not a rule; a lint-enforceable rule is one line plus an entry under `rules/eslint.md` "Move to ESLint". `copilot-instructions.md` states nothing the rules do not. Name `.scratch/`, `generated/report-src-sweep.md`, and `.claude/worktrees/` only as locations a workflow writes or reads; never as the source of a rule or a project fact.

Budgets are words, measured by `wc -w` on the whole file, frontmatter included: `.claude/CLAUDE.md` ≤ 1200; `AGENTS.md` ≤ 1000; `copilot-instructions.md` ≤ 500, and under 4000 characters (`wc -c`), what a Copilot code review reads; a rule ≤ 1500; an agent file ≤ 900; a `SKILL.md` ≤ 1300 (long material in `references/`); a reference file ≤ 1000. Every rule but the five unscoped ones opens with a YAML-list `paths:`. One `src/` file is bound by at most 17 path-scoped rules and 14000 words of them. A budget is no license to skim: a path-scoped rule binding the file is read whole, or the edit does not start (`.claude/hooks/rules-gate.sh`); the five unscoped rules load with `.claude/CLAUDE.md`. A `SKILL.md` and an agent `.md` open with frontmatter holding a folded `description: >-`: a plain scalar with `: ` does not parse. `.claude/hooks/roster.sh` prints a `SKILL.md`'s quoted one-line `blurb:`, else the first sentence of `description`.

## Copied skills

- They are never edited. An `ack-*` skill or an agent follows one by path or preloads it, and states its departures.
- `skills:` cannot preload a skill whose frontmatter sets `disable-model-invocation: true`: the agent file cites its path, and `.claude/hooks/skills-gate.sh` injects its body at the agent's start. The hand-back's closing `Skills:` section, one line per preloaded or injected skill, proves use.
- `pnpm skills:update` updates them; `/ack-harness` then re-reads each departure.

## Levels

- Every agent runs at the `model` and `effort` of its frontmatter; no skill or hook sets a level per dispatch.
- TypeSafe's Jev is optional, through `bash .claude/hooks/jev.sh`, never as a hook: it answers the yes-or-no questions of `jev.json`, one judgment each, and the script holds every route. What code reads exactly (a pin's files, the changed paths, the gate table) is never a Jev question.
- An unsure answer, a failed call, `JEV_ROUTER_ENABLED=false`, or no `TYPESAFE_API_KEY` in `.env.harness` routes to the owner, or to `/ack-design` where no owner is asked; in `claims`, to the session's own read of the document against the diff.
- A live Jev call runs on the owner's key: before a new kind of test, name what it sends.
- Tuning a wording has no request cap and runs in rounds: a round changes one question's wording, then runs `bash .claude/hooks/jev.sh eval` live. A question gets at most three rounds, and stops earlier when a round leaves its mode's tuned mismatch count where it was; a held-out case never changes a wording.
- A change to `jev.json`, a wording or the model, runs `bash .claude/hooks/jev.sh eval` live, which sends the cases of `.claude/evals/jev.jsonl` and nothing else, and the hand-back quotes the tuned and held-out mismatch counts.
