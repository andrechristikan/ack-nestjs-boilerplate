---
title: Error Handling
description: How a thrown error becomes one error response through typed exceptions, a chain of exception filters, and a wrapped cause, and how failures outside a request end.
---

# Error Handling

The application turns a failure into a response or a process exit. Read this before you throw an error, or when you are tracing one a client received.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Filter chain](#filter-chain)
- [Typed exceptions and status codes](#typed-exceptions-and-status-codes)
- [Wrapping a cause](#wrapping-a-cause)
- [Failures outside a request](#failures-outside-a-request)

## Related Documents

- [Status Code Guide][ref-doc-guide-status-code]: the steps that allocate a code from a module's block, write the typed exception this page describes, and add its message
- [Status Codes Reference][ref-doc-reference-status-codes]: the block of codes each module owns, which every exception's `statusCode` comes from
- [HTTP Contract Reference][ref-doc-http-contract]: the envelope fields, metadata, and headers every filter writes
- [Request Validation][ref-doc-request-validation]: the issues `AppValidationFilter` maps to the `errors` array
- [I18n][ref-doc-i18n]: how `MessageService` turns an exception's message path into a sentence in the request language
- [Dependencies][ref-doc-dependencies]: the unreachable-dependency and unset-integration cases that answer 503 and 501
- [Request Pipeline][ref-doc-request-pipeline]: the stages whose failures reach this filter chain
- [Logging][ref-doc-concept-logging]: the `warn` and `error` lines the filters write
- [Sentry][ref-doc-concept-sentry]: the reports that `AppGeneralFilter` and `AppHttpFilter` send for a 500 or above

## Overview

The diagram shows which filter claims an exception and how every filter ends in the one error envelope.

```mermaid
flowchart TB
    THROW["Exception thrown"] --> MATCH{"Most specific filter first"}
    MATCH -->|FileImportException| ImportFilter["AppValidationImportFilter"]
    MATCH -->|RequestValidationException| ValidationFilter["AppValidationFilter"]
    MATCH -->|HttpException| HttpFilter["AppHttpFilter"]
    MATCH -->|anything else| GeneralFilter["AppGeneralFilter"]
    GeneralFilter --> RESOLVE{"AppBaseException?"}
    RESOLVE -->|yes| SELF["Renders as itself"]
    RESOLVE -->|no| UNKNOWN["Wrapped in AppUnknownException, 500"]
    ImportFilter --> BUILD["MessageService and<br/>ResponseMetadataService<br/>message, metadata, headers"]
    ValidationFilter --> BUILD
    HttpFilter --> BUILD
    SELF --> BUILD
    UNKNOWN --> BUILD
    BUILD --> ENV["Error envelope"]
```

- An application error is a class that extends `AppBaseException`. It fixes its module, its status code, its HTTP status, and the path of its message, so a client can branch on `module` and `statusCodeKey`.
- Two kinds of error sit outside that class: the framework's `HttpException`, such as an unknown route or a rate-limit breach, and the job failure `QueueException` with its subclasses, which extend `Error` because no request answers them.
- Four exception filters turn an error into the one error envelope. Every filter builds its metadata and headers through `ResponseMetadataService` and resolves its message through `MessageService`, and only then writes the envelope.
- A failure with no request to answer, such as a boot error or a job error, takes a different exit.

## Filter chain

`AppModule` registers four filters as `APP_FILTER` providers, in the order general, HTTP, validation, validation import (`src/app/app.module.ts`). NestJS evaluates global filters in reverse, so the most specific filter claims an error first:

1. `AppValidationImportFilter` catches `FileImportException`, the per-row failures of a CSV import.
2. `AppValidationFilter` catches `RequestValidationException` and maps its issues to the `errors` array ([Issue to message mapping][ref-doc-request-validation-mapping]).
3. `AppHttpFilter` catches the framework's `HttpException`, such as an unknown route (404) or a rate-limit breach (429). It has no application status code: the `statusCode` is the HTTP status, and the message path is `http.{status}`. When the exception's response is an object, the filter reads `statusCodeKey`, `module`, and `data` from it.
4. `AppGeneralFilter` catches everything else. An `AppBaseException` renders as itself, and any other error becomes an `AppUnknownException` with status code `50000` and HTTP 500. It maps no database, Redis, or third-party error: the kit that owns the client throws its own unavailable exception.

Every filter resolves the message in the request language ([I18n][ref-doc-i18n]). Beyond that, the filters differ:

- A refused request leaves one `warn`, `A request was refused`, carrying the `statusCodeKey` and `httpStatus`, and the `statusCode` as well from `AppGeneralFilter` and `AppValidationFilter`; `AppHttpFilter` omits it. `AppGeneralFilter` and `AppHttpFilter` write it when the answered status is 401, 403, 413, 415, 422, or 429 (`AppRefusalLogStatuses`), and `AppValidationFilter` writes it for every validation failure. `AppValidationImportFilter` writes none. The line does not depend on the access log setting. When Sentry is configured, its Pino integration forwards the line as a Sentry log, in production too, and the line raises no Sentry issue ([Logs and issues][ref-doc-sentry-logs]).
- A status of 500 or above logs the error and sends it to Sentry through `SentryService.captureException`, in `AppGeneralFilter` and `AppHttpFilter` only. The report carries the `rawError` when the exception holds one, and an `AppUnknownException` that carries a `description` is reported as itself. The two validation filters never report.
- An exception's own `metadata` option adds keys beneath the standard metadata, and the standard keys win. Only `AppGeneralFilter` merges it.

The envelope fields, the metadata, and the headers are in [HTTP Contract Reference][ref-doc-http-contract].

## Typed exceptions and status codes

Application code throws no bare `Error`, and the one NestJS `HttpException` it throws is the rate limiter's `ThrottlerException` (429). A request failure is a class that extends `AppBaseException`, one class per failure, in the `exceptions/` folder of the module or kit that owns the failed subject (`src/modules/role/exceptions/role.not-found.exception.ts`):

```typescript
export class RoleNotFoundException extends AppBaseException {
    readonly module = 'role';
    readonly statusCode = EnumRoleStatusCodeError.notFound;
    readonly statusCodeKey = EnumRoleStatusCodeError[this.statusCode];
    readonly httpStatus = HttpStatus.NOT_FOUND;

    constructor() {
        super('role.error.notFound');
    }
}
```

- `statusCode` is a five-digit status code from the owner's `Enum<Module>StatusCodeError`, and `statusCodeKey` is the reverse lookup of the same member. The code is not the HTTP status. `httpStatus` is the wire status.
- Each owner holds one contiguous block of a hundred codes, and a block never has a gap ([Status Codes Reference][ref-doc-reference-status-codes]).
- The message path is `<module>.error.<descriptor>`. A message with a placeholder takes named constructor parameters that the class maps to `messageProperties`.
- A failure belongs to the subject that failed: a missing workspace throws `WorkspaceNotFoundException` wherever the check runs, and no module allocates a second code for another module's entity.
- The `httpStatus` is the filter chain's Sentry switch. A 500 is an unknown error or a bug the code detects, a 503 is an unreachable dependency, and a 501 is a request that needs an optional integration whose credentials are unset ([Dependencies][ref-doc-dependencies]).
- A runtime failure that answers no request, such as a boot, configuration, or decoration-time error, extends `AppUnknownException`, names the failure in its `description`, and allocates no status code of its own. It inherits the code `50000`, the key `unknown`, the module `app`, and HTTP 500 of `AppUnknownException`. If such an error ever reaches a request, `AppGeneralFilter` renders it as itself with those values and the generic internal-error message, and the `description` goes to the log and Sentry only.
- A job failure is a `QueueException`, which extends `Error` and carries `isFatal` and `rawError`.

## Wrapping a cause

A caught error leaves its `catch` as a typed exception, and the original error rides along as the cause. The health-indicator check, the probe, and the best-effort side effect, the last three bullets, are the exceptions.

- A foreign error is wrapped once, at the catch that receives it: `throw new AppUnknownException(error)` on a request path, and a `QueueException` that carries the error as its `rawError` on a job path. A catch that maps the failure to a subject of its own throws that subject's exception.
- An error of ours (`AppBaseException`, `QueueException`) passes through: an `instanceof` check rethrows it as it is before the wrap, so a cause chain never holds one wrapper of ours around another. `DatabaseService.onModuleInit` follows the rule: it passes any `AppBaseException` through and wraps any other failure as `AppUnknownException`.
- A kit maps a provider's errors itself, so a caller never matches an SDK error ([Required: object storage][ref-doc-dependencies-storage], [Required: AWS SES][ref-doc-dependencies-ses]).
    - The SES service of the AWS kit turns an SDK client fault into `AppUnknownException` and a server or network fault into `AwsUnavailableException` (503).
    - `StorageErrorUtil` maps a storage error: an invalid object key becomes `StorageKeyInvalidException` (400), a body of the wrong length `StorageSizeInvalidException` (422), and a provider error with no HTTP status or a 5xx status, throttling aside, `StorageUnavailableException` (503). Any other error becomes `AppUnknownException` (500).
    - A missing object is the `null` of the `StorageObjectService` method that looks for it. The storage codes are `51800` to `51806`.
- The cause travels in `rawError`. `AppBaseException` also assigns a non-null `rawError` to the standard `cause` of the `Error`, so a logger and Sentry follow the chain. The cause is reported for 5xx errors and never serialized into the response body.
- A repository write maps a database error to its own typed exception and passes an `AppBaseException` through. No service or use case maps a database error.
- A connection check that a health indicator calls, such as `StorageObjectService.probe` or `AwsSesService.checkConnection`, throws, and the indicator logs the cause and reports `down`.
- A probe or a parse whose answer is the failure, such as a token verification or a JSON parse, returns `false` or `null` from a `catch` with no binding, and its caller throws the typed exception. It throws nothing itself.
- A best-effort side effect, such as an outbox dispatch, logs its failure and continues. It throws nothing, and the response is unchanged.

This guard-error check shows the pattern (`src/modules/auth/services/auth.service.ts`):

```typescript
private assertJwtGuardError(err: Error | null, info: Error | null): void {
    if (err instanceof AppBaseException) {
        throw err;
    }

    if (err) {
        throw new AppUnknownException(
            err,
            'Validating the JWT session failed'
        );
    }

    const unavailable = this.toProviderUnavailableException(info);
    if (unavailable instanceof AppBaseException) {
        throw unavailable;
    }
}
```

## Failures outside a request

An error with no request to answer ends in a log, a Sentry report, or a process exit.

- A boot check names its failure in the `description` of an `AppUnknownException`. The text goes to the log and Sentry, and never to a response.
    - The Firebase, storage, and JWT configuration checks throw a subclass: `FirebasePrivateKeyInvalidException`, `FirebaseInitializationFailedException`, `StorageInitializationFailedException`, `AuthJwtConfigMissingException`, and `AuthJwtConfigInvalidException`.
    - A database or Redis connection that fails at boot throws `AppUnknownException` itself. A database ping that times out on server selection passes through as `DatabaseUnavailableException`.
- A decorator argument error, such as `RequestEnvProtected()` with no environment, throws when the decorator is evaluated, so the boot fails. A missing or misordered guard is the opposite case: that stack boots and fails per request.
- Both entry points, `src/main.ts` for HTTP and `src/migration.ts` for seeds, end a failed start the same way through `bootstrapFailed` (`src/bootstrap.ts`): it logs one `fatal` line carrying the error, sends the error to Sentry and waits up to `AppBootstrapSentryFlushTimeoutInMs` (2000 ms) for the flush, and exits the process with code 1.
- The function behind that exit (`src/bootstrap.ts`):

    ```typescript
    export async function bootstrapFailed(error: unknown): Promise<void> {
        const logger = new Logger('Bootstrap');

        logger.fatal(error);
        Logger.flush();

        Sentry.captureException(error);
        await Sentry.flush(AppBootstrapSentryFlushTimeoutInMs);

        process.exit(1);
    }
    ```

- A seed that fails reaches that handler through nest-commander's `serviceErrorHandler`, which rethrows an `AppBaseException` and wraps any other error in `AppUnknownException`.
- A job error in a processor is logged once. A `QueueException`, an `AppBaseException`, and BullMQ's `UnrecoverableError` rethrow as they are, and any other error becomes a `QueueException` with `isFatal` set to `true`. A `QueueUnrecoverableException` or a `HelperDecryptFailedException` becomes an `UnrecoverableError`, which stops the retries ([Retries and unrecoverable failure][ref-doc-concept-queue-retries]).
- A failed job reports to Sentry once, through `OutboxProcessorBase`, on its last attempt or on an `UnrecoverableError`. It does not report a `QueueException` whose `isFatal` is `false`, thrown itself or as the `cause` of an `UnrecoverableError`. `isFatal` defaults to `false` on `QueueException` and to `true` on `QueueUnrecoverableException`, so an unrecoverable failure reports.
- The rate limiter fails open on a reply it cannot read: it logs a `RequestThrottleResponseInvalidException` as a warning and lets the request through. The exception never reaches a filter. A cache Redis error in the limiter throws `RedisUnavailableException` (503), which a filter renders.

<!-- REFERENCES -->

[ref-doc-reference-status-codes]: ../reference/status-codes.md
[ref-doc-http-contract]: ../reference/http-contract.md
[ref-doc-request-validation]: request-validation.md
[ref-doc-request-validation-mapping]: request-validation.md#issue-to-message-mapping
[ref-doc-i18n]: i18n.md
[ref-doc-dependencies]: dependencies.md
[ref-doc-dependencies-storage]: dependencies.md#required-object-storage
[ref-doc-dependencies-ses]: dependencies.md#required-aws-ses
[ref-doc-request-pipeline]: request-pipeline.md
[ref-doc-concept-logging]: logging.md
[ref-doc-concept-sentry]: sentry.md
[ref-doc-sentry-logs]: sentry.md#logs-and-issues
[ref-doc-concept-queue-retries]: queue.md#retries-and-unrecoverable-failure
[ref-doc-guide-status-code]: ../guides/status-code.md
