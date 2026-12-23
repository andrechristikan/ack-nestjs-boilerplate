---
title: File Upload Guide
description: Add a multipart upload route, a CSV import route, a CSV export job, a presigned S3 upload flow, or the removal of a stored object to a feature module.
---

# File Upload Guide

This guide shows how to accept a file in a feature module, send one out as an export, and remove a stored one, for a developer who adds an upload route, an import, an export, or a removal.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Add a multipart upload](#add-a-multipart-upload)
    - [Add a CSV import](#add-a-csv-import)
    - [Add a CSV export](#add-a-csv-export)
    - [Add a presigned upload](#add-a-presigned-upload)
    - [Add the removal of a stored object](#add-the-removal-of-a-stored-object)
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
- [HTTP Contract Reference][ref-doc-reference-http-contract]: the envelope and the metadata fields of the answers shown under Check the result

## Prerequisites

- The feature module exists ([Module Guide][ref-doc-guide-module]).
- The reference implementations are `UserSharedController.uploadPhotoProfile` for a multipart upload, `UserAdminController.import` for a CSV import, `UserProfileService` for a presigned upload, `UserExportByAdminUseCase` for a CSV export, and `UserDeletePhotoProfileUseCase` for a removal.
- For a presigned upload or a stored object, the S3 keys and both buckets hold the values of a real AWS account: the application boots with any key value and a bucket ARN of the right shape, and an upload fails until the keys are real ([Dependencies][ref-doc-dependencies-aws]).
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
4. Store the file in a service. Build the key with `FileService.createRandomFilename({ path, extension, randomLength })`, where `extension` is the validated extension of `file.originalname` (`FileService.extractExtensionFromFilename`) and `randomLength` is optional and defaults to 10. Call `AwsS3Service.putItem({ key, size, file }, { access })`, where `file` is the buffer (`file.buffer`) and `size` is `file.size`, and pass an explicit `EnumAwsS3Accessibility` as `access`. With `forceUpdate` unset or `false` in the options, the call refuses a key that already holds an object. The call returns the `IAwsS3` of the stored object. When `access` is in doubt, use `private`. This is the call in `UserProfileService.prepareUploadPhotoProfile` (`src/modules/user/services/user.profile.service.ts`):

    ```typescript
    const aws = await this.awsS3Service.putItem(
        {
            key,
            size: file.size,
            file: file.buffer,
        },
        { access: EnumAwsS3Accessibility.public }
    );
    ```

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
        expiresInSeconds: this.presignExpiresInSeconds,
    });
    ```

5. Add the `processResult` notification with the link and its expiry in one transaction with the `adminUserExported` activity log entry (`UserProcessExportByAdminUseCase.execute`). `processResult` is a notification kind of the notification module, and it sends the email to the admin who asked ([Notification][ref-doc-concept-notification]).

A small export a route answers inline returns an `IResponseFileReturn` under `@ResponseFile()` instead. `ResponseFileInterceptor` rejects a CSV over `file.maxSizeExportInBytes` bytes with `FileExceedMaxSizeExportException` and a CSV over `file.maxDataExport` rows with `FileExceedMaxDataExportException`, both 422. `@ResponseFile({ maxDataExportConfigKey })` names a config key that replaces the row cap only, and the byte cap stays.

### Add a presigned upload

1. Add a route that returns a presign. The service refuses a size above the module's limit, builds a random key under a path the user owns, and calls `AwsS3Service.presignPutItem({ key, size }, { forceUpdate, access })`. With `forceUpdate` unset or `false`, the call runs an absent-object HEAD check against S3 and refuses a key that already holds an object. `true` skips that check, so an existing key is overwritten. This is the call in `UserProfileService.generatePhotoProfilePresign` (`src/modules/user/services/user.profile.service.ts`):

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

2. Return the `IAwsS3Presign` the call gives. The client PUTs to `presignUrl` with exactly the returned `mime` as its content type.
3. Add a route that confirms the key. Both presign routes bind a request schema with `@Body({ schema })` and use no file decorator or pipe. The confirm body holds the key and no size. The service verifies, before any write:
    1. The key sits under the owner's path (a private check inside `UserProfileService.checkPhotoProfile`), or it throws the module's own 400 (`UserPhotoKeyInvalidException`).
    2. The object exists and its size is within the limit (`AwsS3Service.checkItem`). The size is the one S3 reports, never one the request states. A missing object answers the same 400 `UserPhotoKeyInvalidException`.
    3. The first bytes match the extension: read them with `AwsS3Service.getItemBytes(key, FileSniffSizeInBytes, { access })` and check them with `FileService.isContentOfExtension`, with the extension that `checkItem` returns from the key.
    4. Run the object and bytes reads together, as `UserProfileService.checkPhotoProfile` does, and return the size and content verdicts without writing.
4. Add the delete row of an object refused for its size or its content in a transaction that holds that row alone, then throw the module's refusal, the size one first (`UserPhotoSizeExceededException` 400, then `UserPhotoContentInvalidException` 415). `UserUpdatePhotoProfileUseCase` sequences `isPhotoProfileRejected`, `deleteRejectedPhotoInTx`, and the two assert methods `assertPhotoSizeAllowed` and `assertPhotoContentValid`. Add the delete row of a replaced object in the transaction that stores the new key.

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

1. For an upload, call the route with a valid file, from Swagger at `http://localhost:3000/docs` or with `curl`. The route answers 200. This command calls the profile photo upload route as a logged-in user, with the seeded API key of `docs/reference/database.md`:

    ```bash
    curl -i -X POST http://localhost:3000/api/v1/shared/user/profile/photo/upload \
      -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' \
      -H 'authorization: Bearer <accessToken>' \
      -F 'file=@photo.png'
    ```

    The route declares no response schema, so the body carries no `data`:

    ```json
    {
        "statusCode": 200,
        "message": "Your profile photo is uploaded.",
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

2. For an upload, repeat with a wrong file and compare:
    - A file of another extension, or a renamed file whose bytes do not match, answers 415 with `FileExtensionInvalidException`:

        ```json
        {
            "statusCode": 50101,
            "statusCodeKey": "extensionInvalid",
            "module": "file",
            "message": "This file type isn't supported. Choose a different file.",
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

    - A file over the size limit answers 413.
    - A call with no file answers 422.
    - A CSV with an invalid row answers 422 with one entry per failing row, each with its row index.
3. For a presigned upload, call the presign route, PUT a file with `content-type` set to the returned `mime`, and call the confirm route with the key. A valid file answers 200, and the profile photo confirm route answers it with the message `Your profile photo is updated.`. A key outside the owner's path, a key with no object, and an object over the size limit answer 400, and a file whose bytes do not match its extension answers 415. A refused object disappears from the bucket when the module's delete job completes.
4. For a CSV export, call the export route and read the `outboxId`. The route answers 200 with this body, and the id is the one of your own export:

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

5. For a stored object, open the bucket and find the key. After a replacement or a removal, the replaced or removed key disappears when the module's own delete job completes, such as the user module's `deletePhoto`. A key disappears only under the owner's path, and a key outside it stays. Open the bucket of the photo's own access: `public` for the profile photo.
6. For a removal, call the route for a user who holds a photo. The route answers 200 with the message `Your profile photo is deleted.`, the profile read shows no photo, and the activity log holds one `userPhotoProfileDeleted` entry. A second call answers 200 and adds no entry.

## Related tasks

- [Queue Guide][ref-doc-guide-queue]: add the job that deletes an object
- [Status Code Guide][ref-doc-guide-status-code]: add the exception a confirm step throws
- [API Documentation Guide][ref-doc-guide-api-documentation]: describe the route

<!-- REFERENCES -->

[ref-doc-concept-file-upload]: ../concepts/file-upload.md
[ref-doc-reference-file-upload]: ../reference/file-upload.md
[ref-doc-reference-activity-log]: ../reference/activity-log.md
[ref-doc-dependencies-aws]: ../concepts/dependencies.md#required-aws-s3-and-ses
[ref-doc-concept-notification]: ../concepts/notification.md
[ref-doc-production-s3]: ../production.md#s3-buckets
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-queue]: queue.md
[ref-doc-guide-module]: module.md
[ref-doc-guide-status-code]: status-code.md
[ref-doc-guide-api-documentation]: api-documentation.md
[ref-doc-reference-http-contract]: ../reference/http-contract.md
