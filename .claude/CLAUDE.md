# ACK NestJs Boilerplate

@../AGENTS.md

## Claude-specific

`.claude/settings.json` sets `default`, which outranks `~/.claude/settings.json` in a terminal; the VS Code and Cursor extensions ignore it. `ask`, `deny`, and the guards hold in `auto`. Plan-mode files land in `.scratch/plans/`.

### Skills

The owner types every `/ack-*` skill (`disable-model-invocation: true`), and no skill starts another: each but `/ack-pr`, the last, ends with a Next line: the owner's next command and what it does. Each feature runs seven in order in its own session: `/ack-design` (question rounds, the spec), `/ack-plan` (tickets, the plan index, the owner's approval), `/ack-harness` (a settled requirement, written by `harness`), `/ack-build` (every ticket test-first), `/ack-review` (`review.md`, findings settled and fixed), `/ack-doc` (docs against the code), `/ack-pr` (a pull request and its text), after the owner commits. `/ack-quick` pins, fixes, and reviews a small change or a symptom; `/ack-spec`, a `tester` fork, writes unit specs for existing code.

- A request without a skill: a feature or cross-module change names `/ack-design`, a small change across files or something broken `/ack-quick`, a convention change (a constructor shape, type placement, i18n, a cache or queue shape) `/ack-harness` first, and the code follows the rule; wait. A question, a lookup, or an edit inside one file needs none.
- A fork runs in a subagent, blind to the conversation and without `AskUserQuestion`: each question is a hand-back, and the owner re-runs it with the answer as argument.
- The project depends on no user-level plugin: the `/ack-*` flow is the only workflow, with no plugin's brainstorming, plan, or execution skill.

### Copied skills

The other folders under `.claude/skills/` are third-party, copied by the `skills` CLI and pinned in `skills-lock.json`. Editing and updating them: `.claude/rules/harness.md`.

- Where a copied skill and a rule, an `ack-*` skill, or an agent file differ, the copied skill loses.
- The session speaks caveman lite (`.claude/hooks/caveman.sh`). An agent's hand-back follows `ultracave`; `harness` and `writer` follow `caveman` lite. A dispatch keeps its skill's template. Every file stays in full prose.
- `documentation` shapes `writer`'s pages and the `/ack-doc` reader test.

### Work artifacts

`.scratch/` is the local tracker, gitignored; its conventions: `docs/agents/issue-tracker.md`. One folder per feature, kebab-case, `pr`, `requirements`, `research`, `plans`, and `quick` reserved:

- `.scratch/<feature>/spec.md`: from `/ack-design`, and `.scratch/<work>/orchestration.md` for phased work.
- `.scratch/<feature>/plan.md`, the plan index, and `issues/<NN>-<slug>.md`, one ticket per file: from `planner`.
- `.scratch/<feature>/sources-<topic>.md`, or `.scratch/research/<topic>.md` outside a feature: from `researcher`.
- `.scratch/<feature>/review.md`: from `/ack-build`.
- `.scratch/quick/<slug>.md`: a `/ack-quick` pin.
- `.scratch/requirements/`: a settled requirement awaiting `/ack-harness` or `/ack-doc`. `.scratch/pr/`: PR, comment, and version text.

A platform issue needs the owner's word (`gh issue create` asks). The sweep log is `generated/report-src-sweep.md`.

### Levels

- No agent runs below its frontmatter `model` and `effort`.
- Keep `CLAUDE_CODE_EFFORT_LEVEL` and `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` unset: they override each agent's `effort` and `model`.
- What Jev decides: `.claude/rules/harness.md`, Levels.

### Agents

Skills dispatch the agents in `.claude/agents/`, `planner` for the tickets; the session locates code with `explore` and dispatches `researcher` for a fact outside the repository. In an `ack-*` skill the session assigns, asks the owner, and reads hand-backs; gates, boots, route calls, and data reads are `reviewer`'s, a symptom's `debugger`'s.

### Gotchas

- `tsc` aborts on a `tsconfig.json` error and reports zero source errors, and `| grep -c 'error TS'` prints `0` on a crashed runner's empty output. Read the raw output and exit code.
- The `Stop` hook `.claude/hooks/verify.sh` runs `pnpm typecheck` and the changed modules' unit specs once a `src/` or `test/` path off `HEAD` or untracked changes in the session, whatever wrote it, and blocks the stop on failure; with its gated files unchanged since the last green run it skips both. A changed path outside `src/modules/<name>/`, `src/common/<name>/`, and their `test/unit/` mirrors runs the full suite.
- A Bash call's `timeout` defaults to its 10-minute maximum (`BASH_DEFAULT_TIMEOUT_MS`, `.claude/settings.json` `env`); Claude Code backgrounds a call at its timeout and reports its end, so no test run is wrapped in GNU `timeout`.
- `pnpm spell` and `pnpm deadcode` exit codes: `.claude/rules/code-style.md`, Lint. `pnpm test` and `pnpm test:cov`: `.claude/rules/testing.md`, Layout and runs. A boot: `.claude/skills/ack-build/references/boot.md`.

### Etiquette

- A commit message is one conventional subject line, `<type>: <description>`, no scope, no body, no footer. `.commitlintrc` holds the types, the subject case, and the empty scope.
- Propose a subject only when the owner asks for a commit or the running skill's Hand back lists one. Run no `git add`, `git mv`, `git rm`, `git restore --staged`, or `git reset` the owner did not name: a staged set is the owner's review. Move or delete with plain `mv` or `rm`. Branch before committing on `main`.
- The working tree on disk is the source, unstaged and untracked files included.
- Diff with no second ref: `git diff <base>` includes uncommitted and staged work; `<base>..HEAD` omits it. Only `/ack-pr` fetches, pulls, or moves refs.
- Every commit in a series leaves `pre-commit` and `commit-msg` green (`AGENTS.md`, Commit gates); a red hook is fixed, not skipped.
- Run every command and Agent call in the foreground, bounded: GNU `timeout` wraps the boot's endless log wait (its step 4; `brew install coreutils` on stock macOS). Start no process the call leaves behind (`&`, `nohup`), the compose containers a boot starts aside. Wait for a backgrounded call and each Agent hand-back, never poll.
- Reply in the language of the owner's turn, English by default; artifacts stay English.
- When something is wrong, say so with a recommendation. A technical objection is proven on the booted application, then put to the owner; an agent that cannot boot hands it back.
- The session, with the owner:
    - Before an edit outside what the owner approved (a spec, a plan, a review's fix list, a pin, a settled requirement, the typed skill's scope), show the names, shape, wording, and files, and wait for a yes; a picked option approves the direction only.
    - Before each question to the owner and each hand-back's Next line, read `.claude/references/owner-questions.md`.
    - Read a full check (a whole scope, a whole standard) whole, or ask its split first.
    - In a plan the owner runs phase by phase: explain one phase, stop for the per-item reply, and announce each finished task as `N/total`. Settle every finding of a phase, a code bug and one outside its scope included, on a recommended fix before the next starts; then mark it done in the plan and update its sweep-log row in `## Next session order`, if any.
- Fix in the run a finding fixable within its skill's boundaries; which others are sweep rows: `.claude/skills/ack-spec/references/sweep-log.md`.
- A hand-back names no stale `docs/**` page, no git staging state, no later phase, and no owner command already in the plan; its Next line stays and names the current workstream's next step, a later row only once the workstream closes; leftovers it spawned go to the top of `## Next session order`.
- No working agreement lives only in Claude's memory.

### Rules

Rules load by path from `.claude/rules/`; five load for every file: `layering.md`, `cross-module.md`, `null-safety.md`, `naming.md`, `discipline.md`, which outranks every other rule, skill, and agent file. An edit of it asks the owner (`permissions.ask`); `guard-bash.sh` denies a Bash write to it. `authoring.md` binds every prose tree.
