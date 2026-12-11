---
title: File Upload Guide
description: Add a presigned upload flow, a CSV import, a CSV export job, a storage disk, or the removal of a stored object to a feature module.
---

# File Upload Guide

This guide shows how to accept a file in a feature module, send one out as an export, and remove a stored one, for a developer who adds an upload, an import, an export, a removal, or a storage disk. The reference implementations are `UserProfileService` (the profile photo) for a presigned upload, `UserImportService` and `UserImportByAdminUseCase` (the admin user import) for a CSV import, `UserExportByAdminUseCase` for a CSV export, and `UserDeletePhotoProfileUseCase` for a removal.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [File Upload][ref-doc-concept-file-upload]: how the presign flow, the confirm step, and the CSV import work
- [File Upload Reference][ref-doc-reference-file-upload]: the extensions, limits, `ObjectStorageService` members, and errors
- [Schema Guide][ref-doc-guide-schema]: the row schema of an import and the request schema of a presign
- [Queue Guide][ref-doc-guide-queue]: the outbox effect, job name, and processor wiring that delete a replaced or removed object and run an export
- [Notification][ref-doc-concept-notification]: the `processResult` kind that tells the admin an export finished
- [Activity Log Reference][ref-doc-reference-activity-log]: the action a removal records
- [Module Guide][ref-doc-guide-module]: the feature module the Prerequisites require

## Prerequisites

- The feature module exists ([Module Guide][ref-doc-guide-module]).
- For a presigned upload or a stored object on the `s3` driver, the `STORAGE_S3_*` keys and both buckets hold the values of a real account: the application boots with any value, and an upload fails until the keys are real. The `local` driver needs `STORAGE_LOCAL_ROOT_PATH` and `STORAGE_LOCAL_SIGNING_KEY` instead ([Dependencies][ref-doc-dependencies-aws]).
- For a stored object, the module's queue class builds the delete effect and its processor deletes the object: `UserQueue.deletePhotoEffect` and the `deletePhoto` job ([Queue Guide][ref-doc-guide-queue]).
- The uploadable extension is in `EnumFileExtension` (`src/common/file/enums/file.enum.ts`), the union of the per-kind enums such as `EnumFileExtensionImage` and `EnumFileExtensionDocument`. A new extension adds its member to the per-kind enum, its media type to `EnumFileMediaType`, and its row to `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`). The row holds the `mediaType`, the `signatures` `file-type` reports for it (`[]` for a text type), and `isText`.

## Steps

### Add a presigned upload

1. Choose a scope prefix owned by the feature, an `EnumStorageDisk` member, the `EnumFileExtension` members the feature accepts, and a size cap as an `InBytes` config key of the module. The presign request carries the declared `size` (and the `extension` when the feature accepts several).
2. In a service method, refuse a declared size over the cap before signing, then call `ObjectStorageService.createSignedUpload({ disk, scopePrefix }, { extension, size })` and return its response. This is `UserProfileService.generatePhotoProfilePresign` in `src/modules/user/services/user.profile.service.ts`:

    ```typescript
    async generatePhotoProfilePresign(
        userId: string,
        { extension, size }: IUserGeneratePhotoProfile
    ): Promise<IStorageSignedUpload> {
        const isSizeAllowed = this.isPhotoSizeAllowed(size);
        if (!isSizeAllowed) {
            throw new UserPhotoSizeExceededException();
        }

        const scopePrefix = this.createPhotoScopePrefix(userId);

        return this.objectStorageService.createSignedUpload(
            { disk: EnumStorageDisk.public, scopePrefix },
            { extension, size }
        );
    }
    ```

3. Bind the completion body to `StorageSignedUploadCompleteRequestSchema`, which carries the `key`.
4. Before the database transaction, check that the key lies under the feature's scope prefix. A key outside it throws the feature's key exception, status 400 (`UserPhotoKeyInvalidException`, in `UserProfileService.checkPhotoProfile`).
5. Call `ObjectStorageService.confirm({ disk, key }, extension, maxSizeInBytes)`. A feature fixed to one extension passes it. The photo takes the extension from the key, which the presign suffixed with it, narrowed to `EnumFileExtensionImage`; a key whose extension is outside that set is refused as `invalidContent`. `confirm` returns a verdict and throws no feature exception.
6. Map `missing`, `tooLarge`, `empty`, and `invalidContent` to the feature's own typed exceptions (`UserProfileService.assertPhotoProfileConfirmed` is the model).
7. When the verdict refuses the object, add its delete row in a transaction holding that add alone, commit it, and then throw. A `missing` object has nothing to delete.
8. When the verdict is `confirmed`, store the asset's `disk`, `key`, `contentType`, `size`, and `etag`, and add the previous object's delete row in the same transaction ([Queue Guide][ref-doc-guide-queue]).
9. Return an asset through `ObjectStorageService.toAssetResponse`.

The client sends the bytes to the returned `url` with the returned `method` and `headers` unchanged before `expiresAt`.

### Add a CSV import

An import is a presigned upload on the private disk under the module's temporary prefix, followed by an import request that carries the key.

1. Write the row schema as a zod strict object in the module's `dtos/request/`, with one field per CSV column ([Schema Guide][ref-doc-guide-schema]).
2. Add the config keys to the module: `<module>.import.scopePrefixPattern` starting with `{temporaryPath}` (`{temporaryPath}/imports/users/{userId}/`), `<module>.import.maxSizeInBytes`, and `<module>.maxDataImport` for the row cap.
3. Add the presign route and use case as in [Add a presigned upload](#add-a-presigned-upload), with `EnumFileExtension.csv` as the extension (`UserImportService.generateImportPresign` is the reference).
4. In the import use case, run these before the transaction, in order:
    1. Check the key lies under the calling admin's import prefix. An unowned key throws and deletes nothing.
    2. Call `confirm` with `EnumFileExtension.csv` and the import cap. It returns the whole body for a text extension.
    3. Parse the body with `FileService.readCsv` and validate it with `FileService.validateCsvRows(rows, schema, maxRows)`. It throws `FileRequiredExtractFirstException` for no rows, `FileExceedMaxDataImportException` over the cap, and one `FileImportException` with every failing row.
    4. Run the database checks.
5. Wrap steps 4.2 to 4.4 so that an exception below 500 adds the CSV's delete row in a transaction holding that add alone, commits, and then throws. Pass an outage through and delete nothing. This is `UserImportByAdminUseCase.execute` in `src/modules/user/use-cases/user.import-by-admin.use-case.ts`.
6. In the one transaction, add the import effect and the CSV's delete effect together with `OutboxService.addManyInTx`, and answer the `outboxId`.

### Add a CSV export

An export of many rows is a job the route queues, so the response carries no file and the admin downloads the result from a link. `UserExportByAdminUseCase` (`src/modules/user/use-cases/user.export-by-admin.use-case.ts`) and `UserProcessExportByAdminUseCase` (`src/modules/user/use-cases/user.process-export-by-admin.use-case.ts`) are the reference.

1. Add the row cap to the module's config as `<module>.maxDataExport`, and the path pattern and link lifetime as `<module>.export.pathPattern` and `<module>.export.signedDownloadExpiresInMs`. In `src/configs/user.config.ts` they are `maxDataExport`, `export.pathPattern` (`{temporaryPath}/exports/users/{outboxId}.csv`), and `export.signedDownloadExpiresInMs`. The pattern starts with `{temporaryPath}`, which `storage.temporaryPath` fills, so the bucket lifecycle rule on `temporary/` expires the file ([S3 buckets][ref-doc-production-s3]).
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

3. In the route's use case, call the check before the transaction opens, then add the module queue's export effect (`UserQueue.exportByAdminEffect`) inside a transaction and answer the `outboxId`. The effect, the job name `EnumUserProcess.exportByAdmin`, and the processor wiring are in the [Queue Guide][ref-doc-guide-queue].
4. In the processor's use case, read the rows, write the CSV with `FileService.writeCsv`, store it, and sign a download. A retried job overwrites the file under the same key. This is the store and the sign in `UserProcessExportByAdminUseCase.uploadExport`:

    ```typescript
    const asset = await this.objectStorageService.write(
        { disk: EnumStorageDisk.private, key },
        file,
        FileExtensionContract[EnumFileExtension.csv].mediaType
    );
    const presign = await this.objectStorageService.signedDownload(asset, {
        filename: 'users.csv',
        disposition: 'attachment',
        expiresIn: this.signedDownloadExpiresInMs,
    });
    ```

5. Add the `processResult` notification with the link and its expiry in one transaction with the `adminUserExported` activity log entry (`UserProcessExportByAdminUseCase.execute`). `processResult` is a notification kind of the notification module, and it sends the email to the admin who asked ([Notification][ref-doc-concept-notification]).

A small export a route answers inline returns an `IResponseFileReturn` under `@ResponseFile()` instead. `ResponseFileInterceptor` rejects a CSV over `file.maxSizeExportInBytes` bytes with `FileExceedMaxSizeExportException` and a CSV over `file.maxDataExport` rows with `FileExceedMaxDataExportException`, both 422. `@ResponseFile({ maxDataExportConfigKey })` names a config key that replaces the row cap only, and the byte cap stays.

### Add a disk

The example gives user exports a private disk named `exports`, which new exports use.

Constraints for every disk:

- Within one bucket, no two disks share a prefix, and neither sits inside the other. Otherwise a public disk can serve private files.
- On the `s3` driver the bucket exists before the disk uses it. On the `local` driver the disk is a folder named for the disk under `STORAGE_LOCAL_ROOT_PATH`.
- A bucket that takes signed uploads has a CORS rule that allows `PUT` from the client's origin.

1. Add the member to `EnumStorageDisk` in `prisma/schema.prisma`, run `pnpm generate`, and apply the schema with `pnpm db:migrate`.
2. Add the disk's bucket to `src/configs/storage.config.ts`, `AppEnvSchema` (`src/app/dtos/app.env.dto.ts`), and `.env.example`. The `local` driver needs no key for the folder.
3. Create the disk in `StorageDiskFactory` for both drivers: an `S3Disk` on the new bucket in `createS3Disks`, and a `LocalDisk` on a new folder under `STORAGE_LOCAL_ROOT_PATH` in `createLocalDisks`. A public disk also takes a `publicUrl`, which includes the disk's `prefix` when it has one, because `S3Disk.url()` leaves the prefix out.
4. Inject the disk in `ObjectStorageService` with `@InjectDisk(EnumStorageDisk.exports)` and add it to `disks`. `ObjectStorageService.isPublic` is true for `EnumStorageDisk.public` only, so a new disk is private and its files get no public URL.
5. Add an `EnumHealthIndicatorKey` member for the disk and call it in `HealthService.checkStorage`.
6. Change the feature to name the new disk in its `IStorageTarget`.
7. Check the result: a new file lands on the new disk (a bucket on `s3`, a folder on `local`), a file stored before still downloads, a delete removes the file, and `/system/health/storage` reports the new disk up.

- A stored file stays on the disk its row names. Nothing is moved.
- A disk on another provider (another S3 account or endpoint) takes its own config group in place of the shared keys of step 2, read by `StorageDiskFactory`.

### Add the removal of a stored object

1. Add a route with no body and no file decorator, a `@Delete` that passes four contexts to the use case: `@RequestContext()`, `@ApiKeyContext()`, `@AuthJwtAccessContext()`, and `@UserContext()`. The method returns `Promise<IResponseReturn<void>>`, and `UserProtected()` loads the user the use case reads as `userContext.user`. This is `UserSharedController.deletePhotoProfile` in `src/modules/user/controllers/user.shared.controller.ts`.
2. Add two methods to the module's own service, modeled on `UserProfileService`:
    1. `clearPhotoProfileInTx` sets the photo field on the owner's row to `null`, a one-row `update()` by id through the module's repository.
    2. `deleteOwnedPhotoInTx` adds the delete effect only for a key under the owner's path, built from the module's path pattern config (`user.photo.scopePrefixPattern`), and adds nothing for a `null` value ([Queue Guide][ref-doc-guide-queue]).
3. Add the module's activity action to `EnumActivityLogAction` and `ActivityLogActionContract` ([Activity Log Reference][ref-doc-reference-activity-log]).
4. Return `{}` at the top of the use case when the user holds no object, so a repeated call writes nothing. `UserDeletePhotoProfileUseCase` tests `user.photo` for `null`.
5. Open the one transaction in the use case with `DatabaseService.withTransaction`, and run the two service calls together in one `Promise.all`.
6. After both calls, build the activity entry with `ActivityLogQueue.recordEffect` and add it with `OutboxService.addInTx`, inside the same transaction. The entry follows the calls because an entry is built after the writes it records. The outbox enqueues the committed rows after the commit. Then return `{}`.

## Check the result

1. For an upload, request the presign from Swagger at `http://localhost:3000/docs`, send the bytes to the returned `url` with the returned method and headers, and complete with the key. The completion answers 200 and the asset is attached to the feature.
2. For an upload, repeat with a wrong file and compare:
    - A file whose bytes do not match its extension, or an empty file, answers the feature's content exception, 415 for the photo and the CSV import.
    - A declared size over the cap answers the feature's size exception at the presign, and an object over the cap at the completion, both with status 400 (`UserPhotoSizeExceededException`, `UserImportSizeExceededException`, `TermPolicyContentSizeExceededException`).
    - A key outside the feature's prefix answers the feature's key exception.
    - A CSV with an invalid row answers 422 with one entry per failing row, each with its row index, and the CSV is deleted when the outbox job completes.
3. Find the object in its disk's bucket on `s3`, or in the disk's folder under `STORAGE_LOCAL_ROOT_PATH` on `local`. After replacement, the old object disappears when the feature's outbox job completes.
4. For an export, call the export route as an admin. It answers 200 with an `outboxId`. When the job completes, the admin receives the `processResult` notification with a link, and the link downloads `users.csv`. A filter that matches more users than `user.maxDataExport` answers 422 with `FileExceedMaxDataExportException`, and the request queues nothing.
5. For a removal, call the route for a user who holds a photo. The route answers 200, the profile read shows no photo, and the activity log holds one `userPhotoProfileDeleted` entry. A second call answers 200 and adds no entry.

## Related tasks

- [Queue Guide][ref-doc-guide-queue]: add the job that deletes an object
- [Status Code Guide][ref-doc-guide-status-code]: add the exception a confirm step throws
- [API Documentation Guide][ref-doc-guide-api-documentation]: describe the route

<!-- REFERENCES -->

[ref-doc-concept-file-upload]: ../concepts/file-upload.md
[ref-doc-reference-file-upload]: ../reference/file-upload.md
[ref-doc-reference-activity-log]: ../reference/activity-log.md
[ref-doc-concept-notification]: ../concepts/notification.md
[ref-doc-production-s3]: ../production.md#s3-buckets
[ref-doc-dependencies-aws]: ../concepts/dependencies.md#required-object-storage-and-aws-ses
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-queue]: queue.md
[ref-doc-guide-module]: module.md
[ref-doc-guide-status-code]: status-code.md
[ref-doc-guide-api-documentation]: api-documentation.md
