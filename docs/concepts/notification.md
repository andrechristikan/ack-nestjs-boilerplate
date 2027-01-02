---
title: Notification
description: How a notification goes from an outbox row to a recipient, a Notification row, and an email, push, or SMS job, how step state survives retries, and how payloads are encrypted.
---

# Notification

The `notification` module and its email, push, and SMS channels carry your application's messages to a user. Open this page when you produce a notification, change how one is delivered, or want to know how a recipient and a payload are handled.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Recipient and snapshot](#recipient-and-snapshot)
- [Orchestration and steps](#orchestration-and-steps)
- [Email channel](#email-channel)
- [Push channel and tokens](#push-channel-and-tokens)
- [SMS channel](#sms-channel)
- [Payload encryption](#payload-encryption)
- [Term-policy publication](#term-policy-publication)

## Related Documents

- [Queue][ref-doc-concept-queue]: the outbox row, enqueue after the commit, job ids, and retries every notification job follows
- [Device][ref-doc-concept-device]: the device ownership each push token belongs to
- [Term Policy][ref-doc-concept-term-policy]: the `publish` job and recipient markers that feed the publication email
- [Required: AWS SES][ref-doc-concept-dependencies]: the required email kit
- [Optional adapters][ref-doc-concept-dependencies-optional]: the Firebase adapter and what the push channel does while Firebase is unset
- [Security][ref-doc-concept-security]: the AES-256-GCM encryption that seals the payload fields
- [Notification Guide][ref-doc-guide-notification]: the steps that add a kind, its contract row, and its producer to the flow this page describes
- [Email Template Guide][ref-doc-guide-email-template]: the template edit and SES sync of the per-kind templates the email channel sends
- [Notification Reference][ref-doc-reference-notification]: the kinds, types, channels, and templates that `NotificationKindContract` holds
- [Queue Reference][ref-doc-reference-queue]: the channel queues, job names, job ids, and priorities this page names
- [Configuration Reference][ref-doc-reference-configuration]: the values of the `notification` and `email` keys named here
- [Status Codes Reference: `notification`][ref-doc-reference-status-codes-notification]: the code and message of each notification request exception named here

## Overview

The diagram shows how a `notify` row becomes a notification and its channel jobs.

```mermaid
flowchart TB
    UC["Use case transaction<br/>write + notify row"] -->|commit| NQ["notification queue"]
    NQ --> NP["NotificationProcessor"]
    NP --> PU["NotificationProcessUseCase<br/>recipient, channels"]
    PU -->|one transaction| DB[("Notification, NotificationDelivery,<br/>channel outbox rows")]
    PU -->|after the commit| CQ["Channel queues<br/>notificationEmail, notificationPush,<br/>notificationSms"]
    CQ --> CP["Channel processors<br/>and send use cases"]
    CP --> DS["Delivery services<br/>SES, Firebase, SMS stub"]
```

- A notification is an outbox row added in the transaction of the write that causes it: `NotificationQueue.notifyEffect(kind, context)`. A request never sends inline ([Outbox row in the transaction][ref-doc-concept-queue-outbox]).
- `NotificationProcessor` takes the `notify` job from the `notification` queue and hands it, with the outbox row id and the payload, to `NotificationProcessUseCase`. A job with no outbox row id ends unrecoverable with the `notification.queue.error.outboxIdMissing` message, as the `send` job of every channel does.
- The context holds the subject's ids, the values a template needs, and any value that only fills the kind's key pattern, such as `day`. It never holds a plain recipient, address, or token: the three snapshot kinds carry the address and the tokens sealed in `context.snapshot` ([Recipient and snapshot](#recipient-and-snapshot)).
- Three channels run a job: email hands the message to SES, push to Firebase, and SMS to `NotificationSmsDeliveryService`, a stub that logs and returns because no SMS provider is chosen. The `inApp` and `silent` channels are delivered at creation: they only record a delivery row.
- `NotificationKindContract` holds one row of data per `EnumNotificationKind`: the type, the `priority`, whether the kind is mandatory, the title and body message paths, the channels, the `queuePriority`, the secret fields, the job key pattern, and the field lists a template, a push text, and a date format read. No service or use case exists per kind.
- `priority` is the `EnumNotificationPriority` stored on the `Notification` row. `queuePriority` is the BullMQ priority of the kind's jobs ([Queue Reference: Priorities][ref-doc-reference-queue-priorities]).
- The channels are two lists. A pending channel is one a job sends (`email`, `push`, `sms`), and a delivered channel is recorded at creation (`inApp`, `silent`).
- Each channel has its own queue, queue class, and processor beside the `notification` queue: `notificationEmail`, `notificationPush`, and `notificationSms`.
- Every notification queue dedupes by the `jobId`, which is the row's business key, and never uses BullMQ `deduplication`.
- SES is a required kit: a request never checks that it is configured, and an email is an outbox row whatever the request's purpose ([Required: AWS SES][ref-doc-concept-dependencies]).

## Recipient and snapshot

`NotificationProcessUseCase` resolves the recipient on the first attempt, so the producer of a kind carries no recipient. The three snapshot kinds are the exception: their producer seals the address and the tokens itself (the Snapshot paragraph below).

1. One parallel read loads the active user, the user's notification settings, and the device tokens of the user's non-revoked ownerships that hold a live session.
2. A missing or inactive user writes no row and sends nothing.
3. `NotificationUtil.resolveChannels` computes the channels. An empty result writes no row and sends nothing.
4. A kind whose channels hold `sms` takes the number from the active mobile `Verification` row the producer names in `context.verificationId` (`UserVerificationService.getOneActiveMobileRecipient`). The row holds the number the code was sent to, and a used or expired row gives none. With no number the `Notification` row and its `sms` delivery row are still written, and no SMS job is added.
5. The use case encrypts the address, the tokens, and the number, and records the recipient and the notification id on the outbox row through `OutboxService.replaceData`. A later attempt reuses the recorded recipient and id.

Step 1 is one `Promise.all` in `src/modules/notification/use-cases/notification.process.use-case.ts`:

```typescript
const [user, settings, tokens] = await Promise.all([
    this.userService.getOneActive(context.userId),
    this.notificationService.getUserSettingPreferences(context.userId),
    this.deviceService.getNotificationTokens(context.userId),
]);
```

`resolveChannels` starts from the kind's pending channels followed by its delivered channels:

- A mandatory kind, or a kind whose type `NotificationSettingContract` does not list, keeps the whole list.
- Any other kind loses each channel the user disabled for the kind's type, when the contract lists that channel for the type. `silent` is listed for no type.
- When only `silent` is left, the result is empty: no row and no send.

A user's settings are one stored row per channel and type, created with the user. An update changes that row.

**Snapshot.** A producer passes `snapshot` on three kinds only: `temporaryPasswordByAdmin`, `resetPassword`, and `resetMfaByAdmin`. Their flows revoke the user's sessions, and a revoked session leaves no device token to read, so the producer's use case reads the tokens of the devices with a live session before it opens its own transaction (the one that revokes) and seals the address and the tokens with `NotificationUtil.sealSnapshot`. A job with a snapshot skips the resolve and takes every channel of the kind, because the three kinds are mandatory.

**Invitee with no account.** `NotificationEmailQueue.notifyUnregisteredInviteEffect` builds an effect for the email queue directly, and the workspace invite flow adds it. It writes no `Notification` row and reads no setting.

## Orchestration and steps

After the recipient, one transaction creates the `Notification` row and adds the channel rows:

- The `Notification` row has the id generated and recorded on the outbox row before the transaction (step 5 of [Recipient and snapshot](#recipient-and-snapshot)), so a retry reuses it. It also has the kind's type and priority, the title and body message paths, and `metadata` built from the context fields the kind names plus the username.
- It has one `NotificationDelivery` row per channel in the resolved list. A delivered channel, `inApp` or `silent`, is stamped with `processedAt` and `sentAt` at creation and needs no job. A pending channel starts with no timestamp. A retry finds the row with its delivery rows already created and skips them (`createIfAbsentInTx`).
- It adds one outbox row per channel with `addManyInTx`, keyed by `notification.idempotencyKey.stepPattern` (`{process}-{notificationId}`, filled with the channel's send process and the notification id), so one row exists per channel per notification and a retry adds no second row ([Outbox row in the transaction][ref-doc-concept-queue-outbox]). A delivery row exists for every resolved channel whether or not its job is added. A job is added for email when the channels hold `email`, for push when they hold `push` and the recipient has a token, and for SMS when they hold `sms` and the recipient has a number.

`NotificationService.createInTx` in `src/modules/notification/services/notification.service.ts` adds the channel rows. The excerpt shows the email block and the add; the push and SMS blocks have the same shape with their own conditions:

```typescript
const effects: IOutboxEffect[] = [];
if (channels.includes(EnumNotificationChannel.email)) {
    const effect = this.notificationEmailQueue.sendEffect(
        kind,
        notificationId,
        context,
        recipient
    );
    effects.push(effect);
}
// ...
if (effects.length > 0) {
    await this.outboxService.addManyInTx(tx, effects);
}
```

A channel use case picks its values from the context by the kind's contract row. `templateFields` name the data of the SES template and of the SMS body, `metadataFields` name the push text properties, and `username` joins each. `dateFields` name the context fields that hold an ISO date a message or a template shows. `Notification.metadata` keeps them as ISO, and `NotificationUtil` formats them to RFC 2822 only for text a person reads: the SES template data, the SMS body data, the push properties, and the list's title and body properties. `verificationMobileNumber`, the one SMS kind, lists no date field.

Step state between attempts lives in the outbox row. A channel use case records `completedSteps` with the whole payload, through `OutboxService.replaceData` or, for the push step `updateSentAt`, `replaceDataInTx` inside the transaction that stamps `sentAt`. A retry skips each completed step: the email job has `sendEmail`, the SMS job has `sendSms`, and the push job has `updateProcessAt`, `sendMulticast`, and `updateSentAt`. A missing delivery row on a push step throws `NotificationPushDeliveryNotFoundException`, and a value that fails to open throws `HelperDecryptFailedException`. No retry heals either failure, so both are unrecoverable: the processor base turns them into BullMQ's `UnrecoverableError` and the job fails without a retry. The email and SMS jobs stamp `sentAt` with an `update()` by notification and channel (`updateDeliverySentAt`), so a missing delivery row fails the job there. The send step is recorded before the stamp, so a retry sends nothing again.

- `processResult` is the one kind through which an async process tells its admin the outcome. It carries a status, a title, a description, and an optional sealed link, and its template colors the status bar.
- Every kind lists `inApp` among its delivered channels, so a user lists every notification in the `inApp` channel, the verification, password, security, and term-policy kinds included. A user marks one or all as read, and reads and updates the settings through the shared routes. A list leaves out the types the user muted in `inApp`: a notification recorded before the mute keeps its `inApp` delivery row, because the resolve drops `inApp` for new notifications only, so the list query (rows with an `inApp` delivery whose type is not muted) hides the earlier ones. A mandatory kind still gets its `inApp` delivery row, and the list hides it too while its type is muted. A secret in a row's metadata is censored.

## Email channel

`NotificationEmailProcessSendUseCase` sends one email:

1. Unless `sendEmail` is recorded, it stamps `processedAt` on the email delivery row.
2. It decrypts the address with the user id as authenticated data, opens the sealed fields, and builds the template data from `templateFields`.
3. It sends the SES template named after the kind from `email.noReplyAddress`. The data merges `homeName` (`frontend.name`), `supportEmail` (`email.supportAddress`), and `homeUrl` (`frontend.baseUrl`) under the template data.
4. It records `sendEmail` after the SES call returns, then stamps `sentAt`. A failure between the send and the record repeats the send on the retry. Only the publication pipeline guards a second email ([Term-policy publication](#term-policy-publication)).

`NotificationEmailDeliveryService.send` in `src/modules/notification/services/notification.email.delivery.service.ts` makes the SES call: the template name is the kind, and the home values sit under the template data:

```typescript
async send(
    kind: EnumNotificationKind,
    email: string,
    templateData: Record<string, string>
): Promise<IAwsSesSendResult> {
    return this.awsSesService.send({
        templateName: kind,
        recipients: [email],
        sender: this.noReplyAddress,
        templateData: { ...this.defaultTemplateData, ...templateData },
    });
}
```

The email processor's limiter matches the SES sending quota (`AwsSesRateLimitPerDuration` per `AwsSesRateLimitDurationInMs`).

`NotificationEmailProcessSendUnregisteredUseCase` sends the invite of an address with no account. It opens the address and the link with the invite reference as authenticated data and sends the `workspaceInvite` template, with the address standing in for the username ([Invites][ref-doc-concept-workspace-delivery]).

Each kind that sends email has one SES Handlebars template of the kind's name, registered in `NotificationTemplateService`. `verificationMobileNumber` and `userAcceptTermPolicy` have none. A seed command upserts the templates in SES ([Email Template Guide][ref-doc-guide-email-template]).

## Push channel and tokens

A push token belongs to a device ownership ([Device][ref-doc-concept-device]). `NotificationPushProcessSendUseCase` sends one push:

1. When Firebase is unset it returns a message, stamps nothing, and sends nothing, and the job completes. The push delivery row keeps no timestamp.
2. Unless `updateProcessAt` is recorded, it stamps `processedAt` on the push delivery row. The step is recorded on the outbox row with the send's outcome.
3. It builds the title and body from the kind's message paths, filling the body with the metadata as properties and leaving the title as written, and calls `NotificationPushDeliveryService.sendMulticast`, which calls `FirebaseService.sendMulticast`. `FirebaseService` splits the tokens into batches of `FirebaseMaxSendPushBatchSize` (500) and takes no batch size from the caller.
4. A token Firebase rejects as invalid is a failure token. A token that failed for a retryable code, with no code, or in a rejected batch is a pending token, one a push retry sends to again. Both stay encrypted on the outbox row as `encryptedFailureTokens` and `encryptedPendingTokens`.
5. A pending token fails the `sendMulticast` step with a retrying `QueueException`, and the retry sends only to the pending tokens.
6. When none is pending, one transaction stamps `sentAt` and `failureTokenCount`, the number of invalid tokens, on the delivery row and clears the invalid tokens from the user's devices.

`FirebaseService.sendMulticast` throws `FirebaseCredentialMismatchException` for a credential-mismatch code and `FirebaseUnavailableException` when every batch rejects. `NotificationPushDeliveryService.sendMulticast` catches either, keeps the recorded tokens, and the use case fails the `sendMulticast` step with a retrying `QueueException` that carries the error as `rawError`.

The push processor's limiter matches the Firebase quota (`FirebaseMaxRateLimitPerDuration`).

A token is cleared by logout, a device refresh that sends a `null` token, a removed ownership, self-deletion, a login or device refresh by another account that carries the same token, a provider rejection, and the stale-token job. `NotificationPushQueue` declares that job as a scheduler on `notification.push.cleanupStaleTokensCron`, in `app.timezone`. It clears the tokens idle past `notification.push.staleTokenThresholdInMs` through `DeviceService.cleanupStaleNotificationTokens`.

## SMS channel

`NotificationSmsProcessSendUseCase` runs the SMS job of a kind whose channels hold `sms`, which is `verificationMobileNumber` alone:

1. Unless `sendSms` is recorded, it stamps `processedAt` on the SMS delivery row.
2. It decrypts the number with the user id as authenticated data, opens the sealed fields, and builds the template data from `templateFields`.
3. It builds the body from the message `notification.sms.<kind>` with the template data and hands it to `NotificationSmsDeliveryService.send`.
4. It records `sendSms`, then stamps `sentAt`.

A retry with `sendSms` recorded skips steps 1 to 3 and the record of step 4: it stamps `sentAt` and nothing else.

`NotificationSmsDeliveryService` is a stub because no SMS provider is chosen. `send` logs the kind and the number as `•••` followed by its last three digits, never the body, and returns. The job still records `sendSms` and stamps `sentAt`, so the delivery row reads as sent although nothing left the application. The SMS processor sets no limiter.

## Payload encryption

`Outbox.data` is readable in the database, so whoever builds a payload encrypts each sensitive field. `NotificationUtil` seals with `HelperEncryptionService.aes256Encrypt` and `app.encryptionSecret` ([Cryptography used][ref-doc-concept-security-cryptography]):

- The sealed fields are the kind's `secrets` (a password, a link, a one-time code), the recipient address, the device tokens, and the mobile number. A sealed field is named `encrypted<Field>`.
- `NotificationQueue.notifyEffect` seals the kind's `secrets` against the user id when it builds the effect for the producer. `NotificationProcessUseCase` seals the address, the tokens, and the number when it records the recipient (`NotificationService.toRecipientRecord`). A snapshot producer seals the address and the tokens with `sealSnapshot`. `notifyUnregisteredInviteEffect` seals against the invite reference.
- The authenticated data is the id the value belongs to: the recipient's user id, or the invite reference for an invitee with no account. A value sealed for one user fails to open in another user's job.
- Ciphertext travels unchanged. A channel use case decrypts right before its SES, FCM, or SMS adapter call, and an email value goes into the template data only.
- A value that fails to open (`HelperDecryptFailedException`) fails the job without a retry, as above.
- A secret that `Notification.metadata` holds stays sealed there and is censored before a response carries it.

`NotificationQueue.notifyEffect` in `src/modules/notification/queues/notification.queue.ts` reads the kind's `secrets`, `keyPattern`, and `queuePriority` from its contract row and seals the secrets against the user id with `NotificationUtil.sealContext`. The key pattern and the priority then go to the row's job key and priority:

```typescript
const { userId, proceedBy } = context;
const { secrets, keyPattern, queuePriority } = NotificationKindContract[kind];
const sealed = this.notificationUtil.sealContext(context, secrets, userId);
```

## Term-policy publication

A publication is a broadcast, so it keeps its own pipeline. The `term-policy` module owns the recipient markers, the fan-out, and the `publish` job ([Publishing and the email fan-out][ref-doc-concept-term-policy-publish]). The notification module owns the `Notification` and `NotificationDelivery` rows, the batch job, and the SES send. The publish job creates each page's rows through `NotificationService.createManyInTx`, called by `TermPolicyProcessPublishUseCase`.

- Each page of recipients adds one `publishTermPolicy` batch job on the `notificationEmail` queue for its new recipients, and one under its existing batch id for each batch of the page that an earlier run left unsent and unclaimed. `NotificationEmailQueue.emailPublishTermPolicyEffect` builds the job. It carries the publication data, the batch id, the acting user's id (`proceedBy`), and one entry per recipient with the address sealed against that recipient's user id. The job key is `notification.idempotencyKey.termPolicyBatchPattern`, or `notification.idempotencyKey.termPolicyBatchResendPattern` carrying the fresh nonce of an admin resend.
- `NotificationEmailProcessPublishTermPolicyUseCase` runs it. It claims the recipients with `claimedAt` and a claim nonce, which keeps delivery to at most once per recipient and marks this job's claim apart from the resend nonce in the job key, and sends one bulk SES call with `NotificationEmailDeliveryService.sendPublishTermPolicy`.
- One transaction holds `TermPolicyRecipientService.markSentInTx`, which marks each recipient sent, and `NotificationService.markEmailSentInTx`, which stamps `processedAt` and `sentAt` on its email delivery row.
- A definite failure is a recipient SES reports as failed: it is released, and the job throws a retrying `QueueException`. An unknown outcome, such as a thrown send or an outcome count that differs from the recipient count, throws `NotificationEmailDeliveryUnknownException` with the claim kept, which fails without a retry, so no recipient gets a second email. When a failed recipient and an unknown status both happen, the `QueueException` wins. A mark or release that fails is an unknown outcome and wins over both.

`NotificationEmailProcessPublishTermPolicyUseCase` in `src/modules/notification/use-cases/notification.email.process-publish-term-policy.use-case.ts` marks the sent recipients and releases the failed ones together, then `assertSettled` picks the error to throw:

```typescript
const [markOutcome, releaseOutcome] = await Promise.allSettled([
    this.markSent(claim.claimNonce, recipients, outcome, proceedBy),
    this.termPolicyRecipientService.release(
        claim.claimNonce,
        outcome.failedUserIds,
        proceedBy
    ),
]);
this.notificationEmailDeliveryService.assertSettled(
    batchId,
    claim.userIds.length,
    outcome,
    markOutcome,
    releaseOutcome
);
```

<!-- REFERENCES -->

[ref-doc-concept-queue]: queue.md
[ref-doc-concept-queue-outbox]: queue.md#outbox-row-in-the-transaction
[ref-doc-concept-device]: device.md
[ref-doc-concept-term-policy]: term-policy.md
[ref-doc-concept-term-policy-publish]: term-policy.md#publishing-and-the-email-fan-out
[ref-doc-concept-dependencies]: dependencies.md#required-aws-ses
[ref-doc-concept-dependencies-optional]: dependencies.md#optional-adapters
[ref-doc-concept-security]: security.md
[ref-doc-concept-security-cryptography]: security.md#cryptography-used
[ref-doc-concept-workspace-delivery]: workspace.md#invites
[ref-doc-guide-email-template]: ../guides/email-template.md
[ref-doc-reference-notification]: ../reference/notification.md
[ref-doc-reference-queue]: ../reference/queue.md
[ref-doc-reference-queue-priorities]: ../reference/queue.md#priorities
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-status-codes-notification]: ../reference/status-codes.md#notification
[ref-doc-guide-notification]: ../guides/notification.md
