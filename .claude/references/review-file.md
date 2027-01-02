New names in this example, not in the checkout: the `country-inactive` feature folder, `country.set-inactive.use-case.ts` and its spec, `CountryService.setInactiveInTx`, `CountryRepository.updateInTx`, `CountryCache`, and the `PATCH /admin/country/update/:countryId/status` route.

# The review file

`reviewer` appends a section per review to `.scratch/<feature>/review.md`: `## Ticket <NN>: <title>` in `/ack-build`, `## End to end` in `/ack-review`, and `## Re-review` for each dispatch with `Fixed`. The first review writes the title and the `**Spec:**` line. The session adds the owner's answers and `## Fixes`.

## Shape

```markdown
# Review: country-inactive

**Spec:** .scratch/country-inactive/spec.md **Plan:** .scratch/country-inactive/plan.md

## Ticket 01: Set a country inactive

**Tree:** 5f0c2d9e81b7a3464c1de02f9b86a75310c4e8fd **Paths:** `src/modules/country/services/country.service.ts`, `src/modules/country/use-cases/country.set-inactive.use-case.ts`

### Results

| Check | Result |
| --- | --- |
| `pnpm typecheck` | exit 0, no `error TS` line |
| `pnpm test:cov test/unit/modules/country` | exit 1 (global threshold), `Tests  12 passed (12)`, each changed file's row at 100 |

### Acceptance

| Ticket | Criterion | Proof | Status |
| --- | --- | --- | --- |
| 01 | `Booted:` the route answers 200 | e2e | e2e |
| 01 | `Booted:` the route sets `isActive: false` | e2e | e2e |
| 01 | the cache invalidation runs as a queued job | `country.set-inactive.use-case.ts:41` | 1 |

### Coverage

| Read | Result |
| --- | --- |
| `.claude/rules/effects.md` | 1 |
| `.claude/rules/service.md` | pass |
| ADR 0012: MongoDB is the only authority, and Redis a cache invalidated by a job | 1 |

### Findings

#### 1. Important: the cache is invalidated inline

- **Where:** `src/modules/country/use-cases/country.set-inactive.use-case.ts:41`
- **Breaks:** `.claude/rules/effects.md`, "Its use case opens `DatabaseService.withTransaction` over the `*InTx` write, which adds `CacheQueue.invalidateEffect(keys)`".
- **Cause:** `execute` awaits `cacheService.invalidate(keys)` after the transaction. Its sibling, `ApiKeyService.addInvalidateEffectInTx`, adds the effect on `tx`.
- **Change:** remove the `cacheService.invalidate` call from `execute`. In `CountryService.setInactiveInTx`, build the keys with `CountryCache`, then `await this.outboxService.addInTx(tx, this.cacheQueue.invalidateEffect(keys))`.
- **First failing spec:** `country.set-inactive.use-case.spec.ts`: `execute` never calls `CacheService.invalidate`.
- **Route:** `coder`

## End to end

**Tree:** 91be4470d3c25af86e07b1d4f3a9c8526d0e7f1b **Paths:** `src/modules/country/services/country.service.ts`, `src/modules/country/use-cases/country.set-inactive.use-case.ts`

### Results

| Check | Result |
| --- | --- |
| boot | `Application name` line quoted |
| `PATCH /admin/country/update/:countryId/status` | 200 |
| MongoDB `Country` row | R1 |
| queue job | held: the `redis-queue` MCP server does not answer |

#### R1. The row stays active

- **Where:** `src/modules/country/services/country.service.ts:54`
- **Decisive line:** `isActive: true` on the `Country` row after the 200
- **Cause:** `setInactiveInTx` passes the loaded row's `isActive` to `CountryRepository.updateInTx`, so the write keeps `true`.
- **Change:** at `country.service.ts:54`, pass `isActive: false` to `updateInTx`.
- **First failing spec:** `country.service.spec.ts`: `setInactiveInTx` calls `CountryRepository.updateInTx` with `isActive: false`.

### Acceptance

| Ticket | Criterion | Proof | Status |
| --- | --- | --- | --- |
| 01 | `Booted:` the route answers 200 | Results: the `PATCH` row | pass |
| 01 | `Booted:` the route sets `isActive: false` | Results: MongoDB `Country` row | R1 |

### Coverage

| Read | Result |
| --- | --- |
| flow: `PATCH /admin/country/update/:countryId/status`, beside `PATCH /admin/api-key/update/:apiKeyId/status` | R1 |
```

## Rules

- Each section opens with `**Tree:**`, the second id of `Base`, and `**Paths:**`, the changed paths, each `Unlisted` one that joined included. Finding and `R` numbers run on across the file.
- Results has one row per command (its exit code and decisive line), per route call (its status), and per data check (the row, key, or job read against its criterion). A held check reads `held:` and why.
- A red result is numbered `R<n>` and has its own heading under Results with **Where**, **Decisive line**, **Cause** at `file:line`, **Change**, and **First failing spec** where a spec can guard it, the last three in a finding's shape. A cause the output and the code do not show reads `**Cause:** unknown`, with no **Change** and no **First failing spec**.
- Acceptance has one row per acceptance criterion of the ticket; its proof is the spec, the Results row, or the `file:line` that proves it. A `Booted:` criterion reads `e2e` in the ticket's section and has its row again, with its proof, in `## End to end`. Any other criterion with no proof is a red result.
- Coverage has one row per rule file the dispatch pasted or a joined path added, and one per ADR it named. One row per route and job the feature adds or changes sits in `## End to end` alone, or in a pin's hand-back, and names the sibling flow it was read beside.
- An Acceptance status or a Coverage result reads `pass` or the finding and result numbers. A rule file that was not read whole has no `pass`.
- A finding is numbered and labeled Critical, Important, or Minor. Its six lines are all present; **Route** is `coder` or `owner: <why>`.
- **Change** names files, classes, methods, and the shape of the result. Where two fixes would work, the reviewer picks one and says which; `coder` reads no option.
- **First failing spec** names the spec file and the behavior its first assertion states.
- No finding without a clause or a spec line under **Breaks**.

## What the session adds

- `**Owner:** kept | dropped | changed: <how>` as the last line of a finding put to the owner.
- `## Fixes`, a table: `#`, `Finding`, `Route`, `Status`.

## Re-review

Headed with the findings and results it covers: `**Tree:**` and `**Paths:**`, the checks run again as rows of the Results shape, then one line per finding or result, `closed` with its evidence or `open` with what is left. An item is open until such a line closes it or the owner drops it.

```markdown
## Re-review: R1

**Tree:** c2a7705be94d1f3860ab5e2c7d9f4186e03b9a5d **Paths:** `src/modules/country/services/country.service.ts`, `src/modules/country/use-cases/country.set-inactive.use-case.ts`

| Check                 | Result                                      |
| --------------------- | ------------------------------------------- |
| `pnpm typecheck`      | exit 0, no `error TS` line                  |
| MongoDB `Country` row | `isActive: false`, as the criterion expects |

- R1: closed. The `Country` row reads `isActive: false` after the call.
```
