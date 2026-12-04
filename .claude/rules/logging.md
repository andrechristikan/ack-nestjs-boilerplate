---
paths:
    - 'src/main.ts'
    - 'src/migration.ts'
    - 'src/bootstrap.ts'
    - 'src/configure.ts'
    - 'src/instrument.ts'
    - 'src/common/common.module.ts'
    - 'src/common/logger/**'
    - 'src/common/cache/**'
    - 'src/common/redis/**'
    - 'src/common/request/services/request.throttle-storage.service.ts'
    - 'src/common/sentry/**'
---

# Logging

- Pino behind `Logger` via `LoggerModule.forRoot()`.
- The pino `mixin` logs `RequestIdStoreKey`, `RequestCorrelationIdStoreKey`, and `RequestActorStoreKey` (as `userId`) top-level from `RequestStoreService` (`null` outside a request or before the JWT guard), never a header or `req.id`; the request serializer logs no identity. `RequestModule.forRoot()` precedes `LoggerModule.forRoot()` in `src/common/common.module.ts`, so the CLS store wraps pino-http's completion line. Each id is its inbound header (`x-request-id`, `x-correlation-id`) when it matches `RequestIdRegex` within `RequestIdMaxLength`, else a new UUID v7.
- Levels, by who must act: `fatal` process cannot continue, `error` someone must look, `warn` degraded but handled, `info` a lifecycle fact, `debug`/`trace` detail.
- `LoggerSensitiveFields` (`src/common/logger/constants/logger.constant.ts`) is the one list of sensitive keys, new credential keys included; `LoggerUtil.redactValue` (`src/common/logger/utils/logger.util.ts`) masks them at any depth, a request log carries a masked `route` and never a body, and the `src/instrument.ts` hooks `beforeSend`, `beforeSendSpan`, `beforeBreadcrumb`, and `beforeSendLog` scrub Sentry from the same constants; `dataCollection` sets `userInfo` and `cookies` to `false` and `httpBodies` to `['incomingRequest']`, so no response or outgoing body reaches Sentry.
- A logged error is serialized once, by the `err` serializer (`LoggerUtil.serializeError`), from the raw error `LoggerOptionService` passes. Each `cause` level carries `type` (the `name`, which `AppBaseException` and `QueueException` set to `new.target.name`), `message`, `httpStatus` (`status`, `response.statusCode`, or an `AppBaseException`'s `httpStatus`), `statusCode` (an `AppBaseException`'s five-digit `statusCode`, the value its response body carries), `errorCode` (a foreign error's own `code`: `P2002`, `ECONNREFUSED`), `stack`, and `cause`; a field the error does not carry is omitted. The serializer reads no SDK field (`$metadata`). `'code'` stays in `LoggerSensitiveFields`, so a request-body `code` stays redacted, and Sentry's `scrubLog` scrubs `err` like every other field.
- `SentryService` is the one way to report outside `bootstrapFailed`. Callers: the `APP_FILTER` chain at 5xx, `QueueProcessorBase.onFailed` once when fatal, and a service reporting an operator fault the client receives as a non-5xx (`MfaTotpService.readSecret`, on a secret that fails to decrypt). Only `QueueProcessorBase.process` logs-and-rethrows: BullMQ needs the throw, no filter sees a job.
- `bootstrapFailed` (`src/bootstrap.ts`), the `.catch` of both entries, logs one `fatal` line, calls `Sentry.captureException` and `Sentry.flush` directly, and exits 1. `bootstrapMigration` sets nest-commander's `serviceErrorHandler`, whose default exits 0 on a seed failure.
- `ConfigureOptions` (`src/configure.ts`) and `bootstrapMigration` set `abortOnError: false`, `bufferLogs: true`, `logger: ['fatal']`, until Pino takes over at `LOGGER_LEVEL`.
