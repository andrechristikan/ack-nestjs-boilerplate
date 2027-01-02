---
title: Logging
description: How Pino takes over from the NestJS logger, what each request log carries, how sensitive values are redacted, and how a boot or seed failure ends the process.
---

# Logging

Pino writes the application's logs, behind the NestJS `Logger` you already call. Start here when you add a log line or read one in production.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Logger handover](#logger-handover)
- [Request logs and request id](#request-logs-and-request-id)
- [Redaction](#redaction)
- [Boot and seed failures](#boot-and-seed-failures)

## Related Documents

- [Logging Reference][ref-doc-reference-logging]: the fields of a log record and the redacted keys this page's redaction applies
- [Sentry][ref-doc-concept-sentry]: the event scrub that shares the redaction constants, and the reports a boot failure sends
- [Middleware Reference][ref-doc-reference-middleware]: the request id middleware that sets the `requestId` and `correlationId` every line carries
- [Error Handling][ref-doc-concept-error-handling]: the filters that write the `warn` and `error` lines of a failed request
- [Configuration Reference: logger][ref-doc-reference-configuration-logger]: the values of the `logger` keys named here
- [Observability][ref-doc-production-observability]: the JSON output and Sentry sampling the production container sets

## Overview

Follow a log line from the code to the console and the file.

```mermaid
flowchart TB
    SRC["Application code<br/>NestJS Logger"] --> PN["Pino<br/>nestjs-pino"]
    HTTP["Request<br/>pino-http completion line"] --> PN
    ST["Request store<br/>ids and actor"] -.->|mixin| PN
    PN --> RD["Redaction<br/>sensitive fields"]
    RD --> CO["Console<br/>pretty or JSON"]
    RD --> FL["Rolling file"]
```

- You log through the NestJS `Logger`, and `LoggerModule.forRoot()` puts Pino (`nestjs-pino`) behind it. `LoggerOptionService` builds the options once.
- `logger.enabled` switches logging on, and `logger.level` sets the threshold. With `LOGGER_ENABLED` off Pino's level is the string `silent`, which is not an `EnumLoggerLevel` member, and Pino drops every line, a `fatal` one included.
- A level says who must act: `fatal` means the process cannot continue, `error` means someone must look, `warn` means degraded but handled, `info` is a lifecycle fact, and `debug` and `trace` are detail.
- The output goes to a pretty console when `logger.prettyEnabled` is on, to a rolling file when `logger.fileEnabled` is on, and to standard output as JSON when neither is on. The files are `./logs/api.<n>.log` under `logger.filePath`, numbered from 1, and a new number starts daily or at 10 MB.
- A log record is one JSON object with a fixed set of fields ([Log record fields][ref-doc-reference-logging-fields]).

## Logger handover

The application creates its Pino logger while it boots, so NestJS buffers what it logs until Pino is ready.

- `NestFactory.create` receives `ConfigureOptions` with `bufferLogs: true`, `logger: ['fatal']`, and `abortOnError: false`. `abortOnError: false` makes NestJS throw a boot error, so it reaches `.catch(bootstrapFailed)`. With `true`, NestJS ends the process itself.
- With `bufferLogs`, NestJS holds every log call at every level. A boot that fails before the handover replays the buffer through the default logger, which prints only `fatal`.
- `configure(app)` calls `app.useLogger(app.get(Logger))`, where `Logger` is the class from `nestjs-pino`. That call replays the buffered lines through Pino at `LOGGER_LEVEL` and empties the buffer, so a line prints once.
- The seed entry does the same: `CommandFactory.createWithoutRunning` receives the same three options, then `app.useLogger(app.get(Logger))` and `app.flushLogs()` run before the command, so the buffered lines print before the command starts.
- A failure that happens before the handover still reaches the process output, because `bootstrapFailed` logs it ([Boot and seed failures](#boot-and-seed-failures)).

## Request logs and request id

Every log line a request causes carries `requestId`, `correlationId`, `userId`, and the serialized request in `req`. `pino-http` binds `req` to the request's logger, so the field is there with the access log off too.

- The Pino `mixin` reads the two ids and the actor from the request store (`RequestIdStoreKey`, `RequestCorrelationIdStoreKey`, `RequestActorStoreKey`). A line outside a request, or before the JWT guard runs, carries `null` for the missing value. `userId` holds the actor from `RequestActorStoreKey`, which the JWT access and refresh guards write, so it is `null` on a public route and in a job.
- `RequestModule.forRoot()` comes before `LoggerModule.forRoot()` in `CommonModule`, so the request store wraps the completion line that `pino-http` writes.
- A request id and a correlation id are the inbound `x-request-id` and `x-correlation-id` headers when they match the allowed pattern and length, and a new UUID v7 otherwise ([Request ID][ref-doc-reference-middleware-request-id]).

The access log is one completion line per request, written only when `logger.accessLogEnabled` is on.

- `logger.excludedRoutes` skips the liveness route, the health routes, `/metrics`, `/favicon.ico`, the Swagger prefix, and `/`. `LoggerUrlUtil.matchesPatterns` compares the path in lower case. A pattern matches exactly, as a prefix when it ends in `*`, or as a glob when it holds an inner `*`.
- The request serializer puts the method, the user agent, the content type, the client IP, the referer, and redacted headers in `req`. The completion line also carries a top-level `route`, the matched route template or else the unmatched path, and `url`, the request URL with the value of a sensitive route param or query key replaced by `[REDACTED]` and the fragment dropped ([URL redaction][ref-doc-reference-logging-url]). The `req` object holds no URL, query, or params. The `X-Amz-Signature`, `X-Amz-Credential`, and `X-Amz-Security-Token` keys of a presigned storage URL are in `LoggerSensitiveFields`, so their query values read `[REDACTED]`. A request or response body is never logged.
- The response serializer logs the HTTP status, the content length, the response time, and redacted headers.

The exception filters add the failures. `AppGeneralFilter` and `AppHttpFilter` log one `error` line for every 5xx and report it to Sentry. `AppGeneralFilter`, `AppHttpFilter`, and `AppValidationFilter` log one `warn` line for a 401, 403, 413, 415, 422, or 429 refusal, and no filter logs any other 4xx. `AppValidationImportFilter` logs nothing, so a rejected CSV import (422) leaves no `warn` line ([Error Handling][ref-doc-concept-error-handling]).

## Redaction

`LoggerSensitiveFields` (`src/common/logger/constants/logger.constant.ts`) is the one list of sensitive keys, and every credential key you add joins it. Two mechanisms redact by that list:

1. Pino's `redact` option takes each key under each container path (`req`, `res`, `request`, and `response`, each with `headers`, `query`, `params`, or `body` where it applies) and writes `[REDACTED]` in place. No serializer emits a body, query, or params, so those paths have nothing to match.
2. `LoggerUtil.redactValue` redacts the same keys, case-insensitively, in the extra data of a record and in the request and response headers. It stops at depth 5 (`logger.redactMaxDepth`), where the value handed to it is depth 0: an object or array at depth 5 is replaced whole with `[REDACTED]`, an array is cut after ten items with a marker holding its length, and a `Buffer` becomes `{ buffer: '[BUFFER]' }`.

This excerpt from `src/common/logger/services/logger.option.service.ts` builds the path list that Pino's `redact` option takes, writing a key with a dash as `container["key"]`:

```typescript
this.sensitivePaths = LoggerSensitivePaths.map(path =>
    LoggerSensitiveFields.map(field =>
        field.includes('-') ? `${path}["${field}"]` : `${path}.${field}`
    )
).flat();
```

`LoggerUtil.sanitizeMessage` is a separate step that uses no key list. It cleans a string: it removes ANSI sequences, the decoration characters `~` and `→`, and line numbers at the start of a line, and it collapses runs of whitespace. The same cleaning applies to a `msg` or `message` value of the logged object, to the error message, and to each string held by an object key inside `redactValue`. A message passed as a string argument, as the NestJS `Logger` passes it, is written as passed, and so is a string that is an array item.

An `Error` under the `err` key is serialized once, by the `err` serializer (`LoggerUtil.serializeError`), to `type`, `message`, `httpStatus`, `statusCode` (an `AppBaseException`'s five-digit code), `errorCode` (a foreign error's own `code`), and `stack`, plus its `cause` chain. Each level leaves out a field the error does not carry, and no `code` key is written. The chain follows at most five causes (`logger.redactMaxDepth`, counted from the error by its own counter), and a deeper cause is left out. A cause that is not an `Error` goes through `redactValue`. So does any other value under `err`, such as a provider's error text or object: an object is redacted by key, and a string stays as written.

The same constants feed the Sentry scrub, so a key added once is redacted in both places ([Scrubbing][ref-doc-concept-sentry-scrubbing]).

## Boot and seed failures

Both entry points end in the same handler. `src/main.ts` holds it:

```typescript
import '@instrument';

const { bootstrapApplication, bootstrapFailed } = await import('@bootstrap');

bootstrapApplication().catch(bootstrapFailed);
```

`src/migration.ts` is the same file with `bootstrapMigration`.

- `bootstrapFailed` (`src/bootstrap.ts`) logs one `fatal` line under the `Bootstrap` context, flushes the logger, calls `Sentry.captureException` and `Sentry.flush` directly, and exits with code 1. It uses Sentry directly because it runs outside the NestJS container. With `LOGGER_ENABLED` off and Pino in place, the `fatal` line is dropped, and the Sentry report and the exit code 1 still run.
- An invalid environment value or an unreachable MongoDB, cache Redis, or queue Redis fails inside `bootstrapApplication` and takes this path. All three Redis clients connect while NestJS builds the providers.
- The seed runner sets nest-commander's `serviceErrorHandler`, whose default exits 0 on a failure. The handler rethrows an `AppBaseException` and wraps any other error in an `AppUnknownException` described `Running the migration command failed`, so a failed seed reaches `bootstrapFailed` and the process exits 1.

<!-- REFERENCES -->

[ref-doc-reference-logging]: ../reference/logging.md
[ref-doc-reference-logging-fields]: ../reference/logging.md#log-record-fields
[ref-doc-reference-logging-url]: ../reference/logging.md#url-redaction
[ref-doc-concept-sentry]: sentry.md
[ref-doc-concept-sentry-scrubbing]: sentry.md#scrubbing
[ref-doc-reference-middleware]: ../reference/middleware.md
[ref-doc-reference-middleware-request-id]: ../reference/middleware.md#request-id
[ref-doc-concept-error-handling]: error-handling.md
[ref-doc-reference-configuration-logger]: ../reference/configuration.md#logger
[ref-doc-production-observability]: ../production.md#observability
