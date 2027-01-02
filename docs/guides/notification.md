---
title: Notification Guide
description: Add a notification kind with its contract row, messages, context type, producer, and email template.
---

# Notification Guide

Add a notification kind that one of your use cases or services produces, following `workspaceInvite` as your example. You should already be comfortable with how the outbox and the notification queues work.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Notification][ref-doc-concept-notification]: the recipient, the steps, and the channels a kind goes through
- [Outbox row in the transaction][ref-doc-concept-queue]: the row a producer adds
- [Notification Reference][ref-doc-reference-notification]: the existing kinds, types, channels, and templates
- [Job ids][ref-doc-reference-queue]: the id each kind's job gets, which the `keyPattern` of step 3 sets
- [Email Template Guide][ref-doc-guide-email-template]: the template edit and AWS SES sync that step 7 ends with
- [I18n Guide][ref-doc-guide-i18n]: the message files that step 4 adds to

## Prerequisites

- The write that causes the notification already exists in a use case or a service. The use case opens the transaction an outbox row needs, and a write that runs without one gets one in its use case ([Queue Guide][ref-doc-guide-queue]).
- The kind needs an email, a push, an SMS, or an in-app record. A kind that needs none of them is a plain activity entry ([Activity Log Guide][ref-doc-guide-activity-log]).

## Steps

1. Write the specs first: the `notifyEffect` case in `test/unit/modules/notification/queues/notification.queue.spec.ts` and the producer's spec asserting the effect added on `tx`. They fail until the steps below are done.

2. Name the kind. Add one member to `EnumNotificationKind` in `src/modules/notification/enums/notification.enum.ts`. The enum ends with the workspace kinds:

    ```typescript
    export enum EnumNotificationKind {
        // ...
        workspaceInvite = 'workspaceInvite',
        workspaceJoinRequest = 'workspaceJoinRequest',
        workspaceJoinAccepted = 'workspaceJoinAccepted',
        workspaceJoinRejected = 'workspaceJoinRejected',
    }
    ```

3. Add the contract row to `NotificationKindContract` in `src/modules/notification/contracts/notification.kind.contract.ts`. This is the `workspaceInvite` row:

    ```typescript
    [EnumNotificationKind.workspaceInvite]: {
        type: EnumNotificationType.userActivity,
        priority: EnumNotificationPriority.normal,
        isMandatory: false,
        title: 'notification.notify.workspaceInvite.title',
        body: 'notification.notify.workspaceInvite.body',
        pendingChannels: [
            EnumNotificationChannel.email,
            EnumNotificationChannel.push,
        ],
        deliveredChannels: [
            EnumNotificationChannel.silent,
            EnumNotificationChannel.inApp,
        ],
        queuePriority: EnumQueuePriority.medium,
        secrets: ['inviteAcceptLink'],
        keyPattern: EnumNotificationKeyPattern.referencePattern,
        metadataFields: ['workspaceId', 'workspaceName', 'inviterName'],
        templateFields: [
            'workspaceName',
            'inviterName',
            'workspaceMemberRole',
            'inviteAcceptLink',
            'reference',
            'expiredAt',
        ],
        dateFields: ['expiredAt'],
    },
    ```

    - `type` and `priority` are the Prisma enums, and `priority` is stored on the `Notification` row. `isMandatory: true` makes the kind ignore the user's settings.
    - `queuePriority` is the BullMQ priority of the kind's jobs (`EnumQueuePriority`), apart from `priority`, the notification's own priority.
    - `pendingChannels` are the channels a job sends. `deliveredChannels` are recorded at once and need no job.
    - `secrets` lists the context fields that are encrypted in the job. `metadataFields` are the context fields the row's metadata and the push text use. `templateFields` are the fields the SES template uses besides `username`. `dateFields` are the fields that hold an ISO date a message or a template shows, which render as RFC 2822.
    - `keyPattern` is an `EnumNotificationKeyPattern` member (`userPattern`, `referencePattern`, `joinRequestPattern`, `userTermPolicyPattern`, or `userDayPattern`) naming the business key of the job for a kind that sends once per subject: per user, per reference, per join request and user, per user and term policy, or per user and day. A kind that may repeat for one subject sets `null`, and the outbox row's id becomes the key.

4. Add the messages `notify.<kind>.title` and `notify.<kind>.body` to `src/languages/en/notification.json`. The title and body placeholders are `metadataFields` and `username`; the `processResult` title is `{title}`. The push job fills the body placeholders and sends the title as written, so the title of a kind with a `push` channel holds no placeholder. A kind with an `sms` channel also takes the message `sms.<kind>`, whose placeholders are `templateFields` and `username`. A type a user may toggle is listed in `NotificationSettingContract` (`src/modules/notification/contracts/notification.setting.contract.ts`). The `workspaceInvite` pair sits under `notify` in `src/languages/en/notification.json`:

    ```json
    "workspaceInvite": {
        "title": "Workspace invite",
        "body": "Hi {username}, {inviterName} invited you to join the workspace {workspaceName}."
    },
    ```

5. Add the context type. Declare `INotification<Kind>Context` in `src/modules/notification/interfaces/notification.interface.ts`, then map the kind in `INotificationContextMap`. The context holds `userId`, `proceedBy`, and the kind's metadata and template fields, dates as ISO strings. A value that only fills the key pattern is a context field too, listed in none of `metadataFields`, `templateFields`, and `dateFields`: `existingAccountSignUp` carries `day` (`YYYY-MM-DD` in `app.timezone`) for `userDayPattern`. The context names the recipient by `userId` and never carries the recipient's address or a device token, which the job resolves. A field that carries a token, such as `inviteAcceptLink`, is listed in `secrets`, and `notifyEffect` seals it. The context of a kind with an `sms` channel also holds `verificationId`: the job takes the number from that active mobile `Verification` row, and adds no SMS job without it. This is the `workspaceInvite` pair:

    ```typescript
    export interface INotificationWorkspaceInviteContext
        extends INotificationContextBase, INotificationWorkspaceInviteFields {}
    // ...
    [EnumNotificationKind.workspaceInvite]: INotificationWorkspaceInviteContext;
    ```

6. Add the producer. `NotificationQueue.notifyEffect` builds the effect and adds nothing. The use case or the service that owns the write adds the effect in the transaction of that write, beside its other outbox rows, with `this.outboxService.addManyInTx(tx, [effect, ...entries])`. A caller in another module imports `NotificationModule` in its module file. This is the `workspaceInvite` effect in `src/modules/workspace/services/workspace.invite.service.ts`:

    ```typescript
    return this.notificationQueue.notifyEffect(
        EnumNotificationKind.workspaceInvite,
        {
            userId: inviteeUserId,
            proceedBy: actorId,
            ...fields,
            inviteAcceptLink: claimLink,
        }
    );
    ```

    The producer calls nothing else: the outbox enqueues the row after the commit ([Outbox row in the transaction][ref-doc-concept-queue]).

    - A producer passes `snapshot` only for a flow that revokes the user's sessions in the same transaction. The use case reads the tokens with `DeviceService.getNotificationTokens` before its transaction opens, builds the snapshot with `NotificationUtil.sealSnapshot(user, tokens)`, and passes it as the context's `snapshot` field (`INotificationSnapshot`). `notifyEffect` copies it into the row ([Recipient and snapshot][ref-doc-concept-notification-recipient]).

7. Add the email template when `email` is a pending channel:
    1. Create `src/modules/notification/templates/notification.<kind-in-kebab-case>.template.hbs`. Its placeholders are the `templateFields` plus `username`.
    2. Register the kind in `NotificationTemplateService` in `src/modules/notification/services/notification.template.service.ts`: a case in `getTemplateEmail` that returns a literal English subject and the `.hbs` file. `processResult` alone takes `{{title}}`. This is the `workspaceInvite` case:

        ```typescript
        case EnumNotificationKind.workspaceInvite:
            return {
                subject: 'Workspace Invite',
                htmlBody: readFileSync(
                    join(
                        templateDir,
                        'notification.workspace-invite.template.hbs'
                    ),
                    'utf8'
                ),
            };
        ```

    3. Add the kind to the upsert and delete lists of `src/migration/seeds/migration.template-email-notification.seed.ts`.
    4. Sync the template to SES ([Email Template Guide][ref-doc-guide-email-template]).
    - A kind that sends no email has no template. Add it to the `Exclude` list of `INotificationTemplateName` in `src/modules/notification/interfaces/notification.interface.ts`, so `getTemplateEmail` needs no case for it and the type check passes.

8. Push and in-app need no code. `NotificationPushProcessSendUseCase` builds the title and body from the contract row, and `inApp` is a delivered channel, recorded when the notification is created.

9. For a bulk email to every user, follow the `publishTermPolicy` kind instead: the owning module pages the recipients and each page adds one batch job on the `notificationEmail` queue ([Term-policy publication][ref-doc-concept-notification-publication]).

## Check the result

1. Run the type check and the unit specs of the notification module and of the producer's module:

    ```bash
    pnpm typecheck
    pnpm test notification
    pnpm test <producer-module>
    ```

    A `notifyEffect` spec asserts the queue, the name, the data with every encrypted field, the key, and the priority for the kind. A channel use case spec asserts the template data or the push properties it picks from the context.

2. Boot the application with `pnpm start:dev` and trigger the action.
3. Open BullBoard at `http://localhost:3010` and log in with the credentials in [Installation][ref-doc-installation]. The `notification` queue shows a `notify` job. A `notificationEmail` job follows when `email` is a pending channel, a `notificationSms` job when `sms` is one and `verificationId` yields a number, and a `notificationPush` job when `push` is one and the user has a device with a live session and a push token. The jobs complete.
4. The `Notifications` collection holds the row, `NotificationDeliveries` holds one row per resolved channel, and the `Outboxes` rows reach `completed`.

## Related tasks

- [Email Template Guide][ref-doc-guide-email-template]: sync the template to SES
- [Queue Guide][ref-doc-guide-queue]: add a queue or a job to an existing queue
- [I18n Guide][ref-doc-guide-i18n]: add the messages in another language

<!-- REFERENCES -->

[ref-doc-concept-notification]: ../concepts/notification.md
[ref-doc-concept-notification-recipient]: ../concepts/notification.md#recipient-and-snapshot
[ref-doc-concept-notification-publication]: ../concepts/notification.md#term-policy-publication
[ref-doc-concept-queue]: ../concepts/queue.md#outbox-row-in-the-transaction
[ref-doc-reference-notification]: ../reference/notification.md
[ref-doc-reference-queue]: ../reference/queue.md#job-ids
[ref-doc-guide-email-template]: email-template.md
[ref-doc-guide-queue]: queue.md
[ref-doc-guide-i18n]: i18n.md
[ref-doc-guide-activity-log]: activity-log.md
[ref-doc-installation]: ../getting-started/installation.md
