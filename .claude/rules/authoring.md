---
paths:
    - 'docs/**'
    - '.claude/**'
    - '.github/**'
    - 'AGENTS.md'
    - 'README.md'
    - 'SECURITY.md'
    - 'CONTRIBUTING.md'
    - 'CODE_OF_CONDUCT.md'
    - '.scratch/pr/**'
---

# Authoring

## Where a sentence lives

| It says | It goes to |
| --- | --- |
| what code must or must not do | `.claude/rules/` |
| an agent's role, scope, tools, limits, or working habits | `.claude/agents/` |
| the ordered steps of one job | `.claude/skills/` |
| project facts every tool needs: stack, layout, commands, gates | `AGENTS.md` |
| Claude-only orientation: skills, agents, gotchas, etiquette | `.claude/CLAUDE.md` |
| what Copilot needs beyond `AGENTS.md` | `.github/copilot-instructions.md` |
| a reference several skills cite | `.claude/references/` |
| the tracker and domain docs the copied engineering skills read | `docs/agents/` |
| a deterministic block or check | a hook in `.claude/settings.json` |
| how a feature works, for people | `docs/**/*.md` |
| how the AI harness works, for people | `docs/*/ai-harness.md` |
| a recorded choice and its reasons | `docs/adr/` |

A sentence that seems to belong in two files is two sentences. A rule may carry the one clause of rationale needed to apply it; a document carries no obligation.

## Final state only

`docs/**/*.md`, the root people files, `.github/**`, `AGENTS.md`, and `.claude/**` describe how the project works now. Not in any of them: an issue, a bug, a fix, a change, a decision and its reasoning, a rejected alternative, a migration note, a date, the version a change landed in, a changelog line, an owner quote or attribution. The list binds every tree but `docs/adr/`, which carries a decision, its context, and each rejected alternative with its reason, and `.claude/evals/`, replay data kept verbatim, its dates, attribution, and working-artifact paths included; the `## TODO` roadmap section of `README.md` is the one exception. Attribution has one home, `contributors.md`, one table, `Avatar | Name | Module | Features`: the name links the GitHub profile, the table's only link; a contribution gone from the checkout takes no row. No other page thanks or credits a project contributor; a third-party license notice stays. The test: would this sentence exist if the thing had always been this way? "previously", "no longer", "instead of", and "rather than" are banned where they contrast with an earlier state and fine where they contrast two options a reader is choosing between now. A negation that states a contract stays (`an admin route carries no workspace guard`); a negation that rebuts a former state goes (`the count is not stored on the model`). Rewrite it as what is (`activeSessionCount is computed per read`).

## Documentation prose

Binds `docs/**/*.md`, the root people files, `.github/` markdown, and PR and version text, all public paste-ready prose. A small correction keeps the page's existing section structure.

- A paragraph, a list item, and a table row are each one line with no hard wrap.
- A fact or an obligation is indicative (`the keys match`, not `keys must match`); a procedure step is imperative.
- Bullets first; one paragraph, one idea. An entry stating several separate facts is a list, one fact per item, numbered when order matters.
- No working artifact (`.scratch/`, `generated/report-src-sweep.md`, `.claude/worktrees/`), no local-only git ref, absolute path, or branch-compare framing (`main`, `development`, `origin/*`, "against base"). `docs/*/ai-harness.md` and `docs/agents/` may name `.scratch/`. The released version, `generated/swagger.json`, and `generated/vault/` may appear. `CONTRIBUTING.md` names its branch flow (`development`, `main`) and the `upstream` remote.
- A version is `major.minor.x+`, a pin included (Node.js `26.13.x+`, pnpm `12.5.x+`, Redis `6.2.x+`); the patch number is never written. The `SECURITY.md` supported-version line alone is `<major>.<minor>.x`, from `package.json` `version`.
- No em-dash (write a period, comma, colon, or parentheses), filler, rhetorical question, synonym stacking.
- A colon joins a label to its description, never `-` or a semicolon; a link list item is `[Title][ref]: description`.
- `docs/` explains using the project; `production.md` holds production (hosting, release, CI/CD, cloud setup, several instances) and links TLS (`guides/tls.md`) and networked Vault (`concepts/vault.md`, Vault as a network service).
- No page lists routes: Swagger is the list.
- `pnpm lint:docs` checks every link through `remark-validate-links`, never `lychee` or a model read alone, and Vale runs from the `@vvago/vale` devDependency, never `brew` or a CI action.
- A topic has one home page, its `concepts/` page unless the `/ack-doc` scope names another; another page links its section in one sentence.
- A concept page carries one high-level mermaid diagram, in Overview: its boxes are modules or components, never methods. Another page carries one only where its `/ack-doc` scope names it.
- A code block follows a sentence saying what it shows, and is a real command, an excerpt that names its path, or a JSON response body written from its response schema, each field checked against that schema. An excerpt is verbatim lines of one file, 30 lines at most, a skipped run one `// ...` line (`# ...` in shell and YAML), the formatter's re-wrap aside. A concept or guide page carries excerpts where a short one shows the mechanism or the step; a reference page carries none. A JSON response body sits on the reference page holding its shape (`docs/reference/http-contract.md` for the envelope) and in a guide's Check the result; a concept page links the reference.
- A designed diagram exists only where the owner asked for one: HTML source and SVG export together under `docs/assets/`, kebab-case names; the page embeds the SVG as a markdown image, alt text saying what it shows.

## Page types

Every page under `docs/` but `docs/agents/` and `docs/adr/` holds one [Diátaxis](https://diataxis.fr) type. The root people files (`README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`) hold no type and take no frame: each keeps its sections. No documentation website is built while the monorepo feature is held. A page sits in its type's folder, the four `docs/` root pages below aside.

| Type | Folder | Title | Opening sentence | Body | Holds no |
| --- | --- | --- | --- | --- | --- |
| tutorial | `getting-started/` | `<Topic>` (`Installation`) | `This tutorial takes a newcomer from <start> to <end>.` | `## Prerequisites`, `## <N>. <Step>` each ending in a `Result:` line, a failure as an `If <symptom>: <fix>` item in the step where it shows, `## What you have now`, `## Next` | a choice between options, a lookup table, background |
| how-to | `guides/` | `<Topic> Guide` | `This guide shows how to <task>, for a developer who <situation>.` | `## Prerequisites`, `## Steps`, `## Check the result`, `## Related tasks`, and no other `##` | teaching, background, the full option list |
| reference | `reference/` | `<Topic> Reference` | `This page lists <facts>, for a developer who looks up <what>.` | config keys, status codes, commands: one entry shape repeated, a table or one `###` per entry | steps, background |
| explanation | `concepts/` | `<Topic>` | `This page explains <subject>, for a developer who <task>.` | Overview with the page's diagram, then one section per mechanism | steps, a lookup table |

- A guide's one task is one numbered list under `## Steps`. Several tasks are each a `### <Verb phrase>` with no number, its steps numbered from 1, and the table of contents nests them under Steps; tasks that run in order say so in one sentence under `## Steps`.
- The root of `docs/` holds `readme.md` (reference: the index by folder), `features.md` (explanation: the entry point, and the one home of a feature summary), `contributors.md` (reference), and `production.md` (the one page holding a how-to with its reference tables); `reference/configuration.md` holds every config key with its environment variable.
- A file name is a noun, never a verb phrase; one subject keeps one name in every type folder (`concepts/queue.md`, `guides/queue.md`, `reference/queue.md`).

## Frame

Every page under `docs/` but `docs/agents/` and `docs/adr/` opens, in order:

1. Frontmatter: `title` (the `#` text) and `description`.
2. The `#` heading, then its type's opening sentence (Page types).
3. `## Table of Contents`.
4. `## Related Documents`, where content connects to another page's: each entry says what connects them, none is navigation alone.
5. The body its type gives.

## Decisions

- A decision is a rule sentence first: the rule that owns the concept states the chosen option, and each rejected option the chosen sentence does not already make wrong is a prohibition there; the ADR keeps the reasons.
- An ADR records a choice that is hard to reverse, surprising without context, and the result of a real trade-off, or one the owner asks for: one numbered file per decision in `docs/adr/`, its context and its reasons, never the rule's sentence.
- A changed decision gets a new ADR, and the old one is deleted.
- `/ack-harness` writes an ADR when a choice passes the bar, or on the owner's word; `writer` does not. Shape: `.claude/skills/ack-harness/references/decision-record.md`.

## Language

Every artifact is English, spelled American: code, comments, commit messages, `docs/**/*.md`, `.claude/**`, `.scratch/**`, PR and version text.
