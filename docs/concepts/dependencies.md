---
title: Dependencies
description: What the application needs from MongoDB, Redis, object storage and AWS SES, and its optional third-party services, and how each one answers when it is down or unset.
---

# Dependencies

This page explains how the application treats the services it depends on, for a developer who builds on a kit client or operates an instance.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Required: MongoDB and Redis](#required-mongodb-and-redis)
- [Required: object storage and AWS SES](#required-object-storage-and-aws-ses)
- [Token providers](#token-providers)
- [Optional adapters](#optional-adapters)
- [Health checks](#health-checks)

## Related Documents

- [Configuration][ref-doc-concept-configuration]: how the keys of each dependency are validated
- [Configuration Reference][ref-doc-reference-configuration]: the keys, and the integration triggers
- [Production][ref-doc-production]: the Docker and Docker Compose ways, and cloud setup
- [Hosted Dependencies][ref-doc-guide-hosted-dependencies]: running the host application against hosted MongoDB and Redis
- [Status Codes][ref-doc-status-codes]: the numeric code of each exception named here
- [Cache][ref-doc-concept-cache]: the cache Redis client and its entries
- [Queue][ref-doc-concept-queue]: the queue Redis client, the outbox, and BullBoard

## Overview

The diagram shows what each caller reaches and how an outage or an unset credential answers.

```mermaid
flowchart TB
    SVC["Service or use case"] --> KIT["Required kit client<br/>database, cache, aws"]
    SVC --> ADAPT["Optional adapter<br/>firebase"]
    SVC --> QUEUE["Queue class<br/>enqueue after commit"]
    GUARD["Auth guards and JWT strategies"] --> AUTH["Auth module<br/>JWKS, GitHub, Google calls"]
    KIT -->|reachable| PROVIDER["MongoDB, cache Redis,<br/>storage, SES, Firebase"]
    ADAPT -->|reachable| PROVIDER
    KIT -->|unreachable| OUTAGE["Unavailable exception<br/>HTTP 503"]
    ADAPT -->|unreachable| OUTAGE
    AUTH -->|unreachable| OUTAGE
    ADAPT -->|credentials unset| UNSET["No-op, or HTTP 501<br/>on a route that needs it"]
    AUTH -->|credentials unset| UNSET
    QUEUE -->|queue Redis unreachable| PENDING["Outbox row stays pending<br/>request answers normally"]
```

- Boot needs MongoDB and both Redis instances. A request needs MongoDB and the cache Redis while the application runs, and a queue Redis outage after boot delays background work only.
- Object storage and AWS SES are required kits; storage runs on the `local` or the `s3` driver. Four integrations are optional: Firebase, Sentry, GitHub sign-in, and Google sign-in.
- Each kit owns the client of its provider. A call that cannot reach the provider throws that kit's unavailable exception, and the filter chain answers it with HTTP 503. The auth module owns the JWKS fetch and the GitHub and Google calls and throws its own unavailable exception.
- A request that needs an optional integration whose credentials are unset answers 501: the deployment never configured it. A configured integration or kit whose provider does not answer answers 503: the deployment configured it and the provider is unreachable.

## Required: MongoDB and Redis

MongoDB is the source of truth. The cache Redis is a side resource: it never holds the only copy of a value, yet the application needs it to run, so an outage answers 503. Boot connects to all three services.

- Boot connects to MongoDB (`$connect()` then a `ping` command) and to the cache, queue, and queue worker Redis clients. A service that is down at boot stops the boot with a fatal log and exit code 1.
- MongoDB runs as a replica set because transactions need one.
- An instance reaches MongoDB through `DatabaseService`. A statement or a transaction start that times out selecting a server throws `DatabaseUnavailableException` (HTTP 503). The timeouts are `database.serverSelectionTimeoutInMs` and `database.connectTimeoutInMs`.
- The cache Redis holds cache entries and the throttle counters. Every Redis error in `CacheService` or `RequestThrottleStorageService` throws `RedisUnavailableException` (HTTP 503). A cache entry always has a TTL and is never the only copy of a value.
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

## Required: object storage and AWS SES

`ObjectStorageService` stores uploads on two disks, a public one and a private one, and `STORAGE_DRIVER` picks where both live. Every feature runs the same on either driver.

- `s3`: two S3-compatible buckets on one provider. Every instance uses the same buckets, so no file lives on an instance's filesystem.
- `local`: the `public/` and `private/` folders under `STORAGE_LOCAL_ROOT_PATH`, which the API serves itself and signs with `STORAGE_LOCAL_SIGNING_KEY`. With several instances, one shared volume holds the root path.
- `STORAGE_DRIVER` and `STORAGE_PUBLIC_BASE_URL` are always required, and an empty one stops the boot.
- `s3` requires the region, the credentials, both bucket names, and the path-style flag, and its endpoint is optional. `local` requires the root path and the signing key.
- A storage outage answers `StorageServiceUnavailableException` (503).

[File Upload](file-upload.md) explains the signed upload flow.

`AwsSesService` handles email. Its credentials and region and both sender addresses are required; its endpoint and identity ARN are optional. The client is built without a network probe at startup. Methods return `IAwsSes*` shapes, primitives, or nothing. A missing template returns null; other SDK client faults become `AppUnknownException` (500), while server and network faults become `AwsUnavailableException` (503).

The `templateEmailNotification` seed upserts SES templates on a setup identity. Template requests are paced by `aws.ses.templateIntervalInMs`. The term-policy seed writes its content to the public disk. Bucket policy, CORS, and lifecycle settings are deployment-owned: [S3 buckets][ref-doc-production-s3-buckets] holds them.

## Token providers

The auth module, a feature module and no kit, fetches the keys that verify a token:

- The access and refresh JWKS URIs verify the application's own tokens. The two JWKS endpoints are also in the third-party health check.
- GitHub sign-in calls GitHub's token, user, and grant endpoints. Google sign-in calls Google's token and revoke endpoints and fetches Google's certificates. Both are optional integrations and answer 501 while unset.
- A JWKS fetch, a GitHub or Google call, or a Google certificate fetch that fails on the network, times out, or answers 5xx or a rate limit throws `AuthProviderUnavailableException` (HTTP 503). `AuthService.toProviderUnavailableException` maps the JWKS case and each social adapter maps its own provider. A code or token that fails verification answers 401.

## Optional adapters

An adapter whose credentials are unset logs one `warn` in `onModuleInit` and stays uninitialized. `isInitialized()` reports its state. Every later call logs its own `warn` and returns an empty result.

- Firebase (`FirebaseService`): `sendPush` returns `false` and `sendMulticast` returns a failure count equal to the token count and no token lists. The push send step checks `isInitialized()` first and skips the job without a failure or a retry.
- GitHub and Google sign-in: the sign-in route throws `AuthSocialGithubNotConfiguredException` or `AuthSocialGoogleNotConfiguredException` (HTTP 501).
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

No optional adapter and no AWS client checks that its provider is reachable at boot. MongoDB and Redis are the ones that are ([Required: MongoDB and Redis](#required-mongodb-and-redis)). Firebase is the one adapter that parses its credentials at boot: a private key that cannot be normalized or an SDK initialization error fails boot with `FirebasePrivateKeyInvalidException` or `FirebaseInitializationFailedException`. A call to a configured Firebase adapter whose provider does not answer throws `FirebaseUnavailableException` (HTTP 503) when the send of every chunk rejects. A partial rejection returns that chunk's tokens for a retry.

The variables that turn each integration on: [Integration triggers][ref-doc-reference-configuration-triggers].

## Health checks

Five system routes, each behind a system API key, report the state of the dependencies:

- The database check covers MongoDB, the cache Redis, and the queue. It answers 503 with its normal body while one is down, at `/api/system/health/database`.
- The AWS check covers SES.
- The storage check probes the public and the private disk.
- The third-party check covers Sentry, Firebase, Google, GitHub, and the two JWKS endpoints.
- The instance check compares memory and disk use with the thresholds of the `health` config.
- The AWS, storage, third-party, and instance checks answer 200 whatever they report.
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
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-production]: ../production.md
[ref-doc-production-s3-buckets]: ../production.md#s3-buckets
[ref-doc-guide-hosted-dependencies]: ../guides/hosted-dependencies.md
[ref-doc-status-codes]: ../reference/status-codes.md
[ref-doc-concept-cache]: cache.md
[ref-doc-concept-queue]: queue.md
