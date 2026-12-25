---
title: File Upload
description: How the application accepts a file through multipart upload, a CSV import, or a presigned S3 upload, validates the content, writes a CSV export to S3 as a job, and cleans up replaced, removed, and temporary objects.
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
- [Response][ref-doc-concept-response]: the `@ResponseFile` response a route uses to return a CSV inline
- [Notification][ref-doc-concept-notification]: the `processResult` kind that carries the export link to the admin
- [User][ref-doc-concept-user]: the profile and self-deletion flows that store and remove the profile photo
- [Queue][ref-doc-concept-queue]: the outbox row that deletes a replaced or removed object after the commit
- [Dependencies][ref-doc-dependencies-aws]: the required S3 kit, the shapes it returns, and the 503 an unreachable S3 answers
- [Production][ref-doc-production-cloud]: the bucket policy and the lifecycle rule that expires the temporary export path

## Overview

The diagram shows the two ways a file arrives, through the API as a multipart upload or straight to S3 with a presigned URL, and the two jobs a use case queues through the outbox that write to or delete from S3.

```mermaid
flowchart TB
    CL["Client"] -->|multipart| UP["Upload decorators<br/>multer, FileUploadErrorInterceptor"]
    CL -->|presign, then confirm the key| UC["Feature use case<br/>and service"]
    CL -->|PUT with the presigned URL| S3[("S3 bucket")]
    UP --> PI["File pipes<br/>required, extension,<br/>CSV parse, CSV validation"]
    PI --> UC
    PI --> FS["FileService<br/>signature sniff, CSV parse"]
    UC --> FS
    UC --> AS["AwsS3Service<br/>put, presign, metadata,<br/>first bytes, delete"]
    UC -->|outbox row in the transaction, enqueued after the commit| EJ["Export job<br/>CSV build, put, presign"]
    UC -->|outbox row in the transaction, enqueued after the commit| DJ["Delete job<br/>S3 delete"]
    EJ --> FS
    EJ --> AS
    DJ --> AS
    AS --> S3
```

- The kit has three parts: `FileService`, the decorators and pipes under `src/common/file/`, and `AwsS3Service` under `src/common/aws/`. A feature uses them and never builds an S3 client of its own.
- A file reaches the application one of two ways. A multipart upload sends the bytes through the API, which validates them, and a feature then stores them in S3 through `AwsS3Service.putItem`. A presigned upload sends the bytes from the client straight to S3, and the API only signs the request and checks the result.
- A CSV import is a multipart upload whose parsed rows go through a validation pipe. It parses the file and stores nothing.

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

`@FileImportSingle()` replaces `@FileUploadSingle()` on an import route and adds two errors to the OpenAPI document: `FileImportException` (`importInvalid`) and `FileExceedMaxDataImportException` (`exceedMaxDataImport`). `FileRequiredExtractFirstException` is one of the errors every upload decorator documents, `@FileImportSingle()` included.

## CSV export

`FileService.writeCsv` writes the CSV of an export with the same `;` delimiter and escapes formula cells, so a cell that starts like a spreadsheet formula is written as text.

The user export is a job, so the request never carries the file:

1. The export route's use case, `UserExportByAdminUseCase` in `src/modules/user/use-cases/user.export-by-admin.use-case.ts` (called by `UserAdminController` in `src/modules/user/controllers/user.admin.controller.ts`), counts the matching users and throws `FileExceedMaxDataExportException` (422) over `user.maxDataExport`. It then adds the export effect (`UserQueue.exportByAdminEffect`) in a transaction and answers the `outboxId`.
2. The job's use case (`UserProcessExportByAdminUseCase`) reads the users, builds the CSV with `FileService.writeCsv`, and stores it in the private bucket with `AwsS3Service.putItem` under `user.export.pathPattern` (`{temporaryPath}/exports/users/{outboxId}.csv`, where `aws.s3.temporaryPath` fills `{temporaryPath}`).
3. It signs a download with `AwsS3Service.presignGetItem`, passing `user.export.presignExpiresInSeconds` as `expiresInSeconds` in place of the default `aws.s3.presignExpiresInSeconds`. In one transaction it adds a `processResult` notification carrying the link and its expiry, and an `adminUserExported` activity log entry with the exported count ([Queue][ref-doc-concept-queue-outbox]). The notification reaches the admin who asked by email, and the link is a secret field of the kind, sealed in the job payload ([Notification][ref-doc-concept-notification]).

A route that returns a CSV in its own response carries `@ResponseFile`: `ResponseFileInterceptor` rejects a CSV over `file.maxDataExport` rows or `file.maxSizeExportInBytes` bytes, or the key the route passes as `maxDataExportConfigKey` ([Response][ref-doc-concept-response]).

## Presigned upload

The browser sends the bytes to S3 directly, so the API never proxies a large file. The profile photo is the reference flow, and the term-policy content upload uses the same mechanism against the private bucket.

1. The client asks for a presign with an extension and a size. The service refuses a size above `user.photo.maxSizeInBytes`, builds a random key under `users/{userId}/profile/` (`user.uploadPhotoProfilePathPattern`), and calls `AwsS3Service.presignPutItem` for the public bucket. The signed request is valid for `aws.s3.presignExpiresInSeconds`.

    `UserProfileService.generatePhotoProfilePresign` in `src/modules/user/services/user.profile.service.ts` makes the presign call of the profile photo. `forceUpdate: true` skips the absent-object HEAD check that `presignPutItem` otherwise runs against S3, which throws `AwsS3ObjectExistException` for a key that already holds an object:

    ```typescript
    return this.awsS3Service.presignPutItem(
        {
            key,
            size,
        },
        {
            forceUpdate: true,
            access: EnumAwsS3Accessibility.public,
        }
    );
    ```

2. The response carries the key, the mime type, the extension, the presigned URL, and the expiry. The signature covers `content-type`, `content-length`, and `host`, so the client PUTs with `content-type` set to exactly the returned mime type and a body of the size the presign names. The presigned request sets no encryption header, so S3 encrypts the object at rest with the bucket default.
3. The client PUTs the bytes to S3 and then sends the key to the API.
4. The confirm request carries the key. The service checks the key and the object before it stores the photo on the user, and the reads write nothing:
    - The key must sit under the user's own profile path, or the request answers 400 with `UserPhotoKeyInvalidException`. A key with no uploaded object answers the same.
    - It reads the object's metadata (`checkItem`) and its first bytes (`getItemBytes`, `FileSniffSizeInBytes` long) in parallel. The size is the one S3 reports, never one the request states.
    - It checks the size first, then the first bytes against the extension with `FileService.isContentOfExtension`.
    - An object refused for its size or its content, public or private, gets a delete row in a transaction that holds that row alone, the one write before the refusal, because the client has already put the object in the bucket. Then the request answers 400 with `UserPhotoSizeExceededException` or 415 with `UserPhotoContentInvalidException`.
    - `UserProfileService.checkPhotoProfile` reads, `isPhotoProfileRejected` decides, `deleteRejectedPhotoInTx` adds the row, and `UserUpdatePhotoProfileUseCase` sequences them.
5. One transaction (`UserProfileService.replacePhotoProfileInTx`) stores the photo on the user, adds the activity entry, and adds the delete row of the previous photo ([Object cleanup](#object-cleanup)). The stored photo carries `size` in bytes: the one S3 reports for a presigned upload, and the byte length of the uploaded file for the multipart route.

The term-policy content upload confirms the same way against the private bucket, in the create, update-content, and add-content flows. The confirm body is `{ language, key }`, and the stored size is the one S3 reports. `TermPolicyContentService.checkContent` reads, `TermPolicyUtil.isContentRejected` decides, and `deleteRejectedContentInTx` adds one delete row holding the refused keys only, so a create with several contents keeps the accepted ones. A key outside the policy path or with no uploaded object throws `TermPolicyContentKeyInvalidException`. The presign request carries `size`, which the service checks against `termPolicy.content.maxSizeInBytes` before it signs.

A presign is a credential. It travels in the response and nowhere else, and it expires after `aws.s3.presignExpiresInSeconds`, the default a caller overrides with `expiresInSeconds`. `presignPutItem` returns an `IAwsS3Presign` and throws `AwsUnavailableException` (HTTP 503) when S3 does not answer. The read route of a term-policy content answers with the same response shape, built by `presignGetItem`, whose `presignUrl` is a GET.

## Profile photo removal

A logged-in user removes their profile photo through a route that takes no body and answers 200 with no data. `UserDeletePhotoProfileUseCase` takes the photo from the user the guard already loaded and reads no user row of its own.

- A user with no photo gets 200 with no data and nothing is written, so a repeated call succeeds and changes nothing.
- Otherwise one transaction runs two calls in one `Promise.all`: `UserProfileService.clearPhotoProfileInTx` clears the photo on the user and `UserProfileService.deleteOwnedPhotoInTx` adds the delete row of the stored object. The `userPhotoProfileDeleted` activity entry is added after both calls, in the same transaction.
- Both upload routes store a key under the user's own profile path: the multipart route builds it through `UserProfileService.createRandomFilenamePhotoProfileWithPath`, and the presign confirm refuses any other key. A key outside that path comes only from data written another way, and such a photo is cleared on the user while its object stays in the bucket.
- The S3 delete runs after the commit, as the `deletePhoto` job of the `user` queue ([Object cleanup](#object-cleanup)).

## Object cleanup

Deleting an S3 object is a side effect, so it is an outbox row of the module that owns the object ([Queue][ref-doc-concept-queue-outbox]).

- S3 sits outside the database transaction, so the object goes only once the write that frees it commits: the row is written in that transaction, and the queue class enqueues it after the commit. A rolled-back removal keeps both the photo field and the object.
- The row joins the transaction of the database write that replaces or deletes the object. When no other write happens, as for a presigned object refused for its size or its content, the use case opens a transaction for the delete row alone.
- A profile photo is deleted this way when a new photo replaces it, when the user removes it, and when the self-deletion job deletes the account ([Self-deletion and purge][ref-doc-concept-user-self-deletion]). A replaced or deleted term-policy content object likewise. `UserQueue.deletePhotoEffect` and `TermPolicyQueue.deleteContentEffect` build the rows, and their processors call the S3 delete.
- `UserProfileService.deleteOwnedPhotoInTx` adds the photo delete for the three flows that delete a stored photo: the replacement through `deletePreviousPhotoInTx` of the same service, the removal through `UserDeletePhotoProfileUseCase`, and the self-deletion through `UserProcessDeleteSelfUseCase`. A refused upload is not one of them: it adds its row through `UserProfileService.deleteRejectedPhotoInTx`, which checks no path.
- It adds the row only for a key under the user's own profile path (`UserProfileService.isPhotoProfileKeyOwned`), so a delete never reaches an object outside that path, and it adds nothing for a null photo.
- An export file needs no delete row. It sits under the `aws.s3.temporaryPath` prefix in the private bucket, and one bucket lifecycle rule expires everything under that path after `aws.s3.temporaryExpiresInDays`.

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
[ref-doc-dependencies-aws]: dependencies.md#required-aws-s3-and-ses
[ref-doc-production-cloud]: ../production.md#cloud-setup
[ref-doc-guide-file-upload]: ../guides/file-upload.md
