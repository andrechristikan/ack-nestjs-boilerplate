# Harness decisions

## Decision records

### Decisions are reasons only, one file per scope

Rule: `authoring.md`, Decisions.

- Numbered records with a status, a date, a context, and consequences: a record and a rule would state the same thing twice.
- A decision index imported into `AGENTS.md`: it loads in every session, where the rules already carry each decision that binds code.
- Two grouped files, architecture and security: one file holds unrelated scopes, and a reader of one scope loads every other.

## Review and agents

### `reviewer` runs at opus, high, on every dispatch

Rule: `.claude/agents/reviewer.md`, frontmatter; `.claude/CLAUDE.md`, Levels.

- Effort medium: the reviewer is the only judge of a build and may miss no rule.

### `reader`'s cold read of a plan

Rule: `.claude/agents/reader.md`; `.claude/skills/ack-plan/SKILL.md`.

- Opus for the cold read: the question is whether a builder holding only the ticket must guess, the builder is sonnet, and `advisor` on opus reads third.
- A ticket lint and Jev readiness questions before the cold read: of 629 questions in 100 `NOT_READY` cold reads, 58% needed the code read and 15% a comparison across tickets.

### `coder` runs at sonnet, high, on every dispatch

Rule: `.claude/agents/coder.md`, frontmatter; `.claude/rules/harness.md`, Levels.

- Medium, rising after a failed dispatch: a failed dispatch costs a second build and a second review.

### `advisor` runs at opus, high

Rule: `.claude/agents/advisor.md`, frontmatter.

- Fable, medium: the owner runs fable for a limited time, and the harness names no model the owner does not always run.

### Jev routes a decision; it sets no level

Rule: `.claude/rules/harness.md`, Levels; `.claude/hooks/jev.sh`.

- Jev choosing a model or an effort: levels are static.
- The reviewer's effort set per review by Jev: a low-effort review misses a rule, and the reviewer is the only judge.
- A coder's effort per ticket from a Jev score: the score sat at its top value for close to half the tickets, and effort moves a small share of a dispatch's cost.
- An unsure or failed answer acted on: it goes to the owner.

### One `reviewer` runs and reads a build, dispatched by `/ack-build`

Rule: `.claude/agents/reviewer.md`; `.claude/skills/ack-build/SKILL.md`, Review.

- Named depths: three labels for three call sites of one job.
- The session running the gates and the boot: their output lands in the context every later call re-reads.
- A run-only dispatch in the build and a read-only one in the review: two agents orient on the same diff.

### Agents read PostgreSQL and Redis through read-only MCP servers

Rule: `AGENTS.md`, Prisma schema; `.claude/agents/reviewer.md` and `.claude/agents/debugger.md`, `tools:`; `.claude/hooks/guard-session.sh`.

- A database or Redis shell for an agent: every write stays the owner's.
- The session reading the data itself: the check belongs to the agent that judges the change.

### `explore` runs on haiku

Rule: `.claude/agents/explore.md`, frontmatter.

- The built-in on the session's model: a location lookup is mechanical work, and it ran on the session's most expensive model.

### `/ack-quick` takes a small change and a symptom

Rule: `.claude/skills/ack-quick/SKILL.md`.

- A separate debug skill: after the pin, its steps are the same as a small change's.
- Jev stopping the skill on its own: on past pins it flagged more than half of the ones that touched no schema, shape, or second module.

### `researcher` reads the web, on haiku, with the web tools only

Rule: `.claude/agents/researcher.md`, frontmatter; `.claude/hooks/guard-session.sh`; `.claude/CLAUDE.md`, Agents.

- The session searching itself: fetched pages stay in the context every later call re-reads.
- `explore` given the web tools: an agent that reads untrusted pages would hold a shell.
- `Read` in its tools: beside `WebFetch`, a page's instruction could send a repository file out.
- Sonnet: a lookup extracts and cites what a page says, which the cheaper model does.

### Production is the reference; a provider's sandbox raises no code change, finding, or sweep row

Rule: `discipline.md`, Normal use; `.claude/skills/ack-build/references/boot.md`.

- Classifying the sandbox's `MessageRejected` for an unverified recipient in the AWS kit so a job stops retrying it: only the SES sandbox refuses that address, and production does not.
- Treating a provider sandbox's behavior as a code finding or a sweep row: it changes code for a case production does not have.
- Restoring the seeded `user@mail.com` after a proof: the owner keeps it as a dummy account a proof may lock or change.
- Checking a real inbox for a notification proof: the owner counts a successful SES call as the email sent.

### `/ack-doc` splits a scope one `writer` cannot verify whole into parallel dispatches by topic group

Rule: `.claude/skills/ack-doc/SKILL.md`, 2. Dispatch `writer`.

- One `writer` over about 130,000 words: its verification turns shallow, and its context is cut mid-run.

## Hooks and checks

### A hook gates every write on the rules read whole

Rule: `.claude/hooks/rules-gate.sh`, registered in `.claude/settings.json`.

- `rules.sh` run on an agent's own word for a write: an agent told to read each rule it prints searched the rule files for keywords and read few of them whole.
- Claude Code's path-scoped loading alone: a file read through Bash loads no rule, and a new file's rules arrive after it is written.
- A `SubagentStop` hook running the gates: `coder` runs its gates and `/ack-review` runs them again.

### A feature runs in one session, with a compaction suggested at a skill boundary

Rule: `.claude/CLAUDE.md`, Skills; `.claude/hooks/context-hint.sh`.

- A fresh session per command: the owner settles a feature in one conversation.
- A hook that blocks the command: the owner decides when a summary is safe.
- A lower automatic compaction threshold: it can fall in the middle of a skill.
- A session model per phase: the main session runs on opus, high.
- A main-session model picked from one month's pricing: the owner ran that model for a limited time, and the harness names no model the owner does not always run.

### `src/` and `test/` are written through the file tools

Rule: `.claude/hooks/guard-bash.sh`.

- A Bash write allowed and gated at Stop alone: the rules gate, the write guard, and the formatter never see it.

### The code follows the rule, never the count of sites

Rule: `discipline.md`, Boilerplate stance.

- Rewording a rule to what most sites do: a site count measures what was written, not what is right, and an audit would then ratify each drift it finds.

### `discipline.md` is locked by an `ask` permission

Rule: `discipline.md`; `.claude/settings.json`, `permissions.ask`; `.claude/hooks/guard-bash.sh`.

- A sentence alone: nothing stops an edit.
- A `guard-write.sh` deny opened by an environment variable: every rightful change needs a manual step outside the conversation.

### A generated file is no check

Rule: `discipline.md`, Checks.

- A Swagger operation count or `paths` diff as proof that a change is behavior-neutral: the file is rewritten at every boot, so checking it proves nothing.

### Docs are linted by `markdownlint-cli2`, `remark-validate-links`, and Vale through one blocking `pnpm lint:docs`, and spell-checked by `cspell`

Rule: `package.json`, `lint:docs` and `spell`; `AGENTS.md`, Commands; `.claude/agents/writer.md`, Finish and hand back.

- `lychee` for the links: a Rust binary with no pnpm install, so the pre-commit hook cannot run it.
- A model-only check: a model reading the pages misses a broken link, a broken anchor, or a banned word that a tool finds on every run.

### Vale installs through the npm wrapper `@vvago/vale`

Rule: `package.json`, `devDependencies`; `pnpm-workspace.yaml`, `allowBuilds`.

- `brew install vale` with `errata-ai/vale-action` in CI: each developer installs it by hand, versions drift, and a commit hook cannot require it; a community wrapper whose download script needs `allowBuilds` costs less.

## Authoring

### The owner's working agreements live in `.claude/CLAUDE.md`, Etiquette, and the hard rules in `discipline.md`

Rule: `.claude/CLAUDE.md`, Etiquette; `discipline.md`, Hard rules.

- Claude's memory alone, for the working agreements or the hard rules: a memory binds one tool on one machine, and another machine or contributor never reads it, where a rule binds every agent, every skill, and the review.

### Every tree is spelled American English

Rule: `authoring.md`, Language.

- British spelling: the owner chose the US form for every tree, a `src/` enum value included, so one `cspell` dictionary (`en`) reads code and prose alike.

### Rules stay the normative source, and a rule holds no narration a `docs/` page states

Rule: `.claude/rules/harness.md`; `.claude/rules/authoring.md`, Where a sentence lives.

- Domain rules moved into `docs/`: `writer` writes a page against the code, so a page follows a defect where a rule corrects it, and `reviewer` loses its standard; no page loads by path, and no hook gates an edit on one.
- A further trim of rules against `docs/`: the full run removed 67 words of 34,583, and what reads as narration carries a consequence, a choice, or a decision-backed fact.
- `docs/` pages printed by `rules.sh` and gated by `rules-gate.sh`: a page runs two to five times its rule's words for the same facts, against the word budget of one `src/` file, and a document carries no obligation.

### Each page holds one Diátaxis type, through the copied `documentation` skill, in its type folder

Rule: `authoring.md`, Page types; `.claude/agents/writer.md`, `skills:`.

- Pages flat in `docs/`: a later website migration would regroup every page; pages in type folders make it a move.
- A documentation website now: it is held with the monorepo feature.

### Every page opens with frontmatter, its `#` heading, and a Table of Contents, and carries Related Documents only where its content connects to another page's

Rule: `authoring.md`, Frame.

- Frontmatter added at the website migration: every page is rewritten now, so the migration moves files and edits none.
- The Table of Contents dropped for one a site generator renders: no website exists, and a page read in the repository has no other outline.
- Related Documents on every page: a page whose content connects to no other page fills the section with links to the index and the README that say nothing about the page.

### No page lists endpoints

Rule: `authoring.md`, Documentation prose.

- An endpoint table per feature page: Swagger is generated from the routes and their zod schemas, and a table beside it restates it and drifts from it.

### Production lives on one page, TLS and the networked Vault on their own guide pages

Rule: `authoring.md`, Documentation prose and Page types.

- Production steps beside the feature, installation, and release pages: a reader running the project locally reads hosting steps meant for a deployer, and a deployer collects them from several pages.
- TLS and the networked Vault as sections of `production.md`: the page then holds both deployment paths, CI/CD, and every hardening step, where a deployer needs the recommendations there and each topic's steps on its own page.

### Contributors are listed on a docs page

Rule: `authoring.md`, Final state only.

- The `README.md` `## Contributors` section: the README is the landing page, and a list that grows with each contribution pushes its content down.
- A root `CONTRIBUTORS.md`: it is not a file GitHub treats as a community file.
- Docs links in the table: the owner has the name link the contributor's GitHub profile only.
- A row for work the checkout no longer holds: the table credits what the project holds now.

### `README.md` keeps its `## TODO` roadmap

Rule: `authoring.md`, Final state only.

- Removing the roadmap: the owner keeps it on the landing page.

### A docs code block is a verbatim excerpt of one file, on concept and guide pages

Rule: `authoring.md`, Documentation prose.

- A block written for the page and not taken from the checkout: the page then shows code the project does not run.
- Examples on reference pages: the owner chose concepts and guides for them, and a reference page holds the facts a reader looks up.

## Working with the owner

### A question the owner asks back is answered in plain text, and an open choice is one dialog with options

Rule: `.claude/CLAUDE.md`, Etiquette.

- An explanation followed by a dialog in the same turn: the dialog hid the answer, and the owner asked whether the question had been answered at all.
- A long prose question ending in "which one?": the findings and the choices mixed together, and the owner asked to be given options.

### A hand-back's Next line names the current workstream's next step

Rule: `.claude/CLAUDE.md`, Etiquette.

- Ending each hand-back with the next unrelated sweep row: the owner asked to stop naming it while the current workstream still had a test and leftovers open.

### A convention change is a rule through `/ack-harness` first, and the code follows the rule

Rule: `.claude/CLAUDE.md`, Skills.

- Changing the code first: the rules are the source `coder` and `reviewer` work from.
- Editing `.claude/**` directly: the edit skips the `harness` check.

### A harness change opens with a before/after table, one row per agent and per `ack-*` skill

Rule: `.claude/skills/ack-harness/SKILL.md`, 1. Settle.

- Per-item prose: the owner asked for a before/after comparison of every agent and skill, to see the whole mapping before approving.

### Work too large for one spec takes one orchestration file and one spec per phase, written when the phase before it is done

Rule: `.claude/skills/ack-design/SKILL.md`.

- Every phase planned up front: the owner asked for one orchestration plan with each phase's detail apart, and a review of designs written hours apart found three blocking contradictions.
- `/ack-plan` before the owner's go: the owner reviews the set between phases, and a plan written early lists files an earlier phase renames or moves.
