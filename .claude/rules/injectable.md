---
paths:
    - 'src/**'
---

# Injectable classes and config

## NestJS idiomatic

Hand-rolling what Nest provides is a defect: no service locator, no manual `new` of an injectable, no bare `@UseGuards` where a `@<Feature>Protected()` exists. Exceptions: `ClsServiceManager.getClsService()` in a `createParamDecorator` factory, the per-class `new Logger(ClassName.name)` (Logger), and `ModuleRef.get(...)` in `OutboxService` (`outbox.md`, Dispatch).

An outbound HTTP call goes through `HttpClient` from `@nestjs/http-client`, never global `fetch`, `axios`, `@nestjs/axios`, or an OAuth package sending its own requests; every client sets `redirect: 'error'` and a `timeout`.

## Constructors and fields

- Every constructor parameter is a parameter property, never plain, never `public`; `QueueWorkerBase` alone takes plain parameters, because BullMQ's `Worker` holds public `name` and `opts` and `@nestjs/bullmq` constructs it positionally. `QueueProcessorBase` alone takes property injection, `@Inject(<Class>) protected readonly <field>: <Class>` for its five kit services, `ConfigService` the fifth.
- In an exception (`*.exception.ts`), each is bare `readonly` (`constructor(readonly period: number)`), and `override readonly` where it redeclares a base member (`constructor(override readonly rawError: unknown = null)` in `ActivityLogContractInvalidException`).
- Elsewhere, `private readonly` by default; `protected readonly` for a value forwarded to `super(...)` or a member a subclass reads (`configService` on the two JWT strategies), and `protected override readonly` where it redeclares a base member (`queue` on a `QueueBase` subclass, `options`, `storageService`, and `reflector` on `RequestThrottleDefaultGuard`).
- Values forwarded to `super(...)` come first, in `super`'s order, then the injected collaborators.
- A field assigned in the constructor is `private readonly`; one another class reads is a `readonly` field, never a parameter property (`DatabaseService.client`).
- The one mutable field is a third-party client an `onModuleInit` adapter creates: `AwsS3Service.s3Client`, `AwsSesService.sesClient`, `FirebaseService.app`, `FirebaseService.messaging`; and the static `QueueWorkerBase.connection`, which `QueueWorkerFactory` sets.

## Logger

- One `private readonly logger = new Logger(ClassName.name)` per class, never module-level (`MigrationSeedBase` names its own `baseLogger`, beside a subclass's `logger`); `error`, a `warn` that carries a caught error, and a line that carries fields are object-first (`this.logger.error(error, 'context')`, `this.logger.warn({ key, err: error }, 'context')`, `this.logger.warn({ statusCode }, 'context')`), the rest message-first.

## Config

- A `ConfigService.get<T>('namespace.key')` read names `T` and runs once, into a `private readonly` constructor field. A module `useFactory`, a queue options factory, a `super(...)` argument, `bootstrap.ts`, `configure.ts`, and `swagger.ts` read where they build; `QueueProcessorBase`, having no constructor, reads where it uses the value.
- A field or a local holding a config value takes its name from the path, and no other word:
    - the last segment, whole (`cacheTtlInMs` for `auth.xApiKey.cacheTtlInMs`);
    - an earlier segment only where the bare last segment is a generic word that names no subject on its own (`name`, `url`, `env`, `length`, `count`, `prefix`, `role`, `user`: `appName` for `app.name`, `throttleUser` for `request.throttle.user`), or where the class holds the same key of two connections or integrations (`cacheUrl` and `queueUrl` for `redis.cache.url` and `redis.queue.url`, `s3Public` for `aws.s3.public`); sibling objects repeating key names are flattened (`config.md`, Names);
    - a leading word of the last segment drops only when it repeats the class name (`backoffDelayInMs` for `notification.queue.emailBackoffDelayInMs` in `NotificationEmailQueueFactory`).
- A TTL, an outbound HTTP timeout, a retry or backoff count, size threshold, chunk size, cron pattern, rate limit, unique-value retry budget (`*MaxAttempts`), or idempotency key pattern (`<namespace>.idempotencyKey.<name>Pattern`, `effects.md`) is a camelCase config key, never a literal or bare `const` outside `src/configs/`; constants and flag metadata: `config.md`, Layers.
