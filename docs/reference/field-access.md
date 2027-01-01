---
title: Field Access Reference
description: Per resource, which fields each audience reads and writes, the response and request schemas that carry them, and the attribute each rule depends on.
---

# Field Access Reference

This page lists, for each resource whose read or write differs by audience, the fields each audience gets, for a developer who looks up what a caller sees and what a caller may change.

## Table of Contents

- [Related Documents](#related-documents)
- [Entry shape](#entry-shape)
- [Audiences](#audiences)
- [Resources](#resources)
    - [User](#user)
    - [Workspace](#workspace)
    - [Workspace member](#workspace-member)
    - [Workspace invite](#workspace-invite)
    - [Workspace join request](#workspace-join-request)
    - [Project](#project)
    - [Project member](#project-member)
    - [Activity log entry](#activity-log-entry)
    - [Session](#session)
    - [Device ownership](#device-ownership)
    - [Notification](#notification)
    - [MFA](#mfa)
    - [API key](#api-key)
    - [Password history](#password-history)

## Related Documents

- [Authorization][ref-doc-concept-authorization]: the guards that decide which audience a caller is
- [Sensitive Data Reference][ref-doc-reference-sensitive-data]: the protection level of each datum
- [Response][ref-doc-concept-response]: how a response schema strips every undeclared field
- [Request Validation][ref-doc-concept-request-validation]: how a strict request schema rejects an undeclared field
- [Decorators and Guards Reference][ref-doc-reference-decorators-and-guards]: the guards behind each audience
- [Activity Log][ref-doc-concept-activity-log]: masking in the shared lists
- [User][ref-doc-concept-user]: the sign-up, profile, and admin flows whose schemas the User section lists
- [Workspace][ref-doc-concept-workspace]: the member, invite, and join request flows behind the Workspace sections
- [Project][ref-doc-concept-project]: the project and project member flows behind the Project sections
- [Session][ref-doc-concept-session]: the revocations the Session section limits by audience
- [Device][ref-doc-concept-device]: the device ownership and the push token the Device ownership section leaves out of every response
- [Notification][ref-doc-concept-notification]: the secrets the Notification section censors
- [MFA][ref-doc-concept-mfa]: the factors and the reauthentication proof the MFA section lists
- [API Key][ref-doc-concept-api-key]: the secret the API key section returns once

## Entry shape

Every resource has the same four fields.

- Audiences: who reads or writes it, by scope.
- Response: the schema each audience receives, with the fields it adds or censors.
- Request: the schema each audience writes with.
- Attribute: the value a rule depends on, such as a role rank, a member role, a status, or the entry's creator.

Every schema follows these conventions.

- A response schema is `z.object` and strips every field it does not declare. A request schema is `z.strictObject` and rejects one.
- A response schema built on `DatabaseResponseSchema` carries `id` and the six audit fields `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `deletedAt`, and `deletedBy`. The delete pair is `deletedAt` and `deletedBy`, and an entry names the fields its schema leaves out.
- A rank rule requires the actor's role type to outrank the target's (`RoleRank`: `superAdmin` 3, `admin` 2, `user` 1). A `superAdmin` actor passes against any target (`RoleService.assertActorOutranks`). The platform admin user create, status change, password reset, MFA reset, session revoke, device removal, and writes on a role and its policies go through it. The CSV import checks no rank: every user it creates gets the fixed role `user.default.role`.
- A blocked user is final: the platform admin status, password, session, device, and MFA reset writes refuse a blocked target.

## Audiences

- Platform admin: the `/admin` scope, a role of type `admin` or `superAdmin` plus a policy ability on the subject.
- Account holder: the logged-in user acting on their own account on the `/shared` and `/user` scopes.
- Logged-in user with no membership: any `/user` caller, for a workspace create or a join request.
- Member of the active workspace: a caller the workspace guard accepts through `x-workspace-id`. The member role is the workspace `owner`, a workspace `admin`, or a workspace `member`, and the project member role is a project `admin`, `member`, or `viewer`.
- Visitor: the `/public` scope, no session. It signs up, logs in, resets a forgotten password, and previews a public workspace or an invite.
- System scope: `/system`, a system API key and no JWT. It checks a username or an email.
- Holder of an invite token: previews on `/public` and claims on `/user`, logged in.

## Resources

### User

- Audiences:
    - A platform admin reads any user and writes the users the rank rule allows.
    - The account holder reads and writes their own account, lists the linked social accounts, and deletes the account when the role type is `user`.
    - A platform admin also imports users from a CSV file and exports them to one.
    - A visitor signs up, logs in, and resets a forgotten password.
    - The system scope checks availability.
    - Every reader of an embedded user sees the reference shape.
- Response:
    - `UserSchema` holds `id`, the audit fields, `name`, `username`, `isVerified`, `verifiedAt`, `email`, `roleId`, `role`, `passwordExpired`, `passwordCreated`, `passwordAttempt`, `signUpAt`, `signUpFrom`, `signUpWith`, `status`, `countryId`, `gender`, `lastLoginAt`, `lastIpAddress`, `lastLoginFrom`, `lastLoginWith`, and `photo`.
    - The admin list answers `UserListResponseSchema`: `UserSchema` without `passwordExpired`, `passwordCreated`, `passwordAttempt`, `signUpAt`, `signUpFrom`, `signUpWith`, `gender`, `lastLoginAt`, `lastIpAddress`, `lastLoginFrom`, and `lastLoginWith`.
    - The admin detail and the account holder's profile answer `UserProfileResponseSchema`: `UserSchema` plus `country` and `mobileNumbers`.
    - `photo` answers `StorageAssetResponseSchema` (`key`, `contentType`, `size`, `url`), or `null` with no photo. The `url` is the public URL of the photo.
    - The admin list and detail answer `email` whole, and the detail answers each mobile `number` whole. The account holder's profile censors both, and the mobile number add and update answer `UserMobileNumberResponseSchema` with `number` censored.
    - The admin create answers the new `id`, and the CSV import and export each answer an `outboxId`.
    - The linked social accounts answer `UserSocialResponseSchema`: `id`, `createdAt`, `updatedAt`, and `provider`.
    - An embedded user answers `UserRefResponseSchema`: `id`, the audit fields, `name`, `username`, and `photo`. It has no email, status, or role. A workspace or project member embeds `UserMemberResponseSchema`, the same fields plus `email`.
    - The system scope answers `badWord` and `exist` for an email, and `pattern` as well for a username.
- Request:
    - A platform admin writes `email` and `roleId` (at create only), `status`, and a temporary password. The account holder writes `name`, `countryId`, `gender`, the mobile numbers, the photo, and their own password, and claims a `username`. The admin sets `name`, `countryId`, and `username` at create only.
    - A platform admin creates with `UserCreateRequestSchema`: `username`, `email`, `roleId`, `countryId`, and an optional `name`.
    - A platform admin changes the status with `UserUpdateStatusRequestSchema`: `status`.
    - The admin password route carries no body. It sets a generated temporary password and sends it to the user by the mandatory `temporaryPasswordByAdmin` email.
    - The account holder updates the profile with `UserUpdateProfileRequestSchema`: `countryId`, `name` (`null` clears it), and `gender`.
    - The account holder claims a `username` with `UserClaimUsernameRequestSchema`.
    - The account holder changes the password with `UserChangePasswordRequestSchema`: the reauthentication proof plus `newPassword`.
    - The account holder adds or changes a mobile number with `countryId`, `phoneCode`, and `number` plus the proof, and verifies one with the `otp` of `UserVerifyMobileNumberRequestSchema`. The account holder deletes one with the proof alone. The delete route answers no data: the row is soft-deleted and its `number` rewritten to `deleted-{id}`.
    - The proof is `password` when the account holds one, plus `method` (`totp`, `backupCode`, or `passkey`) with `code`, `backupCode`, or `passkeyChallengeToken` and `passkeyResponse` while MFA is on, or `otp` while MFA is off (`UserReauthenticationRequestSchema`).
    - The account holder sets the photo in two steps: a presign request (`size`, `extension`), then a save (`key`) once the browser has sent the file to the signed link. The account holder removes it with a request that takes no body.
    - A visitor signs up with `UserSignUpRequestSchema`: `UserCreateRequestSchema` without `roleId`, plus `password`, `marketing`, `cookies`, `from`, and an optional `inviteToken`.
    - A visitor logs in with `UserLoginRequestSchema`: `email`, `password`, `from`, and `device`.
    - A visitor logs in with Google or GitHub with `UserCreateSocialGoogleRequestSchema` or `UserCreateSocialGithubRequestSchema`: `username`, `countryId`, an optional `name`, `marketing`, `cookies`, an optional `inviteToken`, `from`, `device`, and the fields of the provider.
    - A visitor resets a forgotten password with `UserForgotPasswordResetRequestSchema`: `token`, `newPassword`, and the MFA fields `method`, `code`, `backupCode`, `passkeyChallengeToken`, and `passkeyResponse`.
    - A platform admin imports in three steps: a presign request (`size`), the browser's upload of the CSV to the signed link, then the import request (`key`). The rows of the file follow `UserImportRequestSchema` (`email`, `name`, `username`).
    - A platform admin exports with `UserExportRequestSchema`: the optional `status`, `roleId`, and `countryId` filters.
    - The account holder deletes the account with `UserDeleteSelfRequestSchema`, the reauthentication proof.
    - No route changes an `email` after creation.
- Attribute:
    - The platform admin create, status change, password reset, MFA reset, session revoke, and device removal follow the rank rule. A create checks the role it assigns.
    - The CSV import checks no rank and assigns the fixed role `user.default.role`.
    - A platform admin status or password write refuses the admin's own account and a blocked target.
    - The self-deletion refuses a role type of `admin` or `superAdmin`.
    - The self-deletion refuses an account that owns an ordinary workspace with another member until the ownership is transferred, and one whose personal workspace has another member until that member is gone.
    - The censoring depends on the scope: the non-admin use case censors, and the schema carries no transform.

### Workspace

- Audiences:
    - A platform admin lists and reads any workspace, a soft-deleted one included, and transfers ownership. A personal workspace is transferred only while its owner is `blocked`.
    - A member lists and reads the workspaces they belong to, switches the active workspace, and leaves it unless they are its `owner`.
    - A workspace `admin` updates it.
    - The workspace `owner` transfers ownership and deletes it, unless it is a personal workspace.
    - A visitor previews a public workspace by slug.
- Response:
    - A platform admin and a member answer `WorkspaceResponseSchema`: `name`, `slug`, `description`, `isPublic`, `isPersonal`, and the audit fields. The create and every update answer it too.
    - The public preview answers `WorkspacePreviewResponseSchema`: `id`, `createdAt`, `updatedAt`, `deletedAt`, `name`, `slug`, and `description`.
- Request:
    - A logged-in user with no membership creates with `WorkspaceCreateRequestSchema`: `name`, and optional `description` and `isPublic`.
    - A workspace `admin` updates with `WorkspaceUpdateRequestSchema` (`name`, `description`, where `null` clears it), `WorkspaceUpdateIsPublicRequestSchema` (`isPublic`), and `WorkspaceUpdateSlugRequestSchema` (`slug`).
    - A member switches with `WorkspaceSwitchRequestSchema`: `workspaceId`.
    - The workspace `owner` and a platform admin transfer with `WorkspaceTransferOwnershipRequestSchema`: `targetUserId`.
    - The delete carries no body and answers the `outboxId` (`WorkspaceSoftDeleteResponseSchema`).
- Attribute:
    - The member's workspace role (`owner`, `admin`, `member`). A role list on the route passes the workspace `owner` always.
    - The preview needs an active workspace with `isPublic` true.
    - `isPersonal` marks the personal workspace of its owner. No request schema writes it: a workspace created with the account has it `true`, one from the create route `false`, and the transfer of a blocked user's personal workspace sets it `false`.
    - A create counts the workspaces the caller owns against `maxWorkspacesPerUser` of the `workspace` feature flag, and a transfer of ownership counts those of the target user.

### Workspace member

- Audiences: a platform admin lists any workspace's members, and a member of the active workspace lists its members. A workspace `admin` changes a role and removes a member.
- Response: `WorkspaceMemberResponseSchema`: `workspaceId`, `userId`, `user` (`UserMemberResponseSchema`: the reference shape plus `email`), `role`, `joinedAt`, and the audit fields without the delete pair. The member list answers `email` whole to a workspace `owner` or `admin` and censored to a workspace `member`, the caller's own row included. The admin member list answers it whole.
- Request: a workspace `admin` changes a role with `WorkspaceMemberUpdateRoleRequestSchema`: `role` is `admin` or `member`, never `owner`. The removal carries no body.
- Attribute:
    - The target is not the caller and not the workspace `owner`.
    - A workspace `admin` cannot act on another `admin`.
    - The workspace `owner` hands the `owner` role on only by a transfer.
    - A member leaves their own row through the leave route, which refuses the `owner`.

### Workspace invite

- Audiences:
    - A workspace `admin` lists, creates, sends again, and revokes invites.
    - The holder of an invite token previews and claims it.
- Response:
    - A workspace `admin` receives `WorkspaceInviteResponseSchema`: `workspaceId`, `email` (whole), `workspaceRole`, `projectId`, `projectRole`, `reference`, `expiredAt`, `status`, `invitedByUserId`, `acceptedAt`, `acceptedByUserId`, and the audit fields without the delete pair. It has no token.
    - The holder of a token receives `WorkspaceInvitePreviewResponseSchema`: `workspaceName`, `inviterName`, `workspaceRole`, and `expiredAt`.
- Request:
    - A workspace `admin` creates with `WorkspaceInviteCreateRequestSchema`: `email`, `workspaceRole` (`admin` or `member`), and optional `projectId`, `projectRole`, and `expiryDuration`.
    - A workspace `admin` sends again with `WorkspaceInviteResendRequestSchema`: `expiryDuration`.
    - The holder previews and claims with the `inviteToken`.
- Attribute:
    - The invite is pending, its token digest matches, and its workspace is active.
    - The claim needs the caller's email to equal the invite's `email`.
    - `projectId` and `projectRole` are given together or not at all, and the project belongs to the invite's workspace.
    - An invite never grants `owner`.
    - `inviterName` is the workspace name when the inviter's account is deleted.

### Workspace join request

- Audiences: a logged-in user with no membership in the workspace creates one, and a workspace `admin` lists, accepts, and rejects.
- Response: `WorkspaceJoinRequestResponseSchema`: `workspaceId`, `userId`, `status`, `message`, `rejectReasonCode`, `reviewedByUserId`, `reviewedAt`, `expiredAt`, and the audit fields without the delete pair.
- Request:
    - The requester creates with `WorkspaceJoinRequestCreateRequestSchema`: `workspaceId` and an optional `message`.
    - A workspace `admin` rejects with `WorkspaceJoinRequestRejectRequestSchema`: `rejectReasonCode`.
- Attribute:
    - A create needs a workspace that is not soft-deleted, has `isPublic` true, and does not count the requester as a member.
    - An accept or a reject depends on the request status and the reviewer's workspace role.

### Project

- Audiences:
    - A workspace member lists projects.
    - A project member of any role reads one.
    - A project `admin` updates it.
    - A workspace `admin` creates and deletes.
    - A platform admin lists and reads any project, a soft-deleted one included.
- Response: `ProjectResponseSchema`: `workspaceId`, `name`, `slug`, `description`, and the audit fields. The create and every update answer it too.
- Request:
    - A workspace `admin` creates with `ProjectCreateRequestSchema`: `name` and an optional `description`.
    - A project `admin` updates with `ProjectUpdateRequestSchema` (`name`, `description`) and `ProjectUpdateSlugRequestSchema` (`slug`).
- Attribute:
    - The project member role (`admin`, `member`, `viewer`).
    - The project list answers every project to a workspace `owner` or `admin` and the assigned projects to any other member.
    - A workspace `owner` or `admin` passes a project role list without a project membership row.

### Project member

- Audiences: a project member of any role lists, and a project `admin` assigns, changes, and removes. A project member of any role leaves.
- Response: `ProjectMemberResponseSchema`: `projectId`, `userId`, `user` (`UserMemberResponseSchema`: the reference shape plus `email`), `role`, `joinedAt`, and the audit fields without the delete pair. The list answers `email` whole to a project `admin` and to a workspace `owner` or `admin` with any project role or none, and censored to a project `member` or `viewer` who is a workspace `member`. The assign answers it whole.
- Request: a project `admin` assigns with `ProjectMemberAssignRequestSchema` (`userId`, `role`) and changes a role with `ProjectMemberUpdateRoleRequestSchema` (`role`).
- Attribute:
    - A project `admin` who is not a workspace `owner` or `admin` cannot assign, change, or remove a project `admin`.
    - The assigned user is a member of the project's workspace.
    - A removal targets another member. A member leaves their own row through the leave route.

### Activity log entry

- Audiences:
    - The account holder reads the entries whose `userId` is theirs. As a member of the active workspace, they read the entries of that workspace whose `userId` is theirs. Both lists filter `userId`, never `createdBy`.
    - A platform admin reads the entries of any user, of any workspace (optionally narrowed to one `userId`), and of any API key, a soft-deleted key included.
- Response:
    - Both scopes answer `ActivityLogResponseSchema`: `id`, `createdAt`, `createdBy`, `userId`, `user` (the reference shape), `action`, `description`, `ipAddress`, `userAgent`, `geoLocation`, `metadata`, and `apiKeyId` (nullable). It has no `workspaceId` and no update or delete fields.
    - The shared scope answers `apiKeyId` as `null` on every entry. It answers an entry the reader created whole otherwise.
    - The masking applies to an entry whose `createdBy` is another actor: the shared scope answers it with `ipAddress`, `userAgent`, `geoLocation`, and `createdBy` set to `null` and no `actorUserId` in its metadata (`ActivityLogUtil.toMaskedList`).
    - The admin scope answers every field.
- Request: none. The entry is written by the action it records.
- Attribute: whether the entry's `createdBy` equals the reader's user id.

### Session

- Audiences: the account holder lists their own sessions and revokes one. A platform admin lists a user's sessions and revokes one or all.
- Response: `SessionResponseSchema` in both scopes: `userId`, `user`, `deviceOwnershipId`, `ipAddress`, `userAgent`, `geoLocation`, `expiredAt`, `revokedAt`, `isRevoked`, `revokedById`, `revokedBy`, and the audit fields without the delete pair. It carries no `jtiDigest`.
- Request: the account holder revokes with `SessionRevokeRequestSchema`, a reauthentication proof. The admin routes carry no body.
- Attribute:
    - The session belongs to the caller.
    - A platform admin revoke follows the rank rule and refuses a blocked target.
    - A platform admin revokes every session only for another account.

### Device ownership

- Audiences: the account holder lists their devices, refreshes the current one, and removes one. A platform admin lists a user's devices and removes one.
- Response:
    - `DeviceOwnershipResponseSchema` in both scopes: `deviceId`, `device`, `notificationProvider`, `userId`, `revokedAt`, `isRevoked`, `revokedById`, `revokedBy`, `activeSessionCount`, `isCurrentDevice`, and the audit fields without the delete pair.
    - `device` is `DeviceResponseSchema`: `name`, `platform`, `lastActiveAt`, and the audit fields without the delete pair. It has no fingerprint.
    - No response carries `notificationToken`.
- Request:
    - Login carries `device` as `DeviceRequestSchema`: `fingerprint`, `platform`, and optional `name` and `notificationToken`.
    - The account holder refreshes with `DeviceRefreshRequestSchema`: `name` and `notificationToken` (each `null` clears it) and `platform`.
    - The account holder removes with `DeviceRemoveRequestSchema`, a reauthentication proof.
    - The admin removal carries no body.
- Attribute: the ownership belongs to the caller. A platform admin removal follows the rank rule and refuses a blocked target.

### Notification

- Audiences: the account holder alone, on the `/shared` scope.
- Response:
    - `NotificationResponseSchema`: `userId`, `type`, `priority`, `title`, `body`, `metadata`, `isRead`, `readAt`, and the audit fields without the delete pair.
    - `metadata` has each field censored that the kind's `NotificationKindContract` row lists in `secrets`.
    - The setting list is cursor-paginated: `data` is an array of `NotificationUserSettingSchema` rows with `userId`, `type`, `channel`, `isActive`, and the audit fields without the delete pair. It holds only the pairs `NotificationSettingContract` lists.
- Request:
    - The account holder lists the settings with `NotificationUserSettingListRequestSchema`: the cursor query with no `search`, sorted by the `latest` preset.
    - The account holder updates a setting with `NotificationUserSettingRequestSchema`: `channel`, `type`, and `isActive`.
    - Marking one notification or all as read takes no body.
- Attribute:
    - A setting row exists for each pair `NotificationSettingContract` lists: `userActivity` with `email`, `inApp`, and `push`, and `marketing` with `email` and `push`. An update to any other pair answers `NotificationInvalidChannelException`.
    - A channel switched off applies to the kinds of that type that are not mandatory.

### MFA

- Audiences: the account holder reads and changes their factors. A platform admin resets a user's factors.
- Response:
    - `MfaStatusResponseSchema`: `isEnabled`, `backupCodesRemaining`, `totp` (`isEnabled`, `isPendingConfirmation`, `confirmedAt`, `lastUsedAt`), and `passkeys`.
    - Each passkey answers `id`, `name`, `deviceType`, `backedUp`, `createdAt`, and `lastUsedAt`. It has no public key and no credential id.
    - `MfaTotpSetupResponseSchema` returns the `secret` and the `otpauthUrl` once.
    - `MfaBackupCodesResponseSchema` returns the `backupCodes` once. A regeneration always returns a new list, and TOTP enable returns `null` while the account already holds backup codes.
    - `MfaPasskeyRegisterResponseSchema` returns the registered passkey and `backupCodes`, `null` while the account already holds backup codes.
- Request:
    - TOTP setup takes no body. TOTP enable and disable, backup-code regeneration, and passkey registration and deletion carry a reauthentication proof, as `UserReauthenticationRequestSchema` or a schema that extends it; TOTP enable adds the `code` of the new authenticator and limits `method` to `backupCode` or `passkey`.
    - A passkey registration adds `challengeToken`, `name`, and `registrationResponse` to the proof. The two generate routes take no body and answer a `challengeToken`, `expiresInMs`, and the `passkeyOptions` for the browser: the registration options and the reauthentication options.
    - A passkey rename takes `MfaPasskeyUpdateRequestSchema`: `name`.
    - The admin reset carries no body.
- Attribute: the factor belongs to the caller. A platform admin reset follows the rank rule and refuses the admin's own account and a blocked target.

### API key

- Audiences: a platform admin with the policy ability `apiKey` for the action of the route.
- Response:
    - `ApiKeyResponseSchema`: `name`, `type`, `key`, `isActive`, `startAt`, `endAt`, and the audit fields without the delete pair. It has no `hash`.
    - `ApiKeyCreateResponseSchema` adds `secret` on create and on reset.
- Request:
    - `ApiKeyCreateRequestSchema`: `name`, `type`, and `startAt` with `endAt`, both or neither.
    - `ApiKeyUpdateRequestSchema`: `name`.
    - `ApiKeyUpdateDateRequestSchema`: `startAt` and `endAt`, both set or both `null`. Both `null` clears the dates, one `null` without the other fails validation, and `endAt` never precedes `startAt`.
    - `ApiKeyUpdateStatusRequestSchema`: `isActive`.
- Attribute: the policy action of the route on the subject `apiKey`.

### Password history

- Audiences: the account holder lists their history. A platform admin lists a user's history.
- Response: `PasswordHistoryResponseSchema`: `id`, `createdAt`, `createdBy`, `userId`, `user`, `type`, and `expiredAt`. It has no update or delete fields and no password hash.
- Request: none.
- Attribute: the history belongs to the caller, or the platform admin holds the policy ability on the route.

<!-- REFERENCES -->

[ref-doc-concept-authorization]: ../concepts/authorization.md
[ref-doc-reference-sensitive-data]: sensitive-data.md
[ref-doc-concept-response]: ../concepts/response.md
[ref-doc-concept-request-validation]: ../concepts/request-validation.md
[ref-doc-reference-decorators-and-guards]: decorators-and-guards.md
[ref-doc-concept-activity-log]: ../concepts/activity-log.md#reading-entries
[ref-doc-concept-user]: ../concepts/user.md
[ref-doc-concept-workspace]: ../concepts/workspace.md
[ref-doc-concept-project]: ../concepts/project.md
[ref-doc-concept-session]: ../concepts/session.md
[ref-doc-concept-device]: ../concepts/device.md
[ref-doc-concept-notification]: ../concepts/notification.md
[ref-doc-concept-mfa]: ../concepts/mfa.md
[ref-doc-concept-api-key]: ../concepts/api-key.md
