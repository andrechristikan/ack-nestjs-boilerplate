---
paths:
    - '**/exceptions/**'
    - '**/guards/**'
    - '**/*.status-code.enum.ts'
    - 'src/app/**'
    - 'src/modules/*/services/**'
    - 'src/modules/*/use-cases/**'
    - 'test/unit/modules/*/services/**'
    - 'test/unit/modules/*/use-cases/**'
    - 'src/common/firebase/**'
    - 'src/common/database/**'
    - 'src/common/aws/**'
    - 'src/common/storage/**'
    - 'src/common/redis/**'
---

# Exceptions

The class shape, status codes, and `messagePath`: `exception-class.md`. The filter chain: `filter.md`. Side effects: `effects.md`.

## The hierarchy

- `AppUnknownException` (`src/app/exceptions/app.unknown.exception.ts`) keeps HTTP 500 and `EnumAppStatusCodeError.unknown`. Every runtime failure that answers no HTTP request and is no job failure (boot, config parse, decoration time, a logged best-effort failure) is an `AppUnknownException` subclass that names the failure through `description` and allocates no status code: `FirebaseInitializationFailedException`, `AuthJwtConfigInvalidException`, the `*Protected` decorator exceptions (`guards.md`). A failure that answers an HTTP request extends `AppBaseException` with its own member.
- A job failure no subject's exception names, wherever the processor side throws it (processor, use case, service), is a `QueueException` (`src/common/queue/exceptions/queue.exception.ts`), which extends `Error` and carries `message`, `isFatal`, and `rawError` (Messages), or a subclass in the failing module's `exceptions/`. A failure no retry heals is a `QueueUnrecoverableException` or its module subclass (`NotificationEmailDeliveryUnknownException`), which the processor base stops retrying (`queue.md`, Processors).
- A caught error is wrapped, never swallowed: a foreign error (a library, SDK, or runtime error) is wrapped once, at the catch that receives it: `throw new AppUnknownException(err)`, `this.throwUnknownException(err);` in `QueueProcessorBase` (`queue.md`, Processors), or in a use case or service `throw new QueueException(<its own setMessage>, true, err)` or its module subclass. Our own exception (`AppBaseException`, `QueueException`, and their subclasses) passes through unchanged, an `instanceof` guard on each kind its `try` can raise rethrowing it before the wrap (`if (err instanceof AppBaseException) { throw err; }`). A catch that maps the outcome to its own subject keeps its mapping (Who throws), as `QueueProcessorBase` maps a `QueueUnrecoverableException` or `HelperDecryptFailedException` to BullMQ's `UnrecoverableError`. The cause rides in `rawError` and never reaches the response body. A probe or a parse whose answer is the failure (a signature or token verification, a URL or JSON parse) returns `false` or `null` from a binding-less `catch`, and its caller throws the typed exception. A connection check a health indicator calls throws, and the indicator logs the cause and reports `down` (`StorageObjectService.probe`, `AwsSesService.checkConnection`). A best-effort side effect a rule names (an outbox dispatch, `outbox.md`; a job-log line) logs the failure and continues.
- `httpStatus` is the wire status and the filter chain's Sentry switch: it logs at `error` and reports every 5xx on every request, and no other status (a service reporting an operator fault: `logging.md`); a refusal leaves one `warn` (`filter.md`). 500 is an unknown error or a bug we detect (`RequestContextMissingException`, `FeatureFlagNotConfiguredException`); 503 an unreachable dependency: the unavailable exception its kit throws at the call (`DatabaseUnavailableException`, `RedisUnavailableException`, `StorageUnavailableException`, `AwsUnavailableException`, `FirebaseUnavailableException`) or `AuthProviderUnavailableException`, mapped for JWKS by `AuthService.toProviderUnavailableException`, for a social provider by its adapter; 501 a request needing an optional integration whose credentials are unset (`login.md`): `AuthSocialGithubNotConfiguredException`, `AuthSocialGoogleNotConfiguredException`.

## Who throws

- A service throws the typed exception of the subject that failed, never a NestJS `BadRequestException` / `NotFoundException`.
- A repository's catch passes an `AppBaseException` (`DatabaseUnavailableException`) through and maps any other database error through its contract (`repository.md`, Writes). No use-case, service, or processor catch maps a database error. A catch stays where it does more: a retry loop, a job wrapping into `QueueException`, the import job answering a collision (`use-case.md`, Jobs).
- One unavailable exception per kit, shared by its clients (`StorageUnavailableException` for the public and the private disk): any module throws it or passes it on unchanged, unless it maps the outcome to its own subject (the term-policy bulk send's `NotificationEmailDeliveryUnknownException`).
- A guard, a `*Protected` decorator, and a param decorator throw what `guards.md` states.
- A controller catches no `AppBaseException` (the filter chain maps it). What a use case originates: `use-case.md`, Shape.
- `isFatal` (default `false`) decides only the Sentry report; when it reports and how retries run: `queue.md`, Processors.
- `PaginationQueryUtil` and `PaginationFilterUtil` throw only their own `pagination` exceptions.
- Framework `HttpException`s (route 404, throttler 429) are the framework's to throw and `AppHttpFilter`'s to handle.

## Messages

A `QueueException` message is `setMessage('<module>.queue.[<channel>.]error.<descriptor>', { properties })` (channel segment: `i18n.md`), built by its thrower (a use case or service injecting `MessageService`; a processor's `default` through the base's `throwUnknownProcess`: `queue.md`, Processors), never a literal or a template literal.
