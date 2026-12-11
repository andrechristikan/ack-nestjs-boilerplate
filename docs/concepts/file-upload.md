---
title: File Upload
description: How a file reaches the application through a signed upload, how the stored object is confirmed, how a CSV import and export work, and how replaced, removed, and temporary objects are cleaned up.
---

# File Upload

This page explains how a file reaches the application, how a CSV export leaves it, and how replaced, removed, and temporary objects are cleaned up, for a developer who adds an upload, an import, or an export.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Why a signed upload](#why-a-signed-upload)
- [Presigned upload](#presigned-upload)
- [Confirm and content check](#confirm-and-content-check)
- [CSV import](#csv-import)
- [CSV export](#csv-export)
- [Local driver](#local-driver)
- [Multipart upload](#multipart-upload)
- [Storage errors](#storage-errors)
- [Profile photo removal](#profile-photo-removal)
- [Object cleanup](#object-cleanup)

## Related Documents

- [File Upload Guide][ref-doc-guide-file-upload]: the steps that add a presigned upload, a CSV import, an export, and a removal
- [File Upload Reference][ref-doc-reference-file-upload]: the extensions, limits, `FileService` and `ObjectStorageService` members, and errors the sections below name
- [Request Validation][ref-doc-concept-request-validation]: the issue-to-message mapping that a CSV import reuses for each row
- [Response][ref-doc-concept-response]: the file response that carries an export's CSV
- [Notification][ref-doc-concept-notification]: the `processResult` kind that carries the export link to the admin
- [User][ref-doc-concept-user]: the profile and self-deletion flows that store and remove the profile photo
- [Queue][ref-doc-concept-queue]: the outbox row that deletes a replaced object after the commit
- [Dependencies][ref-doc-dependencies-aws]: the storage and SES kits and their unavailable responses
- [Production][ref-doc-production-cloud]: the S3-compatible buckets, CORS, and lifecycle rules of a deployed environment

## Overview

Presign is the only upload path. The client asks a feature for a signed link, sends the bytes to the storage disk, and completes the request with the object's key. On the `s3` driver the bytes go straight to the bucket. On the `local` driver they go through the application's own signed route ([Local driver](#local-driver)). The diagram shows the components on that path.

```mermaid
flowchart TB
    Client -->|request presign, complete with key| Feature["Feature use case and service"]
    Feature --> Storage["ObjectStorageService"]
    Storage -->|content check| File["FileService"]
    Storage --> Disks["Public and private disks"]
    Client -->|signed PUT| Disks
    Disks -->|driver s3| S3["S3-compatible buckets"]
    Disks -->|driver local| Local["Local folders, served by StorageLocalController"]
```

`StorageDiskFactory` creates the `public` and `private` disks through `@nestjs/storage`, as two S3-compatible buckets or as two folders, according to `STORAGE_DRIVER`. `ObjectStorageService` owns keys, signing, reads, writes, copies, the confirm step, and deletion. `FileService` says what a file is: its media type, its content check, and CSV parsing, with no I/O.

Features store provider-neutral references holding the `disk` (`EnumStorageDisk`), the `key`, the content type, the size, and the `etag`. Every API replica sees the same files because the buckets, or the local root, are shared. A server-side `ObjectStorageService.write` of a large body is a separate matter: the S3 adapter splits it into parts of 8 MiB and sends them as the provider's multipart upload. That is not the client multipart kit ([Multipart upload](#multipart-upload)).

## Why a signed upload

- The bytes never cross the API on the `s3` driver, so a file body costs the application no memory and no request time. On the `local` driver the signed `PUT` routes are the one place bytes cross it.
- The client's declared size and media type are never trusted, because a client can lie. The signed link locks the media type and the length of the request: S3 signs the `content-type` and `content-length` headers, and the local signed route checks the signed type and length. The lock checks the declared headers, not the bytes, so `confirm` reads the stored object again before a feature keeps it: it takes the real size from the stored object, and only a content sniff of that object proves the type.
- Temporary files expire through one lifecycle rule on the `temporary/` prefix, which covers the files of every module. The rule is the only remover of exports. Import CSVs under `temporary/imports/` are also deleted by the `deleteImport` outbox job, and the rule is their backstop ([Object cleanup](#object-cleanup)).
- The multipart kit holds no state, so any instance serves any call. It is kit surface for a future feature, and no route uses it.

## Presigned upload

The profile photo, term-policy content, and the admin user import request a signed upload, upload the bytes, and then complete the request with the key.

1. The feature fixes or limits an `EnumFileExtension` member, chooses a scope prefix and a disk, and checks the declared size against its own `InBytes` config key. `ObjectStorageService.createSignedUpload` creates a random key under the prefix, suffixed with the extension, and returns `key`, `url`, `method`, `headers`, and `expiresAt`.
2. The signed link locks the media type of the extension (from `FileExtensionContract`) and the declared size. The client sends the raw bytes to `url` with the returned method and headers unchanged. The link expires after `storage.signedUpload.expiresInMs` (two minutes). On S3 the PUT goes directly to the bucket, so the bucket needs a CORS rule that allows `PUT` from the client's origin.
3. The completion request sends the key. The feature checks that the key lies under its scope prefix, then confirms the object ([Confirm and content check](#confirm-and-content-check)) before it stores the reference.
4. An asset response contains `{ key, contentType, size, url }`. A public asset has its public `url`; a private asset has `url: null`, and an authorized request receives a signed download that expires after `storage.signedDownload.expiresInMs` (five minutes).

A signed URL is a credential. It allows one operation on one object until it expires. The `signature` of a link is redacted from logs, and no signed URL is stored.

## Confirm and content check

The client's claimed size and media type are never trusted. `ObjectStorageService.confirm(asset, extension, maxSizeInBytes)` reads the object and answers a verdict, and the feature maps each refusal to its own typed exception.

1. It reads the real size through `stat`. A missing object answers `missing`, a zero-byte object `empty`, and an object over `maxSizeInBytes` `tooLarge`, all before it reads a byte.
2. It reads the leading `FileSniffSizeInBytes` bytes, or the whole object for a text extension, and calls `FileService.isContentOfExtension`.
3. A failed content check answers `invalidContent`. A passed check answers `confirmed` with the stored asset and, for a text extension, the whole body, so a CSV import parses the bytes it confirmed with no second read.

`FileExtensionContract` is the one media-type map. Each extension row holds its `mediaType`, the `signatures` that `file-type` may report for it, and `isText`. `FileService.isContentOfExtension` is the one content check:

- A binary extension passes when the sniffed type is in the row's signatures.
- A text extension (`csv`, `hbs`) passes when the whole body is valid UTF-8, holds no NUL byte, and sniffs no binary signature.

The check is the only content control: the application runs no malware scan.

| Flow | Disk | Key outside the scope or missing | Too large | Empty | Invalid content |
| --- | --- | --- | --- | --- | --- |
| Profile photo | `public` | `UserPhotoKeyInvalidException` (400) | `UserPhotoSizeExceededException` (400) | `UserPhotoContentInvalidException` (415) | `UserPhotoContentInvalidException` (415) |
| Term-policy content | `private` | `TermPolicyContentKeyInvalidException` (400) | `TermPolicyContentSizeExceededException` (400) | `TermPolicyContentEmptyException` (400) | `TermPolicyContentTypeInvalidException` (415) |
| Admin user import | `private` | `UserImportKeyInvalidException` (400) | `UserImportSizeExceededException` (400) | `UserImportContentInvalidException` (415) | `UserImportContentInvalidException` (415) |

The scope check runs before `confirm`, and `missing` comes from `confirm`: both answer the feature's key exception. The photo and the import fold empty and invalid content into one exception. Term-policy content keeps `TermPolicyContentEmptyException` apart because publishing a policy with no content raises the same exception, so one exception and one message serve both cases. A photo key with an extension outside the image set is an `invalidContent` refusal. For the import, an unowned key throws `UserImportKeyInvalidException` and deletes nothing.

An object refused for its size or its content is deleted ([Object cleanup](#object-cleanup)).

## CSV import

An admin user import is a presigned upload on the private disk followed by an import request that carries the key. The import validates everything before its transaction opens.

1. The presign use case refuses a declared size over `user.import.maxSizeInBytes` with `UserImportSizeExceededException`, then signs a `csv` upload under `user.import.scopePrefixPattern` (`{temporaryPath}/imports/users/{userId}/`, where `storage.temporaryPath` fills `{temporaryPath}`).
2. The import request checks that the key lies under the calling admin's import prefix. Another prefix throws `UserImportKeyInvalidException`, and nothing is deleted because the file may belong to another admin.
3. `confirm` runs with the `csv` extension and the import cap and returns the whole body.
4. `FileService.readCsv` parses the body with `;` as the delimiter and a header row, skips empty lines, and turns an empty cell into `null`.
5. `FileService.validateCsvRows` validates every row against `UserImportRequestSchema`. No row throws `FileRequiredExtractFirstException`, and more rows than `user.maxDataImport` throws `FileExceedMaxDataImportException`; both answer 422 before any row is validated. Rows are validated in batches of `file.importValidationConcurrency`: the batches run in turn and the rows of one batch run concurrently. Every failing row is collected with its zero-based index and its issues, and one `FileImportException` carries the whole list. It answers 422 and `AppValidationImportFilter` renders it with the same issue-to-message mapping as a request body ([Issue to message mapping][ref-doc-concept-request-validation-mapping]).
6. The database checks follow: a duplicate or registered email, a duplicate or taken username, and a username with a bad word.
7. The transaction adds the `importByAdmin` job and the CSV's `deleteImport` job together, and the route answers the `outboxId`.

Every refusal in steps 3 to 6 adds the `deleteImport` row in a transaction holding that add alone, commits it, and then throws, so a refused CSV is removed. A refusal is an exception below 500. A database, cache, or storage outage passes through and deletes nothing.

## CSV export

`FileService.writeCsv` writes the CSV of an export with the same `;` delimiter and escapes formula cells, so a cell that starts like a spreadsheet formula is written as text.

The user export is a job, so the request never carries the file:

1. The export route's use case, `UserExportByAdminUseCase` in `src/modules/user/use-cases/user.export-by-admin.use-case.ts` (called by `UserAdminController` in `src/modules/user/controllers/user.admin.controller.ts`), counts the matching users and throws `FileExceedMaxDataExportException` (422) over `user.maxDataExport`. It then adds the export effect (`UserQueue.exportByAdminEffect`) in a transaction and answers the `outboxId`.
2. The job's use case (`UserProcessExportByAdminUseCase`) reads the users, builds the CSV with `FileService.writeCsv`, and writes it to the private disk through `ObjectStorageService.write` under `user.export.pathPattern` (`{temporaryPath}/exports/users/{outboxId}.csv`). A retried job overwrites the same key.
3. It signs a download with `ObjectStorageService.signedDownload`, passing `user.export.signedDownloadExpiresInMs` as `expiresIn` in place of the default `storage.signedDownload.expiresInMs`. In one transaction it adds a `processResult` notification carrying the link and its expiry, and an `adminUserExported` activity log entry with the exported count ([Queue][ref-doc-concept-queue-outbox]). The notification reaches the admin who asked by email, and the link is a secret field of the kind, sealed in the job payload ([Notification][ref-doc-concept-notification]).

Exports and import CSVs live under `storage.temporaryPath` (`temporary/`) on the private disk. On the `s3` driver one lifecycle rule on that prefix of the private bucket expires them, together with the temporary files of every other module. No job deletes an export file, and a download URL's expiry does not delete the object. On the `local` driver nothing expires `temporary/`, so its files pile up.

A route that returns a CSV in its own response carries `@ResponseFile`: `ResponseFileInterceptor` rejects a CSV over `file.maxDataExport` rows or `file.maxSizeExportInBytes` bytes, or the key the route passes as `maxDataExportConfigKey` ([Response][ref-doc-concept-response]).

## Local driver

`STORAGE_DRIVER=local` puts both disks in the `public/` and `private/` folders under `STORAGE_LOCAL_ROOT_PATH`. Links are signed with `STORAGE_LOCAL_SIGNING_KEY`, a secret of at least 32 characters. Every feature otherwise runs unchanged on either driver, and the only differences are that nothing expires `temporary/`, that multipart is unavailable, and that upload bytes cross the API through the signed `PUT` routes.

- `StorageLocalController` serves the signed and public routes: a public file, a signed private download, a signed download or upload of the public disk, and a signed `PUT` to either disk. It calls `ObjectStorageService` only.
- The controller is excluded from Swagger and answers 404 unless the driver is `local`.
- The signature alone authenticates a signed route, with no API key or JWT guard. A bad or expired signature answers `StorageSignedRequestInvalidException`.
- The `PUT` routes carry the upload timeout and sit outside the body parser, so they are the one place file bytes cross the API.
- With more than one instance, every instance mounts the local root on one shared volume.
- The local driver has no multipart upload and no lifecycle rule, so files under `temporary/` stay until removed by hand.

## Multipart upload

The storage kit holds a client multipart upload for S3 that no feature route uses yet. It is stateless: no model and no cache entry hold its state, so any instance serves any call. The caller passes the same declaration (extension, total size, part size) to each call, and the kit recomputes each part's exact size from it.

1. `startMultipartUpload` generates the key as a presign does and returns the key and the `uploadId`.
2. `signMultipartPart` signs one part. The kit computes the exact size of the part from the declaration.
3. `listMultipartParts` lists the stored parts, and `null` means the upload is gone.
4. `completeMultipartUpload` checks the stored parts against the declaration, completes the upload, and runs `confirm`.
5. `abortMultipartUpload` aborts a failed upload. The abort-incomplete-multipart lifecycle rule on both buckets aborts one left incomplete, separately from the `temporary/` expiry ([Production][ref-doc-production-cloud]).

The declaration is checked before any provider call: at most 10,000 parts, and a part size of at least 5 MiB. A local disk throws `StorageMultipartUnsupportedException` (501) from every multipart method. No feature route uses multipart.

## Storage errors

`ObjectStorageService` maps every provider error once, the way the SES kit does:

- A not-found that is the method's own answer becomes its result: `stat`, `readBytes`, and `copy` return `null`, and `listMultipartParts` returns `null`. The caller answers with its own exception: `confirm` turns a `null` into `missing`, which the profile photo, term-policy content, and import features each answer with their key exception, status 400.
- A fault the kit names becomes its own storage exception: an invalid key `StorageKeyInvalidException` (52301, 400), a body length that differs from the signed size `StorageSizeInvalidException` (52302, 422), and an invalid or expired signed link `StorageSignedRequestInvalidException` (52303, 403).
- The multipart declaration checks raise `StorageMultipartUnsupportedException` (52304, 501), `StorageMultipartPartSizeInvalidException` (52305), `StorageMultipartPartCountExceededException` (52306), `StorageMultipartPartNumberInvalidException` (52307), and `StorageMultipartPartsInvalidException` (52308), the last four with status 422.
- Any other client fault (throttling, access denied, an upstream 4xx, a key conflict on the local disk) becomes `AppUnknownException`, and answers 500.
- A server or network fault becomes `StorageServiceUnavailableException` (52300), and answers 503.

A caller reads no provider output and matches no provider error.

## Profile photo removal

A signed-in user removes their profile photo through a route that takes no body and answers 200 with no data. `UserDeletePhotoProfileUseCase` takes the photo from the user the guard already loaded and reads no user row of its own.

- A user with no photo gets 200 with no data and nothing is written, so a repeated call succeeds and changes nothing.
- Otherwise one transaction runs two calls in one `Promise.all`: `UserProfileService.clearPhotoProfileInTx` clears the photo on the user and `UserProfileService.deleteOwnedPhotoInTx` adds the delete row of the stored object. The `userPhotoProfileDeleted` activity entry is added after both calls, in the same transaction.
- A presign and its confirm store a key under the user's own profile path, and a key outside that path is refused. A key outside that path comes only from data written another way, and such a photo is cleared on the user while its object stays in the bucket.
- The delete runs after the commit, as the `deletePhoto` job of the `user` queue ([Object cleanup](#object-cleanup)).

## Object cleanup

Deleting a stored object is a side effect, so it is an outbox row of the module that owns the object ([Queue][ref-doc-concept-queue-outbox]).

- The storage provider sits outside the database transaction, so the object goes only once the write that frees it commits: the row is written in that transaction, and the queue class enqueues it after the commit. A rolled-back removal keeps both the photo field and the object.
- The row joins the transaction of the database write that replaces or deletes the object. When no other write happens, as for an uploaded object refused for its size or its content, the use case opens a transaction for the delete row alone and commits it before the refusal throws.
- A profile photo is deleted this way when a new photo replaces it, when the user removes it, and when the self-deletion job deletes the account ([Self-deletion and purge][ref-doc-concept-user-self-deletion]), and a replaced or deleted term-policy content object likewise. `UserQueue.deletePhotoEffect`, `UserQueue.deleteImportEffect`, and `TermPolicyQueue.deleteContentEffect` build the rows, and their processors call the storage delete on the `disk` and `key` each row carries. Publishing a policy deletes the private draft copies the same way.
- A service adds a photo delete only for a key under the user's own profile path (`UserProfileService.deleteOwnedPhotoInTx`).
- An import CSV is deleted after the accepted import and after every refusal but an unowned key.

<!-- REFERENCES -->

[ref-doc-reference-file-upload]: ../reference/file-upload.md
[ref-doc-concept-request-validation]: request-validation.md
[ref-doc-concept-request-validation-mapping]: request-validation.md#issue-to-message-mapping
[ref-doc-concept-response]: response.md#pagination-and-file-responses
[ref-doc-concept-queue]: queue.md
[ref-doc-concept-notification]: notification.md
[ref-doc-concept-queue-outbox]: queue.md#outbox-row-in-the-transaction
[ref-doc-concept-user]: user.md
[ref-doc-concept-user-self-deletion]: user.md#self-deletion-and-purge
[ref-doc-dependencies-aws]: dependencies.md#required-object-storage-and-aws-ses
[ref-doc-production-cloud]: ../production.md#cloud-setup
[ref-doc-guide-file-upload]: ../guides/file-upload.md
