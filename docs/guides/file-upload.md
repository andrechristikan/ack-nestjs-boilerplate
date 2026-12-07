---
title: File Upload Guide
description: Add a multipart upload route, a CSV import route, a CSV export job, a presigned upload flow, a storage disk, or the removal of a stored object to a feature module.
---

# File Upload Guide

This guide shows how to accept a file in a feature module, send one out as an export, and remove a stored one, for a developer who adds an upload route, an import, an export, a removal, or a storage disk. The reference implementations are `UserSharedController.uploadPhotoProfile` for a multipart upload, `UserAdminController.import` for a CSV import, `UserProfileService` for a presigned upload, `UserExportByAdminUseCase` for a CSV export, and `UserDeletePhotoProfileUseCase` for a removal.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [File Upload][ref-doc-concept-file-upload]: how the transports, the pipes, and the presign flow work
- [File Upload Reference][ref-doc-reference-file-upload]: the decorators, pipes, extensions, presign options, and errors
- [Schema Guide][ref-doc-guide-schema]: the row schema of an import and the request schema of a presign
- [Queue Guide][ref-doc-guide-queue]: the outbox effect, job name, and processor wiring that delete a replaced or removed object and run an export
- [Notification][ref-doc-concept-notification]: the `processResult` kind that tells the admin an export finished
- [Activity Log Reference][ref-doc-reference-activity-log]: the action a removal records
- [Module Guide][ref-doc-guide-module]: the feature module the Prerequisites require

## Prerequisites

- The feature module exists ([Module Guide][ref-doc-guide-module]).
- For a presigned upload or a stored object, `STORAGE_DRIVER=local` needs nothing more than the local root. With `s3`, the keys and both buckets hold the values of a real account: the application boots with any value, and an upload fails until the keys are real ([Dependencies][ref-doc-dependencies-aws]).
- For a stored object, the module's queue class builds the delete effect and its processor deletes the object: `UserQueue.deletePhotoEffect` and the `deletePhoto` job ([Queue Guide][ref-doc-guide-queue]).
- The uploadable extension is in `EnumFileExtension` (`src/common/file/enums/file.enum.ts`), the union of the per-kind enums such as `EnumFileExtensionImage` and `EnumFileExtensionDocument`. A new extension adds its member to the per-kind enum and its row to `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`), where the row lists the signatures `file-type` reports for it, or `[]` for a text type.

## Steps

### Add a multipart upload

1. Add the upload decorator and the timeout to the route. Use `FileUploadSingle` for one file, `FileUploadMultiple` for several files in one field, and `FileUploadMultipleFields` for several named fields. Pass `{ field, fileSize }` to change the field name or the 10 MB size limit.

    - `FileUploadSingle` reads the field `file`, and `FileUploadMultiple` reads `files` with up to 3 files unless you pass `maxFiles`.
    - `FileUploadMultipleFields` takes a list of `{ field, maxFiles }` entries and has no default field names.
    - A route with several files binds them with `@UploadedFiles(...)`, which gives an array for `FileUploadMultiple` and an object keyed by field name for `FileUploadMultipleFields`. `@UploadedFile(...)` binds one file.

2. Bind the file with the validation pipes in order: required, then extension. This is `uploadPhotoProfile` in `src/modules/user/controllers/user.shared.controller.ts`:

    ```typescript
    @FileUploadSingle()
    @RequestTimeout(RequestUploadTimeout)
    @HttpCode(HttpStatus.OK)
    @Post('/profile/photo/upload')
    async uploadPhotoProfile(
        // ...
        @UploadedFile(
            FileRequiredPipe(),
            FileExtensionPipe([
                EnumFileExtensionImage.jpeg,
                EnumFileExtensionImage.png,
                EnumFileExtensionImage.jpg,
            ])
        )
        file: IFile
    ): Promise<IResponseReturn<void>> {
    ```

3. Pass the `IFile` to the use case whole. Validate nothing else in the controller and never read `file.buffer` there.
4. Store the buffered file through `ObjectStorageService.store(target, body, contentType)` with a target of `{ disk, scopePrefix }`, or use `StorageUploadSingle` to attach the storage engine to a multipart route. Persist the returned `disk`, `key`, `contentType`, `size`, and `etag`.
5. When the upload replaces an object, add the delete row in the same transaction as the write that stores the new key ([Queue Guide][ref-doc-guide-queue]).

### Add a CSV import

1. Write the row schema as a zod strict object in the module's `dtos/request/`, with one field per CSV column ([Schema Guide][ref-doc-guide-schema]).
2. Add the row cap to the module's config as `<module>.maxDataImport` (`user.maxDataImport` in `src/configs/user.config.ts`) when it differs from `file.maxDataImport`. Without `maxDataImportConfigKey`, the pipe uses `file.maxDataImport`. A CSV over the cap answers 422 with `FileExceedMaxDataImportException`.
3. Add `@FileImportSingle()` and `@RequestTimeout(RequestUploadTimeout)` to the route, and chain the four pipes on the file. This is `import` in `src/modules/user/controllers/user.admin.controller.ts`:

    ```typescript
    @FileImportSingle()
    @RequestTimeout(RequestUploadTimeout)
    @HttpCode(HttpStatus.OK)
    @Post('/import')
    async import(
        // ...
        @UploadedFile(
            FileRequiredPipe(),
            FileExtensionPipe([EnumFileExtensionDocument.csv]),
            FileCsvParsePipe,
            FileCsvValidationPipe(UserImportRequestSchema, {
                maxDataImportConfigKey: 'user.maxDataImport',
            })
        )
        data: UserImportRequestDto[]
    ): Promise<IResponseReturn<UserImportResponseDto>> {
    ```

4. Take the validated rows as the use case's argument. A row that fails never reaches it, because the pipe throws one `FileImportException` with every failing row.

### Add a CSV export

An export of many rows is a job the route queues, so the response carries no file and the admin downloads the result from a link. `UserExportByAdminUseCase` (`src/modules/user/use-cases/user.export-by-admin.use-case.ts`) and `UserProcessExportByAdminUseCase` (`src/modules/user/use-cases/user.process-export-by-admin.use-case.ts`) are the reference.

1. Add the row cap to the module's config as `<module>.maxDataExport`, and the path pattern and link lifetime as `<module>.export.pathPattern` and `<module>.export.presignExpiresInSeconds`. In `src/configs/user.config.ts` they are `maxDataExport`, `export.pathPattern` (`{temporaryPath}/exports/users/{outboxId}.csv`), and `export.presignExpiresInSeconds`. The pattern starts with `{temporaryPath}`, which `aws.s3.temporaryPath` fills, so the bucket lifecycle rule expires the file: `AwsS3Service.settingBucketExpiredObjectLifecycle` sets it to delete everything under that path after `aws.s3.temporaryExpiresInDays`, and the `awsS3Config` seed applies it ([S3 buckets][ref-doc-production-s3]).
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
4. In the processor's use case, read the rows, write the CSV with `FileService.writeCsv`, store it, and sign a download. `forceUpdate: true` on `putItem` skips the absent-object check, so a retried job overwrites the file it wrote. This is the store and the sign in `UserProcessExportByAdminUseCase.uploadExport`:

    ```typescript
    const options = { access: EnumAwsS3Accessibility.private };

    await this.awsS3Service.putItem(
        { key, file, size: file.byteLength },
        { ...options, forceUpdate: true }
    );

    const presign = await this.awsS3Service.presignGetItem(key, {
        ...options,
        expiredInSeconds: this.presignExpiresInSeconds,
    });
    ```

5. Add the `processResult` notification with the link and its expiry in one transaction with the `adminUserExported` activity log entry (`UserProcessExportByAdminUseCase.execute`). `processResult` is a notification kind of the notification module, and it sends the email to the admin who asked ([Notification][ref-doc-concept-notification]).

A small export a route answers inline returns an `IResponseFileReturn` under `@ResponseFile()` instead. `ResponseFileInterceptor` rejects a CSV over `file.maxSizeExportInBytes` bytes with `FileExceedMaxSizeExportException` and a CSV over `file.maxDataExport` rows with `FileExceedMaxDataExportException`, both 422. `@ResponseFile({ maxDataExportConfigKey })` names a config key that replaces the row cap only, and the byte cap stays.

### Add a presigned upload

1. Choose a scope prefix owned by the feature, an `EnumStorageDisk` member, and the permitted content type and maximum size. Call `ObjectStorageService.createSignedUpload({ disk, scopePrefix }, { contentType, size })` from the feature service and return its signed-upload response.
2. Send the bytes to the returned `url` with the returned `method` and `headers` unchanged before `expiresAt`.
3. Bind the completion body to the key schema. Before the database transaction, check that the key sits under the feature's scope prefix, then read the object with `stat` and `readBytes` and check its size and leading bytes against the feature's rules (`UserProfileService.checkPhotoProfile`).
4. Store the object's `disk`, `key`, `contentType`, `size`, and `etag`, and add the previous object's deletion effect in the same transaction. Use the feature's outbox flow to remove a refused object as well.

### Add a disk

The example gives user exports a private disk named `exports`, which new exports use.

Constraints for every disk:

- Within one bucket or one local root, no two disks share a prefix or directory, and neither sits inside the other. Otherwise a public disk can serve private files.
- With S3, the bucket exists before the disk uses it.

1. Add the member to `EnumStorageDisk` in `prisma/schema.prisma`, run `pnpm generate`, and apply the schema with `pnpm db:migrate`.
2. Add the disk's bucket to `src/configs/storage.config.ts`, `AppEnvSchema` (`src/app/dtos/app.env.dto.ts`), and `.env.example`.
3. Create the disk in `StorageDiskFactory` for both drivers. The local disk takes its own directory under `STORAGE_LOCAL_ROOT_PATH`, and its signed URL base is a `*UrlPattern` key in `storage.config.ts` whose path is the delivery route of step 5. A public disk also takes a `publicUrl`, which includes the disk's `prefix` when it has one, because `S3Disk.url()` leaves the prefix out.
4. Inject the disk in `ObjectStorageService` with `@InjectDisk(EnumStorageDisk.exports)` and add it to `disks`. A disk that `isPublic` does not name is private, and its files get no public URL.
5. Add the disk's local delivery route to `StorageLocalController`. When clients upload to it, add a signed `PUT` route and exclude that route from `RequestBodyParserMiddleware` in `RequestMiddlewareModule`.
6. Add an `EnumHealthIndicatorKey` member for the disk and call it in `HealthService.checkStorage`.
7. Change the feature to name the new disk in its `IStorageTarget`.
8. Check the result: a new file lands on the new disk, a file stored before still downloads, a delete removes the file, and `/system/health/storage` reports the new disk up.

- A stored file stays on the disk its row names. Nothing is moved.
- A disk on another provider (another S3 account or endpoint, or another driver than the rest) takes its own config group in place of the shared keys of steps 2 and 3, read by `StorageDiskFactory` and `StorageLocalDriverGuard`.

### Add the removal of a stored object

1. Add a route with no body and no file decorator, a `@Delete` that passes four contexts to the use case: `@RequestContext()`, `@ApiKeyContext()`, `@AuthJwtAccessContext()`, and `@UserContext()`. The method returns `Promise<IResponseReturn<void>>`, and `UserProtected()` loads the user the use case reads as `userContext.user`. This is `UserSharedController.deletePhotoProfile` in `src/modules/user/controllers/user.shared.controller.ts`.
2. Add two methods to the module's own service, modeled on `UserProfileService`:
    1. `clearPhotoProfileInTx` sets the photo field on the owner's row to `null`, a one-row `update()` by id through the module's repository.
    2. `deleteOwnedPhotoInTx` adds the delete effect only for a key under the owner's path, built from the module's path pattern config (`user.uploadPhotoProfilePathPattern`), and adds nothing for a `null` value ([Queue Guide][ref-doc-guide-queue]).
3. Add the module's activity action to `EnumActivityLogAction` and `ActivityLogActionContract` ([Activity Log Reference][ref-doc-reference-activity-log]).
4. Return `{}` at the top of the use case when the user holds no object, so a repeated call writes nothing. `UserDeletePhotoProfileUseCase` tests `user.photo` for `null`.
5. Open the one transaction in the use case with `DatabaseService.withTransaction`, and run the two service calls together in one `Promise.all`.
6. After both calls, build the activity entry with `ActivityLogQueue.recordEffect` and add it with `OutboxService.addInTx`, inside the same transaction. The entry follows the calls because an entry is built after the writes it records. The outbox enqueues the committed rows after the commit. Then return `{}`.

## Check the result

1. For an upload, call the route from Swagger at `http://localhost:3000/docs`, with a valid file. The route answers 200.
2. For an upload, repeat with a wrong file and compare:
    - A file of another extension, or a renamed file whose bytes do not match, answers 415.
    - A file over the size limit answers 413.
    - A call with no file answers 422.
    - A CSV with an invalid row answers 422 with one entry per failing row, each with its row index.
3. For a signed upload, request the URL, upload with its returned method and headers, and complete with the key. A valid object is attached to the feature; a wrong scope, size, or content type is refused.
4. With the local driver, find the object under its disk's directory in `STORAGE_LOCAL_ROOT_PATH`. With S3, find it in its disk's bucket. After replacement, the old object disappears when the feature's outbox job completes.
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
