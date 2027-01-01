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
    - 'src/modules/*/caches/**'
---

# Config

## Layers

A value has one layer:

- Environment: a secret, or a value that differs between deployments of the same code (a URL, a credential, a log level, a Sentry sample rate).
- Config: a value the code decides, the same in every deployment, that an adopter tunes: a TTL, limit, size, cron, pattern, timeout, a token lifetime, the default language, the timezone, URL versioning.
- Constant: a value whose change breaks a contract (a header name, a metadata or store key, a select, a format regex, a value a library or a specification fixes), and any value read at decoration time, at schema-definition time, or before NestJS exists (`PaginationDefaultMaxPerPage`, `FileSizeInBytes`, `AwsSesRateLimitPerDuration`, `AppBootstrapSentryFlushTimeoutInMs`). The pause a kit service keeps under a provider's rate limit is config (`concurrency.md`, Sequential by design). A bound a schema or a decorator reads stays a constant there: it does not move to config with a runtime check. An adopter-tuned length: `dto.md`, Shape.
- Feature flag: a product feature an operator switches at runtime, its boolean sub-switches, its rollout, and that feature's numeric policy (`feature-flag.md`, Metadata).

## Names

- An environment key is its config path in `UPPER_SNAKE_CASE`, segments and camelCase words joined by `_`: `mfa.totp.encryptionSecret` is `MFA_TOTP_ENCRYPTION_SECRET`, and Sentry has its own `sentry` namespace for `SENTRY_DSN`. A key has one owning path; another config may derive from it (`doc.name` from `APP_NAME`). The config factory spec asserts it for every `AppEnvSchema` key (`testing.md`).
- One vocabulary in both layers: a boolean ends in `enabled`; a list is plural, one key for every accepted value (`MFA_PASSKEY_ORIGINS`); a lifetime is `expiresIn<Unit>`; a count of tries is `maxAttempts`; a placeholder string ends in `Pattern`; an email address ends in `Address`; a root secret is `Secret`; a provider's credentials are `accessKeyId` and `secretAccessKey`, for storage and SES alike; a `Url` key holds a full URL, read as given, never a bare host (`STORAGE_PUBLIC_BASE_URL`).
- A storage key names no provider: `STORAGE_ENDPOINT` and `storage.endpoint`, never `STORAGE_S3_*` or an `s3` config group.
- A key carrying a dependency's own option keeps that option's name (`redis.queue.maxRetriesPerRequest`). Sibling objects of one group that repeat the same key names are flattened so the last segment names its subject (`analytic.fraud.credentialStuffingWindowInMs`, `user.createTimeoutInMs`).

## Files

- `src/configs/<kebab>.config.ts` exports `IConfig<Namespace>` and default-exports `registerAs('<camelNamespace>', ...)`, barreled by `src/configs/index.ts` as `<Namespace>Config` for `ConfigModule.forRoot` (`common.module.ts`, `envFilePath: ['.env']`).
- `AppEnvSchema` (`dto.md`) declares every key a config reads. A new environment variable is the config file and interface, that key, and `.env.example`, which holds `KEY=value` lines and blank lines only: no comment.
- The factory, not module scope, reads `process.env` and parses no schema: required `process.env.X!`, boolean `process.env.X === 'true'`, number `Number(process.env.X!)`, enum narrowed by `as`, list `process.env.X!.split(',')` trimmed and filtered of empty entries (`(process.env.X ?? '')` for an optional one), optional `process.env.X === '' ? null : (process.env.X ?? null)` at each read, no helper.
- `src/main.ts` and `src/migration.ts` hold three statements: the static `import '@instrument'`, a dynamic `import('@bootstrap')`, and the bootstrap call with `.catch(bootstrapFailed)`. No command carries `--import`, and neither entry imports anything else statically. Both entries share `src/bootstrap.ts`; no entry has a bootstrap file of its own.
- `src/instrument.ts` loads `dotenv/config` and calls the `app`, `logger`, and `sentry` config functions on unvalidated env before NestJS.
- A duration key is named for its consumer's unit (`InMs`, `InSeconds`, `InDays`) and built from `ms('<string>')`, divided inside the config file (`ms('7d') / 1000`); no raw number, no call-site arithmetic. A duration computed at request time has no key. A size key is `InBytes` from `bytes('<string>')`.
- A string the project fills through `{placeholder}` tokens (a URL, a cache or lock key, a storage path, a nonce, a dedupe key) is a `*Pattern` config key, never a constant or an enum member, unless read at decoration or schema-definition time or before NestJS exists (Layers); a URL whose host and path the provider fixes (`AuthSocialGithubGrantUrlPattern`) stays a constant or an enum member (`code-style.md`, Literal strings). An emitted URL is full with its own host key, a path a fragment.
- A limit between two config values:
    - `request.throttle.default.limit` stays above `request.throttle.user.limit`, or the per-IP default fires first.
    - `activityLog.retentionInMs`, `session.retentionInMs`, `verification.retentionInMs`, and `forgotPassword.retentionInMs` stay no shorter than `analytic.maxWindowInMs`: admin cards count those rows over that window.
    - `session.loginCacheTtlInMs` stays shorter than `auth.jwt.accessToken.expiresInSeconds`: an expired or idle session keeps passing until its entry's TTL ends.
    - `outbox.retentionInMs` stays longer than every `<namespace>.queue.removeOnCompleteAgeInSeconds` and `removeOnFailAgeInSeconds`, so a job re-run within BullMQ's own retention finds its payload.
- A value a library fixes is a constant in the kit that wraps the library (`FileSniffSizeInBytes`). `request.config.ts` builds the CORS header lists from the header enums (`enum.md`, Where an enum lives), and no config file imports from `@modules`. `REQUEST_CORS_ALLOWED_ORIGINS` lists origins in production: `AppEnvSchema` refuses a `*` entry there and keeps it elsewhere. It refuses `DATABASE_DEBUG_ENABLED=true` in production the same way, requires `APP_HTTP_TRUSTED_PROXIES` there, and refuses no `LOGGER_LEVEL` or `LOGGER_PRETTY_ENABLED` value.
- A credential comes from the environment (deployed: `pnpm vault:pull`) with no literal default. In `.env.example` a required credential and an optional key carry a `<camelCaseShape>` placeholder (`<base64url64Characters>`, `<keyId>`, `<awsAccessKeyId>`, and for storage `<accessKeyId>` and `<secretAccessKey>`), and a required non-secret key carries a real value (`APP_NAME`, `APP_HTTP_PORT`, `MFA_TOTP_ISSUER`, a storage or SES region, a bucket, an `EMAIL_*_ADDRESS`). `generate-secret`, creating the application's env file from it, writes a `<...>` value empty: an optional key stays off until it is filled, and a required credential it does not generate fails the boot until it is. A `DOCKER_` key is Compose's, not application config (`docker.md`). A config interface holds no `Buffer`. A private key the API signs with (`AUTH_JWT_*_PRIVATE_KEY`) is base64 DER, the PEM body without its armor lines, framed by `HelperEncryptionService.derBase64ToPem`.
- `ConfigModule.forRoot` validates `AppEnvSchema` at boot (`validationSchema`, `src/common/common.module.ts`), so an empty or missing required key fails it; the required and optional keys: `dto.md`, the `AppEnvSchema` bullet.
