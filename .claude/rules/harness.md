---
paths:
    - '.claude/**'
    - '.mcp.json'
    - 'AGENTS.md'
    - '.github/copilot-instructions.md'
    - '.github/CODEOWNERS'
    - 'docs/adr/**'
    - 'docs/agents/**'
    - 'docs/*/ai-harness.md'
---

# Harness files

Where a sentence lives, final state only, and language: `authoring.md`.

`harness` alone writes `.claude/**`, `.mcp.json`, `AGENTS.md`, `.github/copilot-instructions.md`, `.github/CODEOWNERS`, `docs/agents/**`, and `docs/adr/**`, and `harness` and `writer` alone write `docs/*/ai-harness.md`, whatever tool writes them (`.claude/hooks/guard-write.sh` holds Edit and Write).

A hook denies, asks, checks, or gives an agent the text of a skill its file cites. No hook or launcher rewrites a file or a configured value.

A mod, a plugin in `.claude/skills/ack-<name>/` with no `SKILL.md`, only shows something to the owner, and may log it under `.scratch/`. Whatever denies, asks, checks, or gives an agent text stays a hook in `.claude/settings.json`: Claude Code skips a mod's hook that fails, by default with at most a debug-log line, and a guard there would be skipped with it. A change to a mod runs `claude plugin test <its folder>`.

A form a guard judges has a case, written before the pattern, in `.claude/evals/guard-bash.jsonl` for `.claude/hooks/guard-bash.sh`, in `.claude/evals/guard-write.jsonl` for `.claude/hooks/guard-write.sh`, and in `.claude/evals/guard-pin.jsonl` for `.claude/hooks/jev.sh guard`; `check.sh` feeds each case to its guard and runs none.

The harness is built for the `default` permission mode. `guard-bash.sh` denies only what that mode runs with no prompt and `settings.json` does not already deny; `guard-write.sh` also holds file ownership and secrets, whatever the mode asks. Running `bypassPermissions` is the choice and the responsibility of whoever starts it: no guard, finding, or rule exists for it.

The Bash sandbox stays off, `sandbox.enabled` unset in `.claude/settings.json`: the boot's Docker commands cannot run inside it.

- `.claude/**`, `AGENTS.md`, and `copilot-instructions.md` address the model: imperative, present tense, short sentences, bullets for parallel items, tables only for real lookups, no ALL-CAPS emphasis, one line per paragraph (`authoring.md`, Documentation prose).
- The copied skills (the folders `skills-lock.json` names) are third-party text: nothing here binds them.
- A `file:line` pointer replaces a snippet unless the snippet is the convention.
- A rule sentence states what a change could break: a convention, a prohibition, a choice, or a fact with the consequence it protects; one that only narrates what the code shows and a `docs/` page states is not a rule.
- A line the model would follow without being told, or could find by reading the code, is not added; deleting a line comes before adding one (`.claude/skills/ponytail/SKILL.md`).
- A fact that has to hold every time is a hook or a `deny` entry, not a sentence.
- `rules.sh` prints rule files only, never a `docs/` page.
- A census count, version number, or port list points at the file holding it.
- Anything ESLint, Prettier, `tsc`, commitlint, `engines`, or a hook enforces is not a rule, a hard rule of `discipline.md` and its full statement in the rule it names aside; a lint-enforceable rule is one line plus an entry under `rules/eslint.md` "Move to ESLint".
- `copilot-instructions.md` states nothing the rules do not.
- Name `.scratch/`, `generated/report-src-sweep.md`, and `.claude/worktrees/` only as locations a workflow writes or reads; never as the source of a rule or a project fact.

Budgets are words, measured by `wc -w` on the whole file, frontmatter included: `.claude/CLAUDE.md` ≤ 1200; `AGENTS.md` ≤ 1000; `copilot-instructions.md` ≤ 500, and under 4000 characters (`wc -c`), what a Copilot code review reads; a rule ≤ 1500; an agent file ≤ 900; a `SKILL.md` ≤ 1300 (long material in `references/`); a reference file ≤ 1000. Every rule but the five unscoped ones opens with a YAML-list `paths:`. One `src/` file is bound by at most 17 path-scoped rules and 14000 words of them. A budget is no license to skim: each path-scoped rule binding the file, or a code or run-surface file (`docs/` and `.claude/` aside) a pin or a spec names, and each ADR its `Decisions to honor` names are read whole, or the write does not start (`.claude/hooks/rules-gate.sh`); the five unscoped rules load with `.claude/CLAUDE.md`. A `SKILL.md` and an agent `.md` open with frontmatter holding a folded `description: >-`: a plain scalar with `: ` does not parse.

A reference more than one `ack-*` skill uses, itself or through the agents it dispatches, lives in `.claude/references/`. One a single skill uses, and the `add-*` guides the rules point at, stay in the skill's `references/`.

## Copied skills

- `pnpm skills:install` installs them from `skills-lock.json`. They are gitignored, never edited, and never committed; every `/ack-*` prompt waits for them (`.claude/hooks/gate.sh`).
- An `ack-*` skill or an agent follows one by path or preloads it, and states its departures.
- `skills:` cannot preload a skill whose frontmatter sets `disable-model-invocation: true`: the agent file cites its path, and `.claude/hooks/skills-gate.sh` injects its body at the agent's start. The hand-back's closing `Skills:` section, one line per preloaded or injected skill, proves use.
- `pnpm skills:update` updates them and the lock; `/ack-harness` then re-reads each departure.

## Levels

- No skill or hook sets a level per dispatch (`.claude/CLAUDE.md`, Levels).
- TypeSafe's Jev is optional, through `bash .claude/hooks/jev.sh`, never as a hook: it answers the yes-or-no questions of `jev.json`, one judgment each, and the script holds every route. What code reads exactly (a pin's files, the changed paths, the gate table) is never a Jev question.
- An unsure answer, a failed call, `JEV_ROUTER_ENABLED=false`, or no `TYPESAFE_API_KEY` in `.env.harness` routes to the owner, or to `/ack-design` where no owner is asked.
- A live Jev call runs on the owner's key: before a new kind of test, name what it sends.
- Tuning a wording has no request cap and runs in rounds: a round changes one question's wording, then runs `bash .claude/hooks/jev.sh eval` live. A question gets at most three rounds, and stops earlier when a round leaves its mode's tuned mismatch count where it was; a held-out case never changes a wording.
- A change to `jev.json`, a wording or the model, runs `bash .claude/hooks/jev.sh eval` live, which sends the cases of `.claude/evals/jev.jsonl` and nothing else, and the hand-back quotes the tuned and held-out mismatch counts of a run with no unavailable case.
