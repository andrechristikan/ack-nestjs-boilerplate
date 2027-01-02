---
title: Activity Log Guide
description: Log a new action with its contract row, message, metadata, and actor and target entries.
---

# Activity Log Guide

Record a new audited action so it shows up in the audit trail. It pays to know first how an entry becomes a row, which [Activity Log][ref-doc-concept-activity-log] walks through.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Activity Log][ref-doc-concept-activity-log]: how an entry becomes a row and how the actor and target rows of step 3 pair
- [Activity Log Reference][ref-doc-reference-activity-log]: the existing actions, rows, and metadata to reuse in steps 2 and 3
- [Outbox row in the transaction][ref-doc-concept-queue]: the row an entry is, added in step 6
- [I18n Guide][ref-doc-guide-i18n]: the message files that step 4 adds to
- [Schema Guide][ref-doc-guide-schema]: the zod schemas that the metadata schema of step 2 follows

## Prerequisites

- The Compose dependencies run, so step 1 can apply the schema, and the database holds the seeded accounts and API keys for the check ([Installation][ref-doc-installation]).
- The audited write exists in a service or a use case. The use case opens `DatabaseService.withTransaction` around the write, because an entry is an outbox row and an action with an outbox row runs in a transaction ([Transactions][ref-doc-concept-database-transactions]). An action with no write is step 7.
- The action has a name: `<subject><PastVerb>`, with `admin<Subject><PastVerb>` in the admin scope. The name is past tense because an entry records what happened (`userProfileUpdated`, `userBlockedByAdmin`, `adminApiKeyCreated`).
- An action one user takes on another is a pair of two actions: the actor action and the affected user's `By<Actor>` action. When the affected user is the actor, the action is one action and writes the actor row only.
- The `By<Actor>` suffix names who acts on the affected user:
    - `ByAdmin`: a platform admin, or a workspace or project owner or admin, acts on a user (`userBlockedByAdmin`, `workspaceMemberRemovedByAdmin`).
    - `ByOwner`: the workspace owner hands ownership over, and the new owner gets the row (`workspaceOwnershipTransferredByOwner`).
    - `ByInvitee`: an invitee accepts an invite, and the inviter gets the row (`workspaceInviteAcceptedByInvitee`).

## Steps

1. Add the action to the `EnumActivityLogAction` enum in `prisma/schema.prisma`, then apply the schema and regenerate the client:

    ```bash
    pnpm db:migrate
    pnpm generate
    ```

2. Add a metadata schema when the entry carries values. A schema is a strict zod object in `src/modules/activity-log/dtos/activity-log.<name>-metadata.dto.ts`, and an existing one fits when the keys match (`ActivityLogActorMetadataSchema` carries `targetUserId`, `ActivityLogTargetMetadataSchema` carries `actorUserId`). An action with no metadata takes `ActivityLogEmptyMetadataSchema`: every contract row names a schema. Declare each new key as optional in `ActivityLogMetadataResponseSchema` (`src/modules/activity-log/dtos/response/activity-log.metadata.response.dto.ts`) too, because the response strips a key it does not declare. Metadata holds no secret and no large object. `ActivityLogSessionAllActorMetadataSchema` in `src/modules/activity-log/dtos/activity-log.session-all-actor-metadata.dto.ts` extends the actor schema with one key:

    ```typescript
    /** @public */
    export const ActivityLogSessionAllActorMetadataSchema =
        ActivityLogActorMetadataSchema.extend({
            sessionCount: z.number(),
        });

    /** @public */
    export type ActivityLogSessionAllActorMetadataDto = z.infer<
        typeof ActivityLogSessionAllActorMetadataSchema
    >;
    ```

3. Add the contract row to `ActivityLogActionContract` in `src/modules/activity-log/contracts/activity-log.action.contract.ts`. A pair adds two actions, each with an enum member, a contract row, and a message. The `user` value is where the row's owner comes from, and the choice depends on whose row it is:

    - `payload`: the owner is the logged-in caller. The owner and `createdBy` come from the request's JWT, and `ActivityLogQueue.recordEffect` throws `ActivityLogContractInvalidException` when the input passes a `userId` or `createdBy`.
    - `target`: the owner comes from the input, which passes `userId` and `createdBy`. It fits the affected user's row of a pair, a flow with no logged-in user, and every action that carries a workspace, such as `workspaceMemberRemoved` below, whose input passes the caller's own id.

    The `workspace` value is `target` for the `workspaceId` the input carries, which every existing workspace and project action uses, or `none`, which stores `null`. This is the row of the actor action `workspaceMemberRemoved`, a logged-in flow on `target`:

    ```typescript
    [EnumActivityLogAction.workspaceMemberRemoved]: {
        user: EnumActivityLogUser.target,
        workspace: EnumActivityLogWorkspace.target,
        metadata: ActivityLogActorMetadataSchema,
    },
    ```

    The affected user's row sits beside it in `src/modules/activity-log/contracts/activity-log.action.contract.ts`:

    ```typescript
    [EnumActivityLogAction.workspaceMemberRemovedByAdmin]: {
        user: EnumActivityLogUser.target,
        workspace: EnumActivityLogWorkspace.target,
        metadata: ActivityLogTargetMetadataSchema,
    },
    ```

    Add the `By<Actor>` action of a workspace or project pair to `ActivityLogWorkspaceVolumeContract` in `src/modules/activity-log/contracts/activity-log.workspace-volume.contract.ts`. The workspace activity volume and summary metrics exclude every action it lists, so the pair counts once, through its actor row ([Metrics fed by the activity log][ref-doc-concept-analytic-activity]).

4. Add the message `<action>` to `src/languages/<lang>/activityLog.json`, one per action of the pair, in each language file present (only `en` ships), with placeholders written `{key}` that match the metadata keys (`"adminUserCreated": "Account of user {targetUsername} created."`). The affected user's row uses fixed text, such as `Removed from a workspace.`.

5. Write the unit spec first, in the `test/unit/` mirror of the code's path (`test/unit/modules/<module>/use-cases/<module>.<action>.use-case.spec.ts`). `workspace.remove-member.use-case.spec.ts` in `test/unit/modules/workspace/use-cases/` shows the shape for a pair: it stubs `ActivityLogQueue.recordEffect` and asserts the entries passed to `outboxService.addManyInTx`. The spec asserts the effect added on `tx` with the action, the owner, and the metadata, and it fails until the entry is recorded.

6. Record the entry in the transaction of the write. The code that runs the write builds the effect with `ActivityLogQueue.recordEffect` after the write, so the entry carries what the write returned, and adds it with `OutboxService.addInTx` or `addManyInTx`. A use case takes the three contexts from its controller (`@RequestContext()`, `@ApiKeyContext()`, `@AuthJwtAccessContext()`), passing `null` for `authContext` where the flow has no logged-in user, and a service takes them from the use case that calls it. The row's workspace is the `workspaceId` of the input. The remove-member use case in `src/modules/workspace/use-cases/workspace.remove-member.use-case.ts` writes a pair:

    ```typescript
    const actorEntry = this.activityLogQueue.recordEffect(
        requestContext,
        apiKeyContext,
        authContext,
        {
            action: EnumActivityLogAction.workspaceMemberRemoved,
            userId: authContext.userId,
            createdBy: authContext.userId,
            workspaceId: removed.workspaceId,
            metadata: { targetUserId: removed.userId },
        }
    );
    const targetEntry = this.activityLogQueue.recordEffect(
        requestContext,
        apiKeyContext,
        authContext,
        {
            action: EnumActivityLogAction.workspaceMemberRemovedByAdmin,
            userId: removed.userId,
            createdBy: authContext.userId,
            workspaceId: removed.workspaceId,
            metadata: { actorUserId: authContext.userId },
        }
    );
    await this.outboxService.addManyInTx(tx, [actorEntry, targetEntry]);
    ```

    - A `payload` action passes neither `userId` nor `createdBy`. With `none` as the workspace value, the input passes no `workspaceId`.
    - The caller enqueues nothing: the outbox dispatches the row to the `activityLog` queue after the commit. `OutboxService` is global, so it needs no import.
    - A caller in another module imports `ActivityLogModule` in its module file: `<module>.module.ts` when a service records the entry, `<module>.use-case.module.ts` when a use case does.

7. Cover the other places an entry is recorded:
    - A job records its entry from a payload. The request side builds it with `ActivityLogQueue.toPayload(...)` over the same three contexts and puts it in the job payload, and the job's use case calls `ActivityLogQueue.recordEffectFromPayload` and adds the rebuilt effect with `outboxService.addInTx` (or `addManyInTx`) on the transaction it opens.

        `WorkspaceProcessSoftDeleteUseCase` in `src/modules/workspace/use-cases/workspace.process-soft-delete.use-case.ts` rebuilds the entry from its payload and adds it in the transaction that soft-deletes the workspace, which it opens while the workspace is live:

        ```typescript
        if (isLive) {
            await this.databaseService.withTransaction(
                async tx => {
                    await this.workspaceService.softDeleteManyInTx(
                        tx,
                        [workspaceId],
                        deletedAt,
                        deletedBy
                    );
                    const entry = this.activityLogQueue.recordEffectFromPayload(
                        activityLog,
                        {
                            action: EnumActivityLogAction.workspaceDeleted,
                            userId: deletedBy,
                            createdBy: deletedBy,
                            workspaceId,
                        }
                    );
                    await this.outboxService.addInTx(tx, entry);
                },
                { timeout: this.timeoutInMs }
            );
        }
        ```

    - A flow that writes no row of its own opens a transaction for its outbox rows, as `TermPolicyResendEmailByAdminUseCase` does for the resend effect and its entry. A write that must survive the failure of its request, such as a failed-attempt count with its entry, commits in a transaction of its own before the use case throws.

## Check the result

1. Run the type check and the unit specs of the module that records the entry:

    ```bash
    pnpm typecheck
    pnpm test <module>
    ```

    The spec asserts the effect added on the `tx`, with the action, the owner, and the metadata.

2. Boot the application with `pnpm start:dev` and trigger the action as one seeded account on another, such as `admin@mail.com` acting on `user@mail.com` (password `aaAA@123`, [Seeded rows][ref-doc-reference-database-user]). The seed gives each account only its own personal workspace, so a workspace pair needs `user@mail.com` to join the workspace of `admin@mail.com` first, through an invite ([Invites][ref-doc-concept-workspace-invites]).
3. Open BullBoard at `http://localhost:3010` ([Installation][ref-doc-installation]). The `activityLog` queue shows one `createMany` job per entry that completes (a pair travels as two jobs, each holding one row), and the `ActivityLogs` collection holds the rows with their descriptions in the default language.
4. Log in as the affected user (`user@mail.com`) with the seeded default API key ([Seeded rows][ref-doc-reference-database-api-key]). The request body takes `email`, `password`, `from` (`website` or `mobile`), and a `device` with a `fingerprint` of 32 to 128 characters and a `platform` (`ios`, `android`, or `web`):

    ```bash
    curl -s -X POST 'http://localhost:3000/api/v1/public/user/login/credential' \
      -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' \
      -H 'content-type: application/json' \
      -d '{"email":"user@mail.com","password":"aaAA@123","from":"website","device":{"fingerprint":"abc123def456ghi789jkl012mno345pq","platform":"web"}}'
    ```

    The route answers 200 with the `user.loginCredential` message and the tokens:

    ```json
    {
        "statusCode": 200,
        "message": "You're logged in.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "data": {
            "isMfaRequired": false,
            "lastWorkspaceId": "6a3f1c0b8d2e4f5a9b7c1d20",
            "lastWorkspaceChangedAt": null,
            "tokens": {
                "tokenType": "Bearer",
                "roleType": "user",
                "expiresInSeconds": 3600,
                "accessToken": "<accessToken>",
                "refreshToken": "<refreshToken>"
            }
        }
    }
    ```

    The access token is the `data.tokens.accessToken` field of the answer. List the user's entries with it:

    ```bash
    curl -s 'http://localhost:3000/api/v1/shared/user/activity-log/list' \
      -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' \
      -H 'Authorization: Bearer <accessToken>'
    ```

    The route answers 200 with the `activityLog.listSelf` message and a cursor page. The affected user's row of the pair in step 3 reads:

    ```json
    {
        "statusCode": 200,
        "message": "Here's your activity history.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "type": "cursor",
            "hasNext": false,
            "hasPrevious": false,
            "perPage": 20,
            "orderBy": "latest",
            "availableSearch": [],
            "availableOrderBy": ["latest"]
        },
        "data": [
            {
                "id": "6a3f2d7e8d2e4f5a9b7c1e41",
                "createdAt": "2026-12-23T10:14:52.310Z",
                "createdBy": null,
                "userId": "6a3f1c0b8d2e4f5a9b7c1d11",
                "apiKeyId": null,
                "user": {
                    "id": "6a3f1c0b8d2e4f5a9b7c1d11",
                    "createdAt": "2026-12-20T08:00:00.000Z",
                    "createdBy": "6aac171205d6fc2f45c6d616",
                    "updatedAt": "2026-12-23T10:15:04.400Z",
                    "updatedBy": "6a3f1c0b8d2e4f5a9b7c1d11",
                    "deletedAt": null,
                    "deletedBy": null,
                    "name": "user",
                    "username": "user",
                    "photo": null
                },
                "action": "workspaceMemberRemovedByAdmin",
                "description": "Removed from a workspace.",
                "ipAddress": null,
                "userAgent": null,
                "geoLocation": null,
                "metadata": {}
            }
        ]
    }
    ```

    The affected user's `By<Actor>` row, which the actor created, shows no IP address, user agent, geo location, or `createdBy`, and no `actorUserId` ([Activity log entry][ref-doc-reference-field-access-activity-log]).

## Related tasks

- [Notification Guide][ref-doc-guide-notification]: add a notification beside the entry
- [Queue Guide][ref-doc-guide-queue]: add a queue or a job

<!-- REFERENCES -->

[ref-doc-concept-activity-log]: ../concepts/activity-log.md
[ref-doc-concept-queue]: ../concepts/queue.md#outbox-row-in-the-transaction
[ref-doc-concept-workspace-invites]: ../concepts/workspace.md#invites
[ref-doc-concept-analytic-activity]: ../concepts/analytic.md#metrics-fed-by-the-activity-log
[ref-doc-reference-activity-log]: ../reference/activity-log.md
[ref-doc-concept-database-transactions]: ../concepts/database.md#transactions
[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-reference-database-user]: ../reference/database.md#user
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-reference-field-access-activity-log]: ../reference/field-access.md#activity-log-entry
[ref-doc-guide-i18n]: i18n.md
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-notification]: notification.md
[ref-doc-guide-queue]: queue.md
