---
paths:
    - 'src/**'
---

# Injectable classes and config

## NestJS idiomatic

Hand-rolling what NestJS provides is a defect: no service locator, no manual `new` of an injectable. Exceptions: `ClsServiceManager.getClsService()` in a `createParamDecorator` factory, the per-class `new Logger(ClassName.name)` (Logger), and `ModuleRef.get(...)` in `OutboxService` (`outbox.md`, Dispatch).

An outbound HTTP call goes through `HttpClient` from `@nestjs/http-client`, never an OAuth package sending its own requests; every client sets `redirect: 'error'` and a `timeout`. The `OAuth2Client` of `AuthSocialGoogleService`, whose `google-auth-library` fetches Google's certificates itself, takes `timeout` from `auth.social.timeoutInMs` and `redirect: 'error'`, with its retries off (`retryConfig: { retry: 0 }`), because a retry carries the wait past the request timeout. The JWKS client of `passportJwtSecret` in both JWT strategies sends its own requests too: it takes `timeout` from `auth.jwks.timeoutInMs` and follows no redirect.

## Constructors and fields

The bullets bind every class but an exception (`*.exception.ts`), whose constructor parameters are bare `readonly` parameter properties (`ts/exception` in `eslint.config.mjs`).

- `QueueWorkerBase` alone takes plain constructor parameters, because BullMQ's `Worker` holds public `name` and `opts` and `@nestjs/bullmq` constructs it positionally. `OutboxProcessorBase` alone takes property injection, `@Inject(<Class>) protected readonly <field>: <Class>` for its four kit services, `ConfigService` the fourth.
- `private readonly` by default; `protected readonly` for a value forwarded to `super(...)` or a member a subclass reads (`configService` on the two JWT strategies).
- Values forwarded to `super(...)` come first, in `super`'s order, then the injected collaborators.
- A field another class reads is a `readonly` field (`DatabaseService.client`).
- The one mutable field is a third-party client an `onModuleInit` adapter creates: `AwsSesService.sesClient`, `FirebaseService.app`, `FirebaseService.messaging`; and the static `QueueWorkerBase.connection`, which `QueueWorkerFactory` sets.

## Logger

- One `private readonly logger = new Logger(ClassName.name)` per class (`MigrationSeedBase` names its own `baseLogger`, beside a subclass's `logger`); `error`, a `warn` that carries a caught error, and a line that carries fields are object-first (`this.logger.error(error, 'context')`, `this.logger.warn({ key, err: error }, 'context')`, `this.logger.warn({ statusCode }, 'context')`), the rest message-first.

## Config

- A `ConfigService.get<T>('namespace.key')` read names `T` and runs once, into a `private readonly` constructor field. A module `useFactory`, a queue options factory, a `super(...)` argument, `bootstrap.ts`, `configure.ts`, and `swagger.ts` read where they build; `OutboxProcessorBase`, having no constructor, reads where it uses the value.
- A field or a local holding a config value takes its name from the path, and no other word:
    - the last segment, whole (`cacheTtlInMs` for `auth.xApiKey.cacheTtlInMs`);
    - an earlier segment only where the bare last segment is a generic word that names no subject on its own (`name`, `url`, `env`, `length`, `count`, `prefix`, `role`, `user`: `appName` for `app.name`, `throttleUser` for `request.throttle.user`), or where the class holds the same key of two connections or integrations (`cacheUrl` and `queueUrl` for `redis.cache.url` and `redis.queue.url`); sibling objects repeating key names are flattened (`config.md`, Names);
    - a leading word of the last segment drops only when it repeats the class name (`backoffDelayInMs` for `notification.queue.emailBackoffDelayInMs` in `NotificationEmailQueueFactory`).
- A value an adopter tunes is a camelCase config key, never a literal or bare `const` outside `src/configs/`; its layer, constants and flag metadata included: `config.md`, Layers. A unique-value retry budget is `*MaxAttempts`, an idempotency key pattern `<namespace>.idempotencyKey.<name>Pattern` (`effects.md`).
