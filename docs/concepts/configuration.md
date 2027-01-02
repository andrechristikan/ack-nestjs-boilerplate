---
title: Configuration
description: How an .env value is validated at boot, grouped into typed config namespaces, and read by the application.
---

# Configuration

A value in `.env` is validated at boot and reaches your code as typed config. Come here before you add a setting or read one in application code.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [From .env to AppEnvSchema](#from-env-to-appenvschema)
- [Config factories](#config-factories)
- [Reading config](#reading-config)
- [Pattern placeholders](#pattern-placeholders)
- [Optional integrations](#optional-integrations)

## Related Documents

- [Configuration Reference][ref-doc-reference-configuration]: every key, default, and environment variable
- [Dependencies][ref-doc-dependencies]: what an unset optional integration does
- [Production][ref-doc-production]: the values a deployed environment sets by hand

## Overview

The diagram shows how the environment reaches the code: the schema validates it at boot, and the factories read it.

```mermaid
flowchart TB
    ENV["Environment<br/>.env and process environment"]
    SCHEMA["AppEnvSchema<br/>validated at boot"]
    FACTORY["Config factories<br/>src/configs, read process.env"]
    SERVICE["ConfigService"]
    CONSUMER["Services, modules, bootstrap"]
    ENV --> SCHEMA
    ENV --> FACTORY
    FACTORY --> SERVICE
    SERVICE --> CONSUMER
```

- The environment holds secrets and values that differ between deployments. `AppEnvSchema` validates every key before a NestJS provider resolves a config value. The one exception is `src/instrument.ts`, which runs before NestJS and calls the `app`, `logger`, and `sentry` factories on the raw environment: [Reading config](#reading-config).
- One factory per concern turns the environment and the values the code fixes into a typed object. `src/configs/index.ts` registers every factory.
- Consumers read the typed object through `ConfigService`.
- A value has one layer:
    - Environment: a secret, or a value that differs between deployments of the same code, such as a URL, a credential, or a log level.
    - Config: a value the code decides and an adopter tunes, such as a TTL, a limit, a cron, a pattern, or a token lifetime.
    - Constant: a value whose change breaks a contract, such as a header name, a store key, or a value a library fixes.
    - Feature flag: a product feature an operator switches at runtime, with its rollout and numeric policy.

## From .env to AppEnvSchema

`ConfigModule.forRoot` loads the factories and validates the environment. This excerpt is from `src/common/common.module.ts`:

```typescript
ConfigModule.forRoot({
    load: configs,
    isGlobal: true,
    cache: true,
    envFilePath: ['.env'],
    expandVariables: false,
    validationSchema: AppEnvSchema,
}),
```

- `.env` is the only file loaded. No `.env.<APP_ENV>` file exists.
- `expandVariables` is `false`, so a `$` inside a value stays literal.
- `src/instrument.ts` loads `.env` into `process.env` through `dotenv/config` before NestJS starts. A variable the process environment already holds is not overwritten.
- `AppEnvSchema` lives in `src/app/dtos/app.env.dto.ts` and declares every key a factory reads.
- A field takes one of these shapes:
    - A boolean is `RequestBooleanStringSchema`: exactly `true` or `false`.
    - An encryption root is `HelperEncryptionSecretSchema`: 64 base64url characters.
    - A port is an integer, and a Sentry sample rate is a number from 0 to 1.
    - A required text value is `z.string().min(1)`.
    - A URL is `z.url()`, or `RequestUrlNoTrailingSlashSchema` where the value takes no trailing slash.
    - A sender address is `RequestEmailSchema`.
    - An enum value is a `z.enum` over its enum, so a typo fails by name.
    - An optional key is an optional-env schema, a `RequestOptionalEnv*Schema` from `src/common/request/validations/request.optional-env.validation.ts` or one an owner declares, such as `AwsOptionalEnvSesIdentityArnSchema`: an absent value and a blank line both parse to `null` in the schema's result, and a set value must meet its format.
- A `superRefine` on the schema adds the rules that span keys: a triggered integration requires its group ([Integration triggers][ref-doc-reference-configuration-triggers]), the passkey origins take fixed shapes, and the deployed-environment rules in [Variables set by hand][ref-doc-production-variables].
- A failed validation stops the boot. The error reaches `bootstrapFailed`, which logs one `fatal` line, reports to Sentry when `SENTRY_DSN` is set, and exits with code 1. `src/migration.ts` runs the same handler for a seed command.

## Config factories

Each `*.config.ts` file in `src/configs/` is one namespace: an `IConfig<Namespace>` interface and a default export `registerAs('<camelNamespace>', ...)`. This excerpt is from `src/configs/database.config.ts`:

```typescript
export default registerAs('database', (): IConfigDatabase => {
    return {
        url: process.env.DATABASE_URL!,
        debugEnabled: process.env.DATABASE_DEBUG_ENABLED === 'true',
        seedTransactionTimeoutInMs: ms('60s'),
        seedBatchSize: 1000,
        serverSelectionTimeoutInMs: ms('5s'),
        connectTimeoutInMs: ms('5s'),
        slowQueryThresholdInMs: ms('500ms'),
    };
});
```

- A factory reads `process.env` directly and parses no schema. The schema's role is validation: NestJS does not write its parsed result back over a key `process.env` already holds, so a factory sees the raw string, and the optional-key read below turns a blank into `null` a second time.
- No file in `src/configs/` imports from `@modules`.
- The read shapes are fixed:
    - A required key is `process.env.KEY!`.
    - An enum is `process.env.KEY` cast to its enum, such as `APP_ENV` as `EnumAppEnvironment`.
    - A boolean is `process.env.KEY === 'true'`.
    - A number is `Number(process.env.KEY!)`.
    - A list is `split(',')`, trimmed, with empty entries filtered out.
    - An optional key is `process.env.KEY === '' ? null : (process.env.KEY ?? null)`, so its interface field is `T | null`.
- An environment key is its config path in upper snake case: `mfa.totp.encryptionSecret` is `MFA_TOTP_ENCRYPTION_SECRET`. One key has one owning path, and another config key may derive from it: `doc.name` and `mfa.passkey.rpName` read `APP_NAME`, which `app.name` owns.
- A key ending in `InMs`, `InSeconds`, `InMinutes`, `InDays`, or `InBytes` names the unit its consumer reads, and the factory builds it from `ms('...')` or `bytes('...')`.
- A new environment variable is the factory field, its interface member, the `AppEnvSchema` key, a line in `.env.example`, and its row in the [Configuration Reference][ref-doc-reference-configuration].
- `src/main.ts` and `src/migration.ts` import `@instrument` first, then import `@bootstrap` dynamically. `bootstrapApplication` writes `process.env.NODE_ENV` from `app.env` and `process.env.TZ` from `app.timezone` once the config is loaded.

## Reading config

- Only `src/configs/` reads `process.env`. `src/instrument.ts` loads `.env` into it, and `src/bootstrap.ts` writes `NODE_ENV` and `TZ`. Every other file injects `ConfigService`.
- A class reads each key once, in its constructor, into a `readonly` field named from the key path, `private` unless another class reads it. This excerpt is from `src/modules/feature-flag/caches/feature-flag.cache.ts`:

```typescript
this.keyPattern = this.configService.get<string>('featureFlag.keyPattern')!;
```

- A module `useFactory`, a queue options factory, the storage disk factory, `bootstrap.ts`, `configure.ts`, and `swagger.ts` read where they build. `OutboxProcessorBase`, which has no constructor, reads `logger.redactMaxDepth` where it uses it.
- `src/instrument.ts` runs before NestJS exists. It imports `dotenv/config` and calls the `app`, `logger`, and `sentry` factories on the unvalidated environment, so Sentry initializes from raw values.

## Pattern placeholders

A config value ending in `Pattern` is a template with `{token}` placeholders: cache and Redis keys, job idempotency keys, object key prefixes and paths, email links, export file names, the OpenAPI JSON URL, the personal workspace name, nonces, and the values a deletion writes over a slug, a personal workspace name, an email, a username, or a mobile number. The consumer fills it where it uses it, through `HelperStringService.fillPattern(pattern, values)`, whatever the number of tokens.

- `fillPattern` scans the pattern once, so a substituted value is never read as a token, and a value containing `$&` or `$1` stays literal.
- A token with no supplied value throws `HelperPatternTokenMissingException` (52202, HTTP 500). The 500 body reads "Something went wrong. Please try again later." and names no token. The missing token is the exception's `token` field, which neither the response body nor the `err` field of the log record carries.

This method from `src/modules/feature-flag/caches/feature-flag.cache.ts` fills the one `{key}` placeholder of `featureFlag.leaseKeyPattern`:

```typescript
private buildFeatureFlagLeaseKey(key: string): string {
    return this.helperStringService.fillPattern(this.leaseKeyPattern, {
        key,
    });
}
```

## Optional integrations

- Object storage is required: the application boots only with the `STORAGE_*` keys set, `STORAGE_ENDPOINT` aside.
- AWS SES is required: the application boots only with the `AWS_SES_*` keys and the two sender addresses set, `AWS_SES_IDENTITY_ARN` and `AWS_SES_ENDPOINT` aside.
- Firebase, GitHub login, Google login, and Sentry are optional, and a blank or absent line leaves one unset.
- The trigger table, and the keys a triggered integration then requires, is in [Integration triggers][ref-doc-reference-configuration-triggers].
- What an unset integration does at runtime is in [Optional adapters][ref-doc-dependencies-optional-adapters].

<!-- REFERENCES -->

[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-dependencies]: dependencies.md
[ref-doc-dependencies-optional-adapters]: dependencies.md#optional-adapters
[ref-doc-production]: ../production.md
[ref-doc-production-variables]: ../production.md#variables-set-by-hand
