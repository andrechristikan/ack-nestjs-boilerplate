---
title: File Upload
description: How a file reaches an S3-compatible bucket through a presigned upload and a shared confirm, how a CSV import and a CSV export use that flow, how a stored asset's URL is built on read, and how removed, replaced, and temporary objects are cleaned up.
---

# File Upload

A file reaches storage through a presigned upload, CSV imports and exports work through the same buckets, and stored objects are read back and cleaned up from there. Come here before you add an upload, an import, or an export.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Presigned upload](#presigned-upload)
- [Confirm and its verdicts](#confirm-and-its-verdicts)
- [Stored assets](#stored-assets)
- [CSV import](#csv-import)
- [CSV export](#csv-export)
- [Profile photo removal](#profile-photo-removal)
- [Object cleanup](#object-cleanup)

## Related Documents

- [File Upload Guide][ref-doc-guide-file-upload]: the steps that add a presigned upload, a CSV import, a CSV export, and the removal of a stored object
- [File Upload Reference][ref-doc-reference-file-upload]: the extensions, limits, link lifetimes, kit methods, wire shapes, and errors this page names
- [Request Validation][ref-doc-concept-request-validation]: the issue-to-message mapping that a CSV import reuses for each row
- [Pagination and file responses][ref-doc-concept-response]: the `@ResponseFile` response a route uses to return a CSV inline
- [Notification][ref-doc-concept-notification]: the `processResult` kind that reports the import result and carries the export link to the admin
- [User][ref-doc-concept-user]: the profile and self-deletion flows that store and remove the profile photo
- [Personal workspace][ref-doc-concept-workspace-personal]: the one each imported user gets
- [Queue][ref-doc-concept-queue]: the outbox row that deletes a replaced, refused, or removed object after the commit
- [Required: object storage][ref-doc-dependencies-storage]: the buckets and the 503 an unreachable bucket answers
- [S3 buckets][ref-doc-production-s3]: the bucket policy, CORS, and the lifecycle rule that expires the temporary path

## Overview

The diagram shows a file going from the client to a bucket with a signed URL, the use case that signs and confirms it, and the three jobs a use case queues through the outbox: one that creates the users of an import, one that writes an export, and one that deletes an object.

```mermaid
flowchart TB
    CL["Client"] -->|1. ask for a signed upload| UC["Feature use case<br/>and service"]
    CL -->|2. PUT the bytes with the signed URL| BK[("Public and private<br/>buckets")]
    CL -->|3. send the key to confirm| UC
    UC --> SK["Storage kit<br/>StorageObjectService"]
    UC --> FK["File kit<br/>FileService"]
    SK --> FK
    SK --> BK
    UC -->|outbox row in the transaction, enqueued after the commit| IJ["Import job<br/>creates the users"]
    UC -->|outbox row in the transaction, enqueued after the commit| EJ["Export job"]
    UC -->|outbox row in the transaction, enqueued after the commit| DJ["Delete job"]
    EJ --> FK
    EJ --> SK
    DJ --> SK
```

- The storage kit (`src/common/storage/`) owns every bucket call. `StorageObjectService` signs, reads, writes, and deletes objects, and a feature never builds a bucket client of its own.
- The file kit (`src/common/file/`) holds `FileService`, which reads and writes CSV text, validates import rows, and checks an object's bytes against its extension. Both kits are `@Global()`, so you inject them in a feature with no import.
- Storage is two required buckets on AWS S3, Cloudflare R2, or another S3-compatible provider: the disks `public` and `private` (`EnumStorageDisk`). A bucket the application cannot reach answers 503 with `StorageUnavailableException` ([Required: object storage][ref-doc-dependencies-storage]).
- Presign is the only upload path. The API signs a `PUT`, the client sends the bytes to the bucket, and a second request names the object by its key. No upload route takes a multipart body, so the bytes go straight to the bucket and an upload takes no request time or memory of an application instance. The import route reads the CSV from the bucket, and a `@ResponseFile` route returns a file.
- A CSV import is a presigned upload followed by a route that reads the object. A CSV export is a job the route queues.

## Presigned upload

A presigned upload runs in four steps, from the presign request to the confirm request. Take the profile photo as your reference flow. The term-policy content upload uses the same mechanism on the private bucket, and the CSV import uses it for its file.

1. The client asks for a signed upload with the size of the file, plus whatever the flow needs: the photo presign takes an image extension, the term-policy presign takes the policy type, version, and language, and the import presign takes the size alone. The flow's service refuses a size above its cap with its own exception, builds the key prefix from the key pattern in its module's config, and calls `StorageObjectService.createSignedUpload`.
2. The kit builds the key as the prefix, a new 24-character object id, and the extension. It takes the media type from `FileExtensionContract`, signs a `PUT` that locks the content type and the exact content length, and answers `key`, `url`, `method`, `headers`, and `expiresInMs`.
3. The client sends the bytes to `url` with `method` and the returned `headers` unchanged, and a body of exactly the size it declared. The bucket rejects a body of another length or type.
4. The client sends the `key` to the flow's confirm route. The body holds the key and no size, because the service reads the object's real size from the bucket ([Confirm and its verdicts](#confirm-and-its-verdicts)).

`UserProfileService.generatePhotoProfilePresign` makes the signed upload of the profile photo (`src/modules/user/services/user.profile.service.ts`):

```typescript
return this.storageObjectService.createSignedUpload(
    { disk: EnumStorageDisk.public, scopePrefix },
    {
        extension,
        size,
        expiresInMs: this.photoSignedUploadExpiresInMs,
    }
);
```

Each flow holds its own key pattern, size cap, and link lifetime in its module's config (`user.config.ts`, `term-policy.config.ts`), and the kit holds no default lifetime: the caller passes `expiresInMs` on every signature. A signed upload is a credential, so it travels in the response and nowhere else, and it expires after the lifetime the flow sets. The lifetime on the wire is `expiresInMs`.

## Confirm and its verdicts

A flow saves a key only after `StorageObjectService.confirm` reads the object. The call takes the asset (disk and key), the declared extension, and the flow's size cap, and it answers a verdict without throwing a feature exception, so each flow maps a refusal to its own exceptions.

`confirm` runs its checks in order and stops at the first refusal (`src/common/storage/services/storage.object.service.ts`):

```typescript
const stored = await this.stat(asset);
if (stored === null) {
    return { status: EnumStorageConfirmStatus.missing };
}

if (stored.size === 0) {
    return { status: EnumStorageConfirmStatus.empty };
}

if (stored.size > maxSizeInBytes) {
    return { status: EnumStorageConfirmStatus.tooLarge };
}

const { isText } = FileExtensionContract[extension];
const head = await this.readBytes(
    asset,
    isText ? stored.size : FileSniffSizeInBytes
);
if (head === null) {
    return { status: EnumStorageConfirmStatus.missing };
}

const isContentValid = await this.fileService.isContentOfExtension(
    head,
    extension
);
if (!isContentValid) {
    return { status: EnumStorageConfirmStatus.invalidContent };
}
```

- `missing`: the bucket holds no object at the key.
- `empty`: the object has zero bytes.
- `tooLarge`: the size the bucket reports is above the cap.
- `invalidContent`: the bytes do not belong to the declared extension.
- `confirmed`: the verdict carries the stored asset (`key`, `disk`, `contentType`, `size`, `etag`) and, for a text extension, the whole body.

The content check reads the first `FileSniffSizeInBytes` bytes of a binary object and the whole object of a text one. `FileService.isContentOfExtension` holds the rule (`src/common/file/services/file.service.ts`):

```typescript
const { isText, signatures } = FileExtensionContract[extension];
const sniffed = await this.sniffExtensionFromBuffer(body);

if (isText) {
    return sniffed === null && !body.includes(0) && isUtf8(body);
}

return sniffed !== null && signatures.includes(sniffed);
```

- A binary extension passes only when `file-type` sniffs a type that is in the extension's own signature list in `FileExtensionContract`.
- `csv` and `hbs` are text extensions with no signature. They pass when nothing binary is sniffed and the whole body is valid UTF-8 with no NUL byte.
- The check is the only content check: the application runs no malware scan.

Each flow maps the verdicts to its own exceptions:

- The profile photo answers 400 `UserPhotoKeyInvalidException` for `missing`, 400 `UserPhotoSizeExceededException` for `tooLarge`, and 415 `UserPhotoContentInvalidException` for `empty` and `invalidContent`.
- The CSV import answers 400 `UserImportKeyInvalidException`, 400 `UserImportSizeExceededException`, and 415 `UserImportContentInvalidException` for the same verdicts.
- The term-policy content answers 400 `TermPolicyContentKeyInvalidException` for `missing`, 400 `TermPolicyContentSizeExceededException` for `tooLarge`, 400 `TermPolicyContentEmptyException` for `empty`, and 415 `TermPolicyContentTypeInvalidException` for `invalidContent`.

A `missing` verdict adds no delete row, because no object exists. Any other refusal adds the delete row of the object, because the client already put it in the bucket ([Object cleanup](#object-cleanup)).

The profile photo flow confirms in this order (`UserUpdatePhotoProfileUseCase`):

1. The key must sit under the user's own photo prefix, or the request answers 400 `UserPhotoKeyInvalidException` and touches no object.
2. The extension in the key must be an image extension, or the verdict is `invalidContent`.
3. The photo is confirmed on the public bucket against `user.photoMaxSizeInBytes`.
4. A refused object gets its delete row in a transaction that holds that row alone, the one write before the refusal. Then the exception of the verdict throws.
5. A confirmed photo goes through one transaction (`UserProfileService.replacePhotoProfileInTx`) that stores the asset on the user, adds the delete row of the previous photo when its key differs and sits under the user's own prefix, and adds the `userPhotoProfileUpdated` activity entry.

The term-policy content flow confirms the same way on the private bucket against `termPolicy.content.maxSizeInBytes`, in the create, update-content, and add-content flows. The confirm body is `{ language, key }`, and a key outside the policy's content path for that language throws `TermPolicyContentKeyInvalidException` before any object is read. The create flow confirms every content with `Promise.allSettled`, so a confirm that throws for one content does not discard the verdicts of the others. One delete row (`TermPolicyContentService.deleteRejectedContentInTx`) holds the refused keys only, so the accepted contents stay stored. A refused key is one with a size or content refusal (`TermPolicyUtil.isContentRefused`). A missing object or a key outside the content path is not among them: each throws `TermPolicyContentKeyInvalidException` and adds no row.

## Stored assets

A stored file is recorded as `key`, `disk`, `contentType`, `size`, and `etag` on the record that owns it, such as the `UserPhoto` of a user and each content of a term policy. That value holds no URL and no signed link, and its size is the one the bucket reports. The URL of a public asset is `STORAGE_PUBLIC_BASE_URL` plus the key, so a new base URL applies to every stored asset at once, and a signed link expires, so a stored one would go stale.

- `StorageObjectService.toAssetView` builds the wire shape on read: `key`, `contentType`, `size`, and `url`. The `url` of a private asset is `null`.
- A private asset is delivered through `StorageObjectService.signedDownload`, which answers `url` and `expiresInMs`. The term-policy content read route answers this shape for the content of a draft and of a published policy, valid for `termPolicy.content.signedDownloadExpiresInMs`.
- Publishing a term policy copies each content to the same key on the public bucket with `StorageObjectService.copy`, so a published content has a public URL.
- `UserProfileService.toProfileView` turns the stored photo into the asset view, so the profile read carries a public URL built at read time.
- `StorageObjectService.write` stores a buffer the application produced, such as an export, and `StorageObjectService.store` does the same under a scope prefix with a generated key.

## CSV import

A CSV import is three requests: the import presign, the client's `PUT`, and the import route with the key. The file sits in the private bucket under `{temporaryPath}/imports/users/{userId}/`, so an admin imports only a file that same admin uploaded.

The presign (`UserGenerateImportPresignByAdminUseCase`) refuses a size above `user.importMaxSizeInBytes` with 400 `UserImportSizeExceededException` and signs a `csv` upload. The import route (`UserImportByAdminUseCase`) reads the file once and checks everything before its transaction opens:

1. The key must sit under the admin's import prefix, or the request answers 400 `UserImportKeyInvalidException`.
2. The confirm runs on the private bucket for the `csv` extension (`UserImportService.checkImportByAdmin`), and a text extension returns the whole body. A missing object answers the same 400 `UserImportKeyInvalidException`. The key check and the missing object both answer before the refusal handling below starts, so neither adds a delete row. The other verdicts map to the import exceptions above in the refusal handling.
3. `FileService.readCsv` parses the body with `;` as the delimiter and the first line as the header, skips empty lines, and turns an empty cell into `null`.
4. `FileService.validateCsvRows` checks the rows against `UserImportRequestSchema`. A file with no rows throws `FileRequiredExtractFirstException`, and more rows than `user.maxDataImport` throws `FileExceedMaxDataImportException`, both 422 and both before any row check.
5. The rows validate in batches of `file.importValidationConcurrency`. The batches run in turn and the rows of one batch run concurrently. Every failing row is collected with its zero-based index and its issues, and one `FileImportException` carries the whole list. It answers 422 and `AppValidationImportFilter` renders it with the same issue-to-message mapping as a request body ([Issue to message mapping][ref-doc-concept-request-validation-mapping]).
6. The service checks the emails and usernames of the whole file. An email that already exists or repeats in the file answers 409 `UserImportEmailExistException`, a username that already exists or repeats answers 409 `UserImportUsernameExistException`, and a username with a bad word answers 400 `UserUsernameContainBadWordException`.

The refusal handling covers the steps after the confirm: the verdict mapping, the parse, the row checks, and the email and username checks. A refusal, an exception below HTTP status 500, opens its own transaction for the delete row of the CSV alone, and then the exception throws. An exception of HTTP status 500 or above passes through with no row, and any other error becomes `AppUnknownException` (500) with no row. A CSV left in the bucket expires under the temporary path.

A valid file goes through one transaction that holds the import job and the delete row of the CSV (`src/modules/user/use-cases/user.import-by-admin.use-case.ts`):

```typescript
const [outboxId] = await this.databaseService.withTransaction(async tx =>
    this.outboxService.addManyInTx(tx, [importEffect, deleteEffect])
);
```

The route answers the `outboxId` of the import job.

- The rows travel in the job payload with each email sealed, so nothing reads the CSV a second time.
- The job creates the users, each with a [personal workspace][ref-doc-concept-workspace-personal].
- A `processResult` notification tells the admin that the users are created. It also reports an email or username that another account takes after the route's checks, in which case the job creates no user ([Notification][ref-doc-concept-notification]).

## CSV export

The user export is a job, so the request never carries the file.

1. `UserExportByAdminUseCase` resolves the status filter, counts the matching users with `UserImportService.assertExportByAdminWithinCap`, and throws `FileExceedMaxDataExportException` (422) over `user.maxDataExport`. It then adds the export effect (`UserQueue.exportByAdminEffect`) in a transaction and answers the `outboxId`.
2. The job's use case (`UserProcessExportByAdminUseCase`) reads at most `user.maxDataExport` users and throws nothing for a count. It builds the CSV with `FileService.writeCsv`, which uses the `;` delimiter and escapes formula cells, so a cell that starts like a spreadsheet formula is written as text. A user's photo cell holds its public URL.
3. It writes the CSV to the private bucket with `StorageObjectService.write` under `user.export.pathPattern` (`{temporaryPath}/exports/users/{outboxId}.csv`), then signs a download with `StorageObjectService.signedDownload` for `user.export.signedDownloadExpiresInMs`. The download is named by `user.export.filename`.
4. In one transaction it adds a `processResult` notification that carries the link and its expiry, adds the `adminUserExported` activity entry with the exported count, and records the count in the job's own payload, so a retry of the job returns at once and writes no second file ([Outbox row in the transaction][ref-doc-concept-queue-outbox]). The link is a secret field of the kind, sealed in the job payload, and it reaches the admin who asked by email ([Notification][ref-doc-concept-notification]).

A route that returns a small CSV in its own response carries `@ResponseFile`. `ResponseFileInterceptor` rejects a CSV over `file.maxDataExport` rows, or the key the route passes as `maxDataExportConfigKey`, and a response over `file.maxSizeExportInBytes` bytes ([Pagination and file responses][ref-doc-concept-response]).

## Profile photo removal

A logged-in user removes their profile photo through a route that takes no body and answers 200 with no data. `UserDeletePhotoProfileUseCase` takes the photo from the user the guard already loaded and reads no user row of its own.

- A user with no photo gets 200 with no data and nothing is written, so a repeated call succeeds and changes nothing.
- Otherwise one transaction runs two calls in one `Promise.all`: `UserProfileService.clearPhotoProfileInTx` clears the photo on the user and `UserProfileService.deleteOwnedPhotoInTx` adds the delete row of the stored object. The `userPhotoProfileDeleted` activity entry is added after both calls, in the same transaction.
- The confirm accepts only a key under the user's own photo prefix, so every photo a user stores sits under it. A photo whose key lies outside that prefix, which only data written another way holds, is cleared on the user while its object stays in the bucket.
- The bucket delete runs after the commit, as the `deletePhoto` job of the `user` queue ([Object cleanup](#object-cleanup)).

## Object cleanup

Deleting a stored object is a side effect, so it is an outbox row of the module that owns the object ([Outbox row in the transaction][ref-doc-concept-queue-outbox]).

- The bucket sits outside the database transaction, so the object goes only once the write that frees it commits: the row is written in that transaction, and the queue class enqueues it after the commit. A rolled-back removal keeps both the photo field and the object.
- The row joins the transaction of the database write that replaces or deletes the object. When no other write happens, as for an object refused after its key check, the use case opens a transaction for the delete row alone.
- `UserQueue.deletePhotoEffect`, `UserQueue.deleteImportEffect`, and `TermPolicyQueue.deleteContentEffect` build the rows, and the jobs they queue call `StorageObjectService.delete`.
- A profile photo is deleted this way when a new photo replaces it, when the user removes it, and when the self-deletion job deletes the account ([Self-deletion and purge][ref-doc-concept-user-self-deletion]). A replaced, removed, or refused term-policy content object is deleted the same way, as are the content objects of a deleted draft policy and the private originals of a published one. So is an import CSV, as soon as its import is accepted (the delete row joins the transaction that queues the import job) or refused (a refusal after the key and missing-object checks).
- `UserProfileService.deleteOwnedPhotoInTx` adds the photo delete for a replaced, removed, or self-deleted photo, and only for a key under the user's own photo prefix (`UserProfileService.isPhotoProfileKeyOwned`), so a delete never reaches an object outside that prefix. It adds nothing for a null photo. A refused upload adds its row through `UserProfileService.deleteRejectedPhotoInTx`, which checks no prefix because the key passed the ownership check first.
- An export file needs no delete row. It sits under the `storage.temporaryPath` prefix in the private bucket, and the deployment's lifecycle rule expires everything under that prefix ([S3 buckets][ref-doc-production-s3]). The same rule expires an import CSV that was presigned and never submitted, because its key sits under that prefix too.

<!-- REFERENCES -->

[ref-doc-reference-file-upload]: ../reference/file-upload.md
[ref-doc-concept-request-validation]: request-validation.md
[ref-doc-concept-request-validation-mapping]: request-validation.md#issue-to-message-mapping
[ref-doc-concept-response]: response.md#pagination-and-file-responses
[ref-doc-concept-queue]: queue.md
[ref-doc-concept-notification]: notification.md
[ref-doc-concept-queue-outbox]: queue.md#outbox-row-in-the-transaction
[ref-doc-concept-user]: user.md
[ref-doc-concept-workspace-personal]: workspace.md#personal-workspace
[ref-doc-concept-user-self-deletion]: user.md#self-deletion-and-purge
[ref-doc-dependencies-storage]: dependencies.md#required-object-storage
[ref-doc-production-s3]: ../production.md#s3-buckets
[ref-doc-guide-file-upload]: ../guides/file-upload.md
