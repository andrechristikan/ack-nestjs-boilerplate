---
title: Dependencies
description: What the application needs from MongoDB, Redis, AWS S3 and SES, and its optional services (SNS among them), and how each one answers when it is down or unset.
---

# Dependencies

This page explains how the application treats the services it depends on, for a developer who builds on a kit client or operates an instance.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Required: MongoDB and Redis](#required-mongodb-and-redis)
- [Required: AWS S3 and SES](#required-aws-s3-and-ses)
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
    SVC --> ADAPT["Optional adapter<br/>sns, firebase"]
    SVC --> QUEUE["Queue class<br/>enqueue after commit"]
    GUARD["Auth guards and JWT strategies"] --> AUTH["Auth module<br/>JWKS, GitHub, Google calls"]
    KIT -->|reachable| PROVIDER["MongoDB, cache Redis,<br/>S3, SES, SNS, Firebase"]
    ADAPT -->|reachable| PROVIDER
    KIT -->|unreachable| OUTAGE["Unavailable exception<br/>HTTP 503"]
    ADAPT -->|unreachable| OUTAGE
    AUTH -->|unreachable| OUTAGE
    ADAPT -->|credentials unset| UNSET["No-op, or HTTP 501<br/>on a route that needs it"]
    AUTH -->|credentials unset| UNSET
    QUEUE -->|queue Redis unreachable| PENDING["Outbox row stays pending<br/>request answers normally"]
```

- Boot needs MongoDB and both Redis instances. A request needs MongoDB and the cache Redis while the application runs, and a queue Redis outage after boot delays background work only.
- AWS S3 and AWS SES are required: `AppEnvSchema` fails the boot while one of their required keys is missing or empty. Five integrations are optional: SNS, Firebase, Sentry, GitHub sign-in, and Google sign-in.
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

## Required: AWS S3 and SES

Uploads and presigned URLs, term-policy content, and every email (notifications, invites, verification) go through S3 and SES, so both are required kit clients and not optional adapters. `AwsS3Service` and `AwsSesService` have no unset mode: each builds its client in `onModuleInit`. The S3 and SES credentials and regions, both buckets with their two bucket ARNs, and the two sender addresses (`EMAIL_NO_REPLY_ADDRESS`, `EMAIL_SUPPORT_ADDRESS`) are required. The endpoints, the CDN URLs, and `AWS_SES_IDENTITY_ARN` stay optional. SNS, the third AWS client, is an optional adapter ([Optional adapters](#optional-adapters)).

- No client reaches AWS at boot, because `onModuleInit` only builds the client. `AppEnvSchema` checks that each credential key is present, so a random value in each boots the application. Each bucket ARN must have the S3 bucket ARN shape, and each `EMAIL_*_ADDRESS` must be an email address. A template seed, an upload, and an email then fail until the keys of a real AWS account are set.
- Every service returns its own shapes and never an SDK output: an `IAwsS3*`, `IAwsSes*`, or `IAwsSns*` shape from `src/common/aws/interfaces/`, a primitive, a `Buffer`, or nothing. `AwsSesService.send` returns `{ messageId }` and `sendBulk` returns `{ outcomes }`. `AwsSnsService.sendSms` returns `{ messageId }`, and `checkConnection` returns a boolean. `AwsS3Service.getItem` returns an `IAwsS3Item` whose `data` is a `Buffer`.
- The kit maps every SDK error once. A not-found that is the method's answer becomes `null` or `false` (`checkItem`, `getItem`, `getItemBytes`, `getTemplate`, `checkBucket`). Any other client fault (`$fault: 'client'`, such as `Throttling` or `AccessDenied`) becomes `AppUnknownException` (HTTP 500). A client fault is the provider answering and refusing the call: a credential, a permission, a request it rejects, or a rate the caller exceeded. That is no outage, and 503 is for a configured provider that is unreachable.
- Every error that is not an SDK client fault becomes `AwsUnavailableException` (HTTP 503): a server fault and a network error alike.
- A caller's `catch` around a kit call passes the kit's exception through unchanged, so a logged chain and an outbox `lastError` show one wrap (`AppUnknownException 50000 > MessageRejected`). [Wrapping a cause][ref-doc-concept-error-handling-wrapping] has the rule.
- SES allows one template API request per second per account and Region, and the limit is not adjustable. `upsertTemplates` and `deleteTemplates` send their requests in turn and wait `aws.ses.templateIntervalInMs` before every request but the first. An `UpdateTemplate` that finds no template is followed by a `CreateTemplate`, which waits its turn too. `upsertTemplate` (an update, then a create when SES reports the template missing) and `deleteTemplate` send their requests with no wait.
- The `templateEmailNotification` seed always runs against SES, and the `termPolicy` seed has no skip condition on S3: for each term-policy version with no row yet it uploads the content to the private bucket and copies it to the public one, and a version that already has a row uploads nothing. The `awsS3Config` seed has no skip condition either. The key pairs of the running application hold only the permissions it calls, and the two AWS seeds run on a setup pair, each with exactly the actions its seed calls, passed to the one-off seed container: [Setup keys for the seeds][ref-doc-production-setup-keys].

## Token providers

The auth module, a feature module and no kit, fetches the keys that verify a token:

- The access and refresh JWKS URIs verify the application's own tokens. The two JWKS endpoints are also in the third-party health check.
- GitHub sign-in calls GitHub's token, user, and grant endpoints. Google sign-in calls Google's token and revoke endpoints and fetches Google's certificates. Both are optional integrations and answer 501 while unset.
- A JWKS fetch, a GitHub or Google call, or a Google certificate fetch that fails on the network, times out, or answers 5xx or a rate limit throws `AuthProviderUnavailableException` (HTTP 503). `AuthService.toProviderUnavailableException` maps the JWKS case and each social adapter maps its own provider. A code or token that fails verification answers 401.

## Optional adapters

An adapter whose credentials are unset logs one `warn` in `onModuleInit` and stays uninitialized. `isInitialized()` reports its state. Every later call logs its own `warn` and returns an empty result.

- SNS (`AwsSnsService`): `AWS_SNS_ACCESS_KEY_ID`, `AWS_SNS_SECRET_ACCESS_KEY`, and `AWS_SNS_REGION` are all set or all unset. While they are unset, the boot logs one warning, and the SMS job completes with `notification.queue.sms.error.snsNotInitialized` before it sends or stamps anything. `AwsSnsService.sendSms` itself logs a warning and sends nothing if called. A route that sends a code (add a mobile number, an update that changes the destination, and `verification/send`) throws `AwsSnsNotConfiguredException` (HTTP 501) before any write, even inside the resend window.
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

Four system routes, each behind a system API key, report the state of the dependencies:

- The database check covers MongoDB, the cache Redis, and the queue, through the indicators `database`, `redis`, and `queue`. It answers 503 with its normal body while one is down, at `/api/system/health/database`.
- The AWS check covers the public and private S3 buckets, SES, and SNS. The public and the private bucket each have an indicator (`s3PublicBucket`, `s3PrivateBucket`), SES has `ses`, SNS has `sns`, and the indicator of a missing bucket reports `down` with `AWS S3 bucket not found`.
- The third-party check covers Sentry, Firebase, Google, GitHub, and the two JWKS endpoints, through the indicators `sentry`, `firebase`, `google`, `github`, `jwksAccessToken`, and `jwksRefreshToken`.
- The instance check compares memory and disk use with the thresholds of the `health` config, through the indicators `memoryRss`, `memoryHeap`, and `storage`.
- The AWS, third-party, and instance checks answer 200 whatever they report.
- An unset optional integration (SNS, Sentry, Firebase, Google, or GitHub) reports `down` with the message `<name> is not configured`.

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
[ref-doc-concept-error-handling-wrapping]: error-handling.md#wrapping-a-cause
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-production]: ../production.md
[ref-doc-production-setup-keys]: ../production.md#setup-keys-for-the-seeds
[ref-doc-guide-hosted-dependencies]: ../guides/hosted-dependencies.md
[ref-doc-status-codes]: ../reference/status-codes.md
[ref-doc-concept-cache]: cache.md
[ref-doc-concept-queue]: queue.md
