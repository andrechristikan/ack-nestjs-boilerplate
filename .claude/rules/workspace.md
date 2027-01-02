---
paths:
    - 'src/modules/workspace/**'
    - 'src/configs/workspace.config.ts'
    - 'prisma/schema.prisma'
---

# Workspaces

- A pending-only invariant (one pending invite per workspace and email, one pending join request per workspace and user) is a required `String` column `nonce` with `@@unique`. A pending row's `nonce` holds `HelperHashService.sha256Hash` of the filled pattern, `{workspaceId}:{email}` for `WorkspaceInvite`, `{workspaceId}:{userId}` for `WorkspaceJoinRequest`; the plain pattern is never stored. At any terminal status, `nonce` holds `sha256Hash(<row id>)`, never null, so many terminal rows per pair coexist. No compound unique on `(workspaceId, email)` or `(workspaceId, userId)`. A pending row past `expiredAt` is expired in place by a guarded `update()`, `nonce` set to its id's digest, inside the same transaction, before an insert with that `nonce`. A collision maps to the module's duplicate exception (`WorkspaceInviteDuplicateException`, `WorkspaceJoinRequestDuplicateException`).
- Every user owns one personal workspace, marked `Workspace.isPersonal` (its creation: `login.md`). The mark is a stored field fixed at creation, the admin transfer below aside, never derived from a count of the workspaces a user owns. Its owner never leaves, transfers, or deletes it: it is deleted only with the account. Other users join and leave it as any other workspace.
- A workspace has exactly one owner; ownership moves only by transfer, to another active member, by the owner or a platform admin (`WorkspaceTransferOwnershipByAdminUseCase`). A personal workspace moves only by the admin transfer, and only while its owner is `blocked`, never `inactive`; that transfer clears `isPersonal` in its transaction, because the new owner already has a personal workspace.
- Accepting an invite cancels that user's pending join request to the workspace, and accepting a join request revokes their pending invite, in the transaction that creates the member.
