---
title: Sentry
description: How the optional Sentry integration starts, which errors and logs it receives, and how every event is scrubbed before it leaves the process.
---

# Sentry

Turn Sentry on and it receives the application's errors and logs, each scrubbed before it leaves the process. Read on before you add a report or try to make sense of one.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Logs and issues](#logs-and-issues)
- [Sentry user](#sentry-user)
- [What gets reported](#what-gets-reported)
- [Scrubbing](#scrubbing)

## Related Documents

- [Logging][ref-doc-concept-logging]: the log pipeline Sentry Logs forward, and the redaction both share
- [Redacted keys][ref-doc-reference-logging]: the keys the scrubbers apply
- [Sentry tracing][ref-doc-reference-middleware-sentry]: where the tracing interceptor runs among the interceptors
- [Error Handling][ref-doc-concept-error-handling]: the filters that report a 5xx
- [Retries and unrecoverable failure][ref-doc-concept-queue-retries]: the last attempt on which a failed job reports
- [Optional adapters][ref-doc-dependencies-optional]: Sentry among the optional integrations
- [Configuration Reference: sentry][ref-doc-reference-configuration-sentry]: the `sentry` keys this page names
- [Observability][ref-doc-production-observability]: the fixed production log levels and the sampling variables

## Overview

The diagram shows what reaches Sentry and the scrubber each path passes.

```mermaid
flowchart TB
    ER["Exception reporters<br/>HTTP filters, OutboxProcessorBase,<br/>MfaTotpService"] --> SS["SentryService"]
    BF["Boot failure handler"]
    LG["Pino log line"] --> PI["Pino integration"]
    TR["Sampled span"] --> BT["Span scrubber<br/>scrub"]
    SS --> BS["Issue scrubber<br/>drop and scrub"]
    BF --> BS
    PI --> BL["Log scrubber<br/>scrub"]
    BS --> SE[("Sentry")]
    BL --> SE
    BT --> SE
```

- Sentry is an optional integration. Set `SENTRY_DSN` to turn it on. With no DSN the application never calls `Sentry.init`, so every `SentryService` call sends nothing.
- `src/instrument.ts` is the first import of `src/main.ts` and `src/migration.ts`. It reads the `app`, `logger`, and `sentry` configs, builds the scrubbing utilities, and initializes Sentry before any application code loads.
- `SentryModule.forRoot()` is a global kit module that provides and exports `SentryService`, the one way to report from code inside the NestJS container. `bootstrapFailed` runs outside the container and reports on its own.
- `SentryModule.forRoot()` also imports the `SentryModule.forRoot()` of `@sentry/nestjs/setup`, which registers the global `SentryTracingInterceptor`. That interceptor names the Sentry transaction after the HTTP method and route path ([Sentry tracing][ref-doc-reference-middleware-sentry]).
- `Sentry.init` runs with the environment (`app.env`), the release (`app.version`), and stack traces attached. `dataCollection` sets `userInfo` and `cookies` to `false` and `httpBodies` to `['incomingRequest']`, so no response or outgoing body reaches Sentry. The keys `sentry.tracesSampleRate` and `sentry.profileSessionSampleRate` set sampling, the profile sessions follow the trace lifecycle (`profileLifecycle: 'trace'`), and `sentry.maxBreadcrumbs`, `sentry.normalizeDepth`, and `sentry.maxValueLength` bound what an event carries.
- `Sentry.init` adds Node.js profiling and the Pino integration to Sentry's default integrations, and `SentryUtil.prependQueueAttempt` places an event processor ahead of them, so it runs before `Dedupe`.
- The third-party health check reports Sentry `down` while `SENTRY_DSN` is unset or the client is not initialized: [Health checks][ref-doc-dependencies-health].

## Logs and issues

Sentry receives two kinds of data from the application:

- Issues are captured exceptions and messages. An issue carries the stack, the scrubbed request, and the breadcrumbs.
- Logs are Pino log lines that the Pino integration forwards. In production the integration sends `warn`, `error`, and `fatal` lines. Every other environment sends every level from `trace` up. The integration receives only the lines Pino writes, so `LOGGER_LEVEL` bounds both.
- `beforeSend` drops an issue whose level is `info` or `debug`. Outside production those levels still reach Sentry as logs. In production the Pino integration forwards only `warn`, `error`, and `fatal`, so an `info` or `debug` line never reaches Sentry.

## Sentry user

The id ties an issue, a span, or a log to the account it failed for. The JWT access and refresh guards call `SentryService.setUser` with the user id of the verified token, the same id they write as the request actor (`RequestActorStoreKey`), which sets the user to `{ id }` on the isolation scope of the request. Every error, span, and log the request captures after the guard carries that id, and an item captured before the guard runs carries none. Only the id is sent: `dataCollection.userInfo` stays `false`, so the client IP and every other user field stay out of Sentry. A public route, an API-key route, and a job set no user.

## What gets reported

`SentryService` has four methods: `captureException(exception, captureContext | null)`, `captureMessage(message, level)`, `log(level, message, attributes | null)`, and `setUser(userId)`. Each one catches a failure of Sentry itself and logs it as an error, so a Sentry outage never fails a request.

`setUser` has two callers, the JWT access and refresh guards ([Sentry user](#sentry-user)). No file calls `SentryService.captureMessage` or `SentryService.log`, so every report below is a `captureException` call:

- `AppGeneralFilter` and `AppHttpFilter` report an exception whose HTTP status is 500 or higher. A 4xx answer is not reported, and some 4xx refusals leave a `warn` log ([Error Handling][ref-doc-concept-error-handling]).
- `OutboxProcessorBase.process` reports a failed job once, on its last attempt (an `UnrecoverableError` counts as one), through `reportFailure`, tagged with `job.name` and carrying the job id, name, attempts made, and the attempt limit as context. It skips a `QueueException` whose `isFatal` is `false`, itself or as the `cause` of an `UnrecoverableError`.
- The Sentry SDK captures the error of every failed attempt of a `@Processor` class on its own. The event processor from `prependQueueAttempt` drops that capture by its mechanism type (`SentryQueueMechanismType`), so a failed attempt that BullMQ retries raises no issue.
- `OutboxProcessorBase.onFailed` passes a job that will not retry to the same `reportFailure`, and Sentry ignores a second capture of an error object it already saw. A failure that carries no job is reported with no tag or context.
- `MfaTotpService.readSecret` reports a TOTP secret that fails to decrypt, an operator fault the client sees as a non-5xx answer.
- `bootstrapFailed` calls `Sentry.captureException` and `Sentry.flush` itself, because it runs outside the NestJS container ([Boot and seed failures][ref-doc-concept-logging-boot]).

`beforeSend` then returns `null` for each event below, and Sentry does not send it:

- An event whose request URL matches `logger.excludedRoutes`.
- An event that carries a request and a `contexts.response.status_code` below 500. An event without both is not dropped on status, which is why a report from `MfaTotpService.readSecret` still reaches Sentry.
- An event whose level is `info` or `debug`.

The trace sampler returns 0 for a request or transaction on an excluded route, and `sentry.tracesSampleRate` for every other one.

## Scrubbing

Every outbound item passes a scrubber from `SentryUtil` before it leaves the process: `scrubEvent` in `beforeSend`, `scrubSpan` in `beforeSendSpan`, `scrubBreadcrumb` in `beforeBreadcrumb`, and `scrubLog` in `beforeSendLog`. A scrubber uses the `LoggerSensitiveFields` list and the `[REDACTED]` marker of the logger ([Redaction][ref-doc-concept-logging-redaction]). Its key checks also read `LoggerSentryClientIpFields`, the client-IP keys.

This excerpt from `src/instrument.ts` shows the span, breadcrumb, and log hooks passing each item to its scrubber:

```typescript
beforeSendSpan(span) {
    return sentryUtil.scrubSpan(span);
},
beforeBreadcrumb(breadcrumb) {
    return sentryUtil.scrubBreadcrumb(breadcrumb);
},
beforeSendLog(log) {
    return sentryUtil.scrubLog(log);
},
```

- Ids stay readable so a failure can be traced, and a credential in a path param or a query value never reaches Sentry. The request URL replaces a path segment whose route-template param name is a sensitive key with `[REDACTED]` and keeps every other segment. The template comes from the event `transaction`; with none, or a name that is not `METHOD /path`, the URL keeps every segment. The query string keeps its keys in order and replaces a sensitive value with `[REDACTED]`, and the fragment is dropped, with or without a template. The rule: [URL redaction][ref-doc-reference-logging-masked].
- A transaction name and a span name keep their path as written, a route template for an incoming request and the target URL for an outgoing call. `maskName` still redacts a sensitive query value in the part after the method and drops the fragment.
- A request header whose name is on either list is redacted, and every cookie value is redacted.
- A request body is parsed when it is JSON and redacted by key. A form body is redacted by key, including keys such as `user[password]`. Any other body becomes `[REDACTED]`.
- Trace context data, span attributes, and breadcrumb data apply the URL rule to their URL fields, taking the template from their own `http.route` (a URL with no `http.route` keeps every segment), redact a sensitive value in their query fields, delete their fragment fields, redact their body fields, and redact a header attribute (`http.request.header.<name>`) whose header is on either list. The SDK copies the raw request headers into span attributes even with `dataCollection.userInfo` off.
- `extra` and every context are redacted by key, to a depth of ten levels. The constant `LoggerSentryRedactMaxDepth` sets the ten, and a deeper object becomes `[REDACTED]`. `sentry.normalizeDepth` is a separate option: it bounds how deep Sentry serializes an event.
- Log attributes are redacted by key and scrubbed like trace data. `scrubLog` leaves the log message as it is, so no key-based redaction covers it. Which messages the logger cleans is in [Redaction][ref-doc-concept-logging-redaction].
- `LoggerSentryClientIpFields` holds `ip`, the field the request log writes, and the client-IP headers, such as `x-forwarded-for` and `x-real-ip` ([Redacted keys][ref-doc-reference-logging]):
    - A key on it is redacted at any depth of log attributes, `extra`, contexts, and a JSON body, in the request headers of an event, and in a header attribute. An `ip` key that holds a server address is redacted too.
    - It is not read for a query string or a form body, or for a span attribute or breadcrumb field that is no header attribute. The SDK writes the client address on a span only with `dataCollection.userInfo` on, and `src/instrument.ts` sets it to `false`.
    - The logger does not read it, so the application's own log keeps the client IP.

<!-- REFERENCES -->

[ref-doc-concept-logging]: logging.md
[ref-doc-concept-logging-boot]: logging.md#boot-and-seed-failures
[ref-doc-concept-logging-redaction]: logging.md#redaction
[ref-doc-reference-logging]: ../reference/logging.md#redacted-keys
[ref-doc-reference-logging-masked]: ../reference/logging.md#url-redaction
[ref-doc-reference-middleware-sentry]: ../reference/middleware.md#sentry-tracing
[ref-doc-concept-error-handling]: error-handling.md
[ref-doc-concept-queue-retries]: queue.md#retries-and-unrecoverable-failure
[ref-doc-dependencies-optional]: dependencies.md#optional-adapters
[ref-doc-dependencies-health]: dependencies.md#health-checks
[ref-doc-reference-configuration-sentry]: ../reference/configuration.md#sentry
[ref-doc-production-observability]: ../production.md#observability
