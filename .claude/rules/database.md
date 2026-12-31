---
paths:
    - 'src/common/database/**'
---

# Database kit

Access and transactions: `transaction.md`. Statements and the schema: `repository.md`.

- `client` is built once by `DatabaseClientFactory.create()` with the audit extension from `DatabaseExtensionFactory.build()` (`src/common/database/factories/database.extension.factory.ts`). Its constructor passes `datasourceUrl: databaseUtil.buildClientUrl(database.url)`, which appends `connect_timeout` and `pool_timeout` from `database.connectTimeoutInMs` and `database.poolTimeoutInMs`.
- `DatabaseExtensionFactory.buildUnavailable()`, a client-level `query.$allOperations` extension `create()` chains after the audit extension, throws `DatabaseUnavailableException` for an error `DatabaseUtil.isUnavailableError` accepts (a `PrismaClientInitializationError`, an outage code of `EnumDatabasePrismaErrorCode`, or P2010 with a `DatabaseUnavailableMessages` entry) and rethrows any other as is: every statement, on `client` and on a `tx`, passes through it. `withTransaction` converts a `$transaction` that cannot start the same way.
- `DatabaseService.withTransaction` keeps, per `tx`, the callbacks registered through `beforeCommit(tx, callback)` and `afterCommit(tx, callback)`. Inside `$transaction`, after `fn` resolves, it awaits each before-commit callback in order on the Prisma `tx`; one that rejects rolls the transaction back. Once `$transaction` has resolved, it runs the after-commit callbacks in order, before it returns; a rolled-back transaction runs none. An after-commit callback never throws (`OutboxService.dispatch` catches its own errors). The two are the one commit hooks: no commit listener is registered at boot, and no client extension replaces `$transaction`. Any module may register either. An after-commit callback suits a best-effort step that follows the commit and whose loss is recovered or harms nothing: the outbox dispatch, which the sweep repeats. An update outside PostgreSQL that must not be lost is an outbox row, never an after-commit callback alone.
- `DatabaseService.onModuleInit` awaits `$connect()`, then `$queryRaw` with `SELECT 1`, so the app does not boot while PostgreSQL is unreachable; a foreign failure is one `AppUnknownException`, and a `DatabaseUnavailableException` passes through.
- `DatabaseExtensionFactory.buildQueryLog()`, which `create()` chains last, times every Prisma operation, a failed one included. One at or above `database.slowQueryThresholdInMs` logs one `warn` line with Prisma's model and operation names and the duration, and no query text or parameter; a raw query's model is `null`. A faster operation logs at `verbose` only under `database.debugEnabled`.
- `DatabaseRepositoryBase.toException(error)` (`src/common/database/bases/database.repository.base.ts`) returns, never throws: an `AppBaseException` as is, any other error mapped by its repository's contract (`repository.md`, Writes).
