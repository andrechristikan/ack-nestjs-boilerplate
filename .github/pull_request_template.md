## Summary

<!-- What changed and why (2 to 5 lines), so a reviewer understands the PR before opening the diff. Name the module(s). -->

## Related Issue

<!-- The issue this PR resolves, as `Closes #123`, or n/a. -->

## Scope

### Type of change

<!-- The kind of change. Tick every kind that applies. -->

- [ ] Bug fix
- [ ] New feature
- [ ] Refactor
- [ ] Security improvement
- [ ] Documentation
- [ ] Other (describe):

### Module(s)

<!-- Where the code changes: comma-separated `src/modules/<name>` names, plus `common` / shared when that fits. -->

…

### Entry points

<!-- How the change is reached: the route, job, or command a reviewer can call. Tick and name each one, such as `PUT /user/workspace/update`. -->

- [ ] HTTP / route: …
- [ ] Queue / job: …
- [ ] CLI: …
- [ ] Other (describe):

## Out of scope

<!-- What this PR deliberately does not touch, so a reviewer does not look for it. -->

…

## How Has This Been Tested?

### Tests

<!-- What you ran. Name the spec path for a unit test, and the steps you took for a manual one. -->

- [ ] Unit test (scope): …
- [ ] Manual / other (describe): …

### How to run

<!-- Concrete steps to exercise this change locally. -->

1. …
2. …

## Checklist

<!-- Your own check before the review. Tick on submit. Skip a row when that surface is out of scope.
- Commands: CI runs the same ones, so a failure shows up before the PR does.
- Boot: the application starts with no error. CI does not check this.
- Database / seed: what changed in the schema or the seeds, and the command that applies it.
- Config: each new or changed key, so nobody else's boot fails on a missing one.
- Layering and HTTP/DTO: a controller calls a use case only, and a zod schema covers every request input and every response that carries data.
- Secrets: no password, token, or key in a log line, and none in a response except the one the route exists to give, such as the tokens of a login.
-->

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm deadcode`, `pnpm spell`, `pnpm lint:docs`, and `pnpm build`
- [ ] Boot (`pnpm start:dev`)
- [ ] Database / seed: no change, or the commands to run: …
- [ ] Config / environment variables: no change, or keys noted (also `.env.example`): …
- [ ] Layering and HTTP/DTO rules followed for touched modules
- [ ] No secrets in logs or response DTOs
- [ ] New or changed status codes land in the module enum and use the enum member
- [ ] New or changed i18n keys added to every language file (nested `module.error.key`)

## Harness changes

<!-- The harness is the set of files that instruct the AI tools in this repository. Only when the PR touches `.claude/`, `.mcp.json`, `AGENTS.md`, `skills-lock.json`, `.github/copilot-instructions.md`, `.github/CODEOWNERS`, `docs/*/ai-harness.md`, `docs/adr/`, or `docs/agents/`. n/a if none. A reviewer reads every harness edit by hand. List each new or changed claim about the code as: harness file, the claim, and the `file:line` it rests on. -->

- [ ] The harness edits sit in their own commit, apart from the code.
- [ ] `bash .claude/hooks/check.sh` passes.
- [ ] Each new or changed claim about the code is listed below with the `file:line` it rests on.

…

## Breaking Changes

<!-- What breaks and which call sites / clients must update, such as a removed response field, a renamed route, or a new required environment variable. n/a if none. -->

…

## Additional Notes

<!-- Anything else for reviewers. Omit when empty. -->
