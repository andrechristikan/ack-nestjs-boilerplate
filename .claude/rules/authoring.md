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

- `docs/**/*.md`, the root people files, `.github/**`, `AGENTS.md`, and `.claude/**` describe how the project works now. None holds an issue, bug, fix, change, decision and its reasoning, rejected alternative, migration note, date, the version a change landed in, changelog line, owner quote or attribution.
- Exempt: `docs/adr/`, for a decision, its context, and why each alternative lost; `.claude/evals/`, replay data kept verbatim, working-artifact paths included; and the `## TODO` roadmap section of `README.md`.
- Only `contributors.md` credits a project contributor, and it keeps a row for each, one whose work has left the checkout included; a third-party license notice stays.
- The test: would this sentence exist if the thing had always been this way? "previously", "no longer", "instead of", and "rather than" are banned only where they contrast with an earlier state, not two current options.
- A negation that states a contract stays (`an admin route carries no workspace guard`); one that rebuts a former state goes.

## Documentation prose

Binds `docs/**/*.md`, the root people files, `.github/` markdown and issue templates, and PR and version text. A small correction keeps the page's section structure.

- The reader is a developer or an engineer: use a technical term as it is, explained only on the page that owns it.
- Every page is direct and friendly: it speaks to the reader, invites, and gets to the point with no run-up (`Let's look at`). Write `Feel free to clone it and build your application on top.`, not `You clone the repository and build your application in it.`
- A paragraph, list item, or table row is one line with no hard wrap.
- A fact or an obligation is indicative (`the keys match`, not `keys must match`); a procedure step is imperative.
- Bullets first; one paragraph, one idea. An entry stating several separate facts is a list, one fact per item.
- No working artifact (`.scratch/`, `generated/report-src-sweep.md`, `.claude/worktrees/`), no local-only git ref, absolute path, or branch-compare framing (`main`, `development`, `origin/*`, "against base"). Allowed: `.scratch/` in `docs/*/ai-harness.md` and `docs/agents/`; the released version, `generated/swagger.json`, and `generated/vault/`; the branch flow and the `upstream` remote in `CONTRIBUTING.md`.
- A version table, a prerequisite, and a setup step write `major.minor.x+`, a pin included (`1.4.2` is `1.4.x+`); a narrative sentence names the major alone (`built on NestJS 12`); none writes the patch number. The `SECURITY.md` supported-version line alone is `<major>.<minor>.x`, from `package.json` `version`.
- No em-dash (write a period, comma, colon, or parentheses), filler, synonym stacking, or rhetorical question; a short question that picks out a reader is allowed (`New here?`, `Just trying it out?`).
- A colon joins a label to its description, never `-` or a semicolon; a link list item is `[Title][ref]: description`.
- `docs/` explains using the project; `production.md` holds production (hosting, release, CI/CD, cloud setup, several instances) and links TLS (`guides/tls.md`) and networked Vault (`concepts/vault.md`).
- No page lists routes: Swagger is the list.
- `pnpm lint:docs` checks links through `remark-validate-links`, not `lychee`, and runs Vale from the devDependency, not `brew` or a CI action.
- A topic has one home page, its `concepts/` page unless the `/ack-doc` scope names another; another page links its section in one sentence.
- A concept page carries one high-level mermaid diagram, in Overview: its boxes are modules or components, never methods; another page only where its `/ack-doc` scope names it.
- A code block follows a sentence saying what it shows, and is a real command, an excerpt that names its path, or a JSON response body, each field checked against its response schema. An excerpt is at most 30 verbatim lines of one file, a skipped run one `// ...` line (`# ...` in shell and YAML), the formatter's re-wrap aside. A concept or guide page carries a short excerpt where it shows the mechanism or the step; a reference page none. A JSON response body sits on the reference page holding its shape (`docs/reference/http-contract.md` for the envelope), in a guide's Check the result, and in a tutorial step that checks a result; a concept page links the reference.
- A designed diagram exists only where the owner asked for one: HTML source and SVG export together under `docs/assets/`, kebab-case names; the page embeds the SVG as a markdown image with descriptive alt text.

## Page types

Every page under `docs/` but `docs/agents/` and `docs/adr/` holds one [Diátaxis](https://diataxis.fr) type. The root people files (`README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`) hold no type or frame and keep their sections. A page sits in its type's folder, the four `docs/` root pages below aside.

An Opening cell gives the content, then an example, not a sentence to copy.

| Type | Folder | Title | Opening | Body | Holds no |
| --- | --- | --- | --- | --- | --- |
| tutorial | `getting-started/` | `<Topic>` | the goal as an imperative, and the start: `Get the application running on your machine, from a fresh clone.` | `## Prerequisites`, `## <N>. <Step>` each ending in a `Result:` line, a failure as an `If <symptom>: <fix>` item in the step where it shows, `## What you have now`, `## Next` | a choice between options, a lookup table, background |
| how-to | `guides/` | `<Topic> Guide` | the task as an imperative, then what helps to know first: `Add background work to a feature module. It helps to know how the outbox and BullMQ fit together first.` | `## Prerequisites`, `## Steps`, `## Check the result`, `## Related tasks`, and no other `##` | teaching, background, the full option list |
| reference | `reference/` | `<Topic> Reference` | what the page holds: `Every queue with its jobs, ids, and options, in one place.` | config keys, status codes, commands: one entry shape repeated, a table or one `###` per entry | steps, background |
| explanation | `concepts/` | `<Topic>` | the subject in one sentence, then when to read the page: `Background work runs through the outbox and BullMQ. Start here when you add a side effect or a job fails.` | Overview with the page's diagram, then one section per mechanism | steps, a lookup table |

- A guide's one task is one numbered list under `## Steps`. Several tasks are each an unnumbered `### <Verb phrase>`, its steps numbered from 1, nested under Steps in the table of contents; tasks that run in order say so in one sentence under `## Steps`.
- The root of `docs/` holds `readme.md` (reference: the index by folder), `features.md` (explanation: the entry point and the home of the feature summary), `contributors.md` (reference), and `production.md` (the one how-to with reference tables); `reference/configuration.md` holds every config key and environment variable.
- A file name is a noun; one subject keeps one name in every type folder (`queue.md`).

## Frame

Every typed page opens, in order:

1. Frontmatter: `title` (the `#` text) and `description`.
2. The `#` heading, then its type's opening (Page types).
3. `## Table of Contents`.
4. `## Related Documents`, where content connects to another page's, each entry saying what connects them.
5. The body its type gives.

## Decisions

- A decision is a rule sentence first: the rule that owns the concept states the chosen option and prohibits each rejected option that sentence does not already make wrong; the ADR keeps the reasons.
- An ADR records a choice that is hard to reverse, surprising without context, and the result of a real trade-off, or one the owner asks for: one numbered file per decision in `docs/adr/`, its context and reasons, never the rule's sentence.
- A changed decision gets a new ADR, and the old one is deleted.
- Shape: `.claude/skills/ack-harness/references/decision-record.md`.

## Language

Every artifact is English, spelled American.
