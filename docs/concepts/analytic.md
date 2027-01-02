---
title: Analytic
description: How the analytic module answers read-only metrics, fraud and anomaly reports from live statements and background snapshots, and how it caches summaries, counts, and groups and which metrics read activity-log rows.
---

# Analytic

The `analytic` module answers read-only metrics, fraud reports, and anomaly reports. Read on when you add a metric, change a detection threshold, or want to know where a number comes from.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Live metrics and snapshots](#live-metrics-and-snapshots)
- [Caching and thresholds](#caching-and-thresholds)
- [Metrics fed by the activity log](#metrics-fed-by-the-activity-log)

## Related Documents

- [Activity Log][ref-doc-concept-activity-log]: the entries several metrics count
- [Policies and CASL abilities][ref-doc-concept-authorization]: the `analytic` policy subject on the admin routes
- [Workspace][ref-doc-concept-workspace]: the workspace guard on the workspace routes
- [Cache][ref-doc-concept-cache]: the read-through the metric results use
- [Queue][ref-doc-concept-queue]: the scheduler behind the snapshot refresh
- [Database][ref-doc-concept-database]: the read-only repositories and the `AnalyticSnapshot` models
- [Activity Log Reference][ref-doc-reference-activity-log]: the actions the metrics count
- [Configuration Reference: analytic][ref-doc-reference-configuration-analytic]: the `analytic` keys
- [Status Codes Reference: `analytic`][ref-doc-reference-status-codes-analytic]: the status code and message of `AnalyticInvalidDateRangeException`

## Overview

The diagram shows how a route reaches a metric. An area service answers it live from the read-only repositories, reads it through the cache, or loads it from a snapshot. The `AnalyticQueue` refresh job has `AnalyticProcessRefreshSnapshotUseCase` collect each generated signal from the area services into that snapshot.

```mermaid
flowchart TB
    RT["Admin and workspace routes"] --> SV["Analytic area services"]
    QS["AnalyticQueue<br/>refresh scheduler"] --> PR["AnalyticProcessRefreshSnapshotUseCase"]
    PR -->|each signal| SV
    SV <-->|summaries, counts, groups| CH["AnalyticCache<br/>cache Redis"]
    SV -->|live statements| RP["Analytic repositories<br/>one statement per metric"]
    SV <-->|snapshot write and read| SN[("Snapshot header<br/>and items")]
    RP --> ML["Owner-module data<br/>and activity-log rows"]
```

- Analytic exposes read-only metrics. A platform admin gets dashboard numbers, anomaly and fraud reports, and risk scores across the platform. A workspace admin gets the summary, the invite funnel, the join outcomes, and the member roles of the workspace named in `x-workspace-id`. The member roles are the live count of that workspace's members per role, apart from the `workspaceMembership` snapshot, the member counts per workspace across the platform.
- Fraud and anomaly routes only report. They return counts, lists, and risk scores, and they never block a user, revoke a session, or change a credential.
- The anomaly area holds impossible travel, login spike by IP, failed-login spike, and device proliferation. The fraud area holds credential stuffing, account takeover, mass sign-up (`massRegistration`), password-reset enumeration, shared fingerprint, session after admin, forgot-password token abuse, and the risk score.
- The module reads every feature's models in its own read-only repositories. An area is the first route segment (`user`, `auth`, `device`, `api-key`, `term-policy`, `workspace`, `project`, `notification`, `fraud`, `anomaly`), and each has one service and one repository. A service injects its own repositories, services, utils, and caches, and `FeatureFlagService`, never another module's repository and never a queue class. Only the snapshot repository writes.
- The `api-key` area counts active, expired, and inactive keys and skips soft-deleted ones ([API Key: Soft delete][ref-doc-concept-api-key-soft-delete]).
- An admin route needs `@RoleProtected()` for an admin role and the `analytic` `read` policy. A workspace route needs the workspace guard for an `admin` and the `workspace` flag, and no policy.
- A metric is one statement: one builder statement when it computes the whole result, otherwise one `aggregateRaw` pipeline. A paged builder list runs the pagination kit's `count` and `findMany` pair. A pipeline's stages sit in the repository method that runs it. Stages that two pipelines of one repository share sit in a private method, and stages that two repositories share sit in `AnalyticPipelineUtil`. A repository parses each pipeline result with a zod schema into a named shape.
- An unfiltered count grouped by an enum column that an index opens on is a pipeline too, because the builder's `groupBy` reads each document. Its `$match` names every member of the enum. `AnalyticDeviceRepository.groupPlatform` counts devices by `platform` this way.

## Live metrics and snapshots

A result is either answered on request or generated in the background. Every result outside the eight generated signals is answered on request.

- On request: the statement runs when the route is called, and it has one of these shapes:
    - an index bounds it to a short window or to rare events
    - it counts or groups one collection that an index serves, whole or within a window
    - it joins from a parent set that a filter bounds, and only counts the rows that an indexed lookup key matches
- Generated: the statement is a pipeline too heavy for a request, so the `analytic` queue's refresh job computes it into `AnalyticSnapshot` and `AnalyticSnapshotItem`. It has one of these shapes:
    - over a whole live population, it joins, windows, or buckets per user, and groups or sorts by a per-user value
    - it groups a whole collection with no bounding window, and sorts and pages the groups
    - over a whole live population, it joins per row
- An on-request summary, count, or group is read through the cache. The workspace activity volume list, a paged group over the client's date range, caches each page with the dashboard TTL. Every other paged list runs uncached.

The generated signals are `impossibleTravel`, `deviceProliferation`, `sharedFingerprint`, `riskScore`, `concurrentSessions`, `devicePerUser`, `workspaceMembership`, and `mfaAdoption` (`EnumAnalyticSnapshotSignal`).

- `AnalyticQueue` declares one scheduler per signal. Each runs every `analytic.snapshot.refreshIntervalInMs` and at once when a boot creates or changes its scheduler or finds it with no pending run, and a tick is the `refreshSnapshot` job with the signal as its payload. A scheduler has no outbox row ([Queue][ref-doc-concept-queue]).
- `AnalyticProcessRefreshSnapshotUseCase` switches on the signal, calls the owning analytic service to compute it, and hands the result to `AnalyticSnapshotService`.
- A signal with items goes through `replace` (the five signals other than the three below): it writes the run's items in batches of `analytic.snapshot.writeBatchSize` under a new run id, swaps the signal's header to that run, and then deletes the items of earlier runs. A signal whose result is a fixed set of named values goes through `replaceHeader` and writes no item: `concurrentSessions`, `devicePerUser`, and `mfaAdoption`.
- No transaction spans a run. A header write that fails rejects the job, and the retry heals it.
- A list reader loads the header and its run's items in one pipeline, and a summary reads the header alone. Both read from MongoDB with no cache in front. The client sends no window or date range, because the window is the configured one.
- A generated route answers `computedAt`. Before the first run a summary and the per-user risk score answer it as `null`, and a list's metadata omits the key.
- Before the first run, a generated anomaly or fraud summary answers `count` 0 with `windowStart` and `windowEnd` as `null`. The impossible-travel and device-proliferation summaries still answer `metadata`, with the configured thresholds, and `avg` and `stdDev` as 0 for device proliferation.
- An on-request signal whose window is fixed in config also takes no window from the client. The login spike by IP answers that window as `windowStart` and `windowEnd` and `computedAt` as `null`. The failed-login spike has no window and answers all three as `null`.

`AnalyticQueue.schedulers` in `src/modules/analytic/queues/analytic.queue.ts` declares the refresh scheduler of every signal, each with the signal as its job payload:

```typescript
    protected override schedulers(): IQueueScheduler[] {
        return Object.values(EnumAnalyticSnapshotSignal).map(signal => {
            const data: IAnalyticRefreshSnapshotPayload = { signal };

            return {
                id: `${EnumAnalyticProcess.refreshSnapshot}:${signal}`,
                repeat: { every: this.refreshIntervalInMs, immediately: true },
                template: {
                    name: EnumAnalyticProcess.refreshSnapshot,
                    data,
                    opts: { priority: EnumQueuePriority.low },
                },
            };
        });
    }
```

## Caching and thresholds

`AnalyticCache` builds the keys from the `analytic.cache.*` patterns, and a service calls `CacheService.readThrough` with the key, a zod schema, and a TTL ([readThrough and TTLs][ref-doc-concept-cache-readthrough]).

- Three TTLs apply, one for the dashboard metrics and the workspace results, one for the failed-login anomaly summary, and one for the on-request fraud summaries and the login-spike-by-IP summary. Their keys are in [Configuration Reference: analytic][ref-doc-reference-configuration-analytic].
- A dashboard key carries the metric and the date bounds, an anomaly or fraud key carries its signal (`EnumAnalyticAnomalySignal`, `EnumAnalyticFraudSignal`) and its window, and an absent date bound is the token `_` (`AnalyticCacheEmptyToken`).
- A workspace result is keyed by the workspace id, so one workspace never reads another's number.
- An entry ends by its TTL alone: no write invalidates an analytic cache.
- A required date range is `startDate` and `endDate`. `AnalyticDateService` answers `AnalyticInvalidDateRangeException` (400) for a span at or below zero or above `analytic.maxWindowInMs` (90 days). An optional range takes both bounds or neither, and one bound answers the same exception.
- The detection thresholds are config values, not environment values: windows, minimum counts, risk weights, and band cutoffs. A band is an `EnumAnalyticFraudBand` (`monitor`, `review`, `elevate`, `critical`).
- The failed-login spike is the near-lockout count: the users, soft-deleted ones excluded, whose `passwordAttempt` reaches the near-lockout threshold or whose `passwordLockedUntil` lies ahead, read from `User` and not from the activity log.
- A risk score adds the weight of each signal that flags the user: session after admin, impossible travel, new device after password change, credential-stuffing IP, shared fingerprint, near lockout, mass sign-up IP, and forgot-password abuse. The refresh job gathers each user's flags in `AnalyticFraudRepository.findRiskScoreCandidates`. Session after admin, impossible travel, and new device after password change read the `analytic.fraud.riskScoreLookbackInMs` window. Credential stuffing, mass sign-up, and forgot-password abuse each read their own configured window, and shared fingerprint and near lockout read the current state. The near-lockout signal derives its threshold from the `passwordMaxAttempts` sub-key of the `loginWithCredential` flag minus `analytic.fraud.nearLockoutOffset`, with a floor of 1, read by the service when it computes.

`AnalyticWorkspaceService.getMemberRoles` in `src/modules/analytic/services/analytic.workspace.service.ts` reads through the cache with the workspace key, a zod schema, the dashboard TTL, and the loader that runs on a miss:

```typescript
    async getMemberRoles(workspaceId: string): Promise<IAnalyticRoleCount[]> {
        const key =
            this.analyticCache.buildAnalyticWorkspaceMemberRolesKey(
                workspaceId
            );

        return this.cacheService.readThrough(
            key,
            AnalyticRoleCountsCacheSchema,
            this.analyticCache.dashboardTtlInMs,
            () => this.loadMemberRoles(workspaceId)
        );
    }
```

## Metrics fed by the activity log

Several metrics count or list `ActivityLog` rows by action ([Activity Log][ref-doc-concept-activity-log]). The actions are in the [Activity Log Reference][ref-doc-reference-activity-log].

- The lockout metric counts `userLoginFailed` as failed, and `userMaxPasswordAttemptReached` and `userMaxMfaAttemptReached` as max attempt. Credential stuffing groups the same three by IP.
- Mass sign-up groups `userSignedUp` and `userCreated` by IP.
- The blocked-users metric counts `userBlockedByAdmin`.
- The four login actions are `userLoggedInWithCredential`, `userLoggedInWithGoogle`, `userLoggedInWithGithub`, and `userLoggedInWithPasskey` (`UserLoginAnalyticActions`). Login frequency counts them, login method groups them by action, and the login spike by IP groups them by IP.
- Session after admin reads `userSessionRevokedByAdmin` and `userAllSessionsRevokedByAdmin` rows and flags a login action by the revoked user within the configured revoke window ([Configuration Reference: analytic][ref-doc-reference-configuration-analytic]). It reads the target rows, whose owner is the user whose sessions were revoked.
- Password reset enumeration groups `userPasswordResetRequested` by IP.
- Workspace activity volume counts every activity row of a workspace that is not soft-deleted, except the fourteen target actions `ActivityLogWorkspaceVolumeContract` lists (`$nin`). The admin activity-volume list and the workspace summary apply the same exclusion.
- The failed-login rows are written although the request answers an error, because the outbox row that carries each one commits before the exception and the `activityLog` queue writes the `ActivityLog` row from it ([Failed logins][ref-doc-concept-activity-log-failed]).

`AnalyticWorkspaceRepository.groupActivityVolume` in `src/modules/analytic/repositories/analytic.workspace.repository.ts` shows the exclusion as the `$nin` of its first stage, with the actions of `ActivityLogWorkspaceVolumeContract` passed in as `excludedActions`:

```typescript
const result = await this.databaseService.client.activityLog.aggregateRaw({
    pipeline: [
        {
            $match: {
                workspaceId: { $ne: null },
                action: { $nin: excludedActions },
                createdAt: { $gte: start, $lt: end },
            },
        },
        { $group: { _id: '$workspaceId', count: { $sum: 1 } } },
        ...liveStages,
        this.analyticPipelineUtil.pageStage(params, '_id'),
    ],
});
```

<!-- REFERENCES -->

[ref-doc-concept-activity-log]: activity-log.md
[ref-doc-reference-activity-log]: ../reference/activity-log.md
[ref-doc-concept-activity-log-failed]: activity-log.md#failed-logins
[ref-doc-concept-authorization]: authorization.md#policies-and-casl-abilities
[ref-doc-concept-workspace]: workspace.md
[ref-doc-concept-api-key-soft-delete]: api-key.md#soft-delete
[ref-doc-concept-cache]: cache.md
[ref-doc-concept-cache-readthrough]: cache.md#readthrough-and-ttls
[ref-doc-concept-queue]: queue.md
[ref-doc-concept-database]: database.md
[ref-doc-reference-configuration-analytic]: ../reference/configuration.md#analytic
[ref-doc-reference-status-codes-analytic]: ../reference/status-codes.md#analytic
