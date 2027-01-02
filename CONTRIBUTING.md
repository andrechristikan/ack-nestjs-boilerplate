# Contributing to ACK NestJs Boilerplate

Feel free to contribute, from a typo fix to a new feature. Here you find the setup, the coding standards, the commit rules, and the pull request process.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [How to Contribute](#how-to-contribute)
- [Development Setup](#development-setup)
- [Development Tooling](#development-tooling)
    - [Checks](#checks)
    - [ESLint](#eslint-eslintconfigmjs)
    - [Vitest](#vitest-vitestconfigts)
    - [TypeScript](#typescript-tsconfigjson)
    - [Other files](#other-files)
- [Coding Standards](#coding-standards)
- [Commit Message Guidelines](#commit-message-guidelines)
- [Pull Request Process](#pull-request-process)
    - [Branches](#branches)
    - [The Checklist and the gates](#the-checklist-and-the-gates)
    - [Code owners](#code-owners)
    - [Harness changes](#harness-changes)
    - [Reasons a PR is rejected](#reasons-a-pr-is-rejected)
- [Reporting Bugs](#reporting-bugs)
- [Requesting Features](#requesting-features)
- [Questions](#questions)

## Code of Conduct

This project follows a [Code of Conduct][ref-code-of-conduct]. By participating, you agree to uphold it.

## Getting Started

1. Fork the repository
2. Clone your fork locally
    ```bash
    git clone https://github.com/YOUR_USERNAME/ack-nestjs-boilerplate.git
    cd ack-nestjs-boilerplate
    ```
3. Add the upstream remote
    ```bash
    git remote add upstream https://github.com/andrechristikan/ack-nestjs-boilerplate.git
    ```

## How to Contribute

- Bug fix: open an issue first when the bug is not already reported ([Reporting Bugs](#reporting-bugs)).
- Feature: open a [feature request](#requesting-features) issue before work starts, and discuss a large feature there before any implementation.
- Documentation: PRs are always welcome.
- Typo: a direct PR is fine.

Where to start: improve the pages under `docs/`, fix a typo, or ask a [question](#questions).

## Development Setup

- The step-by-step setup, from clone to a running API, is the [Installation][ref-doc-installation] tutorial.
- Every script and Compose command is in the [Commands Reference][ref-doc-commands].
- You need Node.js 26.13.x+ and pnpm 12.10.x+ (`engines` in `package.json`), plus Docker 28.5.x+ with Compose 2.40.x+ for the Compose dependencies (MongoDB, Redis, the JWKS server, and BullBoard).
- With Claude Code, run `pnpm skills:install` after a clone and after a pull that changes `skills-lock.json`: [Copied Skills][ref-doc-reference-ai-harness].

## Development Tooling

### Checks

- `pnpm lint` runs ESLint with `--max-warnings 0`, and `pnpm lint:fix` applies the fixable rules.
- `pnpm format` runs Prettier, `pnpm typecheck` runs `tsc --noEmit`, `pnpm deadcode` runs knip, and `pnpm spell` runs cspell.
- `pnpm lint:docs` runs markdownlint, remark with link validation, and Vale over `docs/`, `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `.github/`.
- `pnpm test` runs the unit specs, and `pnpm test:cov` adds the coverage thresholds.
- `pnpm package:check` and `pnpm package:upgrade` drive `npm-check-updates`, and `pnpm clean` removes `dist` and `node_modules` and prunes the pnpm store before a fresh install.

### ESLint (`eslint.config.mjs`)

- A flat configuration with the typescript-eslint recommended rules, `eslint-plugin-security` with every recommended rule at `error` but `detect-object-injection`, and `eslint-plugin-boundaries`, which enforces the layer matrix of [Architecture][ref-doc-architecture].
- Inline directive comments are refused (`noInlineConfig`), and so are inline comments. An `eslint-disable` comment therefore switches nothing off: put an exception in `eslint.config.mjs`, where every exception sits in one place and gets a review.
- `any`, a missing explicit return type, a missing explicit module boundary type, `.forEach`, a literal `undefined` as a return value, a `?? undefined` operand or a ternary branch, a module-level function, and a relative import (use a path alias) are errors.
- `new Date()` is refused in favor of `HelperDateService`, and `process.env` in favor of `ConfigService`. The `process.env` ban is off in `src/configs/` and `src/bootstrap.ts`.
- The global `parseInt`, `parseFloat`, `isNaN`, and `isFinite` are refused in favor of their `Number` forms. A bare `throw new Error` is refused in favor of a typed exception, and a `forwardRef` import is an error.
- The global `crypto` and a `crypto` import (in favor of `node:crypto`) are refused in every `src/` and `test/` file, and a `node:crypto` import is refused in `src/` outside `src/common/helper/`. Hashing, random values, and constant-time comparison are written and tested once, in the `Helper*` services, so call those, such as `HelperHashService.sha256Compare` to compare two hashes.
- Layer syntax rules refuse `databaseService.client` outside repositories, seeds, and health indicators, `$transaction` in favor of `DatabaseService.withTransaction`, `withTransaction` outside use cases in `src/modules/`, BullMQ `Queue` method calls outside queue classes, queue bases, and queue health indicators, and `request.user` reads.
- A naming convention applies to every identifier kind: an `I` prefix on interfaces, an `Enum` prefix on enums, and PascalCase types.
- Constructor parameter properties are `private readonly` or `protected readonly` (`@typescript-eslint/parameter-properties`), and a private member that is never reassigned is `readonly` (`@typescript-eslint/prefer-readonly`). A file under `src/**/*.exception.ts` allows a bare `readonly` parameter property.
- `test/` allows `any` and carries its own restrictions: no `fn.mock.*` access, no class declaration, and no `@ts-expect-error`, `@ts-ignore`, or `@ts-nocheck`. A spec also declares and stores no function, and a test label never opens on `should`.

### Vitest (`vitest.config.ts`)

- Two projects: `unit` runs `test/unit/**/*.spec.ts`, and `integration` runs `test/integration/**/*.spec.ts`. The unit specs mirror `src/` and double each collaborator. `test/helpers/test.logger.helper.ts` is the setup file.
- SWC compiles the specs, and the `tsconfig.json` path aliases resolve. The `unit` settings are `isolate: true`, `maxWorkers: 4`, `restoreMocks`, `mockReset`, and a 5000 ms `testTimeout`.
- Coverage is v8 over `src/**/*.ts` with a 100% threshold on branches, functions, lines, and statements. It runs only with `--coverage`.
- Coverage excludes modules, enums, interfaces, constants, contracts, controllers, processors, repositories, `src/generated`, `src/migration`, `src/router`, `src/configs`, `src/languages`, and the root files in `src/`.
- The integration suite is held: `pnpm test:integration` passes with no spec, and `test/` holds `unit/` and `helpers/` only.

### TypeScript (`tsconfig.json`)

- It runs `strict` with `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`, targets native ESM (`module` and `moduleResolution` `nodenext`, `verbatimModuleSyntax`, `isolatedModules`), and defines the path aliases.
- `pnpm typecheck`, knip, Vitest, and the editor read it.
- `tsconfig.build.json` extends it, narrows `include` to `src/**/*`, and excludes `test` and `scripts`. `nest build` reads it.

### Other files

- `knip.json` lists `src/main.ts`, `src/migration.ts`, `src/instrument.ts`, and `scripts/*.ts` as entries and sets every rule to `error`.
- `engineStrict` in `pnpm-workspace.yaml` makes pnpm refuse an install on a Node.js or pnpm version below `engines`, and `engine-strict` in `.npmrc` makes npm refuse the install.
- `pnpm-workspace.yaml` lists the packages allowed to run install scripts (`allowBuilds`) and the dependency version overrides (`overrides`).
- `cspell.json`, `.prettierrc`, `.commitlintrc`, `.swcrc`, and `nest-cli.json` configure the tools their names give.

## Coding Standards

The compiler settings are under [TypeScript](#typescript-tsconfigjson). These standards apply:

- The code follows the SOLID principles and the Repository Design Pattern already established in this codebase.
- All database interactions go through Prisma ORM and the repository layer.
- Every new module has the existing modular structure in `src/`: [Architecture][ref-doc-architecture].
- Run the checks CI runs before submitting, then fix what they report ([Checks](#checks) says what the commands do):
    ```bash
    pnpm lint
    pnpm typecheck
    pnpm test:cov
    pnpm deadcode
    pnpm spell
    pnpm lint:docs
    pnpm build
    ```
- Claude Code and GitHub Copilot get these standards from the harness: [AI Harness][ref-doc-ai-harness].

### Strict null convention

- `undefined` is allowed only at the input boundary (request DTO body, query DTO). Every deeper layer uses `T | null`.
- These stay `?: Type`:
    - request lifecycle fields
    - external spec fields (JWT claims, Prisma generated types)
    - exception options and option bags outside `src/configs/` (for example `IAppBaseExceptionOptions`)
    - an additive service-level filter param
- `variable?: string | null` is ambiguous and never appears: the input boundary uses `?: string`, and the internal layers use `string | null`.
- A response schema field uses `.optional()` when it is genuinely absent and `.nullable()` when it is present-or-null. `data?` on `ResponseDto<T>` is the optional wrapper field.
- Repository filter params use `Type | null`. The repository normalizes `null` to `{}` before Prisma, not the caller.
- An update is a full replace, with no unchanged state for a field:
    - The update request DTO requires every editable field, and a nullable column takes `null` to clear it.
    - The `I<Module>Update` shape declares `field: Type` for a required column and `field: Type | null` for a nullable one.
    - The repository writes the values as given.
- A create shape stores `null` as given.
- A literal `undefined` in our own logic (a return, a `??` fallback, a ternary branch, an arrow body) is a lint error, so the code writes `null`.
- `undefined` stays where a third party owns the contract, such as a Prisma `where` or `data` argument.
- `src/configs/` config interfaces use `field: Type | null` for an optional environment key and `field: Type` otherwise, and callers pass the value or `null` explicitly.

## Commit Message Guidelines

This project follows [Conventional Commits][ref-conventional-commits]:

```text
<type>: <short description>
```

Types:

| Type       | When to use                                              |
| ---------- | -------------------------------------------------------- |
| `feat`     | New feature                                              |
| `fix`      | Bug fix                                                  |
| `hotfix`   | Urgent production fix                                    |
| `docs`     | Documentation changes                                    |
| `refactor` | Code refactor (no feature/fix)                           |
| `perf`     | Performance improvement                                  |
| `style`    | Formatting only, no change in code meaning               |
| `test`     | Adding or updating tests                                 |
| `build`    | Build system, compiler, or dependency changes            |
| `ci`       | CI/CD pipeline changes                                   |
| `chore`    | Maintenance no other type covers, such as the AI harness |
| `revert`   | Revert a previous commit                                 |

The list above is the complete `type-enum` in `.commitlintrc`. Any other type is rejected by the `commit-msg` hook.

The subject carries no scope: the hook rejects `feat(auth): ...`.

The header is at most 120 characters.

Examples:

```text
feat: add refresh token rotation
fix: resolve pagination offset issue
docs: update docker setup instructions
```

## Pull Request Process

1. Create a branch from `development`:
    ```bash
    git fetch upstream
    git checkout -b feat/your-feature-name upstream/development
    ```
2. Make your changes
3. Commit with a [conventional message](#commit-message-guidelines), and check that the husky hooks pass:
    ```bash
    git add <files>
    git commit -m "feat: short description"
    ```
    - `pre-commit` runs `pnpm lint:staged`, then `pnpm typecheck`. `lint-staged` formats and lints staged TypeScript, runs `stop-only` and the related unit specs, formats staged JSON, YAML, `.mjs`, and markdown files, and runs markdownlint, remark, and Vale on staged documentation.
    - `commit-msg` runs commitlint against `.commitlintrc`.
4. Push the branch to your fork:
    ```bash
    git push origin feat/your-feature-name
    ```
5. Open a PR against `development`.
6. Fill in the PR template so a reviewer can follow the work:
    - Summary, Related Issue, Scope, How Has This Been Tested?, Checklist
    - Out of scope, Harness changes, Breaking Changes, Additional Notes when they apply
7. Wait for the checks and the review. [The Checklist and the gates](#the-checklist-and-the-gates) and [Code owners](#code-owners) say what a PR needs to merge.

### Branches

- Maintainers merge `development` into `main` for a release, through a pull request.
- The maintainer, as repository admin, pushes to `development` directly and merges an own PR to `main` through the admin bypass, because GitHub refuses an author's approval of their own PR.
- Every other change to either branch goes through a PR.
- `main` takes no direct push, no force push, and no branch deletion.
- A PR to `main` merges with a merge commit only, so the harness commit stays apart from the code commits in `main`'s history. A PR to `development` merges with a merge commit, a squash, or a rebase.

### The Checklist and the gates

- The Checklist covers the commands CI runs beside the tests (lint, typecheck, dead code, spelling, docs lint, and build), boot, database and seed, config and environment variables, layering and HTTP/DTO rules, secrets, status codes, and i18n.
- Tick only the rows that apply.
- Put tests under How Has This Been Tested?.
- The CI workflow (`.github/workflows/ci.yml`) runs on pull requests to `main`, `staging`, and `development` and on pushes to those branches. Its jobs are `static` (`pnpm lint`, `pnpm deadcode`, `pnpm spell`, and `pnpm lint:docs`), `typecheck` (`pnpm typecheck`), `build` (`pnpm build`), and, on pull requests, `dependency-review`.
- Once `static`, `typecheck`, and `build` pass, CI calls `test-unit.yml` (the unit suite with coverage) and `test-integration.yml` (the [held integration suite](#vitest-vitestconfigts)).
- A pull request to `main` or `development` merges only when `static`, `typecheck`, `build`, `test-unit / unit`, and `dependency-review` pass.
- `audit.yml` runs `pnpm audit --prod --audit-level high` every Monday.
- Dependabot opens weekly update pull requests against `development` for npm, GitHub Actions, the `ci/` Docker image, and the `ci/` Compose file.
- `stale.yml` runs daily: it marks an issue stale after 14 days without activity and closes it 7 days later. It skips pull requests and any issue labeled `pinned` or `bug`.

### Code owners

- `.github/CODEOWNERS` assigns every path below to the maintainer (`@andrechristikan`).
    - The harness: `.claude/`, `.mcp.json`, `AGENTS.md`, `skills-lock.json`, `.github/copilot-instructions.md`, `.github/CODEOWNERS`, `docs/*/ai-harness.md`, `docs/adr/`, and `docs/agents/`.
    - The build and tooling files: `.github/workflows/`, `ci/`, `.husky/`, `.commitlintrc`, `eslint.config.mjs`, `package.json`, and `pnpm-lock.yaml`.
- `main` and `development` require code owner review, so a PR touching one of these paths waits for the maintainer's approval. Any other PR needs no approving review.
- Every ecosystem Dependabot updates is a code owner path, so a Dependabot PR waits for the maintainer.

### Harness changes

- You can change the harness too. [Code owners](#code-owners) lists its paths.
- Agents follow each rule sentence as written, so a harness edit gets the three checks below on top of the [required checks](#the-checklist-and-the-gates).
- The harness edits sit in a commit of their own, apart from the code, and the template's Harness changes section lists each claim with the `file:line` it rests on.
- Before merge, the maintainer (the code owner) runs three checks:
    1. `bash .claude/hooks/check.sh` passes.
    2. The `reader` agent reads the changed harness files with no other context.
    3. The maintainer reads every harness edit by hand and checks each claim against the code, and that no edited rule contradicts a rule the PR leaves unchanged.

### Reasons a PR is rejected

A PR is rejected if:

- Tests are failing
- Linting errors exist
- There is no Summary of what changed and why
- Scope or How Has This Been Tested? are empty, or describe checks that were never run
- A harness claim does not match the code

## Reporting Bugs

Open an issue using the Bug Report template. Include:

- Description, steps to reproduce, expected vs actual behavior
- Environment (Node.js, pnpm, MongoDB setup, Docker vs manual, project version or commit)
- Relevant logs, API request/response, or error identity when useful

## Requesting Features

Open an issue using the Feature Request template. Include:

- Problem you are solving
- Proposed solution
- Acceptance criteria
- Technical notes when useful (API shape, schema/seed, environment variables, alternatives)

## Questions

Open a [Discussion][ref-discussions], not an issue.

<!-- REFERENCES -->

[ref-code-of-conduct]: ./CODE_OF_CONDUCT.md
[ref-conventional-commits]: https://www.conventionalcommits.org/
[ref-discussions]: https://github.com/andrechristikan/ack-nestjs-boilerplate/discussions
[ref-doc-ai-harness]: docs/concepts/ai-harness.md
[ref-doc-installation]: docs/getting-started/installation.md
[ref-doc-commands]: docs/reference/commands.md
[ref-doc-architecture]: docs/concepts/architecture.md
[ref-doc-reference-ai-harness]: docs/reference/ai-harness.md#copied-skills
