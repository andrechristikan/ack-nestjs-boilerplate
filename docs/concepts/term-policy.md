---
title: Term Policy
description: How versioned legal documents move from draft to published to archived, how publishing emails the users, and how acceptance is recorded at sign-up and checked on every guarded request.
---

# Term Policy

The term-policy module versions your legal documents and records who accepted each one. Turn here to publish a document or to put the acceptance gate on a route.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Types and versions](#types-and-versions)
- [Status lifecycle](#status-lifecycle)
- [Publishing and the email fan-out](#publishing-and-the-email-fan-out)
- [Acceptance at sign-up and per request](#acceptance-at-sign-up-and-per-request)

## Related Documents

- [Authorization][ref-doc-concept-authorization]: where the acceptance guard sits in the guard stack
- [User][ref-doc-concept-user]: the sign-up that records acceptances
- [Pagination][ref-doc-concept-pagination]: the cursor paging the pending list uses
- [File Upload][ref-doc-concept-file-upload-presign]: the presigned upload that carries the policy content to the private disk
- [Queue][ref-doc-concept-queue]: the outbox, the job ids, and the retries behind the `termPolicy` queue
- [Notification][ref-doc-notification]: the email channel that sends the publication email
- [Required: object storage][ref-doc-dependencies-storage]: the required storage kit behind the policy content and the 503 an unreachable provider answers
- [Required: AWS SES][ref-doc-dependencies-ses]: the required email kit behind the publication email and the 503 an unreachable service answers
- [Route Protection Guide][ref-doc-guide-route-protection]: how to put the acceptance gate on a route
- [Configuration Reference][ref-doc-reference-configuration-term-policy]: the `termPolicy` keys this page names
- [Status Codes Reference][ref-doc-reference-status-codes-term-policy]: the code and message of each exception named here

## Overview

The diagram shows the term-policy module and the components it works with. Admin and user routes reach the term-policy services through use cases. The acceptance guard and the sign-up use cases read and write acceptances through `TermPolicyAcceptanceService`. Side effects leave as outbox rows, and the `termPolicy` queue runs the `publish` and `deleteContent` jobs after the commit.

```mermaid
flowchart TB
    CL["Client"] --> CT["Term-policy controllers<br/>admin, shared, public"]
    CL --> GD["TermPolicyGuard<br/>@TermPolicyAcceptanceProtected()"]
    CT --> UC["Term-policy use cases"]
    SU["User use cases<br/>sign-up, social login"] --> AS
    GD --> AS["TermPolicyAcceptanceService"]
    UC --> AS
    UC --> TS["TermPolicyService<br/>TermPolicyContentService<br/>TermPolicyRecipientService"]
    AS --> RP["TermPolicyRepository<br/>TermPolicyRecipientRepository"]
    TS --> RP
    RP --> DB[("MongoDB")]
    TS --> S3["StorageObjectService<br/>private and public disks"]
    TS -->|side effects in the transaction| OB["OutboxService"]
    AS -->|side effects in the transaction| OB
    OB -->|after the commit| TQ["TermPolicyQueue<br/>termPolicy queue"]
    TQ --> PR["TermPolicyProcessor"]
    PR --> PU["Process use cases<br/>publish, deleteContent"]
    PU --> TS
    PU --> EQ["NotificationEmailQueue<br/>email batch jobs"]
```

- A term policy is a versioned legal document of one type. Its content is a Handlebars file per language, stored in the object storage.
- A user accepts a policy version, and the acceptance is a row. The user row holds no acceptance flag.
- `@TermPolicyAcceptanceProtected()` rejects a request until the user has accepted the latest published version of each required type.
- Publishing a version emails every active user who existed at `publishedAt`. A new `termsOfService` or `privacy` version makes every user pending again, those being the types the guard and the pending list check.

## Types and versions

`EnumTermPolicyType` has four members: `termsOfService`, `privacy`, `cookies`, and `marketing`.

- A type has many versions, and the pair `(type, version)` is unique (`TermPolicyExistException`, 409, `51501`).
- The default required types are `termsOfService` and `privacy` (`TermPolicyDefaultRequiredTypes`, `src/modules/term-policy/constants/term-policy.constant.ts`). `cookies` and `marketing` are consents a user chooses.
- Acceptance is one `TermPolicyUserAcceptance` row per user and policy version.
- The seed writes version 1 of each type as a published policy with an `en` content ([Seeded rows][ref-doc-reference-database-term-policy]).
- A version holds one content entry per language, each with its object `key`, `disk`, `contentType`, `size`, and `etag`. Two entries with one language fail request validation (422, `50300`).

The content goes through the presigned upload ([Presigned upload][ref-doc-concept-file-upload-presign]):

1. An admin asks for a presign with the type, the version, the language, and the `size`. The size is checked against `termPolicy.content.maxSizeInBytes` (`TermPolicyContentSizeExceededException`, 400, `51510`), and the API derives the key `term-policies/{type}/v{version}/{language}/{id}.hbs` itself. The presign is for the private disk and lasts `termPolicy.content.signedUploadExpiresInMs`. A presign for an existing version that is not a draft answers `TermPolicyStatusInvalidException` (400, `51504`).
2. The client PUTs the file to the signed URL with the returned headers unchanged.
3. The create, update-content, and add-content requests carry `{ language, key }` and no size. The service confirms the object through `StorageObjectService.confirm`, which reads its real size and content from the private disk, and stores what the confirm reports.
4. A key outside the policy path for its language, or an object that is not on the disk, answers `TermPolicyContentKeyInvalidException` (400, `51511`). An object of zero bytes answers `TermPolicyContentEmptyException` (400, `51507`), an oversize object answers `51510`, and an object that is not plain text answers `TermPolicyContentTypeInvalidException` (415, `51512`): one with a recognized binary file signature, a NUL byte, or bytes that are not valid UTF-8. The check reads no Handlebars syntax, so any plain text passes.
5. A create that refuses an object answers the refusal and creates no policy. One transaction adds a single delete row holding the refused objects only, and the accepted objects stay on the private disk so the admin can retry with their keys.
6. The update-content and add-content routes refuse the same way. In all three flows an object that is empty, oversize, or refused as not plain text gets a delete row, committed before the refusal answers. A key outside the policy path for its language gets no delete row, and neither does a key with no object. A delete row is the outbox row whose job deletes the object.

Adding a language that exists answers `TermPolicyContentExistException` (409, `51506`). Updating or removing a language the draft lacks answers `TermPolicyContentNotFoundException` (404, `51505`). The `deleteContent` row holds the `disk` and `key` of each object to delete, and its job on the `termPolicy` queue deletes each one. Four cases add the row: a replaced or removed content object, the objects of a deleted draft, a refused object, and a publish. At publish the row holds the draft's private objects (`draftContents`), so the public copies stay.

A route that confirms an object (create, update-content, add-content) or copies one (publish) calls the object storage, which the deployment requires. A storage call that fails answers `StorageUnavailableException` (503, `51800`) for a server or network fault, a throttling answer aside. Removing content and deleting a draft write database rows only, and the `deleteContent` job deletes the objects after the commit.

## Status lifecycle

A policy is `draft`, `published`, or `archived`.

- An admin creates a version as a draft. A draft is visible to admins only. Its content can be added, replaced, and removed, and the whole draft can be deleted. The files sit on the private disk.
- A published policy cannot be edited or deleted. Its `contents` point at the public disk, and it is visible to every user. It is the latest published version of its type.
- Publishing archives the published lower versions of the same type. A version lower than an already published version of its type answers `51504` and stays a draft.
- An archived policy is left out of the public list, the pending list, and the guard, which read only `published` rows. It cannot be edited, deleted, resent, or given a new presign. An admin list shows it with the `archived` filter.
- Reading a content as an admin signs a GET for the disk the stored content names, valid for `termPolicy.content.signedDownloadExpiresInMs`. A draft reads from the private disk, and a published or archived policy from the public one, because publishing rewrites `contents` to the public copies and archiving changes only the status.
- A content in a response is an asset view ([Stored assets][ref-doc-concept-file-upload-assets]): its `language`, `key`, `contentType`, `size`, and `url`. The URL is built on read for a public object. A private bucket serves no public URL, so a draft's content has a `null` `url` and an admin gets its content through the signed GET.

## Publishing and the email fan-out

Publish (`TermPolicyPublishByAdminUseCase`, `src/modules/term-policy/use-cases/term-policy.publish-by-admin.use-case.ts`) is two steps. `execute` calls the preparation and then opens the transaction:

```typescript
    async execute(
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        termPolicyId: string
    ): Promise<IResponseReturn<void>> {
        const prepared =
            await this.termPolicyService.preparePublishByAdmin(termPolicyId);
        await this.databaseService.withTransaction(async tx =>
            this.termPolicyService.publishByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                prepared
            )
        );

        return {};
    }
```

1. `preparePublishByAdmin` runs before the transaction. It checks that the policy exists (`TermPolicyNotFoundException`, 404, `51500`), is a draft (`TermPolicyStatusInvalidException`, 400, `51504`), holds valid contents (`TermPolicyContentInvalidException`, 500, `51508`) and at least one content entry (`TermPolicyContentEmptyException`, 400, `51507`, the exception an object of zero bytes answers at confirm), and that no higher version of the type is published. It then copies each content to the public disk under the same key, and a content with no object on the private disk answers `TermPolicyContentNotFoundException` (404, `51505`). The copy is storage work kept out of the database transaction, and a failed copy leaves the draft a draft. A transaction that fails after the copy leaves the policy a draft with its private objects and the public objects at those keys, and the next publish writes them again.
2. One transaction runs a guarded update that matches the policy only while it is a draft. It sets `status` to `published`, stamps `publishedAt`, and rewrites `contents` to the public items. It archives the lower published versions of the type, and adds the `publish` job row, the `deleteContent` row for the draft's private objects, and the `adminTermPolicyPublished` entry.

The publication email is a notice beside the status change, queued as an outbox row in the publish transaction ([Required: AWS SES][ref-doc-dependencies-ses]). The guarded update lets one of two concurrent publishes commit. After the commit the outbox enqueues the job with the id `publish-{termPolicyId}`. The id keys the outbox row, so a publication has one job, and a resend adds its own job under a fresh nonce ([Job ids and dedupe][ref-doc-concept-queue-dedupe]).

The `publish` job (`TermPolicyProcessPublishUseCase`) fans out the email:

- It pages the active users, status `active` and not deleted, created at or before `recipientCutoffAt`, the `publishedAt` the job carries. The cutoff is `publishedAt` because a user created later accepts the version at sign-up. It reads `email.batchSize` users per page by `id` cursor.
- Per page, one transaction creates a `Notification` row and a `TermPolicyRecipient` marker for each user who has none, and adds one email batch job row for the new recipients. The marker is unique per user and policy, so a repeated page cannot send twice.
- The same transaction re-queues, under their existing batch id, the markers an earlier run left unsent and unclaimed. A marker created in the same page is not re-queued, so no batch is added twice.
- A user created after the cutoff, a deleted user, and a user whose status is not `active` are outside the recipient set.

How the email job claims, sends, and retries, and how the payload is encrypted: [Notification][ref-doc-notification-publication].

An admin can resend the publication email of a published policy. A policy in any other status answers `51504`. One transaction adds a `publish` job whose id holds a fresh `resendNonce`, so it differs from `publish-{termPolicyId}`, and the `adminTermPolicyEmailResent` entry. The job carries the policy's stored `publishedAt` as the cutoff, creates rows for the active users that have none, and re-queues the rows still unsent and unclaimed. A row already sent or claimed stays.

## Acceptance at sign-up and per request

Sign-up, credential and social alike, records acceptances in the creation transaction:

- It takes the latest published version of `termsOfService` and `privacy`, plus `cookies` and `marketing` when the body consents.
- A required type with no published version answers `TermPolicyRequiredNotPublishedException` (500, `51509`), a setup gap that reports to Sentry. The guard has nothing to compare for such a type and passes. An optional type with none is dropped.
- An admin-created or imported user carries no acceptance. Their first guarded request answers `TermPolicyRequiredInvalidException` (403, `51503`) until they accept through the accept route.

The guard (`TermPolicyGuard`) reads the user the user guard stored and calls `TermPolicyAcceptanceService.validateTermPolicyGuard`. That method throws when `getPendingForUser` (`src/modules/term-policy/services/term-policy.acceptance.service.ts`) returns a policy:

```typescript
    async getPendingForUser(
        userId: string,
        required: EnumTermPolicyType[]
    ): Promise<ITermPolicyRef[]> {
        const types =
            required.length === 0 ? TermPolicyDefaultRequiredTypes : required;
        const latest =
            await this.termPolicyRepository.findLatestPublishedWithAcceptanceByUser(
                types,
                userId
            );

        return latest
            .filter(ref => ref.userAcceptances.length === 0)
            .map(({ id, type, version }) => ({ id, type, version }));
    }
```

1. The required types are the default types, `termsOfService` and `privacy`: no route passes decorator arguments, so the guard and the pending list both check the defaults.
2. One read takes the latest published policy of each required type with the user's acceptance rows.
3. Any such policy with no acceptance of the user answers `TermPolicyRequiredInvalidException` (403, `51503`).
4. A required type with no published version has nothing to accept, so it passes.

Publishing a version writes no user field. The next guarded request of every user finds a new latest version without an acceptance, so a new version needs a new acceptance.

A user accepts through a route that names only the type. The application resolves the latest published version of that type, and one transaction inserts the acceptance and adds the `userAcceptTermPolicy` notification and the `userTermPolicyAccepted` entry as outbox rows. The accepted list answers the user's photo and each policy's contents as asset views, built on read. Accepting a version twice answers `TermPolicyAlreadyAcceptedException` (400, `51502`), and a type with no published version answers `TermPolicyNotFoundException` (404, `51500`).

Every logged-in route carries the acceptance guard except four, so a user with pending policies reaches them: the accept route, the pending list, refresh, and logout. The pending list always checks the default types and answers the `id`, `type`, and `version` of each policy still to accept.

- The list pages by cursor ([Pagination][ref-doc-concept-pagination]). `data` is the array of those rows, and `perPage`, `hasNext`, and `nextCursor` sit in `metadata`.
- The service drops the accepted policies after it reads the page, so a page can hold fewer rows than `perPage`, or none, while `hasNext` is true.
- A client sends `nextCursor` back as the `cursor` query parameter until `hasNext` is false.

<!-- REFERENCES -->

[ref-doc-concept-authorization]: authorization.md#term-policy-gate
[ref-doc-concept-user]: user.md#sign-up-and-personal-workspace
[ref-doc-concept-pagination]: pagination.md
[ref-doc-concept-file-upload-presign]: file-upload.md#presigned-upload
[ref-doc-concept-file-upload-assets]: file-upload.md#stored-assets
[ref-doc-concept-queue]: queue.md
[ref-doc-concept-queue-dedupe]: queue.md#job-ids-and-dedupe
[ref-doc-dependencies-storage]: dependencies.md#required-object-storage
[ref-doc-dependencies-ses]: dependencies.md#required-aws-ses
[ref-doc-notification]: notification.md
[ref-doc-notification-publication]: notification.md#term-policy-publication
[ref-doc-guide-route-protection]: ../guides/route-protection.md
[ref-doc-reference-database-term-policy]: ../reference/database.md#termpolicy
[ref-doc-reference-configuration-term-policy]: ../reference/configuration.md#termpolicy
[ref-doc-reference-status-codes-term-policy]: ../reference/status-codes.md#term-policy
