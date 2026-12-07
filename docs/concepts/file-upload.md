---
title: File Upload
description: How the application accepts a file through multipart upload, a CSV import, or a signed object upload, and how it validates the content and cleans up replaced objects.
---

# File Upload

This page explains how a file reaches the application, how a CSV export leaves it, and how replaced, removed, and temporary objects are cleaned up, for a developer who adds an upload route, an import, or an export.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Multipart transport](#multipart-transport)
- [CSV pipe chain](#csv-pipe-chain)
- [CSV export](#csv-export)
- [Presigned upload](#presigned-upload)
- [Profile photo removal](#profile-photo-removal)
- [Object cleanup](#object-cleanup)

## Related Documents

- [File Upload Guide][ref-doc-guide-file-upload]: the steps that add the multipart upload, CSV import, and presigned flow this page describes
- [File Upload Reference][ref-doc-reference-file-upload]: the decorators, pipes, extensions, and presign options the transport and presign sections name, with their errors
- [Request Validation][ref-doc-concept-request-validation]: the issue-to-message mapping that a CSV import reuses for each row
- [Response][ref-doc-concept-response]: the file response that carries an export's CSV
- [Notification][ref-doc-concept-notification]: the `processResult` kind that carries the export link to the admin
- [User][ref-doc-concept-user]: the profile and self-deletion flows that store and remove the profile photo
- [Queue][ref-doc-concept-queue]: the outbox row that deletes a replaced object after the commit
- [Dependencies][ref-doc-dependencies-aws]: the storage and SES kits and their unavailable responses
- [Production][ref-doc-production-cloud]: the S3-compatible buckets of a deployed environment

## Overview

The diagram shows multipart uploads through the API and signed uploads through the configured storage driver.

```mermaid
flowchart TB
    Client -->|multipart| FileKit["File decorators and pipes"]
    Client -->|request and complete signed upload| Feature["Feature use case and service"]
    FileKit --> Feature
    Feature --> Storage["ObjectStorageService"]
    Storage --> Disk["Public and private disks"]
    Client -->|signed PUT| Disk
    Disk --> Local["Local root of one instance"]
    Disk --> S3["S3-compatible buckets"]
```

`StorageDiskFactory` creates the `public` and `private` disks through `@nestjs/storage`. `ObjectStorageService` owns keys, signing, reads, writes, copies, and deletion. Features store provider-neutral references holding the `disk` (`EnumStorageDisk`), the `key`, the content type, the size, and the `etag`. The driver is selected once at startup: `local` is for local development, tests, and dry runs, and writes to the API's own filesystem, so several API replicas do not see each other's files. Deployed environments use `s3`.

## Multipart transport

A multipart route carries one upload decorator, and its file parameter carries the validation pipes.

- `FileUploadSingle`, `FileUploadMultiple`, and `FileUploadMultipleFields` apply a multer interceptor, the Swagger `multipart/form-data` body, and `FileUploadErrorInterceptor`. A single upload reads the `file` field and a multiple upload reads `files`, and a route can name another field. The size limit is 10 MB per file and a multiple upload takes up to 3 files unless the route passes its own limits.
- `FileUploadErrorInterceptor` maps a multer or busboy error to a typed exception: a file over the size limit answers 413, and a file count, an unexpected field, or a malformed multipart body answers 422.
- Validation is a pipe on `@UploadedFile(...)`, never an `if` in a controller or service. `FileRequiredPipe()` rejects an empty upload, and `FileExtensionPipe([...])` takes the allow-list of extensions the route accepts. A controller never reads `file.buffer`.
- An upload route carries `@RequestTimeout(RequestUploadTimeout)`, a longer timeout than the default.
- A multi-file upload is validated element by element, and one rejected file rejects the request.

`FileExtensionPipe` checks the name and then the bytes:

1. It reads the extension from `originalname` and checks it against the route's allow-list.
2. It sniffs the type from the buffer with `file-type`, through `FileService.isContentOfExtension`. The sniffed type passes only when it is one of the signatures that `FileExtensionContract` lists for the declared extension.
3. `csv` and `hbs` have no signature. An empty sniff passes only for an extension with no signatures, and any sniffed type passes only when it is in the extension's list, so a sniffed binary type is rejected for `csv` and `hbs`.

`FileService.isContentOfExtension` holds the signature rule (`src/common/file/services/file.service.ts`):

```typescript
    async isContentOfExtension(
        buffer: Buffer,
        extension: string
    ): Promise<boolean> {
        if (!(extension in FileExtensionContract)) {
            return false;
        }

        const signatures =
            FileExtensionContract[
                extension as keyof typeof FileExtensionContract
            ];
        const sniffed = await this.sniffExtensionFromBuffer(buffer);

        return sniffed === null
            ? signatures.length === 0
            : signatures.includes(sniffed);
    }
```

The signature check is the one content check: the application runs no malware scan. An uploadable extension needs a row in `FileExtensionContract` before a route can accept it. Every failure of the name or of the bytes throws `FileExtensionInvalidException`, which answers 415.

## CSV pipe chain

A CSV import validates a file in four pipes, in this order:

1. `FileRequiredPipe()` rejects a missing file with `FileRequiredException`, which answers 422.
2. `FileExtensionPipe([EnumFileExtensionDocument.csv])` checks the name and the bytes.
3. `FileCsvParsePipe` requires a non-empty `.csv`: a zero-byte file throws `FileRequiredException` (422) and another extension throws `FileExtensionInvalidException` (415). It then parses the file with `FileService.readCsv`. The file uses `;` as its delimiter and a header row, empty lines are skipped, and an empty cell becomes `null`.
4. `FileCsvValidationPipe(schema, { maxDataImportConfigKey })` validates every row against a request schema.

This is the file parameter of the user import route (`src/modules/user/controllers/user.admin.controller.ts`):

```typescript
        @UploadedFile(
            FileRequiredPipe(),
            FileExtensionPipe([EnumFileExtensionDocument.csv]),
            FileCsvParsePipe,
            FileCsvValidationPipe(UserImportRequestSchema, {
                maxDataImportConfigKey: 'user.maxDataImport',
            })
        )
        data: UserImportRequestDto[]
```

The validation pipe checks the file as a whole before the rows:

- A file with no data rows throws `FileRequiredExtractFirstException`, and more rows than the cap throws `FileExceedMaxDataImportException`. Both answer 422 at once, with no row validation. The cap is `file.maxDataImport`, or the key the route names, such as `user.maxDataImport`.
- The pipe validates rows in batches of `file.importValidationConcurrency`. The batches run in turn, and the rows inside one batch run concurrently.
- It collects every row failure before it throws. Every row that fails is collected with its zero-based row index and its issues, and one `FileImportException` carries the whole list. It answers 422 and `AppValidationImportFilter` renders it with the same issue-to-message mapping as a request body ([Issue to message mapping][ref-doc-concept-request-validation-mapping]).
- The pipe takes config keys and not values, because a decorator runs before config resolves.

`@FileImportSingle()` replaces `@FileUploadSingle()` on an import route and adds two errors to the Swagger document: `FileImportException` (`importInvalid`) and `FileExceedMaxDataImportException` (`exceedMaxDataImport`). `FileRequiredExtractFirstException` is one of the errors every upload decorator documents, `@FileImportSingle()` included.

## CSV export

`FileService.writeCsv` writes the CSV of an export with the same `;` delimiter and escapes formula cells, so a cell that starts like a spreadsheet formula is written as text.

The user export is a job, so the request never carries the file:

1. The export route's use case, `UserExportByAdminUseCase` in `src/modules/user/use-cases/user.export-by-admin.use-case.ts` (called by `UserAdminController` in `src/modules/user/controllers/user.admin.controller.ts`), counts the matching users and throws `FileExceedMaxDataExportException` (422) over `user.maxDataExport`. It then adds the export effect (`UserQueue.exportByAdminEffect`) in a transaction and answers the `outboxId`.
2. The job's use case (`UserProcessExportByAdminUseCase`) reads the users, builds the CSV with `FileService.writeCsv`, and stores it in the private bucket with `AwsS3Service.putItem` under `user.export.pathPattern` (`{temporaryPath}/exports/users/{outboxId}.csv`, where `aws.s3.temporaryPath` fills `{temporaryPath}`).
3. It signs a download with `AwsS3Service.presignGetItem`, passing `user.export.presignExpiresInSeconds` as `expiredInSeconds` in place of the default `aws.s3.presignExpiresInSeconds`. In one transaction it adds a `processResult` notification carrying the link and its expiry, and an `adminUserExported` activity log entry with the exported count ([Queue][ref-doc-concept-queue-outbox]). The notification reaches the admin who asked by email, and the link is a secret field of the kind, sealed in the job payload ([Notification][ref-doc-concept-notification]).

A route that returns a CSV in its own response carries `@ResponseFile`: `ResponseFileInterceptor` rejects a CSV over `file.maxDataExport` rows or `file.maxSizeExportInBytes` bytes, or the key the route passes as `maxDataExportConfigKey` ([Response][ref-doc-concept-response]).

## Presigned upload

The profile photo and term-policy content flows request a signed upload, upload the bytes, and then complete the request with its key.

1. The feature chooses a scope prefix, a disk, a content type, and a size limit. `ObjectStorageService.createSignedUpload` creates a random key under that prefix and returns `key`, `url`, `method`, `headers`, and `expiresAt`.
2. The client sends the raw bytes to `url` using the returned method and headers unchanged. The upload expires after `storage.signedUpload.expiresInMs` (two minutes). With the local driver the PUT streams through the local storage controller; with S3 it goes directly to the provider.
3. The completion request sends the key. The feature checks the key's scope, then reads the object's size and leading bytes through `stat` and `readBytes` and checks them before it stores the reference. A refused upload is removed through the feature's outbox cleanup flow.
4. An asset response contains `{ key, contentType, url }`. A public asset has its public `url`; a private asset has `url: null`, and an authorized request receives a signed download that expires after `storage.signedDownload.expiresInMs` (five minutes).

A signed URL is a credential. The local driver signs with a key derived from `APP_ENCRYPTION_SECRET`: no setting or command creates it, and replacing that secret ends the local signed URLs already issued. The local routes `PUT storage/upload` (public disk) and `PUT storage/private` (private disk) bypass JSON body parsing so the driver receives the original stream.

## Profile photo removal

A signed-in user removes their profile photo through a route that takes no body and answers 200 with no data. `UserDeletePhotoProfileUseCase` takes the photo from the user the guard already loaded and reads no user row of its own.

- A user with no photo gets 200 with no data and nothing is written, so a repeated call succeeds and changes nothing.
- Otherwise one transaction runs two calls in one `Promise.all`: `UserProfileService.clearPhotoProfileInTx` clears the photo on the user and `UserProfileService.deleteOwnedPhotoInTx` adds the delete row of the stored object. The `userPhotoProfileDeleted` activity entry is added after both calls, in the same transaction.
- Both upload routes store a key under the user's own profile path: the multipart route builds it through `UserProfileService.createRandomFilenamePhotoProfileWithPath`, and the presign confirm refuses any other key. A key outside that path comes only from data written another way, and such a photo is cleared on the user while its object stays in the bucket.
- The S3 delete runs after the commit, as the `deletePhoto` job of the `user` queue ([Object cleanup](#object-cleanup)).

## Object cleanup

Deleting a stored object is a side effect, so it is an outbox row of the module that owns the object ([Queue][ref-doc-concept-queue-outbox]).

- S3 sits outside the database transaction, so the object goes only once the write that frees it commits: the row is written in that transaction, and the queue class enqueues it after the commit. A rolled-back removal keeps both the photo field and the object.
- The row joins the transaction of the database write that replaces or deletes the object. When no other write happens, as for a presigned object refused for its size or its content, the use case opens a transaction for the delete row alone.
- A profile photo is deleted this way when a new photo replaces it, when the user removes it, and when the self-deletion job deletes the account ([Self-deletion and purge][ref-doc-concept-user-self-deletion]), and a replaced or deleted term-policy content object likewise. `UserQueue.deletePhotoEffect` and `TermPolicyQueue.deleteContentEffect` build the rows, and their processors call the storage delete on the `disk` and `key` each row carries. Publishing a policy deletes the private draft copies the same way.
- A service adds a photo delete only for a key under the user's own profile path (`UserProfileService.isPhotoProfileKeyOwned`).
- User export jobs write CSV objects to private storage and return expiring download URLs. Configure export-object retention in the storage backend; URL expiry does not remove the object.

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
