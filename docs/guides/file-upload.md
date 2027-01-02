---
title: File Upload Guide
description: Add a presigned upload, a CSV import through it, a CSV export job, or the removal of a stored object to a feature module.
---

# File Upload Guide

Accept a file through a presigned upload, import a CSV through it, export a CSV as a job, or remove a stored object in your feature module. Before you begin, it pays to know how a presigned upload and its confirm fit together.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Add a presigned upload](#add-a-presigned-upload)
    - [Add a CSV import](#add-a-csv-import)
    - [Add a CSV export](#add-a-csv-export)
    - [Add the removal of a stored object](#add-the-removal-of-a-stored-object)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [File Upload][ref-doc-concept-file-upload]: how the presigned flow, the shared confirm, the import, the export, and the cleanup work
- [File Upload Reference][ref-doc-reference-file-upload]: the extensions, limits, kit methods, wire shapes, and errors
- [Schema Guide][ref-doc-guide-schema]: the row schema of an import and the request schema of a presign
- [Queue Guide][ref-doc-guide-queue]: the outbox effect, job name, and processor wiring that delete an object and run an export
- [Notification][ref-doc-concept-notification]: the `processResult` kind that tells the admin an export finished
- [Activity Log Reference][ref-doc-reference-activity-log]: the action a removal records
- [Module Guide][ref-doc-guide-module]: the feature module the Prerequisites require
- [HTTP Contract Reference][ref-doc-reference-http-contract]: the envelope and the metadata fields of the answers shown under Check the result

## Prerequisites

- The feature module exists ([Module Guide][ref-doc-guide-module]).
- Keep the reference implementations open: `UserProfileService` for a presigned upload, `UserImportService` for a CSV import, `UserExportByAdminUseCase` and `UserProcessExportByAdminUseCase` for a CSV export, and `UserDeletePhotoProfileUseCase` for a removal, all in `src/modules/user/`.
- For a presigned upload, an import, or an export, set the storage environment variables to two real buckets on AWS S3, Cloudflare R2, or another S3-compatible provider: the application answers 503 on a storage call until the buckets are reachable ([Required: object storage][ref-doc-dependencies-storage]).
- For a stored object, the module's queue class builds the delete effect and its processor deletes the object: `UserQueue.deletePhotoEffect` and the `deletePhoto` job ([Queue Guide][ref-doc-guide-queue]).
- The uploadable extension is a member of a per-kind enum that `EnumFileExtension` spreads (`src/common/file/enums/file.enum.ts`), such as `EnumFileExtensionImage` or `EnumFileExtensionDocument`. A new extension adds its member there, its media type to `EnumFileMediaType`, and its row to `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`). The row lists the signatures `file-type` reports for it, with `isText` true for a text type. A text extension's `signatures` is an empty list, because a text body is checked as UTF-8 and sniffs no type.

This is the row of `png` in `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`):

```typescript
    [EnumFileExtension.png]: {
        mediaType: EnumFileMediaType.imagePng,
        signatures: ['png'],
        isText: false,
    },
```

## Steps

The tasks are independent, except that a CSV import reuses the steps of a presigned upload and a removal acts on an object an upload stored.

### Add a presigned upload

1. Add the flow's key pattern, size cap, and link lifetime to the module's config. The kit holds no default, so the flow passes its own lifetime on every signature. These are the photo and import values in `src/configs/user.config.ts`:

    ```typescript
        photoScopePrefixPattern: 'users/{userId}/profile/',
        photoMaxSizeInBytes: bytes('2mb') ?? 0,
        photoSignedUploadExpiresInMs: ms('2m'),
        importScopePrefixPattern: '{temporaryPath}/imports/users/{userId}/',
        importMaxSizeInBytes: bytes('10mb') ?? 0,
        importSignedUploadExpiresInMs: ms('2m'),
    ```

2. Write the request schemas on the kit's schemas (`src/common/storage/dtos/request/`). The presign body extends `StorageSignedUploadRequestSchema`, which holds `size`, with the fields the flow needs ([Schema Guide][ref-doc-guide-schema]). The confirm body is `StorageSignedUploadCompleteRequestSchema`, which holds `key` and no size. This is the photo presign schema in `src/modules/user/dtos/request/user.generate-photo-profile.request.dto.ts`:

    ```typescript
    export const UserGeneratePhotoProfileRequestSchema =
        StorageSignedUploadRequestSchema.extend({
            extension: z.enum(EnumFileExtensionImage).meta({
                description: 'Image file extension of the profile photo',
                default: EnumFileExtensionImage.jpg,
                example: EnumFileExtensionImage.jpg,
            }),
        });
    ```

3. Add the presign method to the module's service. It refuses a size above the cap with the module's own exception, builds the prefix from the config pattern, and calls `StorageObjectService.createSignedUpload` with an `EnumStorageDisk`, the prefix, the extension, the size, and the lifetime. This is the call in `UserProfileService.generatePhotoProfilePresign` (`src/modules/user/services/user.profile.service.ts`):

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

4. Add the presign route and its use case. The route binds the presign schema with `@Body({ schema })` and answers `StorageSignedUploadResponseSchema` through `@Response`. The use case returns the signed upload as `data` ([Module Guide][ref-doc-guide-module]).
5. Add the confirm method to the service. It reads the object through `StorageObjectService.confirm` after it checks that the key sits under the owner's prefix, and it answers the verdict without writing. This is the confirm in `UserProfileService.checkPhotoProfile` (`src/modules/user/services/user.profile.service.ts`):

    ```typescript
    const confirm = await this.storageObjectService.confirm(
        { key, disk: EnumStorageDisk.public },
        extension,
        this.photoMaxSizeInBytes
    );
    if (confirm.status === EnumStorageConfirmStatus.missing) {
        throw new UserPhotoKeyInvalidException();
    }

    return confirm;
    ```

6. Add a method that maps each verdict to the module's exception, and the exceptions themselves ([Status Code Guide][ref-doc-guide-status-code]). This is `UserProfileService.assertPhotoProfileConfirmed` in the same file:

    ```typescript
    switch (confirm.status) {
        case EnumStorageConfirmStatus.tooLarge:
            throw new UserPhotoSizeExceededException();
        case EnumStorageConfirmStatus.missing:
            throw new UserPhotoKeyInvalidException();
        case EnumStorageConfirmStatus.empty:
        case EnumStorageConfirmStatus.invalidContent:
            throw new UserPhotoContentInvalidException();
    }
    ```

7. Add the confirm route and its use case, and a service method that adds the delete row of a refused object (`UserProfileService.deleteRejectedPhotoInTx` is the example). The confirm method of step 5 throws for `missing`, so the use case handles the verdicts `empty`, `tooLarge`, and `invalidContent`: each adds the delete row of the object in a transaction that holds that row alone, and then the mapping method throws. A `confirmed` verdict goes to the one transaction that stores the asset and adds the delete row of the object it replaces ([Queue Guide][ref-doc-guide-queue]). This is `UserProfileService.deleteRejectedPhotoInTx` in the same file:

    ```typescript
        async deleteRejectedPhotoInTx(
            tx: IDatabaseTransactionClient,
            userId: string,
            photo: IStorageAssetReference
        ): Promise<void> {
            const effect = this.userQueue.deletePhotoEffect(userId, photo);
            await this.outboxService.addInTx(tx, effect);
        }
    ```

    This is the refusal in `UserUpdatePhotoProfileUseCase.execute` (`src/modules/user/use-cases/user.update-photo-profile.use-case.ts`):

    ```typescript
    if (confirm.status !== EnumStorageConfirmStatus.confirmed) {
        await this.databaseService.withTransaction(async tx =>
            this.userProfileService.deleteRejectedPhotoInTx(
                tx,
                authContext.userId,
                { key, disk: EnumStorageDisk.public }
            )
        );
    }
    const { asset } =
        this.userProfileService.assertPhotoProfileConfirmed(confirm);
    ```

8. The transaction of step 7 stores the confirmed asset as `key`, `disk`, `contentType`, `size`, and `etag`, and no URL. Build the URL on read with `StorageObjectService.toAssetView` for a public asset, or sign a download with `StorageObjectService.signedDownload` for a private one.

### Add a CSV import

1. Write the row schema as a zod strict object in the module's `dtos/request/`, with one field per CSV column ([Schema Guide][ref-doc-guide-schema]). The import uses `UserImportRequestSchema`.
2. Add the import's key pattern, size cap, and link lifetime to the module's config as in the presigned upload, and the row cap as `<module>.maxDataImport` (`user.maxDataImport`). The pattern starts with `{temporaryPath}`, which `storage.temporaryPath` fills, so the deployment's lifecycle rule expires a file the import never deleted ([S3 buckets][ref-doc-production-s3]).
3. Add the presign method. It always signs a `csv` upload on the private disk. This is `UserImportService.generateImportPresignByAdmin` (`src/modules/user/services/user.import.service.ts`):

    ```typescript
    if (size > this.maxSizeInBytes) {
        throw new UserImportSizeExceededException();
    }

    const scopePrefix = this.createImportScopePrefix(authContext.userId);

    return this.storageObjectService.createSignedUpload(
        { disk: EnumStorageDisk.private, scopePrefix },
        {
            extension: EnumFileExtension.csv,
            size,
            expiresInMs: this.signedUploadExpiresInMs,
        }
    );
    ```

4. Add the presign route, and an import route that binds `StorageSignedUploadCompleteRequestSchema`. Both follow the presigned upload steps above.
5. Add the confirm method, `UserImportService.checkImportByAdmin`. It refuses a key outside the admin's import prefix and a missing object with the module's key exception, and it confirms the object as `csv` against the cap. Add the verdict mapping with the import's own exceptions, as `assertImportConfirmedByAdmin` does. A text extension returns the whole body in the confirmed verdict.
6. Add the read and validate method. It parses the body with `FileService.readCsv` and validates the rows with `FileService.validateCsvRows`, passing the row cap. This is `UserImportService.readImportRowsByAdmin` in the same file as the presign method:

    ```typescript
    const rows = this.fileService.readCsv(
        body === null ? '' : body.toString('utf-8')
    );

    return this.fileService.validateCsvRows(
        rows,
        UserImportRequestSchema,
        this.maxDataImport
    );
    ```

    `validateCsvRows` throws `FileRequiredExtractFirstException` for no rows, `FileExceedMaxDataImportException` over the cap, and one `FileImportException` that holds every failing row.

7. Write three more methods: `UserImportService.deleteRejectedImportInTx` adds the delete row of the CSV on the caller's transaction, `UserImportService.isImportRefusal` answers true for an `AppBaseException` below HTTP status 500, and the use case's private `validateImport` maps the verdict, reads the rows, and runs the email and username checks. In the use case, call the confirm method before a `try` and `validateImport` inside it, so the key check and the missing object answer before any delete row is added. All of it runs before the transaction opens. In the catch, a refusal deletes the CSV in a transaction that holds the delete row alone, and then rethrows. An `AppBaseException` of HTTP status 500 or above rethrows with no row, and any other error becomes `AppUnknownException` (500) with no row. This is the catch in `UserImportByAdminUseCase.execute` (`src/modules/user/use-cases/user.import-by-admin.use-case.ts`):

    ```typescript
    let rows: IUserImport[];
    try {
        rows = await this.validateImport(confirm);
    } catch (err: unknown) {
        const isRefusal = this.userImportService.isImportRefusal(err);
        if (err instanceof AppBaseException) {
            if (isRefusal) {
                await this.databaseService.withTransaction(async tx =>
                    this.userImportService.deleteRejectedImportInTx(
                        tx,
                        authContext,
                        asset
                    )
                );
            }

            throw err;
        }

        throw new AppUnknownException(err);
    }
    ```

8. Add the import job and the delete row in one transaction, and answer the job's `outboxId`. The effects and the processor wiring are in the [Queue Guide][ref-doc-guide-queue]. This is the transaction in the same use case:

    ```typescript
    const [outboxId] = await this.databaseService.withTransaction(async tx =>
        this.outboxService.addManyInTx(tx, [importEffect, deleteEffect])
    );
    ```

### Add a CSV export

An export of many rows is a job the route queues, so the response carries no file and the admin downloads the result from a link. `UserExportByAdminUseCase` (`src/modules/user/use-cases/user.export-by-admin.use-case.ts`) and `UserProcessExportByAdminUseCase` (`src/modules/user/use-cases/user.process-export-by-admin.use-case.ts`) are the reference.

1. Add the row cap to the module's config as `<module>.maxDataExport`, and the path pattern, link lifetime, and download name under `<module>.export`. These are the export values in `src/configs/user.config.ts`:

    ```typescript
        export: {
            pathPattern: '{temporaryPath}/exports/users/{outboxId}.csv',
            signedDownloadExpiresInMs: ms('24h'),
            filename: 'users.csv',
        },
    ```

    The pattern starts with `{temporaryPath}`, so the deployment's lifecycle rule expires the file ([S3 buckets][ref-doc-production-s3]).

2. Add a service method that counts the matching rows and throws `FileExceedMaxDataExportException` (422) over the cap. This is `UserImportService.assertExportByAdminWithinCap` in `src/modules/user/services/user.import.service.ts`:

    ```typescript
        async assertExportByAdminWithinCap(
            status: EnumUserStatus[],
            roleId: string | null,
            countryId: string | null
        ): Promise<void> {
            const count = await this.userRepository.countExport(
                status,
                roleId,
                countryId
            );

            if (count > this.maxDataExport) {
                throw new FileExceedMaxDataExportException();
            }
        }
    ```

3. In the route's use case, call the check before the transaction opens, then add the module queue's export effect inside a transaction and answer the `outboxId`. The effect, the queue name `EnumQueueName.user` (`prisma/schema.prisma`), the job name `EnumUserProcess.exportByAdmin` (`src/modules/user/enums/user.enum.ts`), and the processor wiring are in the [Queue Guide][ref-doc-guide-queue]. This is the end of `UserExportByAdminUseCase.execute` (`src/modules/user/use-cases/user.export-by-admin.use-case.ts`):

    ```typescript
    // Sequential by design: a write after its checks
    await this.userImportService.assertExportByAdminWithinCap(
        status,
        roleId,
        countryId
    );

    const activityLog = this.activityLogQueue.toPayload(
        requestContext,
        apiKeyContext,
        authContext
    );
    const effect = this.userQueue.exportByAdminEffect(
        status,
        roleId,
        countryId,
        activityLog
    );
    const outboxId = await this.databaseService.withTransaction(async tx =>
        this.outboxService.addInTx(tx, effect)
    );

    return { data: { outboxId } };
    ```

4. In the processor's use case, read the rows up to the cap, write the CSV with `FileService.writeCsv`, store it on the private disk with `StorageObjectService.write`, and sign a download with `StorageObjectService.signedDownload`. This is the store and the sign in `UserProcessExportByAdminUseCase.uploadExport` (`src/modules/user/use-cases/user.process-export-by-admin.use-case.ts`):

    ```typescript
    const csv = this.fileService.writeCsv<IUserExport>(rows);
    const file = Buffer.from(csv);
    const key = this.helperStringService.fillPattern(this.pathPattern, {
        temporaryPath: this.temporaryPath,
        outboxId,
    });
    const asset = await this.storageObjectService.write(
        { disk: EnumStorageDisk.private, key },
        file,
        FileExtensionContract[EnumFileExtension.csv].mediaType
    );
    const presign = await this.storageObjectService.signedDownload(asset, {
        expiresInMs: this.signedDownloadExpiresInMs,
        filename: this.filename,
    });
    ```

5. Add the `processResult` notification with the link and its expiry in one transaction with the `adminUserExported` activity entry, and record the exported count in the job's payload with `OutboxService.replaceDataInTx`, so a retry returns that count and writes no second file (`UserProcessExportByAdminUseCase.execute`). `processResult` is a notification kind of the notification module, and it sends the email to the admin who asked ([Notification][ref-doc-concept-notification]).

A small export a route answers inline returns an `IResponseFileReturn` under `@ResponseFile()`. `ResponseFileInterceptor` rejects a CSV over `file.maxSizeExportInBytes` bytes with `FileExceedMaxSizeExportException` and a CSV over `file.maxDataExport` rows with `FileExceedMaxDataExportException`, both 422. `@ResponseFile({ maxDataExportConfigKey })` names a config key that replaces the row cap only, and the byte cap stays.

### Add the removal of a stored object

1. Add a route with no body, a `@Delete` that passes four contexts to the use case: `@RequestContext()`, `@ApiKeyContext()`, `@AuthJwtAccessContext()`, and `@UserContext()`. The method returns `Promise<IResponseReturn<void>>`, and `UserProtected()` loads the user the use case reads as `userContext.user`. This is `UserSharedController.deletePhotoProfile` in `src/modules/user/controllers/user.shared.controller.ts`.
2. Add two methods to the module's own service, modeled on `UserProfileService`:
    1. `clearPhotoProfileInTx` sets the photo field on the owner's row to `null`, a one-row `update()` by id through the module's repository.
    2. `deleteOwnedPhotoInTx` adds the delete effect only for a key under the owner's prefix and nothing for a `null` value ([Queue Guide][ref-doc-guide-queue]). This is its body in `src/modules/user/services/user.profile.service.ts`:

        ```typescript
        if (photo === null) {
            return;
        }

        const isOwned = this.isPhotoProfileKeyOwned(userId, photo.key);
        if (!isOwned) {
            return;
        }

        const effect = this.userQueue.deletePhotoEffect(userId, photo);
        await this.outboxService.addInTx(tx, effect);
        ```

3. Add the module's activity action to `EnumActivityLogAction` and `ActivityLogActionContract` ([Activity Log Reference][ref-doc-reference-activity-log]).
4. Return `{}` at the top of the use case when the user holds no object, so a repeated call writes nothing. `UserDeletePhotoProfileUseCase` tests `user.photo` for `null`.
5. Open the one transaction in the use case with `DatabaseService.withTransaction`, run the two service calls together in one `Promise.all`, and add the activity entry after them, because an entry is built after the writes it records. The outbox enqueues the committed rows after the commit. This is the transaction in `UserDeletePhotoProfileUseCase.execute` (`src/modules/user/use-cases/user.delete-photo-profile.use-case.ts`):

    ```typescript
    await this.databaseService.withTransaction(async tx => {
        await Promise.all([
            this.userProfileService.clearPhotoProfileInTx(
                tx,
                authContext.userId
            ),
            this.userProfileService.deleteOwnedPhotoInTx(
                tx,
                authContext.userId,
                photo
            ),
        ]);
        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            {
                action: EnumActivityLogAction.userPhotoProfileDeleted,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    });
    ```

6. Return `{}`.

## Check the result

1. For a presigned upload, call the presign route from Swagger at `http://localhost:3000/docs` or with `curl`. The access token comes from a login as a seeded user with `POST /api/v1/public/user/login/credential` ([Seeded rows][ref-doc-reference-database-user]), and `size` is the byte count of your own file, which `wc -c < photo.jpg` prints. This command asks for the signed upload of a profile photo as a logged-in user, with the seeded API key of `docs/reference/database.md`; the `48213` stands for the size of the example file:

    ```bash
    curl -i -X POST http://localhost:3000/api/v1/shared/user/profile/photo/presign/generate \
      -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' \
      -H 'authorization: Bearer <accessToken>' \
      -H 'content-type: application/json' \
      -d '{"extension":"jpg","size":48213}'
    ```

    The route answers 200 with the signed upload (`StorageSignedUploadResponseSchema`):

    ```json
    {
        "statusCode": 200,
        "message": "You can now upload your profile photo.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "data": {
            "key": "users/676a4d6e8b3c2a5d4e6f70a1/profile/676a4d6e8b3c2a5d4e6f70b2.jpg",
            "url": "https://storage.example.com/upload?signature=abc",
            "method": "PUT",
            "headers": {
                "content-type": "image/jpeg",
                "content-length": "48213"
            },
            "expiresInMs": 120000
        }
    }
    ```

2. Send the file to `url` with the returned content type. The link lasts `user.photoSignedUploadExpiresInMs`, 2 minutes, so send the file before it expires. The bucket answers, not the application, with 200 for a successful `PUT`, and the file must be exactly the size the presign declared. This command uploads `photo.jpg`, and `curl` sets `content-length` from the file:

    ```bash
    curl -i -X PUT '<url>' \
      -H 'content-type: image/jpeg' \
      --data-binary @photo.jpg
    ```

3. Call the confirm route with the key from step 1. A valid photo answers 200 with the message `Your profile photo is updated.` and no `data`, because the route declares no response schema:

    ```bash
    curl -i -X PUT http://localhost:3000/api/v1/shared/user/profile/photo/update \
      -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' \
      -H 'authorization: Bearer <accessToken>' \
      -H 'content-type: application/json' \
      -d '{"key":"users/676a4d6e8b3c2a5d4e6f70a1/profile/676a4d6e8b3c2a5d4e6f70b2.jpg"}'
    ```

4. Repeat with a wrong file and compare:
    - A key outside the owner's prefix, or a key with no object, answers 400 with `UserPhotoKeyInvalidException`.
    - A presign whose `size` is above `user.photoMaxSizeInBytes`, 2 MiB, answers 400 with `UserPhotoSizeExceededException`. An object over the cap cannot be produced through the presign, which locks the declared length, so this is the testable case.
    - A file whose bytes do not match its extension answers 415 with `UserPhotoContentInvalidException`:

        ```json
        {
            "statusCode": 51031,
            "statusCodeKey": "photoContentInvalid",
            "module": "user",
            "message": "This file isn't a valid image. Choose another photo.",
            "metadata": {
                "language": "en",
                "timestamp": "2022-08-10T14:22:17.231+07:00",
                "timezone": "Asia/Jakarta",
                "version": "1",
                "repoVersion": "1.0.0",
                "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
                "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
            }
        }
        ```

    - A refused object disappears from the bucket when the module's delete job completes.

5. For a CSV import, call the import presign route as an admin with the size of the CSV, send the file to the returned `url` as above, and call the import route with the key. The route answers 200 with the message `The users are being imported. This can take a moment.` and the `outboxId` of the import job in `data`. A CSV with an invalid row answers 422 with one `errors` entry per failing row, each with its zero-based row index ([HTTP Contract Reference][ref-doc-reference-http-contract]). The CSV disappears from the bucket when the delete job completes, for a refused file and for an imported one, and the users exist once the import job completes.
6. For a CSV export, call the export route and read the `outboxId`. The route answers 200 with this body, and the id is the one of your own export:

    ```json
    {
        "statusCode": 200,
        "message": "The users are being exported. This can take a moment.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "data": {
            "outboxId": "676a4d6e8b3c2a5d4e6f70c3"
        }
    }
    ```

    When the job completes, the admin's `processResult` notification carries the download link, and the object sits under the temporary path of the private bucket.

7. For a removal, call the route for a user who holds a photo. The route answers 200 with the message `Your profile photo is deleted.`, the profile read shows no photo, the activity log holds one `userPhotoProfileDeleted` entry, and the old key disappears from the public bucket when the `deletePhoto` job completes. A second call answers 200 and adds no entry.

## Related tasks

- [Queue Guide][ref-doc-guide-queue]: add the job that deletes an object
- [Status Code Guide][ref-doc-guide-status-code]: add the exception a confirm step throws
- [API Documentation Guide][ref-doc-guide-api-documentation]: describe the route

<!-- REFERENCES -->

[ref-doc-concept-file-upload]: ../concepts/file-upload.md
[ref-doc-reference-file-upload]: ../reference/file-upload.md
[ref-doc-reference-activity-log]: ../reference/activity-log.md
[ref-doc-dependencies-storage]: ../concepts/dependencies.md#required-object-storage
[ref-doc-concept-notification]: ../concepts/notification.md
[ref-doc-production-s3]: ../production.md#s3-buckets
[ref-doc-reference-database-user]: ../reference/database.md#user
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-queue]: queue.md
[ref-doc-guide-module]: module.md
[ref-doc-guide-status-code]: status-code.md
[ref-doc-guide-api-documentation]: api-documentation.md
[ref-doc-reference-http-contract]: ../reference/http-contract.md
