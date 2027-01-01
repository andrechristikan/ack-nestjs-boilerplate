---
title: Notification Reference
description: The notification types, priorities, channels, and kinds, the email templates with their placeholders, the user settings, and the job steps, process result statuses, push result codes, queue-side exceptions, and job payloads.
---

# Notification Reference

This page lists the facts of the notification module, for a developer who looks up a kind, a template placeholder, a setting, a job step, a push result code, or a job payload.

## Table of Contents

- [Related Documents](#related-documents)
- [Types](#types)
- [Priorities](#priorities)
- [Channels](#channels)
- [Kinds](#kinds)
- [Email templates](#email-templates)
- [User settings](#user-settings)
- [Steps](#steps)
- [Process result statuses](#process-result-statuses)
- [Push result codes](#push-result-codes)
- [Queue-side exceptions](#queue-side-exceptions)
- [Job payloads](#job-payloads)

## Related Documents

- [Notification][ref-doc-concept-notification]: how a kind listed here becomes a recipient, a row, and a send
- [Notification Guide][ref-doc-guide-notification]: the steps that add a row to Kinds
- [Email Template Guide][ref-doc-guide-email-template]: the steps that edit a template listed under Email templates and sync it to SES
- [Queue Reference][ref-doc-reference-queue]: the queues, jobs, job ids, and priorities that carry each kind
- [Configuration Reference][ref-doc-reference-configuration-notification]: the `notification` and `email` keys behind the settings named here
- [Pagination][ref-doc-concept-pagination]: the cursor paging that the settings list follows
- [Status Codes Reference][ref-doc-reference-status-codes-notification]: the code and message of each request exception named here; the queue-side exceptions carry none

## Types

`EnumNotificationType` is a Prisma enum. `NotificationKindContract` gives each kind one type.

| Type | Holds |
| --- | --- |
| `userActivity` | Account and workspace events: welcome, verification, reauthentication code, workspace invite and join request |
| `securityAlert` | Security events: password, MFA change and reset, login locked, sign-up with the email of an existing account, new device login |
| `transactional` | System events: term policy published or accepted, process result |
| `marketing` | Promotional messages. A setting can address the type, and no kind uses it |

## Priorities

`EnumNotificationPriority` is a Prisma enum stored on the `Notification` row.

| Priority | Used by |
| --- | --- |
| `low` | No kind |
| `normal` | The welcome, workspace, term-policy, and process-result kinds, and `verifiedEmail` and `verifiedMobileNumber` |
| `high` | `verificationEmail` (a link), `verificationMobileNumber`, and `reauthenticationOtp` (a code) |
| `critical` | Every `securityAlert` kind |

The queue priority of a job is a separate value, the `queuePriority` of the kind ([Queue Reference][ref-doc-reference-queue-kinds]).

## Channels

`EnumNotificationChannel` is a Prisma enum. A `Notification` row has one `NotificationDelivery` row per resolved channel.

| Channel | Delivery | `processedAt` and `sentAt` |
| --- | --- | --- |
| `email` | SES, through the `notificationEmail` queue | `processedAt` before the send, `sentAt` after it. A term-policy publication stamps both after the bulk send |
| `push` | Firebase, through the `notificationPush` queue | `processedAt` before the first send, `sentAt` once no token awaits a retry. `failureTokenCount` stores the number of tokens Firebase rejected as invalid; the email and sms stamps write 0 |
| `sms` | A stub adapter with no provider, through the `notificationSms` queue: it logs the kind and the masked number and sends nothing | `processedAt` before the adapter call, `sentAt` after it, as for email |
| `inApp` | The in-app list of the user | Both stamped at creation |
| `silent` | No external delivery: the record only | Both stamped at creation |

## Kinds

`NotificationKindContract` holds one entry per `EnumNotificationKind`. A mandatory kind ignores the user's settings. A pending channel is one a job sends, and a delivered channel is recorded at creation. Every kind lists `inApp` among its delivered channels, so the in-app list holds every notification except those of a type the user has disabled in `inApp`. A kind whose type is `securityAlert` or `transactional` keeps every channel whatever its Mandatory value, because `NotificationSettingContract` lists neither type.

| Kind | Type | Priority | Pending channels | Delivered channels | Mandatory |
| --- | --- | --- | --- | --- | --- |
| `welcome` | `userActivity` | `normal` | email | silent, inApp | no |
| `welcomeSocial` | `userActivity` | `normal` | email | silent, inApp | no |
| `welcomeByAdmin` | `userActivity` | `normal` | email | silent, inApp | no |
| `verificationEmail` | `userActivity` | `high` | email | silent, inApp | yes |
| `verificationMobileNumber` | `userActivity` | `high` | sms | silent, inApp | yes |
| `reauthenticationOtp` | `userActivity` | `high` | email | silent, inApp | yes |
| `verifiedEmail` | `userActivity` | `normal` | email | silent, inApp | no |
| `verifiedMobileNumber` | `userActivity` | `normal` | email | silent, inApp | no |
| `temporaryPasswordByAdmin` | `securityAlert` | `critical` | email, push | silent, inApp | yes |
| `changePassword` | `securityAlert` | `critical` | email | silent, inApp | no |
| `forgotPassword` | `securityAlert` | `critical` | email, push | silent, inApp | no |
| `resetPassword` | `securityAlert` | `critical` | email, push | silent, inApp | yes |
| `resetMfaByAdmin` | `securityAlert` | `critical` | email, push | silent, inApp | yes |
| `changeMfa` | `securityAlert` | `critical` | email, push | silent, inApp | yes |
| `loginLocked` | `securityAlert` | `critical` | email | silent, inApp | yes |
| `existingAccountSignUp` | `securityAlert` | `critical` | email | silent, inApp | yes |
| `newDeviceLogin` | `securityAlert` | `critical` | email, push | silent, inApp | no |
| `publishTermPolicy` | `transactional` | `normal` | email | silent, inApp | no |
| `userAcceptTermPolicy` | `transactional` | `normal` | none | silent, inApp | no |
| `processResult` | `transactional` | `normal` | email | silent, inApp | no |
| `workspaceInvite` | `userActivity` | `normal` | email, push | silent, inApp | no |
| `workspaceJoinRequest` | `userActivity` | `normal` | email, push | silent, inApp | no |
| `workspaceJoinAccepted` | `userActivity` | `normal` | email, push | silent, inApp | no |
| `workspaceJoinRejected` | `userActivity` | `normal` | email, push | silent, inApp | no |

- A kind whose channels hold `email` sends the SES template of its name. `verificationMobileNumber` sends SMS and has no template. `userAcceptTermPolicy` has no pending channel and no template.
- `existingAccountSignUp` tells the owner of an account that somebody tried to sign up with its email: the account exists, and the owner logs in or resets the password. It carries no verification link and no reset link ([User][ref-doc-concept-user-sign-up]).
- `existingAccountSignUp` is sent at most once per user and day: its job id is `notification.idempotencyKey.userDayPattern` (`{process}-{userId}-{day}`, the day in `app.timezone`), and a second sign-up on the same day finds the stored outbox row and adds no notification.
- The invite to an address with no account is not a kind of its own: it sends the `workspaceInvite` template through `NotificationEmailQueue.notifyUnregisteredInviteEffect`.

## Email templates

A template file is `src/modules/notification/templates/notification.<kind-in-kebab-case>.template.hbs`, and the SES template name is the kind. Every email also receives `homeName`, `supportEmail`, and `homeUrl`. `secrets` are the context fields of the kind sealed as `encrypted<Field>` in the job payload, and in `Notification.metadata` when the kind's `metadataFields` names them. The Sealed column lists them, and the job opens them before it builds the template data.

| Kind | File | Subject | Placeholders | Sealed |
| --- | --- | --- | --- | --- |
| `welcome` | `notification.welcome.template.hbs` | `Welcome` | none | none |
| `welcomeSocial` | `notification.welcome-social.template.hbs` | `Welcome Social` | none | none |
| `welcomeByAdmin` | `notification.welcome-by-admin.template.hbs` | `Welcome By Admin` | `password`, `passwordExpiredAt`, `passwordCreatedAt` | `password` |
| `verificationEmail` | `notification.verification-email.template.hbs` | `Email Verification` | `link`, `reference`, `expiredAt`, `expiresInMinutes` | `link` |
| `reauthenticationOtp` | `notification.reauthentication-otp.template.hbs` | `Confirmation Code` | `otp`, `action`, `expiresInMinutes` | `otp` |
| `verifiedEmail` | `notification.verified-email.template.hbs` | `Email Verified` | `reference` | none |
| `verifiedMobileNumber` | `notification.verified-mobile-number.template.hbs` | `Mobile Number Verified` | `reference`, `mobileNumber` | `mobileNumber` |
| `temporaryPasswordByAdmin` | `notification.temporary-password-by-admin.template.hbs` | `Temporary Password By Admin` | `password`, `passwordExpiredAt`, `passwordCreatedAt` | `password` |
| `changePassword` | `notification.change-password.template.hbs` | `Change Password` | none | none |
| `forgotPassword` | `notification.forgot-password.template.hbs` | `Forgot Password` | `link`, `reference`, `expiredAt`, `expiresInMinutes` | `link` |
| `resetPassword` | `notification.reset-password.template.hbs` | `Reset Password` | none | none |
| `resetMfaByAdmin` | `notification.reset-mfa-by-admin.template.hbs` | `Reset Two Factor By Admin` | none | none |
| `changeMfa` | `notification.change-mfa.template.hbs` | `Multi-factor Authentication Changed` | `actionLabel` | none |
| `loginLocked` | `notification.login-locked.template.hbs` | `Login Locked` | `methodLabel`, `lockedUntil` | none |
| `existingAccountSignUp` | `notification.existing-account-sign-up.template.hbs` | `You Already Have an Account` | none | none |
| `newDeviceLogin` | `notification.new-device-login.template.hbs` | `Device Login` | `loginFrom`, `loginWith`, `loginAt`, `browser`, `deviceDetail`, `os`, `ipAddress` | none |
| `publishTermPolicy` | `notification.publish-term-policy.template.hbs` | `Publish Term Policy` | `type`, `version` | none |
| `processResult` | `notification.process-result.template.hbs` | `{{title}}` | `status`, `statusColor`, `title`, `description`, `link`, `linkExpiredAt` | `link` |
| `workspaceInvite` | `notification.workspace-invite.template.hbs` | `Workspace Invite` | `workspaceName`, `inviterName`, `workspaceMemberRole`, `inviteAcceptLink`, `reference`, `expiredAt` | `inviteAcceptLink` |
| `workspaceJoinRequest` | `notification.workspace-join-request.template.hbs` | `New Workspace Join Request` | `workspaceName`, `requesterName`, `joinRequestReviewLink` | `joinRequestReviewLink` |
| `workspaceJoinAccepted` | `notification.workspace-join-accepted.template.hbs` | `Workspace Join Request Accepted` | `workspaceName` | none |
| `workspaceJoinRejected` | `notification.workspace-join-rejected.template.hbs` | `Workspace Join Request Rejected` | `workspaceName`, `rejectReasonLabel` | none |

- `verificationMobileNumber` has no template: its sealed field is `otp`, and its SMS body `notification.sms.verificationMobileNumber` takes `otp`, `reference`, and `expiresInMinutes`.
- Every template also receives `username`: the recipient's username, and the invitee's address for an invite to an address with no account.
- Every date placeholder in the table is in its kind's `dateFields` and arrives formatted to RFC 2822: `passwordExpiredAt` and `passwordCreatedAt` for `welcomeByAdmin` and `temporaryPasswordByAdmin`, `expiredAt` for `verificationEmail`, `forgotPassword`, and `workspaceInvite`, `lockedUntil` for `loginLocked`, `loginAt` for `newDeviceLogin`, and `linkExpiredAt` for `processResult`.
- The publication email carries `type` and `version` as template data of one bulk send, and `username` per recipient.

## User settings

A user holds one `NotificationUserSetting` row for every channel and type pair (5 channels by 4 types), with `isActive` `true`, created with the user. `NotificationSettingContract` lists the pairs a user may toggle:

| Type           | Channels to switch       |
| -------------- | ------------------------ |
| `userActivity` | `email`, `inApp`, `push` |
| `marketing`    | `email`, `push`          |

- The settings list returns only the pairs the contract lists.
- The settings list is cursor-paginated: `data` is the array of setting rows. Its one `orderBy` preset, `latest` (`createdAt` descending), is the default.
- An update names a type (`userActivity` or `marketing`) and a channel (`email`, `push`, or `inApp`) and sets `isActive`. Any other value fails request validation (422, `50300`). `marketing` with `inApp` answers `NotificationInvalidChannelException`, and a pair with no stored row `NotificationSettingInvalidException`.
- Disabling `inApp` for a type gives later non-mandatory notifications of that type no `inApp` delivery row, and hides every notification of the type from the list, mandatory kinds included.
- A notification whose channels are all disabled, or only `silent` after the disabled ones are dropped, is not created: the job completes with the `notification.queue.error.noChannel` message, with no exception and no retry.
- A mandatory kind, and a kind whose type the contract does not list, ignore the settings when the channels are resolved. A pair the contract does not list is not switchable: every `sms` pair, `marketing` with `inApp`, every `securityAlert` and `transactional` pair, and `silent`.

## Steps

`EnumNotificationStep` names the steps a channel job records in `completedSteps` on its outbox row, so a retry skips a completed one.

| Step | Job | Recorded when |
| --- | --- | --- |
| `sendEmail` | `notificationEmail` `send` | The SES call returned |
| `sendSms` | `notificationSms` `send` | The adapter call returned |
| `updateProcessAt` | `notificationPush` `send` | `processedAt` is stamped first. The step joins the outbox row after the Firebase call, in the same write that records the `sendMulticast` outcome |
| `sendMulticast` | `notificationPush` `send` | The send leaves no pending token |
| `updateSentAt` | `notificationPush` `send` | `sentAt` and `failureTokenCount` are stamped in one transaction with the record of this step on the outbox row and the removal of the invalid tokens from the user's devices |

## Process result statuses

`EnumNotificationProcessResultStatus` is the `status` of a `processResult` notification. `NotificationProcessResultStatusColor` gives the `statusColor` the template colors its status bar with.

| Status    | Color     |
| --------- | --------- |
| `success` | `#2e7d32` |
| `warning` | `#ed6c02` |
| `error`   | `#d32f2f` |

## Push result codes

`FirebaseService.sendMulticast` sorts each token by the code Firebase answers. It sends in batches of `FirebaseMaxSendPushBatchSize` (500).

| Outcome | Codes | Result |
| --- | --- | --- |
| Invalid token | `messaging/invalid-registration-token`, `messaging/registration-token-not-registered` | A failure token: kept encrypted in `encryptedFailureTokens`, counted in `failureTokenCount`, and cleared from the user's devices |
| Retryable | `messaging/server-unavailable`, `messaging/internal-error`, `messaging/message-rate-exceeded`, `messaging/device-message-rate-exceeded`, `messaging/unknown-error`, `app/network-error`, `app/network-timeout`, no code, and every token of a rejected batch | A pending token: kept in `encryptedPendingTokens` and sent again on the retry |
| Credential mismatch | `messaging/mismatched-credential` | `FirebaseCredentialMismatchException` fails the `sendMulticast` step |

- A rejected batch is a batch whose send call fails as a whole, with no answer per token, while another batch answers. Its tokens are pending. When every batch rejects, `FirebaseService.sendMulticast` throws `FirebaseUnavailableException`.
- A credential mismatch on any token throws out of `FirebaseService.sendMulticast`, so the call classifies no token of any batch. `NotificationPushDeliveryService.sendMulticast` catches the exception, as it catches `FirebaseUnavailableException`, and keeps the recorded failure and pending tokens. The use case then throws a retrying `QueueException` that carries the exception as `rawError`: `FirebaseCredentialMismatchException` is not a `QueueException` itself. The retry sends to the recorded pending tokens, or to every token when none is recorded.
- A token that fails with any other code is neither a failure token nor a pending token: it is not sent to again, and it stays on the user's devices.

## Queue-side exceptions

These exceptions extend `QueueUnrecoverableException`, so the processor base ends the job with no retry. They carry no status code.

| Exception | Thrown when |
| --- | --- |
| `NotificationPushDeliveryNotFoundException` | A push step finds no `NotificationDelivery` row for the notification and channel |
| `NotificationEmailDeliveryUnknownException` | A term-policy bulk send throws, returns a different number of outcomes than recipients, or reports an unknown status, or a mark or release of the recipients is rejected. It carries `batchId` and `unknownCount` |

A value that fails to open throws `HelperDecryptFailedException`, which the processor base ends the same way.

## Job payloads

A job added from an outbox row carries `{ outboxId }` and the row keeps the payload. The `cleanupStaleTokens` scheduler job carries `{}` and has no outbox row. Every field named `encrypted<Field>` is sealed ([Payload encryption][ref-doc-concept-notification-encryption]). A queue's jobs, job ids, and options are in the [Queue Reference][ref-doc-reference-queue].

- `notify` on the `notification` queue: `kind`, `context` (the kind's fields with its secrets sealed, plus `userId`, `proceedBy`, `snapshot`, and `verificationId`), `recipient` (`null` until the use case records it), and `notificationId` (`null` until then).
- `send` on the `notificationEmail` queue: `kind`, `notificationId`, `userId`, `username`, `encryptedEmail`, `context`, and `completedSteps`.
- `send` on the `notificationSms` queue: `kind`, `notificationId`, `userId`, `username`, `encryptedMobileNumber`, `context`, and `completedSteps`.
- `send` on the `notificationPush` queue: `kind`, `notificationId`, `userId`, `username`, `encryptedTokens`, `context`, `completedSteps`, `encryptedPendingTokens`, and `encryptedFailureTokens`.
- `sendUnregistered` on the `notificationEmail` queue: `encryptedEmail` and `context`, the invite fields with `reference` as the invite reference and `inviteAcceptLink` sealed as `encryptedInviteAcceptLink`.
- `publishTermPolicy` on the `notificationEmail` queue: `data` (`termPolicyId`, `type`, `version`, `recipientCutoffAt`, and `resendNonce`), `batchId`, `proceedBy`, and `recipients`, each with `userId`, `notificationId`, `encryptedEmail`, and `username`.

<!-- REFERENCES -->

[ref-doc-concept-notification]: ../concepts/notification.md
[ref-doc-concept-notification-encryption]: ../concepts/notification.md#payload-encryption
[ref-doc-concept-user-sign-up]: ../concepts/user.md#sign-up-and-personal-workspace
[ref-doc-concept-pagination]: ../concepts/pagination.md
[ref-doc-guide-notification]: ../guides/notification.md
[ref-doc-guide-email-template]: ../guides/email-template.md
[ref-doc-reference-queue]: queue.md
[ref-doc-reference-queue-kinds]: queue.md#jobs
[ref-doc-reference-configuration-notification]: configuration.md#notification
[ref-doc-reference-status-codes-notification]: status-codes.md#notification
