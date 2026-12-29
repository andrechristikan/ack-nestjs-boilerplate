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
- `LoggerSensitiveFields` (`src/common/logger/constants/logger.constant.ts`) is the one list of sensitive keys, new credential keys included; `LoggerUtil.redactValue` (`src/common/logger/utils/logger.util.ts`) masks them at any depth, a request log carries no body, and the `src/instrument.ts` hooks `beforeSend`, `beforeSendSpan`, `beforeBreadcrumb`, and `beforeSendLog` scrub Sentry from the same constants, with no `beforeSendTransaction` hook, and so no `traceLifecycle: 'static'` it would require; `dataCollection` sets `userInfo` and `cookies` to `false` and `httpBodies` to `['incomingRequest']`, so no response or outgoing body reaches Sentry.
- The URL rule binds the pino request log's `url` and `referer`, and in Sentry every key `LoggerSentryUrlKeys` and `LoggerSentryQueryKeys` name, an event's `request.url`, and its `query_string`. The route template comes from the item itself: the matched route in the pino request log, `http.route` on a span or in trace data, the `transaction` name on an error event. A path segment whose template param name is in `LoggerSensitiveFields` becomes `[REDACTED]`; a URL with no template (a breadcrumb, an outgoing call, a referer, an unmatched path) keeps every segment. The query keeps its keys in their order, and a value whose key matches `LoggerSensitiveFields` (case-insensitively, a bracketed key such as `filter[token]` by any segment) becomes `[REDACTED]`; the fragment is dropped. The pino request log's `route` is the matched template, else the unmatched path, beside that `url`, with no `query` or `params` field. So ids and the request input stay traceable, and no credential reaches a payload.
- The Sentry user is the actor id only: the JWT access and refresh guards, which write `RequestActorStoreKey`, set it through `SentryService.setUser` on the request's isolation scope, so every error, span, and log the request captures after the guard carries `user.id` and no other user field. A request with no JWT actor (a public or API-key route) and a job set no user, and a `captureContext` carries none. So the client IP and every other user field stay out of Sentry. All other scope data rides in `SentryService.captureException(exception, captureContext)`.
- A logged error is serialized once, by the `err` serializer (`LoggerUtil.serializeError`), from the raw error `LoggerOptionService` passes. Each `cause` level carries `type` (the `name`, which `AppBaseException` and `QueueException` set to `new.target.name`), `message`, `httpStatus` (`status`, `response.statusCode`, or an `AppBaseException`'s `httpStatus`), `statusCode` (an `AppBaseException`'s five-digit `statusCode`, the value its response body carries), `errorCode` (a foreign error's own `code`: `P2002`, `ECONNREFUSED`), `stack`, and `cause`; a field the error does not carry is omitted. The serializer reads no SDK field (`$metadata`). `'code'` stays in `LoggerSensitiveFields`, so a request-body `code` stays redacted, and Sentry's `scrubLog` scrubs `err` like every other field.
- `SentryService` is the one way to report outside `bootstrapFailed`. Callers: the `APP_FILTER` chain at 5xx, `OutboxProcessorBase.onFailed` once when fatal, and a service reporting an operator fault the client receives as a non-5xx (`MfaTotpService.readSecret`, on a secret that fails to decrypt). Only `OutboxProcessorBase.process` logs-and-rethrows: BullMQ needs the throw, no filter sees a job.
- `bootstrapFailed` (`src/bootstrap.ts`), the `.catch` of both entries, logs one `fatal` line, calls `Sentry.captureException` and `Sentry.flush` directly, and exits 1. `bootstrapMigration` sets nest-commander's `serviceErrorHandler`, whose default exits 0 on a seed failure.
- `ConfigureOptions` (`src/configure.ts`) and `bootstrapMigration` set `abortOnError: false`, `bufferLogs: true`, `logger: ['fatal']`, until Pino takes over at `LOGGER_LEVEL`.
