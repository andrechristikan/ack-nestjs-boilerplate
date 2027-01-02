---
title: Dependencies
description: What the application needs from MongoDB, Redis, object storage, AWS SES, and its optional third-party services, and how each one answers when it is down or unset.
---

# Dependencies

The application leans on outside services, and each one has its own answer for an outage or an unset credential. Read this before you build on a kit client or run an instance.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Required: MongoDB and Redis](#required-mongodb-and-redis)
- [Required: object storage](#required-object-storage)
- [Required: AWS SES](#required-aws-ses)
- [Token providers](#token-providers)
- [Optional adapters](#optional-adapters)
- [Health checks](#health-checks)

## Related Documents

- [Configuration][ref-doc-concept-configuration]: how the keys of each dependency are validated
- [Configuration Reference][ref-doc-reference-configuration]: the keys, and the integration triggers
- [Production][ref-doc-production]: the Docker and Docker Compose ways, and cloud setup
- [Hosted Dependencies Guide][ref-doc-guide-hosted-dependencies]: running the host application against hosted MongoDB and Redis
- [Status Codes Reference][ref-doc-status-codes]: the status code of each exception named here
- [Cache][ref-doc-concept-cache]: the cache Redis client and its entries
- [Queue][ref-doc-concept-queue]: the queue Redis client, the outbox, and BullBoard

## Overview

The diagram shows what each caller reaches and how an outage or an unset credential answers.

```mermaid
flowchart TB
    SVC["Service or use case"] --> KIT["Required kit client<br/>database, cache, storage, aws"]
    SVC --> ADAPT["Optional adapter<br/>firebase"]
    SVC --> QUEUE["Queue class<br/>enqueue after commit"]
    GUARD["Auth guards and JWT strategies"] --> AUTH["Auth module<br/>JWKS, GitHub, Google calls"]
    KIT -->|reachable| PROVIDER["MongoDB, cache Redis,<br/>buckets, SES"]
    ADAPT -->|reachable| FIREBASE["Firebase"]
    KIT -->|unreachable| OUTAGE["Unavailable exception<br/>HTTP 503"]
    ADAPT -->|unreachable| OUTAGE
    AUTH -->|unreachable| OUTAGE
    ADAPT -->|credentials unset| UNSET["No-op, or HTTP 501<br/>on a route that needs it"]
    AUTH -->|credentials unset| UNSET
    QUEUE -->|queue Redis unreachable| PENDING["Outbox row stays pending<br/>request answers normally"]
```

- Boot contacts MongoDB and both Redis instances, and needs the storage and SES keys without contacting those providers. A request needs MongoDB and the cache Redis while the application runs, and a queue Redis outage after boot delays background work only.
- Object storage is required: `AppEnvSchema` fails the boot while one of its required keys is missing or empty.
- AWS SES is required too, and `AppEnvSchema` holds its required keys to the same check.
- Four integrations are optional: Firebase, Sentry, GitHub login, and Google login.
- Each kit owns the client of its provider. A call that cannot reach the provider throws that kit's unavailable exception, which the filter chain answers with HTTP 503, except `FirebaseService.sendPush`, which logs the error and returns `false`. The auth module owns the JWKS fetch and the GitHub and Google calls and throws its own unavailable exception.
- A caller's `catch` around a kit call passes the kit's exception through unchanged, so a logged chain and an outbox `lastError` show one wrap (`AppUnknownException 50000 > MessageRejected`). [Wrapping a cause][ref-doc-concept-error-handling-wrapping] has the rule.
- A request that needs an optional integration whose credentials are unset answers 501: the deployment never configured it. A configured integration or kit whose provider does not answer, or answers with a 5xx, answers 503: the deployment configured it and the provider is unavailable.

## Required: MongoDB and Redis

MongoDB is the source of truth. The cache Redis is a side resource: a cache entry is never the only copy of a value, yet the application needs this Redis to run, so an outage answers 503. Boot connects to MongoDB, the cache Redis, and the queue Redis.

- Boot connects to MongoDB (`$connect()` then a `ping` command) and to the cache, queue, and queue worker Redis clients. A service that is down at boot stops the boot with a fatal log and exit code 1.
- MongoDB runs as a replica set because transactions need one.
- An instance reaches MongoDB through `DatabaseService`. A statement or a transaction start that times out selecting a server throws `DatabaseUnavailableException` (HTTP 503). The timeouts are `database.serverSelectionTimeoutInMs` and `database.connectTimeoutInMs`.
- The cache Redis holds cache entries and the throttle counters. Every Redis error in `CacheService` or `RequestThrottleStorageService` throws `RedisUnavailableException` (HTTP 503). A cache entry always has a TTL.
- The cache client has no offline queue and a command timeout of `redis.commandTimeoutInMs`, so a command fails fast while Redis is down.
- The queue Redis holds BullMQ jobs. A side effect is an outbox row written in the transaction of the action that causes it, and the enqueue follows the commit.
    - A queue Redis outage never fails the request. The failed enqueue logs one `warn` and leaves the outbox row `pending`.
    - The outbox sweep re-dispatches a row that stays `pending` past `outbox.pendingAfterInMs`, so the job runs once the queue Redis is back.

`createCache` in `src/common/redis/factories/redis.client.factory.ts` builds the cache client with the offline queue off and the command timeout set:

```ts
    createCache(): Redis {
        return new Redis(this.cacheUrl, {
            lazyConnect: true,
            enableOfflineQueue: false,
            commandTimeout: this.commandTimeoutInMs,
            connectTimeout: this.connectTimeoutInMs,
            keyPrefix: this.cacheKeyPrefix,
            connectionName: `${this.connectionNamePrefix}:cache`,
        });
    }
```

## Required: object storage

Your stored files (profile photos, term-policy content, import and export CSVs) live in two S3-compatible buckets, the disks `public` and `private`, on AWS S3, Cloudflare R2, or another S3-compatible provider. Storage is a required kit client and not an optional adapter: `StorageObjectService` in `src/common/storage/` has no unset mode. The storage credentials, region, base URL, and both bucket names are required ([Integration triggers][ref-doc-reference-configuration-triggers]). `STORAGE_ENDPOINT` stays optional.

- Boot does not reach the storage provider. `StorageDiskFactory` builds the two disks as the options of the storage module, and a failure while building them stops the boot with `StorageInitializationFailedException`.
- `AppEnvSchema` checks that each credential key is present, so a random value in each boots the application. `STORAGE_PUBLIC_BASE_URL` must be an absolute URL. A seed that writes to a bucket and an upload then fail until the keys of a real account are set.
- A set `STORAGE_ENDPOINT` points the disks at that provider and turns on path-style addressing, for a provider that addresses a bucket in the URL path.
- `StorageObjectService` returns its own shapes and never an SDK output: an `IStorage*` shape from `src/common/storage/interfaces/`, a `Buffer`, or nothing.
- A missing object that is the method's answer becomes `null` (`stat`, `readBytes`, `copy`).
- `StorageErrorUtil` maps every other storage error once:
    - An invalid object key throws `StorageKeyInvalidException` (HTTP 400), and a body of the wrong length throws `StorageSizeInvalidException` (HTTP 422).
    - A provider error with no HTTP status, such as a network failure or a timeout, or with a status of 500 or above and no throttling code, throws `StorageUnavailableException` (HTTP 503).
    - A throttling code is read before the HTTP status, so a throttling answer (`SlowDown`, `Throttling`, `TooManyRequests`) with a 5xx status is `AppUnknownException` (HTTP 500), like any provider answer below 500. The provider answered and refused the call: a credential, a permission, a request it rejects, or a rate the caller exceeded. That is no outage: 503 is for a configured provider that does not answer, or answers with a 5xx, throttling aside.
- The `termPolicy` seed has no skip condition on storage: for each term-policy version with no row yet it stores the content on the private disk, copies it to the public disk, and deletes the private copy, and a version that already has a row uploads nothing. It runs on the runtime storage keys.

## Required: AWS SES

Every email your application sends (notifications, invites, verification) goes through AWS SES. SES is a required kit client and not an optional adapter: `AwsSesService` in `src/common/aws/` has no unset mode. The SES credentials and region and the two sender addresses (`EMAIL_NO_REPLY_ADDRESS`, `EMAIL_SUPPORT_ADDRESS`) are required ([Integration triggers][ref-doc-reference-configuration-triggers]). `AWS_SES_IDENTITY_ARN` and `AWS_SES_ENDPOINT` stay optional.

- Boot does not reach SES. `AwsSesService` builds its client in `onModuleInit`.
- `AppEnvSchema` checks that each credential key is present, so a random value in each boots the application. Each `EMAIL_*_ADDRESS` must be an email address. An email then fails until the keys of a real account are set.
- `AwsSesService` returns its own shapes and never an SDK output: `send` returns `{ messageId }` and `sendBulk` returns `{ outcomes }`.
- A missing SES template becomes `null` (`getTemplate`).
- `AwsSesService` maps every other SES error: a client fault (`$fault: 'client'`, such as `Throttling` or `AccessDenied`) becomes `AppUnknownException` (HTTP 500), and every other error, a server fault and a network error alike, becomes `AwsUnavailableException` (HTTP 503).
- SES allows one template API request per second per account and Region, and the limit is not adjustable. `upsertTemplates` and `deleteTemplates` send their requests in turn and wait `aws.ses.templateIntervalInMs` before every request but the first. An `UpdateTemplate` that finds no template is followed by a `CreateTemplate`, which waits its turn too. `upsertTemplate` (an update, then a create when SES reports the template missing) and `deleteTemplate` send their requests with no wait.
- The `templateEmailNotification` seed has no skip condition on SES. It runs on a setup key pair passed to the one-off seed container: [Setup keys for the seeds][ref-doc-production-setup-keys].

## Token providers

The auth module, a feature module and no kit, calls the JWKS URLs to verify tokens, and GitHub and Google to run the social logins:

- The access and refresh JWKS URIs verify the application's own tokens. The two JWKS endpoints are also in the third-party health check.
- GitHub login calls GitHub's token, user, and grant endpoints. Google login calls Google's token and revoke endpoints and fetches Google's certificates. Both are optional integrations and answer 501 while unset.
- Each GitHub and Google call, the certificate fetch included, takes `auth.social.timeoutInMs`, refuses a redirect, and is not retried ([Social login and its nonce][ref-doc-concept-authentication-social]).
- A JWKS fetch, a GitHub or Google call, or a Google certificate fetch that fails on the network, times out, or answers 5xx or a rate limit throws `AuthProviderUnavailableException` (HTTP 503). `AuthService.toProviderUnavailableException` maps the JWKS case and each social adapter maps its own provider. A code or token that fails verification answers 401.

## Optional adapters

`FirebaseService` with unset credentials logs one `warn` in `onModuleInit` and stays uninitialized. `isInitialized()` reports its state, and every later send logs its own `warn` and returns an empty result. The GitHub and Google adapters hold no initialized state: they answer 501 when asked.

- Firebase (`FirebaseService`): `sendPush` returns `false` and `sendMulticast` returns a failure count equal to the token count and no token lists. The push send step checks `isInitialized()` first and skips the job without a failure or a retry.
- GitHub and Google login: with credentials unset, the login route throws `AuthSocialGithubNotConfiguredException` or `AuthSocialGoogleNotConfiguredException` (HTTP 501).
- Sentry: `src/instrument.ts` initializes Sentry only when `SENTRY_DSN` is set, and `SentryService` calls send nothing without it.

`sendPush` in `src/common/firebase/services/firebase.service.ts` shows the empty result of an uninitialized adapter:

```ts
    async sendPush(
        token: string,
        payload: IFirebasePushPayload
    ): Promise<boolean> {
        const isInitialized = this.isInitialized();
        if (!isInitialized) {
            this.logger.warn('Firebase not initialized, skipping push');

            return false;
        }
        // ...
```

No optional adapter, no storage client, and no SES client checks that its provider is reachable at boot. Boot checks MongoDB and Redis alone ([Required: MongoDB and Redis](#required-mongodb-and-redis)). Firebase is the one adapter that parses its credentials at boot: a private key that cannot be normalized or an SDK initialization error fails boot with `FirebasePrivateKeyInvalidException` or `FirebaseInitializationFailedException`. `sendMulticast` on a configured adapter throws `FirebaseUnavailableException` (HTTP 503) when the send of every chunk rejects, and a partial rejection returns the tokens of the rejected chunks for a retry. `sendPush` logs a send error and returns `false`.

The variables that turn each integration on: [Integration triggers][ref-doc-reference-configuration-triggers].

## Health checks

Five system routes, each behind a system API key, report the state of the dependencies:

- The database check covers MongoDB, the cache Redis, and the queue, through the indicators `database`, `redis`, and `queue`. It answers 503 while one is down, at `/api/system/health/database`. A down queue Redis leaves the normal body, which names the failing indicator. A down cache Redis answers with the `RedisUnavailableException` envelope before any indicator runs, because the global throttle guard reads that Redis. A down MongoDB leaves the normal body while the API key is cached, and answers with the `DatabaseUnavailableException` envelope otherwise.
- The storage check covers the two buckets, through the indicators `storagePublic` and `storagePrivate`, at `/api/system/health/storage`. Each indicator lists one object of its disk within `storage.probeTimeoutInMs` and reports `down` with `Object storage check failed` when the call fails or the time runs out.
- The AWS check covers SES alone, through the indicator `ses`, at `/api/system/health/aws`. The indicator calls `GetSendQuota` and reports `down` with `AWS SES connection failed` when the call fails.
- The third-party check covers Sentry, Firebase, Google, GitHub, and the two JWKS endpoints, through the indicators `sentry`, `firebase`, `google`, `github`, `jwksAccessToken`, and `jwksRefreshToken`.
- The instance check compares memory and disk use with the thresholds of the `health` config, through the indicators `memoryRss`, `memoryHeap`, and `storage`. Its `storage` indicator measures the local disk of the host and checks no bucket.
- The storage, AWS, third-party, and instance checks answer 200 whatever they report.
- An unset optional integration (Sentry, Firebase, Google, or GitHub) reports `down` with the message `<name> is not configured`.

`checkDatabase` in `src/modules/health/services/health.service.ts` lists the indicators of the database check:

```ts
    async checkDatabase(): Promise<HealthCheckResult> {
        return this.check([
            () =>
                this.healthDatabaseIndicator.isHealthy(
                    EnumHealthIndicatorKey.database
                ),
            () =>
                this.healthRedisIndicator.isHealthy(
                    EnumHealthIndicatorKey.redis
                ),
            () =>
                this.healthQueueIndicator.isHealthy(
                    EnumHealthIndicatorKey.queue
                ),
        ]);
    }
```

<!-- REFERENCES -->

[ref-doc-concept-configuration]: configuration.md
[ref-doc-concept-authentication-social]: authentication.md#social-login-and-its-nonce
[ref-doc-concept-error-handling-wrapping]: error-handling.md#wrapping-a-cause
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-production]: ../production.md
[ref-doc-production-setup-keys]: ../production.md#setup-keys-for-the-seeds
[ref-doc-guide-hosted-dependencies]: ../guides/hosted-dependencies.md
[ref-doc-status-codes]: ../reference/status-codes.md
[ref-doc-concept-cache]: cache.md
[ref-doc-concept-queue]: queue.md
