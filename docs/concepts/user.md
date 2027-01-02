---
title: User
description: How a user account is created, verified, edited, locked, blocked, and deleted, and how an admin imports and exports users.
---

# User

The `user` module runs the whole life of an account. Read this before you change a sign-up, password, status, or deletion flow.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Sign-up and personal workspace](#sign-up-and-personal-workspace)
- [Email and mobile verification](#email-and-mobile-verification)
- [Profile](#profile)
- [Password, reset, and history](#password-reset-and-history)
- [Status and lockout](#status-and-lockout)
- [Self-deletion and purge](#self-deletion-and-purge)
- [Import and export by admin](#import-and-export-by-admin)

## Related Documents

- [Authentication][ref-doc-concept-authentication]: the login flows and the password checks the account flows call
- [Session][ref-doc-concept-session]: the sessions a password change, a status change, and a self-deletion revoke
- [MFA][ref-doc-concept-mfa]: the factors, the MFA lock, and the reauthentication proof the account actions require
- [Device][ref-doc-concept-device]: the ownerships a self-deletion revokes
- [Authorization][ref-doc-concept-authorization]: the role a new user receives and the guard that checks the account
- [Term Policy][ref-doc-concept-term-policy]: the acceptances a sign-up records
- [Workspace][ref-doc-workspace]: the personal workspace and the invites a sign-up uses
- [File Upload][ref-doc-concept-file-upload]: the presigned upload, the CSV import and export, the profile photo removal, and the storage kit
- [Notification][ref-doc-notification]: the emails and notifications these flows send
- [Activity Log][ref-doc-activity-log]: the entries these flows write
- [Configuration Reference][ref-doc-reference-configuration]: the `user`, `verification`, and `forgotPassword` keys this page names
- [Status Codes Reference][ref-doc-reference-status-codes]: the code and message of each exception named here

## Overview

The diagram shows the `user` module and the components its flows work with. A route reaches a use case through a controller, and the use case calls the services of the modules a flow spans inside one transaction.

```mermaid
flowchart TB
    RQ["Request<br/>five scopes"] --> CT["User controllers"]
    CT --> UC["User use cases<br/>one transaction"]
    UC --> US["User services<br/>and repositories"]
    UC --> PM["Auth, session, MFA, device,<br/>password history, term policy,<br/>country, role"]
    UC --> WP["Workspace and project<br/>services"]
    US --> DB[("MongoDB")]
    PM --> DB
    WP --> DB
    US --> S3["Object storage<br/>photo, import, export"]
    UC --> S3
    UC -.->|outbox rows| QU["User and user auth queues"]
    UC -.->|outbox rows| QO["Notification, activity log,<br/>and session queues"]
    QU --> PR["User processors"]
    PR --> UC
```

- A user has one status, `active`, `inactive`, or `blocked`, and the guard of every logged-in route reads it. Sign-up, social sign-up, admin create, and import create the user `active`.
- `blocked` is final: no admin action on the account, a status change included, touches a blocked user. An admin ownership transfer moves a workspace away from one. `inactive` is reversible.
- The module groups its use cases by flow. Login is in [Authentication][ref-doc-concept-authentication]. `UserRegistrationService` builds the account a sign-up or a social sign-up writes, `UserService` the one an admin create writes, and `UserImportService` the ones an import writes.
- The password policy and hashing belong to the `auth` module, the password history to `password-history`, the factors to `mfa`, the sessions to `session`, and the devices to `device`. A use case of the `user` module calls their services in one transaction.
- Contact values are censored in every response outside the `/admin` scope. The `/admin` scope answers the full value. A workspace invite and a membership response are the exceptions for an email: who reads a member's or an invite's address whole is in [Roles and ownership][ref-doc-concept-workspace-member-email].

## Sign-up and personal workspace

Sign-up (`UserSignUpUseCase`) is behind the `signUp` flag. It answers 201 with the message "Check your email to finish signing up." and no data, whether or not an account holds the email.

The body carries the email, the username, the password, the country, the client kind, the two consent flags `cookies` and `marketing`, an optional display name, and an optional invite token. Before the transaction opens, one parallel batch checks:

- the invite, when a token is present, and the email it names
- the default role, `user.default.role`
- whether an account holds the email
- the username: its pattern, a whole-word bad-word list, and whether it is free
- the latest published term policies of `termsOfService` and `privacy`, plus `cookies` and `marketing` when accepted
- the country
- the password policy ([Password checks][ref-doc-concept-authentication-password])

After the batch, the flow runs in this order:

1. The username is asserted, so a refused username answers the same whatever the email is: `UserUsernameNotAllowedException` (400, `51013`), `UserUsernameContainBadWordException` (400, `51014`), or `UserUsernameExistException` (409, `51003`).
2. The password is hashed, for a free email and for a held one alike (`UserRegistrationService.prepareSignUp`).
3. The flow branches on whether an account holds the email.

A free email creates the account. One transaction, with the timeout `user.createTimeoutInMs`, writes:

1. The user row, unverified, with the default role.
2. An empty `Mfa` row, a password history row of type `signUp`, the email `Verification` row, and the default notification settings.
3. The personal workspace, with or without an invite: the user is its `owner`, the row carries `isPersonal`, the name comes from `workspace.personalNamePattern`, and the slug is random. The slug candidates are drawn up front, up to `workspace.slugMaxAttempts`. A collision moves to the next candidate, and running out answers `AppUnknownException`.
    - With an invite the same transaction also accepts it: the user joins the inviting workspace, and the invite's project and role when it names them.
    - The user's last workspace is the inviting one with an invite, and the personal one without.
4. The term-policy acceptances of the types above.
5. The outbox rows: the welcome notification, the verification email, and the activity entries.

An email that an account holds creates no account:

- No user, workspace, term-policy acceptance, verification, or activity-log entry is written, and an invite the request names stays pending.
- One transaction adds the `existingAccountSignUp` notification alone, which tells the owner of an active account that the account exists, at most once a day ([Kinds][ref-doc-reference-notification-kinds]). An account that is not active gets no message.

The admin create answers a held email with `UserEmailExistException` (409, `51002`).

The other ways to create an account write a personal workspace too:

- Social sign-up writes the same rows without a password, a password history row, or a verification email, and it handles an invite token the same way, the last workspace included. It adds the `UserSocial` link and sends the `welcomeSocial` notification.
- An admin create and an import write the personal workspace in the transaction that creates the user, and the user is verified at create.
- The `workspace` seed gives each seeded user one.

Try a sign-up with a free email on a local application, using the seeded default API key ([Seeded rows][ref-doc-reference-database-apikey]). The first command reads a country id from the list route, whose `data` array holds one object per country with its `id`. The second posts the body: `email`, `username` (3 to 50 letters, digits, `-`, and `_`), `password` (8 to 64 characters), `countryId`, `cookies`, `marketing`, and `from` (`website` or `mobile`). The optional `name` and `inviteToken` are left out. It answers 201 with no data.

```bash
curl -s -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/v1/public/country/list
curl -i -X POST -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' -H 'content-type: application/json' -d '{"email":"jane.doe@example.com","username":"jane_doe","password":"Orbit-Lantern-4821!","countryId":"<country id>","cookies":true,"marketing":false,"from":"website"}' http://localhost:3000/api/v1/public/user/sign-up
```

The verification email carries a link whose `token` query parameter is the token. Send that token to the verify route with the next command, which answers 200 with no data:

```bash
curl -i -X PATCH -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' -H 'content-type: application/json' -d '{"token":"<token from the email>"}' http://localhost:3000/api/v1/public/user/email/verify
```

## Email and mobile verification

- A verification is a `Verification` row. The token or code is stored as its SHA-256 hash, so reading the database yields no usable token, and the row expires after `verification.expiresInMinutes`.
- The email link carries a `verification.tokenLength` token, and `verification.linkPattern` builds it. A used, expired, or unknown token answers `UserTokenInvalidException` (400, `51016`). An already verified user answers `UserEmailAlreadyVerifiedException` (400, `51017`).
- A verified email sets `isVerified`, adds the `verifiedEmail` notification, and writes the `userEmailVerified` entry in one transaction.
- Resending the email answers 200 in every account state and sends only to an active, unverified account outside `verification.resendInMinutes`. The answer says nothing about whether an account exists. A credential login whose password matches an active, unverified account that is not locked sends the same email and answers `UserEmailNotVerifiedException` (403, `51015`) whether or not the email went out.
- An admin-created or imported user is verified at create. A social login verifies an unverified account in place and clears its password ([Social login and its nonce][ref-doc-concept-authentication-social]).
- A mobile number is added after a reauthentication. Its phone code belongs to the phone codes of the country the request names (`UserMobileNumberInvalidException`, 400, `51012`), and the user does not already hold the same number (`UserMobileNumberExistException`, 409, `51018`). Verification sends a code of `verification.otpLength` digits, and a send inside the resend window (`verification.resendInMinutes`) answers 200 and sends nothing. A wrong, expired, or used code answers `UserTokenInvalidException` (400, `51016`), a verified number `UserMobileNumberAlreadyVerifiedException` (400, `51032`), and an unknown number `UserMobileNumberNotFoundException` (404, `51004`). Updating the number or its phone code clears the verification and marks its unused codes used. The add, update, and verify requests trim surrounding whitespace from the phone code, the number, and the verification code.

## Profile

- Updating the profile is a full replace: the country, which must exist, the display name, which accepts `null`, and the gender.
- A user claims a new username through its own route. The same checks as sign-up apply.
- The profile photo goes through the presigned upload ([Presigned upload][ref-doc-concept-file-upload-presign]):
    1. The client asks for a presign with an image extension and the `size`. A size above `user.photoMaxSizeInBytes` answers `UserPhotoSizeExceededException` (400, `51024`). The presign is for the public disk under `user.photoScopePrefixPattern` (`users/{userId}/profile/`) and lasts `user.photoSignedUploadExpiresInMs`.
    2. The client PUTs the bytes to the signed URL.
    3. The client calls the update route with the `key`. The service runs the shared `StorageObjectService.confirm` on the key, reading the object's real size and content, and the use case writes the photo and the `userPhotoProfileUpdated` entry in one transaction. A delete row is the outbox row whose job deletes the object. A replaced photo adds one in that transaction when the previous photo differs from the new one and lies under the user's own photo path.
- A photo refusal answers one of three errors: a size above the cap `51024`, a key outside the caller's photo path or naming no object `UserPhotoKeyInvalidException` (400, `51023`), and an empty object, a key whose extension is no image, or bytes that do not match the extension `UserPhotoContentInvalidException` (415, `51031`). A delete row for the refused object commits in its own transaction before the refusal answers, for an oversize or empty object, for bytes that do not match the extension, and for a key whose extension is no image. A key outside the caller's path adds no delete row, because it may name another user's object, and a key naming no object adds none, because there is nothing to delete.
- The row holds the photo's `key`, `disk`, `contentType`, `size`, and `etag`, and no URL. Every response that carries a user's photo answers `key`, `contentType`, `size` in bytes, and `url`, built on read through `StorageObjectService.toAssetView`. A user with no photo answers `null` for the photo.
- Removing the photo clears it on the user and, when the photo lies under the user's own path, adds a delete row for the stored object in the same transaction. A user with no photo gets 200 and nothing is written. A photo whose key lies outside the user's own path is cleared and adds no delete row ([Profile photo removal][ref-doc-concept-file-upload-removal]).
- Adding, changing, and deleting a mobile number are reauthenticated actions ([Reauthentication][ref-doc-concept-mfa-reauthentication]).
- Deleting a mobile number soft-deletes the row: `deletedAt` and `deletedBy` are set, `number` is rewritten to `user.deletedMobileNumberPattern` (`deleted-{id}`), and the number's unused verification codes are marked used. The unique key frees the old number, so the user can add it again. Every read of a number filters `deletedAt: null`. The route answers no data.
- The email is not editable. The profile read returns the censored email and the account's own mobile numbers, censored too.

## Password, reset, and history

A password is hashed with Argon2id and checked by `AuthPasswordService` ([Password checks][ref-doc-concept-authentication-password]). These rules apply on every write:

- A new password may not match a history row inside `auth.password.periodInDays`. `PasswordHistoryMustNewException` (400, `52700`) answers a reuse. Sign-up, change, reset, and an admin write each add a history row.
- A password the user sets never expires. Only a temporary password an admin issued expires, `auth.password.temporaryExpiresInMs` after issue. An expired password answers `UserPasswordExpiredException` (403, `51010`) on a credential login and at the user guard, until the user resets it. A social login and a passkey login skip the check.
- A change, a reset, and an admin password update mark the user's unused reset requests used, so an older reset link cannot overwrite the new password.

Change password (`UserChangePasswordUseCase`) is a reauthenticated action behind the `changePassword` flag. The new password passes the policy and the history check. The write adds a history row, every session but the caller's is revoked, and the `userPasswordChanged` entry and a notification join the transaction. An account with no password, such as a social sign-up, sets its first password through the same flow, with the email code and no current password, and so can enroll MFA afterward ([Reauthentication][ref-doc-concept-mfa-reauthentication]). An account that holds a password sends it once: the same `password` field is the reauthentication password and the current password.

Forgot and reset are public:

1. Forgot and reset sit behind the `changePassword` flag and its `forgotAllowed` metadata. Forgot answers 200 in every account state, so the answer says nothing about whether an account exists. It sends only to an active account outside `forgotPassword.resendInMinutes`. A new request replaces the user's unused ones.
2. The email link holds a token of `forgotPassword.tokenLength` characters. The row stores only its SHA-256 hash and expires after `forgotPassword.expiresInMinutes`.
3. Reset takes the token and the new password, runs the password policy and the history check, and answers `51016` for an unknown token. An account with MFA on also proves one factor, so inbox access alone cannot take over the account. A passkey proof comes from a `resetPassword` challenge the client asks for first.
4. One transaction marks the request used, writes the password and its history row, revokes every session, and adds the `userPasswordReset` entry and a notification. A used or expired token answers `51016`.

An admin issues a password in two places. A created or imported user gets a random temporary password of `auth.password.temporaryLength` characters, which reaches only the account's inbox. An admin password update issues a new temporary password and revokes every session of the target. Admin create, import, admin password update, and export each queue their email as an outbox row.

## Status and lockout

The guard of a logged-in route (`UserGuard`, mounted by `@UserProtected()`) re-reads the user on every request, never from a cache, so a status change applies on the next request:

- A user row that is gone, which includes a soft-deleted user, answers `UserAccountNotFoundException` (401, `51019`).
- A blocked user answers `UserBlockedForbiddenException` (403, `51008`). Any other status that is not `active` answers `UserInactiveForbiddenException` (403, `51007`).
- The guard answers `UserEmailNotVerifiedException` (403, `51015`) on every `@UserProtected()` route, because the decorator's `isVerified` defaults to `true` and no route passes `false`. It answers `51010` only for a token whose `loginWith` is `credential`. The credential login answers `51015` too, after the password matched on an account that is not locked.

`UserService.validateUserGuard` in `src/modules/user/services/user.service.ts` runs these checks in order, the password expiry run abridged:

```typescript
    async validateUserGuard(
        authContext: IAuthJwtAccessContext,
        requiredVerified: boolean
    ): Promise<IUser> {
        const user = await this.userRepository.findOneWithRoleById(
            authContext.userId
        );
        if (!user) {
            throw new UserAccountNotFoundException();
        } else if (user.status === EnumUserStatus.blocked) {
            throw new UserBlockedForbiddenException();
        } else if (user.status !== EnumUserStatus.active) {
            throw new UserInactiveForbiddenException();
        }
// ...
        if (requiredVerified === true && user.isVerified !== true) {
            throw new UserEmailNotVerifiedException();
        }

        return user;
    }
```

An admin changes a status. The use case refuses the admin's own account, a target the admin does not outrank, and a blocked target (`UserBlockedInvalidException`, 400, `51006`). Setting the status a user already holds answers `UserStatusInvalidException` (400, `51005`), and the write is guarded on the current status.

- A change to `inactive` or `blocked` revokes every session of the user in the same transaction.
- A change to `active` resets the password counter and lock, and the MFA counter and lock. A reactivation is `inactive` to `active`: a locked user stays `active`, so an admin clears an active user's lock only through `inactive` and then `active`, and the `inactive` step revokes every session.
- The transaction adds the actor and target entries, and the `adminAllSessionsRevoked` and `userAllSessionsRevokedByAdmin` pair when a session was revoked.

Failed attempts lock a credential for a while without changing the status:

- `User.passwordAttempt` counts wrong passwords of a login on an active account that is not locked, and failed password checks of a reauthentication. The failure that reaches `passwordMaxAttempts`, a metadata of the `loginWithCredential` flag, zeroes the counter and sets `passwordLockedUntil` to `passwordLockDurationInMinutes` ahead.
- The same transaction adds the `userMaxPasswordAttemptReached` entry and the mandatory `loginLocked` notification.
- While the lock runs, a reauthentication answers `UserPasswordAttemptMaxException` (403, `51011`) before it compares anything, and the failure that reaches the budget on a reauthentication answers `51011` too. A login answers its one 401 ([Login methods][ref-doc-concept-authentication-login]).
- The password lock ends with the clock, a password write, or an admin status change from `inactive` to `active`. Once the lock has run out, a match resets the counter.
- The lock touches no status, session, or device. The MFA budget has its own lock: [Attempts and lockout][ref-doc-concept-mfa-lockout].

## Self-deletion and purge

A user deletes their own account through a reauthenticated action. The route admits the `user` role: an `admin` account answers `RoleForbiddenException` (403, `50502`), and a `superAdmin` account, which passes every role check, answers `UserDeleteSelfForbiddenException` (403, `51026`). Another member in a workspace the user owns refuses the request:

- An owned workspace other than the personal one answers `WorkspaceOwnerTransferRequiredException` (400, `51624`) until ownership is transferred.
- Otherwise, another member in the personal workspace answers `WorkspacePersonalMembersRemainException` (400, `51628`).

1. The use case validates, then consumes the reauthentication proof and adds the `deleteSelf` outbox row in one transaction. It answers with no data, and the account and its sessions stay live until the job commits.
2. The job runs one transaction. It soft-deletes the workspaces the user owns alone, the personal workspace included, rewrites the personal workspace's `name` to `deleted-<id>` ([Personal workspace][ref-doc-concept-workspace-personal]), cancels the user's join requests, revokes the invites addressed to the email, and removes the user's workspace and project memberships, social links, MFA rows, and password history, and soft-deletes the user's mobile numbers, rewriting each `number` to `user.deletedMobileNumberPattern` as the delete route does.
3. The same transaction revokes every session, revokes every device ownership and clears its push token, and rewrites `email` and `username` to `deleted.<id>`, a value no sign-up accepts. That frees both for a new sign-up. It clears the credential and personal columns, sets the status `inactive`, and soft-deletes the row.
4. It adds the photo delete row when the photo lies under the user's own path, one `revokeSocialToken` row on the `user` queue for each social link that holds a provider token ([Social login and its nonce][ref-doc-concept-authentication-social]), and the `userAllSessionsRevoked`, `userSelfDeleted`, and `workspaceDeleted` entries. After the commit it soft-deletes the projects of the deleted workspaces in chunks, which is why self-deletion is a job.

A retry of the job that finds the account already soft-deleted skips the transaction and runs the project soft-delete.

A daily job, `purgeExpired` on the `userAuth` queue, deletes a verification row `verification.retentionInMs` after it expired and a forgot-password row `forgotPassword.retentionInMs` after it expired (`UserPasswordService.purgeExpiredForgotPasswords`). Its cron is `user.purgeExpiredCron`. The session, MFA challenge, and password history rows are purged by the `session`, `mfa`, and `passwordHistory` queues ([Queue classes][ref-doc-concept-queue-classes]).

## Import and export by admin

Both are jobs. Each route validates, adds its outbox rows, and answers an `outboxId`.

- Import is three steps: a presign, the browser's PUT, then a `{ key }` call ([CSV import][ref-doc-concept-file-upload-csv]). The admin presigns the CSV on the private disk under `user.importScopePrefixPattern`, with a size at most `user.importMaxSizeInBytes`, and uploads it. Before the job is queued the request checks, in order: the key lies under the admin's import scope, the object passes `StorageObjectService.confirm` under `user.importMaxSizeInBytes`, every row validates against the request schema (all invalid rows reported together, at most `user.maxDataImport` rows), and the database checks pass. The row checks answer `FileRequiredExtractFirstException` (422, `50100`) for a file with no rows, `FileExceedMaxDataImportException` (422, `50101`) for too many rows, and `FileImportException` (422, `50104`) for invalid rows. The database checks stop at the first that fails, in this order: emails already taken, then emails repeated in the file (`UserImportEmailExistException`, `51020`), usernames already taken, then usernames repeated in the file (`UserImportUsernameExistException`, `51021`), and a username with a bad word (`UserUsernameContainBadWordException`, 400, `51014`).
- The import refusals are `UserImportKeyInvalidException` (400, `51034`) for a key outside the scope or naming no object, `UserImportSizeExceededException` (400, `51035`), and `UserImportContentInvalidException` (415, `51036`) for an empty file or one that is not CSV text. Every refusal after the key check deletes the CSV through an outbox row: `51035`, `51036`, a row refusal, and an email or username refusal. A key outside the scope deletes nothing because the file may be another admin's, a key naming no object has nothing to delete, and a storage outage (503) deletes nothing. A CSV that is uploaded and never submitted expires with the temporary path, under the private bucket's lifecycle rule.
- The accepted import adds the import job and the CSV delete in one transaction. The job writes every row in one transaction (`user.createBulkTimeoutInMs`), retries a slug collision, and gives each user the default role and country (`user.default.role`, `user.default.country`). An email or username taken after the request check fails the whole import: nothing is created, the admin gets an error `processResult`, and the job stops without retry. The job creates each user as an admin create does: verified, a temporary password that reaches only that inbox, a personal workspace, and no term-policy acceptance. The admin is notified when it ends.
- Export takes the status, role, and country filters. The route checks the cap before the job and refuses a result above `user.maxDataExport` rows with `FileExceedMaxDataExportException` (422, `50102`). The job writes a CSV to the private disk at `user.export.pathPattern`, under `temporary/exports/users/`, with the photo column holding the public URL or `null`. The admin's email carries a signed download link named `user.export.filename` that expires after `user.export.signedDownloadExpiresInMs` ([CSV export][ref-doc-concept-file-upload-export]). No job deletes the file: the private bucket's lifecycle rule, which the deployment applies, expires everything under `temporary/` ([S3 buckets][ref-doc-production-buckets]).
- A user created by an admin or an import has no acceptance row, so their first guarded request answers `TermPolicyRequiredInvalidException` (403, `51503`) until they accept through the accept route ([Acceptance at sign-up and per request][ref-doc-concept-term-policy-guard]).

<!-- REFERENCES -->

[ref-doc-concept-authentication]: authentication.md
[ref-doc-concept-authentication-login]: authentication.md#login-methods
[ref-doc-concept-authentication-social]: authentication.md#social-login-and-its-nonce
[ref-doc-concept-authentication-password]: authentication.md#password-checks
[ref-doc-concept-session]: session.md
[ref-doc-concept-queue-classes]: queue.md#queue-classes
[ref-doc-concept-mfa]: mfa.md
[ref-doc-concept-mfa-reauthentication]: mfa.md#reauthentication
[ref-doc-concept-mfa-lockout]: mfa.md#attempts-and-lockout
[ref-doc-concept-device]: device.md
[ref-doc-concept-authorization]: authorization.md
[ref-doc-concept-term-policy]: term-policy.md
[ref-doc-concept-term-policy-guard]: term-policy.md#acceptance-at-sign-up-and-per-request
[ref-doc-concept-file-upload]: file-upload.md
[ref-doc-concept-file-upload-presign]: file-upload.md#presigned-upload
[ref-doc-concept-file-upload-csv]: file-upload.md#csv-import
[ref-doc-concept-file-upload-export]: file-upload.md#csv-export
[ref-doc-concept-file-upload-removal]: file-upload.md#profile-photo-removal
[ref-doc-workspace]: workspace.md
[ref-doc-concept-workspace-member-email]: workspace.md#roles-and-ownership
[ref-doc-concept-workspace-personal]: workspace.md#personal-workspace
[ref-doc-notification]: notification.md
[ref-doc-reference-notification-kinds]: ../reference/notification.md#kinds
[ref-doc-activity-log]: ../reference/activity-log.md
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-status-codes]: ../reference/status-codes.md
[ref-doc-production-buckets]: ../production.md#s3-buckets
[ref-doc-reference-database-apikey]: ../reference/database.md#apikey
