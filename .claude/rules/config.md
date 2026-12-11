---
paths:
    - 'src/configs/**'
    - '.env.example'
    - 'src/app/dtos/app.env.dto.ts'
    - 'src/main.ts'
    - 'src/migration.ts'
    - 'src/bootstrap.ts'
    - 'src/configure.ts'
    - 'src/swagger.ts'
    - 'src/instrument.ts'
    - 'src/common/common.module.ts'
    - 'src/common/logger/**'
    - 'src/common/cache/**'
    - 'src/common/redis/**'
    - 'src/common/aws/**'
    - 'src/common/storage/**'
    - 'src/common/firebase/**'
    - 'src/modules/health/indicators/**'
    - 'src/modules/health/use-cases/**'
    - 'src/modules/*/caches/**'
---

# Config

## Layers

A value has one layer:

- Environment: a secret, or a value that differs between deployments of the same code (a URL, a credential, a log level, a Sentry sample rate).
- Config: a value the code decides, the same in every deployment, that an adopter tunes: a TTL, limit, size, cron, pattern, timeout, a token lifetime, the default language, the timezone, URL versioning.
- Constant: a value whose change breaks a contract (a header name, a metadata or store key, a select, a format regex, a value a library or a specification fixes), and any value read at decoration time, at schema-definition time, or before Nest exists (`PaginationDefaultMaxPerPage`, `FileSizeInBytes`, `AwsSesRateLimitPerDuration`, `AppBootstrapSentryFlushTimeoutInMs`). The pause a kit service keeps under a provider's rate limit is config (`concurrency.md`, Sequential by design). A bound a schema or a decorator reads stays a constant there: it does not move to config with a runtime check, and neither a schema nor a decorator imports a config function. An adopter-tuned length: `dto.md`, Shape.
- Feature flag: a product feature an operator switches at runtime, its boolean sub-switches, its rollout, and that feature's numeric policy (`feature-flag.md`, Metadata).

## Names

- An environment key is its config path in `UPPER_SNAKE_CASE`, segments and camelCase words joined by `_`: `mfa.totp.encryptionSecret` is `MFA_TOTP_ENCRYPTION_SECRET`, and Sentry has its own `sentry` namespace for `SENTRY_DSN`. A key has one owning path; another config may derive from it (`doc.name` from `APP_NAME`). The config factory spec asserts it for every `AppEnvSchema` key (`testing.md`).
- One vocabulary in both layers: a boolean ends in `enabled`; a list is plural, one key for every accepted value (`MFA_PASSKEY_ORIGINS`); a lifetime is `expiresIn<Unit>`; a count of tries is `maxAttempts`; a placeholder string ends in `Pattern`; an e-mail address ends in `Address`; a root secret is `Secret`; AWS credentials are `accessKeyId` and `secretAccessKey`; a `Url` key holds a full URL, read as given, never a bare host (`STORAGE_PUBLIC_BASE_URL`).
- A key carrying a dependency's own option keeps that option's name (`redis.queue.maxRetriesPerRequest`). Sibling objects of one group that repeat the same key names are flattened so the last segment names its subject (`analytic.fraud.credentialStuffingWindowInMs`, `user.createTimeoutInMs`).

## Files

- `src/configs/<kebab>.config.ts` exports `IConfig<Namespace>` and default-exports `registerAs('<camelNamespace>', ...)`, barreled by `src/configs/index.ts` as `<Namespace>Config` for `ConfigModule.forRoot` (`common.module.ts`, `envFilePath: ['.env']`).
- `AppEnvSchema` (`dto.md`) declares every key a config reads. A new env var is the config file and interface, that key, and `.env.example`, which holds `KEY=value` lines and blank lines only: no comment.
- The factory, not module scope, reads `process.env` and parses no schema: required `process.env.X!`, boolean `process.env.X === 'true'`, number `Number(process.env.X!)`, enum narrowed by `as`, list `process.env.X!.split(',')` trimmed and filtered of empty entries (`(process.env.X ?? '')` for an optional one), optional `process.env.X === '' ? null : (process.env.X ?? null)` at each read, no helper.
- `src/main.ts` and `src/migration.ts` hold three statements: the static `import '@instrument'`, a dynamic `import('@bootstrap')`, and the bootstrap call with `.catch(bootstrapFailed)`. No command carries `--import`, and neither entry imports anything else statically.
- `src/instrument.ts` loads `dotenv/config` and calls the `app`, `logger`, and `sentry` config functions on unvalidated env before Nest.
- A duration key is named for its consumer's unit (`InMs`, `InSeconds`, `InDays`) and built from `ms('<string>')`, divided inside the config file (`ms('7d') / 1000`); no raw number, no call-site arithmetic. A duration computed at request time has no key. A size key is `InBytes` from `bytes('<string>')`.
- A string the project fills through `{placeholder}` tokens (a URL, a cache or lock key, a storage path, a nonce, a dedupe key) is a `*Pattern` config key, never a constant or an enum member, unless read at decoration or schema-definition time or before Nest exists (Layers); a URL whose host and path the provider fixes (`AuthSocialGithubGrantUrlPattern`) stays a constant or an enum member (`code-style.md`, Literal strings). An emitted URL is full with its own host key, a path a fragment.
- `request.throttle.default.limit` stays above `request.throttle.user.limit`, or the per-IP default fires first.
- A value a library fixes is a constant in the kit that wraps the library (`FileSniffSizeInBytes`); a header name is a member of its module's `Enum<Module>Header` (a module with one header: a `<Module>[<Concern>]HeaderName` constant), declared in `src/common/` when the kit reads it. `request.config.ts` builds the CORS header lists from those members and constants, the one config importing from `@modules`. `REQUEST_CORS_ALLOWED_ORIGINS` lists origins in production: `AppEnvSchema` refuses a `*` entry there and keeps it elsewhere. It refuses `DATABASE_DEBUG_ENABLED=true` in production the same way, requires `APP_HTTP_TRUSTED_PROXIES` there, and refuses no `LOGGER_LEVEL` or `LOGGER_PRETTY_ENABLED` value.
- A credential comes from the environment (deployed: `pnpm vault:pull`) with no literal default. In `.env.example` a credential and an optional key carry a `<camelCaseShape>` placeholder (`<base64url64Characters>`, `<keyId>`, `<awsAccessKeyId>`), and a required non-secret key carries a real value (`APP_NAME`, `APP_HTTP_PORT`, `MFA_TOTP_ISSUER`, an `EMAIL_*_ADDRESS`). It selects `STORAGE_DRIVER=s3`, so the `s3` keys carry real non-secret values (the public base URL, the region, both buckets) and the `local` keys placeholders. `generate-secret`, creating the app env file from it, writes a `<...>` value empty: an optional key stays off until it is filled, and a required key it does not generate fails the boot until it is; it generates `STORAGE_LOCAL_SIGNING_KEY` as it generates `APP_ENCRYPTION_SECRET`. A `DOCKER_` key is Compose's, not application config (`docker.md`). A config interface holds no `Buffer`. A private key the API signs with (`AUTH_JWT_*_PRIVATE_KEY`) is base64 DER, the PEM body without its armor lines, framed by `HelperEncryptionService.derBase64ToPem`.
- `ConfigModule.forRoot` validates `AppEnvSchema` at boot, so an empty or missing required key fails it. SES credentials, region, and both `EMAIL_*_ADDRESS` keys are required; its endpoint and identity ARN stay optional. Storage requires `STORAGE_DRIVER` (`local` or `s3`) and its public base URL, then the selected driver's keys through the `AppEnvSchema` `superRefine`: `local` its root path and `STORAGE_LOCAL_SIGNING_KEY`, a secret of its own of at least 32 characters, derived from no other secret; `s3` its path-style flag, region, credentials, and both buckets, its endpoint optional. The other driver's keys are optional, an empty value unset. Storage health probes both disks.
- An optional adapter (`FirebaseService`) with unset credentials logs one `warn` in `onModuleInit` and stays uninitialized (`isInitialized()`): each method warns and returns an empty result. Firebase set but broken fails boot. An optional integration's health indicator reports `down` with `'<Name> is not configured'` when unset.
- An adapter never checks reachability at boot. `FirebaseService` throws `FirebaseUnavailableException` when the `sendEachForMulticast` call of every chunk rejects.
- `AwsSesService` and `ObjectStorageService` (through `StorageErrorUtil`) map every provider error once, inside their kit: a not-found that is the method's own answer becomes its result (`null` or `false`); a storage fault the kit names (an invalid key, a body length, an invalid signed request) its own storage exception; any other client fault (`Throttling`, `SlowDown`, `AccessDenied`, `InvalidClientTokenId`, an upstream 4xx) or a storage error the kit does not name `AppUnknownException`; and a server or network fault the kit's unavailable exception (`AwsUnavailableException`, `StorageServiceUnavailableException`). Each method returns a named application shape, a primitive, or `void`, never a provider output or its `$metadata`. A caller reads no provider output field (`Status`, `MessageId`, `TemplatesMetadata`) and matches no provider error.
- `/system/health/database` answers 503 while MongoDB, the cache Redis, or the queue is down, with the body its 200 carries; `/aws`, `/storage`, `/third-party`, and `/instance` answer 200. `HealthRedisIndicator` reports `down` while Redis is unreachable.
