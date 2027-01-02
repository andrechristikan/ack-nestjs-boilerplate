---
title: Sensitive Data Reference
description: Every sensitive datum the application stores or processes, its protection level, and what each level gets at rest, in payloads, in logs, in responses, in retention, and in integrity checks.
---

# Sensitive Data Reference

Each sensitive datum of the application, sorted into protection levels. Check here how it is stored, logged, returned, and kept, whether you are writing code or auditing it.

## Table of Contents

- [Related Documents](#related-documents)
- [Levels](#levels)
    - [Credential](#credential)
    - [Personal](#personal)
    - [Internal](#internal)
- [Encoded-only data](#encoded-only-data)
- [Transit](#transit)

## Related Documents

- [Cryptography used][ref-doc-concept-security-cryptography]: the algorithms, the two encryption roots, and the purpose and context of the sealed values named here
- [Redacted keys][ref-doc-reference-logging-redacted-keys]: the keys that keep a datum out of a log line
- [Scrubbing][ref-doc-concept-sentry-scrubbing]: the event scrub that applies the redacted keys and the client-IP keys
- [Configuration Reference][ref-doc-reference-configuration]: every retention and TTL key named below
- [Outbox row in the transaction][ref-doc-concept-queue-outbox]: the row that holds a job payload
- [Payload encryption][ref-doc-concept-notification-payload-encryption]: how a notification payload is sealed
- [Lifecycle and revocation][ref-doc-concept-session-lifecycle]: the revocation and retention purge of session data
- [MFA][ref-doc-concept-mfa]: the TOTP secrets, backup codes, and challenges listed here
- [Self-deletion and purge][ref-doc-concept-user-deletion]: the fields self-deletion clears
- [Reading entries][ref-doc-concept-activity-log]: the request log of an entry and its masking
- [Database Reference][ref-doc-reference-database]: the models that hold these data
- [Field Access Reference][ref-doc-reference-field-access]: which audience reads each field of the data listed here
- [Keys and secrets][ref-doc-production-keys]: where the secrets live

## Levels

A datum sits in the level of its most sensitive use. Each level has the same entry: its data, and its protection at rest, in job and outbox payloads, in logs, in responses, in retention, and in integrity checks.

| Level | Holds |
| --- | --- |
| Credential | a value that proves an identity or opens an account, a session, or an encrypted value |
| Personal | a value that identifies or locates a person |
| Internal | every other field |

A sealed value is AES-256-GCM under `APP_ENCRYPTION_SECRET` unless the entry names another root, with a purpose constant and a context id ([Cryptography used][ref-doc-concept-security-cryptography]). A digest is SHA-256 (`HelperHashService.sha256Hash`) and a password hash is argon2id (`argon2Hash`). `Outbox.data` is readable in the database, so a credential and a contact value a payload carries travel sealed; the request log, the `username`, the ids, and internal data travel plain.

### Credential

Data:

| Datum | Field or payload | At rest |
| --- | --- | --- |
| Password | `User.password`, `PasswordHistory.password` | argon2id hash |
| Generated password (admin create, import, admin reset) | the same two fields, and `encryptedPassword` in the notification context | argon2id hash; sealed in the payload |
| TOTP secret | `MfaTotp.secret` | sealed under `MFA_TOTP_ENCRYPTION_SECRET`, purpose `mfa.totp.secret`, context the user id |
| TOTP pending secret | `MfaTotp.pendingSecret` | sealed the same way |
| Backup code | `Mfa.backupCodes` | argon2id hash of each code |
| Access and refresh token | none | not stored |
| Session `jti` | `Session.jtiDigest`, and `jtiDigest` in the session login cache entry | SHA-256 digest |
| Email verification link token, and the one-time codes of mobile number verification and reauthentication | `Verification.token` | SHA-256 digest |
| Password reset token | `ForgotPassword.token` | SHA-256 digest |
| Workspace invite token | `WorkspaceInvite.token` | SHA-256 digest |
| Social login nonce | `AuthSocialNonce.nonceHash` | SHA-256 digest |
| Social provider token | `UserSocial.encryptedToken`, and `encryptedToken` in the `revokeSocialToken` payload | sealed under `APP_ENCRYPTION_SECRET`, purpose `user.social.token`, context the user id |
| MFA challenge token | `MfaChallenge.tokenHash` | SHA-256 digest |
| API key secret | `ApiKey.hash`, the digest of `<key>:<secret>`, also in the API key cache entry | SHA-256 digest; `ApiKey.key` is stored plain |
| Encryption roots and JWT private keys | `APP_ENCRYPTION_SECRET`, `MFA_TOTP_ENCRYPTION_SECRET`, `AUTH_JWT_ACCESS_TOKEN_PRIVATE_KEY`, `AUTH_JWT_REFRESH_TOKEN_PRIVATE_KEY` | environment variables and Vault; no row holds them |
| Storage credentials | `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | environment variables; no row holds them |
| Signed upload or download link | `url` and `headers` of a signed upload response, `url` of a signed download response | not stored |
| Export download link | `link` of the export `processResult` notification | sealed in the notification payload under purpose `notification.payload` |

A passkey public key and a WebAuthn challenge are stored plain and sit in the Internal level.

- At rest:
    - A value the application only compares is a digest, and a value it reads back is sealed.
    - A cache entry holds the digest too: the session login entry keeps `jtiDigest` for `session.loginCacheTtlInMs` ([Configuration Reference: session][ref-doc-reference-configuration-session]), and the API key entry keeps `hash` for `auth.xApiKey.cacheTtlInMs` ([Configuration Reference: auth][ref-doc-reference-configuration-auth]).
    - The roots and the private keys come from the environment or from Vault ([Keys and secrets][ref-doc-production-keys]).
- In job and outbox payloads:
    - A secret of a notification kind (a password, a link, a one-time code) travels as `encrypted<Field>`, sealed under purpose `notification.payload` with the recipient's user id as context.
    - The raw token inside a verification, reset, or invite link travels only inside the sealed link.
    - The sealed secrets stay sealed in the outbox payloads and are opened only to send. `Notification.metadata` holds the fields that `metadataFields` of the kind lists and the recipient's `username`, plain. A `publishTermPolicy` row holds `type` and `version` alone. No kind lists a password, a link, or a one-time code in `metadataFields`.
    - A password the user sets is in no payload. Only a generated password travels sealed, in the `welcomeByAdmin` and `temporaryPasswordByAdmin` kinds, whose contract lists `password` in `secrets`.
    - A raw nonce or backup code is in no payload, and the raw refresh token lives in the request context of the refresh route only.
- In logs:
    - A credential is never written to a log line or an error message, and a Sentry event is scrubbed with the same key list.
    - The redacted keys cover the password, token, secret, nonce, authorization code, PKCE code verifier, one-time code, backup code, challenge token, invite token, access and refresh token, private key, and API key names ([Redacted keys][ref-doc-reference-logging-redacted-keys]).
    - The names of a digest field (`jtiDigest`, `tokenHash`, `nonceHash`, `hash`) are not on the list.
- In responses:
    - A credential is returned only in the response that issues it, and no response returns a stored digest or hash.
    - `accessToken` and `refreshToken` (`AuthTokenResponseSchema`) are returned once, at login and refresh.
    - `challengeToken` is returned once, at the MFA login, passkey login, reset-password challenge, passkey registration, and passkey reauthentication routes.
    - `nonce` (`AuthSocialNonceResponseSchema`) is returned once, when a social login starts.
    - `secret` and `otpauthUrl` (`MfaTotpSetupResponseSchema`) are returned once, at TOTP setup.
    - `backupCodes` (`MfaBackupCodesResponseSchema`) are returned at regeneration always. TOTP enable and passkey registration (`MfaPasskeyRegisterResponseSchema`) return them only when the user holds no code, and `null` otherwise.
    - `secret` (`ApiKeyCreateResponseSchema`) is returned when an admin creates or resets an API key.
    - `url` and `headers` (`StorageSignedUploadResponseSchema`) are returned when a client asks to upload a profile photo, an import CSV, or term policy content, and the link lives `expiresInMs` (`user.photoSignedUploadExpiresInMs`, `user.importSignedUploadExpiresInMs`, `termPolicy.content.signedUploadExpiresInMs`).
    - `url` (`StorageSignedDownloadResponseSchema`) is returned when an admin asks to download term policy content, and the link lives `termPolicy.content.signedDownloadExpiresInMs`.
    - The export download link reaches the admin only through the `processResult` notification and lives `user.export.signedDownloadExpiresInMs`.
    - A notification list carries no credential, because `Notification.metadata` holds none.
- Retention:
    - Each module purges its own rows with a daily `purgeExpired` job on its own queue.
    - The `session` queue (`session.purgeExpiredCron`, [Configuration Reference: session][ref-doc-reference-configuration-session]) deletes `Session` rows `session.retentionInMs` after `expiredAt`, revoked or not. `expiredAt` is the token's original expiry: a revoke sets `isRevoked` and `revokedAt` and leaves it.
    - The `mfa` queue (`mfa.purgeExpiredCron`) deletes `MfaChallenge` rows `mfa.challengeRetentionInMs` ([Configuration Reference: mfa][ref-doc-reference-configuration-mfa]) after `expiredAt`.
    - The `userAuth` queue (`user.purgeExpiredCron`, [Configuration Reference: user][ref-doc-reference-configuration-user]) deletes `Verification` rows `verification.retentionInMs` ([Configuration Reference: verification][ref-doc-reference-configuration-verification]) after `expiredAt`, and `ForgotPassword` rows `forgotPassword.retentionInMs` ([Configuration Reference: forgotPassword][ref-doc-reference-configuration-forgot-password]) after `expiredAt`.
    - The `passwordHistory` queue (`passwordHistory.purgeExpiredCron`) deletes a `PasswordHistory` row at its `expiredAt`, the end of its reuse period: `auth.password.periodInDays` after the password was set ([Configuration Reference: auth][ref-doc-reference-configuration-auth]).
    - `AuthSocialNonce` rows are deleted when the nonce is consumed, and each issue deletes the expired rows. A nonce expires `auth.social.nonce.expiresInMs` after issue ([Configuration Reference: auth][ref-doc-reference-configuration-auth]).
    - `MfaTotp` is deleted when TOTP is disabled. An admin MFA reset or self-deletion removes every factor and the backup codes.
    - A `WorkspaceInvite` row keeps its token digest after it is accepted, revoked, or expired.
    - An `ApiKey` row stays after an admin deletes it: the delete is a soft delete, and the row keeps `key` and `hash`.
    - The `outbox` queue's daily `scrubExpired` job (`outbox.scrubExpiredCron`) empties `Outbox.data` and `lastError` of a `completed` or `failed` row `outbox.retentionInMs` after its last update and sets `scrubbedAt`. The row stays.
    - A failed row's `lastError`, and the `Job failed` job-log line, hold the error's identifier chain only: each `cause` level's `name` with its `statusCode` or its own `code`, joined by `>`, such as `AppUnknownException 50000 > MessageRejected`. They hold no message, so no recipient address or provider text reaches the column. A row the sweep reconciles holds BullMQ's `failedReason`.
- Integrity:
    - A sealed value carries the AES-256-GCM authentication tag and binds its context. A value sealed for another id fails to open with `HelperDecryptFailedException`, and the job that reads it stops without a retry.
    - An undecryptable TOTP secret answers `MfaTotpSecretUnavailableException`.
    - A digest compared in application code goes through `HelperHashService.sha256Compare`, which uses `timingSafeEqual`. A verification, reset, invite, or challenge token, or a social login nonce, is found by an equality query on its digest.
    - A password or backup code is checked with `argon2Compare`.
    - A JWT verifies against the JWKS: ES256 for the access token and ES512 for the refresh token.

### Personal

Data:

| Datum | Field or payload | At rest |
| --- | --- | --- |
| Email address | `User.email`, `WorkspaceInvite.email`, `Verification.to`, `ForgotPassword.to` | plain |
| Mobile number | `UserMobileNumber.number` and `phoneCode`, `Verification.to` | plain |
| Profile | `User.name`, `username`, `gender`, `photo`, `countryId` | plain |
| Personal workspace name | `Workspace.name` of the personal workspace, set at creation from the `username` by `workspace.personalNamePattern` | plain |
| Names in a notification | in `Notification.metadata`: the recipient's `username` in every kind except `publishTermPolicy`; `inviterName` of the `workspaceInvite` kind and `requesterName` of the `workspaceJoinRequest` kind, each the person's `name`, else `username`; `workspaceName` of the `workspaceInvite`, `workspaceJoinRequest`, `workspaceJoinAccepted`, and `workspaceJoinRejected` kinds, a personal workspace name included | plain |
| Join request message | `WorkspaceJoinRequest.message`, free text a user writes to a workspace | plain |
| Social identity | `UserSocial.subject` | plain |
| Last login address | `User.lastIpAddress` | plain |
| Request log of a row | `ipAddress`, `userAgent`, and `geoLocation` of `ActivityLog` and `Session` | plain |
| Device | `fingerprint` and `name` of `Device`, and of `MfaChallenge.device` for a pending MFA login | plain |
| Fingerprint in the shared-fingerprint analytic snapshot | `AnalyticSnapshotItem.key` and `data` | plain |
| Access token claims | `username` in the access token payload | signed, not encrypted ([Encoded-only data](#encoded-only-data)) |
| Profile photo object | the object `User.photo` names, under `user.photoScopePrefixPattern` | plain, in the public bucket: anyone with its URL reads it |
| Admin user import | the uploaded CSV object under `user.importScopePrefixPattern`, holding `email`, `name`, and `username` | plain, in the private bucket |
| Admin user export | the CSV object at `user.export.pathPattern`, holding `name`, `username`, `email`, and the account fields | plain, in the private bucket |
| Push token | `DeviceOwnership.notificationToken` | plain |
| Push token of a pending MFA login | `MfaChallenge.device.encryptedNotificationToken` | sealed under `APP_ENCRYPTION_SECRET`, purpose `mfa.challenge.notificationToken`, context the user id |
| Mobile number in a notification | `encryptedMobileNumber` in `Notification.metadata` of the `verifiedMobileNumber` kind | sealed under `APP_ENCRYPTION_SECRET`, purpose `notification.payload`, context the user id |

- At rest:
    - Every value above is stored plain, except the push token of a pending MFA login and the mobile number in a notification, because the application searches, sends to, or shows it.
    - The email address is stored in lower case.
    - A push token is read back to send, and `DeviceOwnership.notificationToken` is queried by value.
- In job and outbox payloads:
    - The recipient address, mobile number, and device tokens travel as `encryptedEmail`, `encryptedMobileNumber`, `encryptedTokens`, `encryptedPendingTokens`, and `encryptedFailureTokens`, sealed under purpose `notification.payload` with the recipient's user id as context.
    - An invitee with no account gets the address and link sealed under purpose `notification.payload` with the invite reference as context.
    - An admin import row carries `encryptedEmail`, sealed under purpose `user.import` with the importing admin's id as context.
    - The `username` and ids travel plain.
    - The request log (`ipAddress`, `userAgent`, `geoLocation`) travels plain in every activity-entry payload and in the `activityLog` part of the import, export, self-deletion, and workspace deletion payloads.
- In logs:
    - When `logger.accessLogEnabled` is on ([Configuration Reference: logger][ref-doc-reference-configuration-logger]), the access log records the client IP and the user agent: `req.ip` (the forwarded address under `trust proxy`, else the socket address) and the `User-Agent` header, as received, with `userId` in the record.
    - Who reads the logs and how long they are kept belong to the log sink ([Observability][ref-doc-production-observability]).
    - The redacted keys cover the `x-anonymous-id` header, the client-chosen id of a feature-flag rollout, so the access log and a Sentry event carry `[REDACTED]` in its place.
    - Redaction matches a whole key name, case-insensitive. The redacted keys cover `location`, `gps`, `coordinates`, `latitude`, and `longitude`. A field named `email`, `ipAddress`, or `notificationToken` is not redacted, so its value reaches a log line, and the `extra` and `contexts` of a Sentry event, as it is ([Redacted keys][ref-doc-reference-logging-redacted-keys]).
    - `dataCollection` sets `userInfo` and `cookies` to `false` in Sentry, so Sentry attaches neither the user nor the client IP itself. The Sentry scrubbers also redact the keys of `LoggerSentryClientIpFields`: `ip`, the field the request log writes, and the client-IP headers, such as `x-forwarded-for` and `x-real-ip`. So `req.ip` and those headers are `[REDACTED]` in a log line sent to Sentry, in the request headers of an event, and in the span header attributes the SDK copies from the request ([Redacted keys][ref-doc-reference-logging-redacted-keys]). The JWT access and refresh guards set the Sentry user to its id alone (`{ id }`); a public route, an API-key route, and a job set none ([Sentry user][ref-doc-concept-sentry-user]).
- In responses:
    - An email address and a mobile number are censored in every response body outside the `/admin` scope with `HelperStringService.censorEmail` and `censorMobileNumber`: the profile, the mobile number routes, and the notification list. The admin user routes answer them whole. A membership is the exception for an email: a workspace `owner` or `admin` reads it whole on the workspace member list and the invite routes, and a project `admin` or a workspace `owner` or `admin` reads it whole on the project member list. The member lists censor it for every other caller.
    - The access token returned at login and refresh carries no email and the `username` whole, because its payload is signed and not encrypted ([Encoded-only data](#encoded-only-data)).
    - A name, username, and photo are whole wherever `UserRefResponseSchema` embeds them, and that schema carries no email. `UserMemberResponseSchema` adds the email in the workspace and project member responses.
    - `lastIpAddress` is in the owner's profile and the admin user detail, and the admin list omits it.
    - `SessionResponseSchema` answers `ipAddress`, `userAgent`, and `geoLocation` whole to the owner and to an admin ([Field Access Reference: Session][ref-doc-reference-field-access-session]).
    - The request log of an activity entry is whole for the entry's actor and for an admin. The shared activity-log scope answers `null` for another actor's entry ([Activity log entry][ref-doc-reference-field-access-activity-log]).
    - A push token is in no response: `DeviceOwnershipResponseSchema` carries `notificationProvider` and no token, and the device carries no fingerprint.
- Retention:
    - Self-deletion rewrites `email` and `username` to `deleted.<id>`. It clears `password` and the password fields, `name`, `gender`, `photo`, `lastIpAddress`, and the last-login fields, deletes the user's `PasswordHistory` rows, and queues the delete of the profile photo object. It soft-deletes the mobile numbers, rewriting each `number` to `deleted-{id}`, deletes the social links, queues a revoke of each stored provider token at its provider, and revokes every session and device ownership ([Self-deletion and purge][ref-doc-concept-user-deletion]). It soft-deletes the personal workspace and rewrites that row's `name` to `deleted-<id>`, the workspace's own id (`workspace.deletedPersonalNamePattern`). It rewrites nothing in another user's notifications: `inviterName`, `requesterName`, and `workspaceName` in their `metadata` keep their values. The `Notification` rows under the deleted user's own `userId` stay, and the `username` in their `metadata` keeps its value.
    - A photo replacement or removal queues the delete of the previous profile photo object.
    - A refresh of an analytic snapshot deletes the items of the earlier runs, the copied fingerprints included.
    - The `activityLog` queue's daily `purgeExpired` job (`activityLog.purgeExpiredCron`) deletes `ActivityLog` rows `activityLog.retentionInMs` after `createdAt`, and the request log goes with them ([Configuration Reference: activityLog][ref-doc-reference-configuration-activity-log]).
    - A push token is cleared (`notificationToken` and `notificationProvider` set to `null`) when its ownership is revoked by a device removal or self-deletion, at logout, when a login or a device refresh registers the same token for another user, when a device refresh sends `notificationToken` as `null`, by a failed send's token cleanup, and by the daily `cleanupStaleTokens` job (`notification.push.cleanupStaleTokensCron`) on an ownership idle longer than `notification.push.staleTokenThresholdInMs` ([Configuration Reference: notification][ref-doc-reference-configuration-notification]). The `DeviceOwnership` row has no purge.
    - The import CSV is deleted by the `deleteImport` job that the import route writes in the same transaction as the import job (`user` queue, [Queue Reference: Jobs][ref-doc-reference-queue-jobs]).
    - The export CSV has no job that deletes it. Its path sits under `storage.temporaryPath` ([Configuration Reference: storage][ref-doc-reference-configuration-storage]), and the lifecycle rule of the private bucket expires that prefix ([S3 buckets][ref-doc-production-s3-buckets]). The application sets no lifecycle rule.
    - A refused import adds the same `deleteImport` row, after the key and missing-object checks. A CSV that is never submitted, or whose import ends in an outage or an unexpected error, stays in the private bucket until that same lifecycle rule expires it.
    - `Session` rows follow the retention of the Credential level, and so do the `to` of `Verification` and `ForgotPassword`.
    - `Device`, `Notification` (with the sealed mobile number and the plain names in its `metadata`, the recipient's `username` included), `NotificationDelivery`, `WorkspaceInvite`, and `WorkspaceJoinRequest` rows have no purge, and an `Outbox` row is never deleted.
- Integrity:
    - A sealed value has the same authentication and context binding as in the Credential level.
    - A plain field has no check beyond the database.

### Internal

Data: every other model and field, such as statuses, roles, workspace and project names, flags, and timestamps. The models are in [Database Reference][ref-doc-reference-database].

- At rest: plain.
- In job and outbox payloads: plain, with the ids a job needs.
- In logs: plain, with the redacted keys applied wherever a key matches.
- In responses: whole, per the response schema of the route ([Field Access Reference][ref-doc-reference-field-access]).
- Retention: a row is kept unless a Credential or Personal entry above names the job that deletes it.
- Integrity: the database constraints and the guarded writes of each flow.

## Encoded-only data

Three tokens leave the application encoded and carry data: the access token, the refresh token, and the cursor token.

- The access token payload holds `userId`, `roleId`, `username`, `sessionId`, `deviceOwnershipId`, `loginAt`, `loginFrom`, and `loginWith`, with the claims `jti`, `iat`, `exp`, `aud`, `iss`, and `sub` (the user id). The payload is signed and not encrypted, so the holder reads it.
- The refresh token payload holds `userId`, `sessionId`, `deviceOwnershipId`, `loginAt`, `loginFrom`, and `loginWith`, with the same claims. It has no username or role.
- A cursor token holds the sort-field values of the last row (`values`) and a `fingerprint`, the first 16 characters of the SHA-256 of the scope, the filters, and the sort. It is sealed with AES-256-GCM under `APP_ENCRYPTION_SECRET`, purpose `PaginationCursor`, and the fixed context `PaginationCursorContext`, because a cursor has no owner. A cursor whose fingerprint differs from the request answers `PaginationInvalidCursorPaginationParamsException` (422) ([Pagination][ref-doc-concept-pagination]).

## Transit

TLS on client traffic and on the dependency connections is a deployment setting: [TLS Guide][ref-doc-guide-tls].

<!-- REFERENCES -->

[ref-doc-concept-security-cryptography]: ../concepts/security.md#cryptography-used
[ref-doc-reference-logging-redacted-keys]: logging.md#redacted-keys
[ref-doc-concept-sentry-scrubbing]: ../concepts/sentry.md#scrubbing
[ref-doc-concept-sentry-user]: ../concepts/sentry.md#sentry-user
[ref-doc-reference-configuration]: configuration.md
[ref-doc-reference-configuration-session]: configuration.md#session
[ref-doc-reference-configuration-activity-log]: configuration.md#activitylog
[ref-doc-reference-configuration-auth]: configuration.md#auth
[ref-doc-reference-configuration-user]: configuration.md#user
[ref-doc-reference-configuration-mfa]: configuration.md#mfa
[ref-doc-reference-configuration-verification]: configuration.md#verification
[ref-doc-reference-configuration-forgot-password]: configuration.md#forgotpassword
[ref-doc-reference-configuration-notification]: configuration.md#notification
[ref-doc-reference-configuration-storage]: configuration.md#storage
[ref-doc-reference-queue-jobs]: queue.md#jobs
[ref-doc-production-s3-buckets]: ../production.md#s3-buckets
[ref-doc-reference-configuration-logger]: configuration.md#logger
[ref-doc-concept-queue-outbox]: ../concepts/queue.md#outbox-row-in-the-transaction
[ref-doc-concept-notification-payload-encryption]: ../concepts/notification.md#payload-encryption
[ref-doc-concept-session-lifecycle]: ../concepts/session.md#lifecycle-and-revocation
[ref-doc-concept-mfa]: ../concepts/mfa.md
[ref-doc-concept-user-deletion]: ../concepts/user.md#self-deletion-and-purge
[ref-doc-concept-activity-log]: ../concepts/activity-log.md#reading-entries
[ref-doc-concept-pagination]: ../concepts/pagination.md
[ref-doc-reference-database]: database.md
[ref-doc-reference-field-access]: field-access.md
[ref-doc-reference-field-access-activity-log]: field-access.md#activity-log-entry
[ref-doc-guide-tls]: ../guides/tls.md
[ref-doc-production-observability]: ../production.md#observability
[ref-doc-reference-field-access-session]: field-access.md#session
[ref-doc-production-keys]: ../production.md#keys-and-secrets
