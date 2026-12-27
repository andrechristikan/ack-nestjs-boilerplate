---
paths:
    - 'eslint.config.mjs'
---

# ESLint

`eslint.config.mjs` is the source for rule names and blocks. A lint message is neutral: it says what is refused and what to do, and names no rule file and no `.claude/` path.

## Typed rules

- The base is `tsEslint.configs.recommended`; `recommendedTypeChecked` is not adopted.

## Boundaries

Lint holds six policies beside the element-type rows of the layer matrix: 1, 2, and 5 are `layerPolicies` entries in `ts/boundaries`, and 3, 4, and 6 `no-restricted-syntax` selectors. The config reads the `@Global()` set from `src/modules/*/<name>.module.ts` at load and writes no module name for it. Lint inside `pnpm lint` enforces the boundaries, with no `dependency-cruiser` runner and no derived module graph.

1. A `services/` file of a plain module imports no `services/` file of another plain module, and one of a `@Global()` module none of any other feature module; a `queues/` file stays importable from any service.
2. A feature module's `utils/` file is imported only from its own module, any `use-cases/` file, and `src/migration/`.
3. `withTransaction` is called in `src/modules/**` only under `use-cases/`.
4. A method of the BullMQ `Queue` is called in `src/**` only under `queues/` and `src/common/queue/bases/`, and in `health.queue.indicator.ts`.
5. A `src/modules/*/use-cases/*.process-*.use-case.ts` file imports a `queues/` file only from `src/common/**`, `src/modules/notification/`, and `src/modules/activity-log/`, by folder, so a new kit queue takes no config change (`effects.md`).
6. A `queues/` file calls none of `upsertJobScheduler`, `getJobSchedulers`, and `removeJobScheduler` and declares no `onModuleInit` method, by folder, so they live in `QueueBase` (`src/common/queue/bases/`) alone, and `health.queue.indicator.ts` calls none of the three.

Beside them, a `no-restricted-syntax` selector refuses `@Inject(<queue enum>)` in `src/modules/**` only: a service or a use case injects a queue class by its class (`queue.md`, Where things live). No lint rule refuses `Math.random`.

## Move to ESLint

- A `no-restricted-syntax` selector over `src/modules/**` carries the `CacheService.invalidate` caller list of `effects.md`, Cache invalidation.
- A `ts/boundaries` policy from the `repository` element type to another module's `shape` files under `exceptions/` carries `layering.md`, Repository: a repository imports no other feature module's exception.
