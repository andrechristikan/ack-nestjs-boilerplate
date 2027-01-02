---
title: Workspace
description: How a workspace scopes a request, who may do what inside it, and how invites, join requests, slugs, ownership, and soft delete work.
---

# Workspace

The `workspace` module decides how a request is scoped to a workspace, how members join and leave, and how a workspace is deleted. Read on before you change any of the three.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Active workspace selection](#active-workspace-selection)
- [Roles and ownership](#roles-and-ownership)
- [Personal workspace](#personal-workspace)
- [Invites](#invites)
- [Join requests](#join-requests)
- [Slug](#slug)
- [Soft delete](#soft-delete)

## Related Documents

- [Project][ref-doc-concept-project]: the projects a workspace soft delete cascades to
- [Workspace and project gates][ref-doc-concept-authorization]: where the workspace guard sits in the guard pipeline
- [User][ref-doc-concept-user]: the sign-up that writes the personal workspace and redeems an invite token
- [Feature Flag][ref-doc-concept-feature-flag]: the `workspace` flag and the sub-keys that gate the routes
- [Queue][ref-doc-concept-queue]: the outbox rows and the `workspace` queue behind the effects and the sweeps
- [Notification][ref-doc-concept-notification]: the invite, join-request, and answer messages
- [Database][ref-doc-concept-database]: the generated unique values behind the slug and the invite reference
- [Route Protection Guide][ref-doc-guide-route-protection]: how to put the workspace guard on a route
- [Decorators and Guards Reference][ref-doc-reference-decorators-and-guards]: the decorator order, the store keys, and the missing-entry exceptions
- [Activity Log Reference][ref-doc-reference-activity-log]: the entries each action writes
- [Feature Flag Reference][ref-doc-reference-feature-flag]: the `workspace` sub-keys and their bounds
- [Database Reference][ref-doc-reference-database]: the four workspace models
- [Configuration Reference: workspace][ref-doc-reference-configuration-workspace]: the `workspace` keys this page names
- [Status Codes Reference][ref-doc-reference-status-codes]: the status code and message of each exception named here

## Overview

A request on a workspace-scoped route passes the middleware and the guard, then the controller hands it to a use case. For a write, the use case opens one transaction, the services write the rows, and the use case and the services add the outbox rows.

```mermaid
flowchart TB
    RQ["Request<br/>x-workspace-id header"] --> MW["WorkspaceIdMiddleware<br/>request store"]
    MW --> GD["WorkspaceGuard<br/>workspace and member"]
    GD --> CT["Workspace controllers"]
    CT --> UC["Use case<br/>one transaction"]
    UC --> SV["Workspace services<br/>and repositories"]
    SV --> DB[("MongoDB")]
    UC -.->|outbox rows| QU["Queue classes<br/>notification, activity log, workspace"]
    SV -.->|outbox rows| QU
```

- A workspace is the tenancy boundary. Every user owns one [personal workspace](#personal-workspace), except a `blocked` user whose personal workspace a platform admin has transferred.
- A workspace-scoped `/user` or `/shared` route names its workspace in the `x-workspace-id` header, never in the path.
- The module owns four models: `Workspace`, `WorkspaceMember`, `WorkspaceInvite`, and `WorkspaceJoinRequest`. The fields are in `prisma/schema.prisma`.
- A flow runs controller, use case, service, repository. A write flow's use case opens the one transaction, and each notification and activity entry is an outbox row added in it, by the use case or by a service that injects the queue class ([Outbox row in the transaction][ref-doc-concept-queue-outbox]).
- The `workspace` flag gates every user and public route of the module. An `/admin` route carries no flag and no workspace guard: it is behind `@RoleProtected()` for a platform admin and a `workspace` policy, and takes the workspace id from the path. Admin routes list and read workspaces and their members, and transfer ownership.

## Active workspace selection

1. `WorkspaceIdMiddleware` copies the `x-workspace-id` header into the request store under `WorkspaceIdStoreKey`, or `null` when the header is absent. It validates nothing.
2. `WorkspaceGuard`, mounted by `@WorkspaceProtected(...roles)`, reads that key and the user context, and one read loads the live workspace with the caller's member row:
    - A missing user context answers `UserGuardMissingException` (401).
    - An absent or empty header answers `WorkspaceHeaderMissingException` (400).
    - A malformed id, an unknown id, and a soft-deleted workspace answer the same `WorkspaceNotFoundException` (404), so a caller cannot tell the cases apart.
    - A caller with no member row answers `WorkspaceMemberForbiddenException` (403).
    - With roles listed, a role outside the list answers `WorkspaceRoleForbiddenException` (403). An `owner` passes every role list. A route that lists `owner` alone (the ownership transfer and the delete) admits the owner only.
3. The guard stores the workspace, the member, and the id under `WorkspaceContextStoreKey`. The controller reads them with `@WorkspaceContext()`, and a use case takes the row from the context and never reads it again, because the guard read it on this request ([`@WorkspaceProtected(...roles)`][ref-doc-reference-decorators-and-guards-workspace]).

`WorkspaceMemberService.validateWorkspaceGuard` in `src/modules/workspace/services/workspace.member.service.ts` holds the checks of step 2 that follow the user context, in this order:

```typescript
if (!workspaceId) {
    throw new WorkspaceHeaderMissingException();
}

const row = await this.workspaceRepository.findActiveByIdWithMember(
    workspaceId,
    userId
);
if (!row) {
    throw new WorkspaceNotFoundException();
}

const { members, ...workspace } = row;
const workspaceMember = members[0];
if (!workspaceMember) {
    throw new WorkspaceMemberForbiddenException();
}

const isRoleChecked = allowedRoles.length > 0;
const hasRole = this.hasRole(workspaceMember, allowedRoles);
if (isRoleChecked && !hasRole) {
    throw new WorkspaceRoleForbiddenException();
}

return { workspaceId, workspace, workspaceMember };
```

To try it, read the current workspace of the seeded account with the seeded default API key ([Seeded rows][ref-doc-reference-database-api-key]). Take the access token from the credential login, and the workspace id from the workspace list:

```bash
curl -s 'http://localhost:3000/api/v1/user/workspace/get' \
  -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' \
  -H 'authorization: Bearer <accessToken>' \
  -H 'x-workspace-id: <workspaceId>'
```

Switching is a stored preference. `WorkspaceSwitchUseCase` runs the same membership check on the id in the body, then writes `lastWorkspaceId` and `lastWorkspaceChangedAt` on the user and a `workspaceSwitched` entry in one transaction. It does not change how a request is scoped: the client still sends the header on every workspace-scoped call. A login resolves the id it answers ([Personal workspace](#personal-workspace)).

Five `/user` routes carry no workspace guard, because they act across workspaces or before membership exists: the workspace list, create, switch, the invite claim, and the join-request create.

## Roles and ownership

A member has the role `owner`, `admin`, or `member` (`EnumWorkspaceMemberRole`). A workspace has exactly one `owner`, and a create makes the caller its `owner`.

| Role | May |
| --- | --- |
| `member` | Read the workspace, list members, leave |
| `admin` | Everything a `member` may, and update the workspace, its visibility, and its slug, manage members, and manage invites and join requests |
| `owner` | Everything an `admin` may except leave, and transfer ownership and soft-delete the workspace (neither applies to a [personal workspace](#personal-workspace)) |

- A member list answers each member's email whole to an `owner` or `admin` (`WorkspaceMemberService.managesMembers`) and censored to a `member`, whose own row is censored too. The `/admin` member list answers it whole. The project member list follows the project role too ([Membership and peers][ref-doc-concept-project-membership]).
- A member's nested user answers its photo as an asset view (`key`, `contentType`, `size`, `url`), built on read by `WorkspaceMemberService.toMemberView`, and `null` when the user has none.
- A workspace update is a full replace. The body carries the `name` and a `description` that is `null` to clear it.
- A role update and a member removal load the target through `getPeerTarget`. A member id that is not in the workspace answers `WorkspaceMemberNotFoundException` (404). Every other refusal is `WorkspaceMemberPeerForbiddenException` (403): the target is the caller (use leave), the target is an `owner`, or the caller and the target are both `admin`. The check reads the target's current role only, never the new role.
- A role update assigns `admin` or `member`. No route assigns `owner` except the transfer. An `admin` may promote a `member` to `admin`, and from then on only the `owner` changes or removes that `admin`.
- A transfer of ownership (`WorkspaceTransferOwnershipUseCase`) refuses a [personal workspace](#personal-workspace) first. It then checks before it writes, in parallel: the target is not the caller (`WorkspaceSelfTransferException`), is a member (`WorkspaceMemberNotFoundException`), is an active user (`WorkspaceTransferTargetInactiveException`), and owns fewer workspaces than the cap (`WorkspaceCapReachedException`). One transaction then promotes the target and demotes the caller to `admin`. The promote matches a target that is not `owner` while the caller's row is still `owner`, and the demote matches the caller's row as `owner`, so a transfer that loses a race fails and writes nothing.
- A platform admin transfer (`WorkspaceTransferOwnershipByAdminUseCase`) makes the same checks (the target is not the current owner, is a member, is an active user, and is under the cap) and the same promote and demote: the previous owner becomes `admin`. It refuses a [personal workspace](#personal-workspace) whose owner is not `blocked` with `WorkspacePersonalForbiddenException` (403, `51627`). It runs behind the `workspace` `update` policy and writes three entries: one for the platform admin, one for the previous owner, and one for the new owner.
- Leave (`WorkspaceLeaveUseCase`) refuses an `owner`. In an ordinary workspace the answer is `WorkspaceLastOwnerException` (400), so the `owner` transfers first and then leaves as an `admin`. The `owner` of a personal workspace gets `WorkspacePersonalForbiddenException` (403). For any other member, one transaction hard-deletes the member row and the caller's project memberships in that workspace, and sets the user's `lastWorkspaceId` to `null`, stamping `lastWorkspaceChangedAt`, when it names the workspace. A member removal runs the same cleanup for the removed member and also revokes the pending invite addressed to the removed member's email.
- The cap is the `maxWorkspacesPerUser` sub-key of the `workspace` flag ([Seeded flags][ref-doc-reference-feature-flag-workspace]). It counts the `owner` memberships of live workspaces, the personal workspace included, and a create and the target of a transfer check it. Account creation, an invite claim, and a join-request accept do not.
- Self-deletion soft-deletes the workspaces the user owns, the personal one included, when none of them has another member ([Self-deletion and purge][ref-doc-concept-user-deletion]). `WorkspaceService.getOwnedForSelfDelete` refuses the request otherwise:
    - An ordinary owned workspace with another member answers `WorkspaceOwnerTransferRequiredException` (400, `51624`), so the owner transfers it first.
    - With no such ordinary workspace, another member in the personal workspace answers `WorkspacePersonalMembersRemainException` (400, `51628`), so the owner removes those members first.

## Personal workspace

Every user owns one personal workspace, marked `Workspace.isPersonal`, except a `blocked` user whose personal workspace a platform admin has transferred. It keeps a workspace for a user who leaves every other one, is removed from it, or sees it deleted, so a login has a workspace to answer. It is named from `workspace.personalNamePattern`, with the user as its `owner`.

- A sign-up, a first social login, a platform admin create, and a platform admin import each write it in the transaction that creates the account.
- The `workspace` seed writes it for each seeded account that owns no live personal workspace. The `user` seed creates those accounts in an earlier step.
- A sign-up or a first social login that carries a valid invite token gets the personal workspace and also joins the inviting one, which becomes the account's `lastWorkspaceId`. The creation flow, its slug candidates, and the invite redemption are in [Sign-up and personal workspace][ref-doc-concept-user-signup].
- A sign-up whose email an account holds creates no user, so an invite it names stays pending, and the account owner claims it after a login.
- A workspace made with the create route is not personal.
- Another user becomes a member as in any workspace: through an [invite](#invites), or through a [join request](#join-requests) while the workspace is public.
- A `/user` or `/admin` route that answers a workspace uses `WorkspaceResponseSchema`, which carries `isPersonal`. The public preview of a workspace by its slug uses `WorkspacePreviewResponseSchema`, which does not.

The `owner` of a personal workspace cannot leave or transfer it, and the delete route refuses it. Each of these requests answers `WorkspacePersonalForbiddenException` (403, `51627`, `workspace.error.personalForbidden`). A [self-deletion](#roles-and-ownership) soft-deletes the personal workspace with the account and, in the same transaction, rewrites its `name` to `deleted-<id>`, the workspace's own id (`workspace.deletedPersonalNamePattern`). Any other member can leave the personal workspace. An ordinary workspace keeps its `name` through a soft delete.

A platform admin transfer of a personal workspace answers the same exception unless its owner is `blocked`. `blocked` is final ([User][ref-doc-concept-user]), so the transfer gives the other members an owner who can act. It sets `isPersonal` to `false` in its transaction: the workspace becomes an ordinary one, and the blocked user owns no personal workspace.

A login answers the stored `lastWorkspaceId` while the user is a member of that live workspace. Otherwise it answers the id of the live personal workspace the user owns, or `null` when there is none (`WorkspaceMemberService.resolveLastWorkspaceId`), as for a seeded account before the `workspace` seed runs. The login only answers the id: it writes no `lastWorkspaceId`.

## Invites

An invite is addressed to an email, so it works whether or not the address has an account. The routes are behind the `invitationAllowed` sub-key of the `workspace` flag: the invite list, create, resend, revoke, claim, and preview, and a sign-up that carries an invite token.

Creating an invite (`WorkspaceCreateInviteUseCase`) queues the invite email as an outbox row ([Required: AWS SES][ref-doc-concept-dependencies]). The body carries the email, the workspace role (`admin` or `member`), an optional project and project role, and an optional `expiryDuration` of 3, 7, 14, or 30 days.

- The lifetime defaults to the `inviteExpiresInDays` sub-key of the flag.
- A project and a project role come together or not at all (`WorkspaceInviteRoleRequiredException`), and the project belongs to this workspace (`WorkspaceInviteProjectMismatchException`).
- The email of an existing member answers `WorkspaceMemberAlreadyExistsException`, whatever the account status (`WorkspaceInviteService.assertEmailNotMember`).
- Before the transaction one parallel batch runs that check, looks up the project and the active user of the email, and draws the invite id, the nonce, and the lifetime.
- The token is a random value of `workspace.invite.tokenLength` characters, and only its SHA-256 hash is stored. The plain token exists only in the links of the message.
- The `reference` is `workspace.invite.referencePrefix` (`WIN`), a dash, and `workspace.invite.referenceRandomLength` random characters. A collision on it retries up to `workspace.invite.referenceMaxAttempts` times, each attempt with a fresh token and reference in its own transaction, and running out answers `AppUnknownException` ([Generated unique values][ref-doc-concept-database-generated]). A resend retries the same way.
- The `nonce` keeps one pending invite per address in a workspace: a pending invite holds the SHA-256 hash of the `workspace.invite.noncePattern` value (`{workspaceId}:{email}`), so a second one collides (`WorkspaceInviteDuplicateException`). An invite that leaves `pending` takes the hash of its own id, which frees the pair. A create first flips a `pending` invite of that pair that is past `expiredAt` to `expired`, so it does not block the new one.
- The response shows the email whole. The route is for a workspace `owner` or `admin`, and the address is the one the caller typed.

Each invite delivers one token as two links: the claim link from `workspace.invite.linkPattern` and the sign-up link from `workspace.invite.signUpLinkPattern`, both filled from `frontend.baseUrl`.

- An address whose account is active gets the `workspaceInvite` notification with the claim link, through `NotificationQueue.notifyEffect`.
- An address with no active account (no account, or one that is not active) gets an email effect on the notification email queue, built by `NotificationEmailQueue.notifyUnregisteredInviteEffect`, with the sign-up link. The address and the link are encrypted with the invite reference as their context, and the effect writes no `Notification` row, since no user owns it ([Email channel][ref-doc-concept-notification-email]).
- Both are outbox rows in the create transaction, beside the activity entries, and both send the `workspaceInvite` template.

Resending applies to a pending, unexpired invite. It rotates the token, the reference, and the expiry, and sends again. The lifetime comes from the body's `expiryDuration`, else from the flag. A resend whose invite is not pending answers `WorkspaceInviteAlreadyProcessedException` (409), an expired one `WorkspaceInviteInvalidException`, and an unknown id `WorkspaceInviteNotFoundException`. Revoking turns a pending invite into `revoked`, and a revoke of an invite that is not pending answers the same `WorkspaceInviteAlreadyProcessedException`.

A write that rotates an invite or ends its pending state matches `status: pending` in its statement.

- The revoke, the resend, the claim, and the accept at sign-up each write one invite with one `update()` by id. A read in front of the transaction gives their business answers.
- A workspace delete, a self-deletion, a member removal, and a join-request accept read the pending invites and write each one with an `update()`. A missed write fails the flow, and in a job the retry finishes it.
- The expiry sweep writes conditionally and skips an invite that has left `pending`.

Claiming an invite (`WorkspaceClaimInviteUseCase`) is for a logged-in user.

- The token hashes to a pending, unexpired invite, and the invite email matches the caller's email case-insensitively. Any miss answers `WorkspaceInviteInvalidException`, so a caller learns nothing about the invite. A workspace [soft delete](#soft-delete) ends the pending invites, so their tokens miss too. A pending invite whose workspace is soft-deleted answers `WorkspaceNotFoundException`.
- A caller who is already a member answers `WorkspaceMemberAlreadyExistsException`.
- One transaction accepts the invite, creates the member with the invite's role, creates the project membership when the invite carries one, cancels the caller's pending join request to that workspace, writes `lastWorkspaceId` and `lastWorkspaceChangedAt` as a switch does, and adds the entries: `workspaceInviteAccepted` for the caller and, when the inviter is another user, `workspaceInviteAcceptedByInvitee` for the inviter.

Previewing an invite is a public route that takes the token and shows the workspace name, the inviter name (the workspace name when the inviter's account is deleted), the offered role, and the expiry. An unknown, expired, or non-pending token, one whose invite a workspace soft delete ended included, answers the same `WorkspaceInviteInvalidException`. A pending invite whose workspace is soft-deleted answers `WorkspaceNotFoundException`.

The `workspace` queue declares two schedulers, `expireStaleInvites` and `expireStaleJoinRequests`, on the cron `workspace.invite.expirySweepCron`, and each also runs at once whenever a boot upserts it: the scheduler is missing, differs from its declaration, or holds no pending run ([Queue classes][ref-doc-concept-queue-classes]). Each flips every `pending` row past its `expiredAt` to `expired`, in chunks of `workspace.invite.expireChunkSize` and `workspace.joinRequest.expireChunkSize` ([Queue Reference][ref-doc-reference-queue]).

## Join requests

A user asks to join a public workspace (`isPublic`), and an `owner` or `admin` decides. The routes are behind the `joinRequestAllowed` sub-key, and so is the public preview route, which shows a public workspace by its slug. A private, soft-deleted, or unknown slug answers the same `WorkspaceNotFoundException`.

- Create (`WorkspaceCreateJoinRequestUseCase`) takes the workspace id and an optional `message` of up to 500 characters in the body. An unknown or deleted workspace answers `WorkspaceNotFoundException`. A private one answers `WorkspaceNotPublicException`. A caller who is a member answers `WorkspaceJoinRequestAlreadyMemberException`. A second pending request from the same user answers `WorkspaceJoinRequestDuplicateException`, through a nonce built like the invite's from `workspace.joinRequest.noncePattern` (`{workspaceId}:{userId}`). A create first flips a `pending` request of that pair that is past `expiredAt` to `expired`.
- A request expires after the `joinRequestExpiresInDays` sub-key, and the sweep above flips it to `expired`.
- The create transaction adds one `workspaceJoinRequest` notification per reviewer, each carrying the review link from `workspace.joinRequest.reviewLinkPattern`, and the `workspaceJoinRequested` entry. The reviewers are the `owner` and `admin` members of the workspace.
- Accept always creates a `member`. One transaction marks the request `accepted` with the reviewer and the time, creates the member, revokes the pending invite addressed to the requester's email in that workspace, and adds the `workspaceJoinAccepted` notification and the entry pair. It does not move the requester's `lastWorkspaceId`: the requester switches by choice.
- Reject needs a `rejectReasonCode` from `EnumWorkspaceJoinRejectReason`. It marks the request `rejected` and adds the `workspaceJoinRejected` notification, which carries the code and its localized label, and the entry pair.
- A request that is not pending answers `WorkspaceJoinRequestAlreadyProcessedException` (400). The accept and reject writes also require an `expiredAt` in the future and answer the same exception when they miss, so a pending request past `expiredAt` that the sweep has not reached answers it too. An id outside the workspace answers `WorkspaceJoinRequestNotFoundException`.
- A pending request becomes `canceled` when the workspace is soft-deleted, when its requester claims an invite to that workspace, and when the requester's account is deleted. One already past `expiredAt` becomes `expired` on those paths.
- A requester has no route to withdraw a request.

## Slug

- Creation always generates the slug. The use case draws `workspace.slugMaxAttempts` candidates, each `workspace.slugPrefix` followed by random lower-case letters and digits, the whole slug `workspace.slugMaxLength` characters long, and tries one per transaction. A collision on the slug (`WorkspaceSlugAlreadyExistsException`) moves to the next candidate, and running out answers `AppUnknownException` ([Generated unique values][ref-doc-concept-database-generated]).
- A client chooses a slug through the slug update route only. The slug matches `HelperStringSlugRegex` (`src/common/helper/constants/helper.constant.ts`: lower-case letters, digits, and `-`) and fits `workspace.slugMaxLength`, else `WorkspaceSlugInvalidException`. A collision answers `WorkspaceSlugAlreadyExistsException` with no retry.
- The slug is unique across every workspace. A soft delete rewrites it to `workspace.deletedSlugPattern` (`deleted-{id}`), so a deleted workspace frees its slug.

## Soft delete

The delete route (`owner` only) refuses a [personal workspace](#personal-workspace) (403, `51627`). For any other workspace it opens one transaction that holds one outbox row, the `softDelete` effect of the `workspace` queue, and answers the row's id. The job does the work because a workspace can hold an unbounded number of projects ([Outbox row in the transaction][ref-doc-concept-queue-outbox]).

`WorkspaceSoftDeleteUseCase` in `src/modules/workspace/use-cases/workspace.soft-delete.use-case.ts` builds the effect from the activity payload and adds it in its transaction:

```typescript
const activityLog = this.activityLogQueue.toPayload(
    requestContext,
    apiKeyContext,
    authContext
);
const effect = this.workspaceQueue.softDeleteEffect(
    workspaceContext.workspace.id,
    authContext.userId,
    activityLog
);
const outboxId = await this.databaseService.withTransaction(async tx =>
    this.outboxService.addInTx(tx, effect)
);

return { data: { outboxId } };
```

`WorkspaceProcessSoftDeleteUseCase` runs the job:

1. It reads whether the workspace is live. For a live workspace, one transaction with the timeout `workspace.delete.timeoutInMs` sets `deletedAt` and `deletedBy` on the workspace and rewrites its slug, revokes its pending invites (`expired` for one already past its expiry), cancels its pending join requests, and adds the `workspaceDeleted` entry. A workspace that is already soft-deleted gets no transaction.
2. In both cases, it then soft-deletes the workspace's live projects in chunks of `project.delete.chunkSize`, one `update()` per project that matches `deletedAt: null`, until none is left. A missed write fails the job, and the retry finishes the projects left ([Project: Soft delete][ref-doc-concept-project-soft-delete]).

Member rows stay. A deleted workspace answers `WorkspaceNotFoundException` to the workspace guard and to the `/public` and `/user` lookups by id or slug. The `/admin` routes still list and read it, and its members. No route restores it. Until the job's first transaction commits, the workspace stays live.

<!-- REFERENCES -->

[ref-doc-concept-project]: project.md
[ref-doc-concept-project-membership]: project.md#membership-and-peers
[ref-doc-concept-project-soft-delete]: project.md#soft-delete
[ref-doc-concept-authorization]: authorization.md#workspace-and-project-gates
[ref-doc-concept-user]: user.md
[ref-doc-concept-user-signup]: user.md#sign-up-and-personal-workspace
[ref-doc-concept-user-deletion]: user.md#self-deletion-and-purge
[ref-doc-concept-feature-flag]: feature-flag.md
[ref-doc-concept-queue]: queue.md
[ref-doc-concept-queue-outbox]: queue.md#outbox-row-in-the-transaction
[ref-doc-concept-queue-classes]: queue.md#queue-classes
[ref-doc-concept-notification]: notification.md
[ref-doc-concept-notification-email]: notification.md#email-channel
[ref-doc-concept-database]: database.md
[ref-doc-concept-database-generated]: database.md#generated-unique-values
[ref-doc-concept-dependencies]: dependencies.md#required-aws-ses
[ref-doc-guide-route-protection]: ../guides/route-protection.md
[ref-doc-reference-decorators-and-guards]: ../reference/decorators-and-guards.md
[ref-doc-reference-decorators-and-guards-workspace]: ../reference/decorators-and-guards.md#workspaceprotectedroles
[ref-doc-reference-activity-log]: ../reference/activity-log.md
[ref-doc-reference-feature-flag]: ../reference/feature-flag.md
[ref-doc-reference-feature-flag-workspace]: ../reference/feature-flag.md#workspace
[ref-doc-reference-database]: ../reference/database.md
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-reference-queue]: ../reference/queue.md
[ref-doc-reference-configuration-workspace]: ../reference/configuration.md#workspace
[ref-doc-reference-status-codes]: ../reference/status-codes.md
