---
title: Activity Log
description: How an audited action becomes an activity-log row through an outbox row in the action's transaction, how actor and target rows pair, and how the lists mask them.
---

# Activity Log

The `activity-log` module keeps the audit trail of the application. Start here when you record an action, read the trail, or change what an entry holds.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Recording an entry in the transaction](#recording-an-entry-in-the-transaction)
- [Actor and target rows](#actor-and-target-rows)
- [Failed logins](#failed-logins)
- [Reading entries](#reading-entries)
- [Retention](#retention)

## Related Documents

- [Queue][ref-doc-concept-queue]: the outbox row, the dispatch after the commit, the retries behind the `activityLog` queue, and the queue's daily purge
- [API Key][ref-doc-concept-api-key]: the key an entry records and the soft delete that keeps its entries listable
- [Analytic][ref-doc-concept-analytic]: the metrics that count and list entries
- [User][ref-doc-concept-user]: the sign-up, lockout, and self-deletion flows that write entries
- [Session][ref-doc-concept-session]: the revoke entries of a login on a shared device
- [Workspace][ref-doc-concept-workspace]: the workspace actions that write entry pairs
- [I18n][ref-doc-concept-i18n]: the `activityLog` message keys
- [Activity Log Guide][ref-doc-guide-activity-log]: record a new action with its actor and target rows
- [Activity Log Reference][ref-doc-reference-activity-log]: every action, its rows, and its metadata
- [Status Codes Reference: `activity-log`][ref-doc-reference-status-codes-activity-log]: the code and message of `ActivityLogContractInvalidException`

## Overview

Follow an entry from the audited write to its stored row:

```mermaid
sequenceDiagram
    participant UC as Use case or service
    participant AQ as ActivityLogQueue
    participant PR as ActivityLogProcessor
    participant DB as MongoDB

    UC->>AQ: ask for the entry effect
    AQ-->>UC: the effect, validated by the contract
    UC->>DB: commit the write and the outbox row
    AQ->>PR: after the commit, enqueue createMany
    PR->>DB: insert the rows whose id is absent
```

- An entry is an outbox row added in the transaction of the write it records. The action and its entry commit together or not at all, and a worker writes the row afterward ([Outbox row in the transaction][ref-doc-concept-queue-outbox]).
- `ActivityLogProcessor` hands the job to `ActivityLogProcessCreateManyUseCase`, which calls `ActivityLogService.createMany`. `ActivityLogRepository.createMany` reads which ids already exist and inserts only the absent ones, so a retried job writes no row twice.
- The id and the `createdAt` of a row are drawn when the entry is recorded, so every retry carries the same values.
- A job records entries too. Every row stores the actor's request log and a job runs outside the request, so its payload carries `ActivityLogQueue.toPayload(...)` (the API key id, the actor id, and the request log of the request that queued it), and its use case passes that payload to `recordEffectFromPayload`.
- Every `EnumActivityLogAction` member has a contract row in `ActivityLogActionContract` and a message under `activityLog.<action>`.
- The user seed writes its rows directly through `DatabaseService`, with no outbox row: a seeded row has `apiKeyId` `null`.

## Recording an entry in the transaction

`ActivityLogQueue.recordEffect(requestContext, apiKeyContext, authContext, input)` builds the effect. It takes the request log (IP, user agent, geo location), the API key, and the actor from the three contexts, and `authContext` is `null` where the flow has no logged-in user. Every recorded entry stores the `apiKeyId` of the request that caused it, a job's included.

- One call records one entry: `recordEffect` takes one input and returns a `createMany` effect holding one row. A flow that writes several entries calls it once per entry and adds the effects together with `addManyInTx`.
- Whoever runs the write adds the entry: a service for its own action, a use case for a flow it sequences. The entry is built after the write, so it carries what the write returned.
- A flow that writes no row of its own still records its entry in a transaction, because the entry is an outbox row: `adminTermPolicyEmailResent` commits together with the effect that sends the email again. A write that must survive the request's failure, such as a failed-attempt count with its entry, commits in a transaction of its own before the use case throws, so what follows cannot undo it ([Failed logins](#failed-logins)).
- The contract validates the entry. A missing required field, a field the contract does not take, or metadata that fails the schema throws `ActivityLogContractInvalidException`.
- The `user` value of the contract decides where the owner comes from, and names no target row of a pair. With `payload`, the owner and `createdBy` are the `userId` of the JWT, taken from the context payload `toPayload` builds, the input carries neither, and a request with no JWT throws `ActivityLogContractInvalidException`. With `target`, the input carries the owner as `userId` and the acting user as `createdBy`.
- A flow with no logged-in user (a login, a sign-up, a failed attempt) records with `target`, and so do many actions of a logged-in user (`workspaceSwitched`, `userAllSessionsRevoked`). Other self actions use `payload` (`userSessionRevoked`).
- The `workspace` value is `none` or `target`. The row's workspace is the input's `workspaceId`. With `target` the input carries the `workspaceId` and the row stores it, and a missing or empty one throws `ActivityLogContractInvalidException`. With `none` the input carries none and the row stores `null`. Every action with a workspace uses `target`.
- Metadata is a strict zod object per action, so a key the schema does not declare fails. It holds no secret and no large object, and it is `null` when empty.
- The description is rendered when the entry is recorded: `ActivityLogUtil.getDescription` resolves `activityLog.<action>` with the metadata as placeholders in the default language (`message.defaultLanguage`), not the caller's, and the text is stored on the row.

The end of `recordEffectFromPayload` in `src/modules/activity-log/queues/activity-log.queue.ts` shows these steps: a field the contract does not take, or a required one that is missing, throws; the row is built with its `createdAt`; and the effect is the `createMany` job with no business key:

```typescript
if (!isUserIdValid || !isCreatedByValid || !isWorkspaceIdValid) {
    throw new ActivityLogContractInvalidException();
}

const createdAt = this.helperDateService.now();
const row = this.buildCreate(
    input,
    payload.actorUserId,
    payload.apiKeyId,
    payload.requestLog,
    createdAt
);

const createdAtIso = this.helperDateService.formatToIso(createdAt);

return {
    queue: EnumQueueName.activityLog,
    name: EnumActivityLogProcess.createMany,
    data: { rows: [{ ...row, createdAt: createdAtIso }] },
    priority: EnumQueuePriority.low,
    idempotencyKey: null,
};
```

## Actor and target rows

An action one user takes on another writes two rows:

- The actor row uses the action the actor performed and belongs to the actor. Its metadata carries `targetUserId`, with two exceptions: the `adminUserImported` row carries `userCount`, and an invite row carries `targetUserId` only when the email belongs to an active account. In a workspace or a project the action is the plain name, `<subject><PastVerb>` with no `By<Actor>` suffix. In the admin scope it is `admin<Subject><PastVerb>`.
- The target row uses the paired `By<Actor>` action and belongs to the affected user, with `createdBy` set to the actor. Its metadata carries `actorUserId`. `<Actor>` is the acting role: `ByAdmin` for a platform admin on an admin-scope pair or a workspace or project owner or admin on a workspace or project pair, `ByOwner`, `ByInvitee`, or `ByDeviceLogin`.
- When the affected user is the actor, the flow writes the actor row only:
    - A flow whose target can be the actor makes that comparison itself.
    - A flow that refuses a self target, such as a workspace member removal, needs no comparison.
    - The admin ownership transfer makes no comparison and writes all of its entries.
- A login on a device that other users hold writes target rows only. Each user whose live sessions the login revoked gets one `userSessionRevokedByDeviceLogin` row, and a user with no live session gets none ([Session][ref-doc-concept-session]).
- An admin ownership transfer writes three entries: one for the admin, one for the previous owner, and one for the new owner.

Look up the pair of any action in [Actor and target pairs][ref-doc-reference-activity-log-pairs]. The workspace volume metrics leave out the target actions that `ActivityLogWorkspaceVolumeContract` lists ([Metrics fed by the activity log][ref-doc-concept-analytic-activity]).

## Failed logins

A counted wrong password leaves its entries although the login is refused, because they commit before the exception is thrown. A refusal that counts nothing records none of them: an unknown email, an account that is not active or has no password, and any attempt on a locked account.

- A wrong password on an active account that is not locked runs one transaction that counts the attempt and records `userLoginFailed`. The failed user is both `userId` and `createdBy`. The use case then throws `UserCredentialInvalidException`.
- When the counted attempt reaches the budget, the same transaction records `userMaxPasswordAttemptReached` and adds the `loginLocked` notification, and the login throws the same `UserCredentialInvalidException` ([Status and lockout][ref-doc-concept-user-lockout]).
- The lock on MFA attempts records `userMaxMfaAttemptReached` the same way ([MFA][ref-doc-concept-mfa]).
- The three actions take `user` as `target` and `workspace` as `none`, with empty metadata.
- A wrong password on a reauthentication records `userReauthenticationFailed`, and every wrong MFA proof records `userMfaVerificationFailed`, both in the same way and beside the reach-max entry when the budget is reached.

`UserPasswordService.countFailedPasswordAttemptInTx` in `src/modules/user/services/user.password.service.ts` shows the budget branch: the entry takes its owner from the input, so the `authContext` argument of `recordEffect` is `null`, and the entry and the `loginLocked` notification join the failed attempt's transaction:

```typescript
if (isLocked) {
    const entry = this.activityLogQueue.recordEffect(
        requestContext,
        apiKeyContext,
        null,
        {
            action: EnumActivityLogAction.userMaxPasswordAttemptReached,
            userId,
            createdBy: userId,
        }
    );
    const methodLabel = this.messageService.setMessage(
        'notification.loginLockedMethod.password'
    );
    const lockedUntilIso = this.helperDateService.formatToIso(lockedUntil);
    const effect = this.notificationQueue.notifyEffect(
        EnumNotificationKind.loginLocked,
        {
            userId,
            proceedBy: userId,
            method: EnumNotificationLoginLockedMethod.password,
            methodLabel,
            lockedUntil: lockedUntilIso,
        }
    );
    await this.outboxService.addManyInTx(tx, [entry, effect]);
}
```

The analytic failed-login and lockout metrics count these three rows ([Metrics fed by the activity log][ref-doc-concept-analytic-activity]).

## Reading entries

There are five lists: the caller's own entries and a workspace's entries, each for the logged-in user and for an admin, and an admin list of one API key's entries. The shared lists are cursor-paginated and the admin lists offset-paginated.

- A user-scoped list returns every row whose `userId` is that user, with or without a workspace: the actions the user performed and the target rows written when someone else acted on the user.
- A workspace-scoped list returns the rows of one workspace. The shared one (the `/shared` routes the logged-in user calls) is narrowed to the caller's rows, the rows whose `userId` is the caller, and sits behind the `workspace` flag and the workspace guard. The admin one is narrowed only when a `userId` filter is passed, so a paired workspace action shows twice there, once for each party.
- The admin list by API key returns the rows whose `apiKeyId` is that key, offset-paginated like the other admin lists. A soft-deleted key keeps its entries listable until the retention purges them, and an id no key holds answers an empty list ([API Key: Soft delete][ref-doc-concept-api-key-delete]).
- An admin list needs `@RoleProtected()` for an admin role and the `activityLog` `read` policy beside the policy of the subject it lists: `user`, `workspace`, or `apiKey`.
- The only order preset is `latest`, `createdAt` descending.
- The shared scope maps its page through `ActivityLogUtil.toMaskedList`. A row the reader created stays whole. A row another actor created has `ipAddress`, `userAgent`, `geoLocation`, and `createdBy` set to `null` and no `actorUserId` in its metadata, so a target row never exposes the actor's request. Every shared row has `apiKeyId` set to `null`, the reader's own included.

`ActivityLogUtil.toMasked` in `src/modules/activity-log/utils/activity-log.util.ts` applies that rule to each row:

```typescript
    private toMasked(row: IActivityLog, userId: string): IActivityLogMasked {
        if (row.createdBy === userId) {
            return { ...row, apiKeyId: null };
        }

        const { metadata } = row;
        const isMetadataObject =
            typeof metadata === 'object' &&
            metadata !== null &&
            !Array.isArray(metadata);
        const hidden = {
            apiKeyId: null,
            ipAddress: null,
            userAgent: null,
            geoLocation: null,
            createdBy: null,
        };

        if (!isMetadataObject) {
            return { ...row, ...hidden };
        }

        const { actorUserId, ...kept } = metadata;

        return { ...row, ...hidden, metadata: kept };
    }
```

- The admin scope returns every field, `apiKeyId` included.
- The embedded `user` answers its photo as an asset view (`key`, `contentType`, `size`, `url`), built on read by `ActivityLogService.toViewList`, and `null` when the user has none.
- Both scopes answer through `ActivityLogResponseSchema`. The metadata passes through `ActivityLogMetadataResponseSchema`, which declares every metadata key as optional and strips a stored key it does not declare.

## Retention

An entry stores the actor's request log (IP address, user agent, location), personal data that the purge deletes once the retention has passed.

- The `activityLog` queue declares a daily `purgeExpired` job (cron `activityLog.purgeExpiredCron`, `0 3 * * *`, in the `app.timezone` zone). `ActivityLogProcessPurgeExpiredUseCase` calls `ActivityLogService.purgeExpired`, which deletes with one `deleteMany` every row whose `createdAt` is older than `activityLog.retentionInMs` (365 days) and returns the count as `activityLogs` beside the job's message. Until then an entry stays listable, a deleted key's included.
- The retention is no shorter than `analytic.maxWindowInMs` (90 days), so no metric window reads a purged row.
- Find the keys in [Configuration Reference: activityLog][ref-doc-reference-configuration-activity-log].

<!-- REFERENCES -->

[ref-doc-concept-queue]: queue.md
[ref-doc-concept-queue-outbox]: queue.md#outbox-row-in-the-transaction
[ref-doc-concept-analytic]: analytic.md
[ref-doc-concept-analytic-activity]: analytic.md#metrics-fed-by-the-activity-log
[ref-doc-concept-user]: user.md
[ref-doc-concept-user-lockout]: user.md#status-and-lockout
[ref-doc-concept-session]: session.md
[ref-doc-concept-mfa]: mfa.md
[ref-doc-concept-api-key]: api-key.md
[ref-doc-concept-api-key-delete]: api-key.md#soft-delete
[ref-doc-concept-workspace]: workspace.md
[ref-doc-concept-i18n]: i18n.md
[ref-doc-guide-activity-log]: ../guides/activity-log.md
[ref-doc-reference-configuration-activity-log]: ../reference/configuration.md#activitylog
[ref-doc-reference-activity-log]: ../reference/activity-log.md
[ref-doc-reference-activity-log-pairs]: ../reference/activity-log.md#actor-and-target-pairs
[ref-doc-reference-status-codes-activity-log]: ../reference/status-codes.md#activity-log
