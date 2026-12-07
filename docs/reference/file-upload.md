---
title: File Upload Reference
description: The upload decorators, validation pipes, allowed extensions, limits, presign options, profile photo removal members, and file errors.
---

# File Upload Reference

This page lists the facts of the file kit, for a developer who looks up a decorator, a pipe, an extension, a limit, a presign option, a profile photo removal member, or an error.

## Table of Contents

- [Related Documents](#related-documents)
- [Decorators](#decorators)
- [Pipes](#pipes)
- [Extensions](#extensions)
- [Limits](#limits)
- [FileService](#fileservice)
- [Presign](#presign)
- [Profile photo removal](#profile-photo-removal)
- [Errors](#errors)

## Related Documents

- [File Upload][ref-doc-concept-file-upload]: how the transports, pipes, and presign flow work
- [File Upload Guide][ref-doc-guide-file-upload]: add an upload, an import, or a presigned upload
- [Status Codes][ref-doc-reference-status-codes-file]: the numeric code and message of each file error
- [Configuration Reference][ref-doc-reference-configuration-file]: the `file` and `storage` keys
- [Middleware][ref-doc-reference-middleware-upload]: the upload interceptors
- [Activity Log Reference][ref-doc-reference-activity-log]: the `userPhotoProfileDeleted` action a removal of a held photo writes

## Decorators

Every decorator applies `ApiConsumes('multipart/form-data')`, a Swagger `ApiBody`, `DocErrors(...FileUploadDocErrors)`, `FileUploadErrorInterceptor`, and a multer interceptor with the limits below. Each is exported from `src/common/file/decorators/file.decorator.ts`. `FileUploadDocErrors` holds seven entries: `extensionInvalid` (415), `required`, `requiredExtractFirst`, `exceedMaxFiles`, `fieldUnexpected`, and `multipartInvalid` (422), and `exceedMaxSizeUpload` (413).

| Decorator | Options | Default field | File limit |
| --- | --- | --- | --- |
| `FileUploadSingle` | `{ field, fileSize }` | `file` | 1 |
| `FileImportSingle` | `{ field, fileSize }`, passed to `FileUploadSingle` | `file` | 1 |
| `FileUploadMultiple` | `{ field, fileSize, maxFiles }` | `files` | `maxFiles`, default `FileMaxMultiple` |
| `FileUploadMultipleFields` | `fields: { field, maxFiles }[]`, then `{ fileSize }` | each field | the sum of the `maxFiles` of every field |

- `fileSize` defaults to `FileSizeInBytes` in every decorator, `FileImportSingle` included: it has no size default of its own.
- `maxFiles` of a `FileUploadMultipleFields` entry is required and has no default.
- `FileImportSingle` adds `FileImportDocErrors`, the entries of `FileImportException` and `FileExceedMaxDataImportException`.
- `FileUploadErrorInterceptor` maps these multer and busboy errors: a file over the size limit becomes `FileExceedMaxSizeUploadException`, a file count over the limit becomes `FileExceedMaxFilesException`, an unexpected field becomes `FileFieldUnexpectedException`, and every other multipart limit or malformed-body error becomes `FileMultipartInvalidException`.
- The request schemas `FileUploadSingleRequestSchema` and `FileUploadMultipleRequestSchema` describe the body for Swagger.

## Pipes

Each pipe is exported from `src/common/file/pipes/`.

| Pipe | Form | Takes | Throws |
| --- | --- | --- | --- |
| `FileRequiredPipe` | `FileRequiredPipe()` | nothing | `FileRequiredException` on an empty value, an empty object, or an empty array |
| `FileExtensionPipe` | `FileExtensionPipe(allowed)` | an `EnumFileExtension[]` | `FileExtensionInvalidException` on a missing name, an extension outside the list, or content that does not match the extension |
| `FileCsvParsePipe` | the class itself | nothing | `FileRequiredException` on an empty buffer, `FileExtensionInvalidException` on a name that is not `.csv` |
| `FileCsvValidationPipe` | `FileCsvValidationPipe(schema, { maxDataImportConfigKey })` | a standard-schema zod schema and an optional config key | `FileRequiredExtractFirstException` with no rows, `FileExceedMaxDataImportException` over the cap, `FileImportException` with every failing row |

- `FileRequiredPipe` and `FileExtensionPipe` share `FileUtil.isEmptyInput` (`src/common/file/utils/file.util.ts`), which `FileModule` provides and exports.
- `FileExtensionPipe` validates every file of a single file, an array, or a `FileUploadMultipleFields` field map (`IFileFieldMap`), and one rejected file rejects the request.
- `FileCsvParsePipe` returns the parsed rows. `FileService.readCsv` reads a `;` delimiter and a header row, skips empty lines, and turns an empty cell into `null`.
- `FileCsvValidationPipe` reads its row cap from `maxDataImportConfigKey`, else `file.maxDataImport`, and validates the rows in batches of `file.importValidationConcurrency`: the batches run in turn and the rows of one batch run concurrently.
- `FileImportException` carries `errors`, a list of `{ row, errors }`: `row` is the zero-based index among the data rows, so the first row under the header is `0`, and `errors` holds the row's issues.

## Extensions

`EnumFileExtension` is the union of five per-kind enums. `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`) lists the signatures `file-type` reports for each extension. A sniffed type passes only when it is in the list, and an empty list means no signature. `FileService.isContentOfExtension` answers `true` when the sniffed type is in the list, or when nothing is sniffed and the list is empty. It answers `false` for a sniffed type outside the list, for nothing sniffed against a non-empty list, and for an extension with no row.

| Extension | Kind enum                   | Accepted signatures |
| --------- | --------------------------- | ------------------- |
| `jpg`     | `EnumFileExtensionImage`    | `jpg`               |
| `jpeg`    | `EnumFileExtensionImage`    | `jpg`               |
| `png`     | `EnumFileExtensionImage`    | `png`               |
| `pdf`     | `EnumFileExtensionDocument` | `pdf`               |
| `csv`     | `EnumFileExtensionDocument` | none                |
| `mpeg`    | `EnumFileExtensionAudio`    | `mp3`               |
| `m4a`     | `EnumFileExtensionAudio`    | `m4a`               |
| `mp3`     | `EnumFileExtensionAudio`    | `mp3`               |
| `mp4`     | `EnumFileExtensionVideo`    | `mp4`               |
| `hbs`     | `EnumFileExtensionTemplate` | none                |

## Limits

| Limit | Value | Source | Kind | Applied by |
| --- | --- | --- | --- | --- |
| Size of one uploaded file | 10 MB | `FileSizeInBytes` | constant | the multer interceptor of each upload decorator |
| Files in one multiple upload | 3 | `FileMaxMultiple` | constant | `FileUploadMultiple`, unless the route passes `maxFiles` |
| Bytes read to sniff a type | 4100 | `FileSniffSizeInBytes` | constant | the `readBytes` read of a presigned confirm step |
| Upload request timeout | `1m` | `RequestUploadTimeout` | constant | `@RequestTimeout(RequestUploadTimeout)` on the route |
| Rows in one CSV import | 100 | `file.maxDataImport` | config key | `FileCsvValidationPipe`, or the key the route passes as `maxDataImportConfigKey` |
| Rows in one CSV export | 1000 | `file.maxDataExport` | config key | `ResponseFileInterceptor`, or the key the route passes to `ResponseFile` as `maxDataExportConfigKey` |
| Size of an export response | 2 MB | `file.maxSizeExportInBytes` | config key | `ResponseFileInterceptor` |
| Rows validated per batch, concurrently | 10 | `file.importValidationConcurrency` | config key | `FileCsvValidationPipe` |
| Rows in a user import | 50 | `user.maxDataImport` | config key | `FileCsvValidationPipe` on the user import route |
| Rows in a user export | 5000 | `user.maxDataExport` | config key | `UserImportService` |
| Size of a profile photo | 2 MB | `user.photo.maxSizeInBytes` | config key | `UserProfileService` |
| Size of a term-policy content file | 10 MB | `termPolicy.content.maxSizeInBytes` | config key | `TermPolicyUtil.isContentSizeAllowed` |
| Signed upload lifetime | 2 minutes | `storage.signedUpload.expiresInMs` | config key | `ObjectStorageService.createSignedUpload` |
| Signed download lifetime | 5 minutes | `storage.signedDownload.expiresInMs` | config key | `ObjectStorageService.signedDownload` |

## FileService

`FileModule.forRoot()` is `@Global()` and exports `FileService` and `FileUtil`, so a feature injects them with no import.

| Method | Takes | Returns |
| --- | --- | --- |
| `readCsv(file)` | `file`, the CSV text as a string | the rows as objects, with `;` as delimiter and the first line as header |
| `writeCsv(rows)` | an array of objects | the CSV text with `;` as delimiter and formula cells escaped |
| `createRandomFilename({ prefix?, path?, extension, randomLength? })` | the parts of a name | `<path>/<prefix>-<random>.<extension>` with no leading slash, the extension lower-cased, the random part 10 characters by default. A part left out drops its segment: with no `path` and no `prefix` the result is `<random>.<extension>` |
| `extractExtensionFromFilename(filename)` | a file name | the lower-case text after the last dot |
| `extractMimeFromFilename(filename)` | a file name | the lower-case MIME type, or `null` with no dot |
| `extractFilenameFromPath(filePath)` | a path | the last segment |
| `sanitizeFilename(filename)` | a file name | the trimmed name without non-printable characters (`FileNonPrintableRegex`), double quotes, slashes, and backslashes (`FileUnsafeFilenameCharRegex`) |
| `sniffExtensionFromBuffer(buffer)` | the bytes | the extension `file-type` detects, or `null` |
| `isContentOfExtension(buffer, extension)` | the bytes and a declared extension | `true` when the sniffed type is in the extension's signature list in `FileExtensionContract`, or when nothing is sniffed and the list is empty; otherwise `false` |

## Presign

The schemas under `src/common/storage/dtos/` describe the provider-neutral wire shapes.

| Shape | Fields |
| --- | --- |
| Signed upload request | `contentType`, `size` |
| Signed upload response | `key`, `url`, `method: PUT`, `headers`, `expiresAt` |
| Completion request | `key` |
| Asset response | `key`, `contentType`, `url` (null for private assets) |
| Signed download response | `url`, `expiresAt` |

`ObjectStorageService` exposes `toAssetResponse`, `createSignedUpload`, `signedDownload`, `stat`, `readBytes`, `write`, `copy`, `store`, `createUploadEngine`, `delete`, `deleteQuietly`, and `probe`. `signedDownload` takes the library's `StorageSignedUrlRequest`, and `write` and `store` take positional arguments (`store(target, body, contentType)`). A reference carries a `disk` (`EnumStorageDisk`: `public` or `private`) and a `key`; provider buckets and credentials remain configuration. Keys have 1–1024 characters drawn from letters, digits, `_`, `.`, `/`, and `-`, with no leading or trailing slash, empty segment, or `.` or `..` path segment.

More `AwsS3Service` methods:

| Method | Takes | Returns |
| --- | --- | --- |
| `getItems(path, { access, continuationToken? })` | a path prefix | the `IAwsS3[]` under it |
| `deleteItems(keys, { access })` | the keys | nothing |
| `deleteDir(path, { access, continuationToken? })` | a path prefix | nothing. It lists and deletes `aws.s3.listMaxKeys` keys per round and throws `AwsS3IterationLimitExceededException` after `aws.s3.deleteDirMaxIterations` rounds |
| `copyItems(sources, destination, { access })` | the `IAwsS3[]` to copy and a destination path | the `IAwsS3[]` of the copies, each read from its source's own `access` |
| `checkConnection()` | nothing | `true` when listing the buckets succeeds, otherwise `false` |

`settingBlockPublicAccessConfiguration`, `settingDisableAclConfiguration`, `settingBucketPolicy`, `settingCorsConfiguration`, and `settingBucketExpiredObjectLifecycle` each take `{ access }` and apply one bucket setting. The `awsS3Config` seed calls them.

## Profile photo removal

| Member | Takes | Returns | Effect |
| --- | --- | --- | --- |
| `UserDeletePhotoProfileUseCase.execute` | the request, API key, JWT, and user contexts | `{}` with HTTP 200 | for a held photo, runs the one transaction; for no photo, nothing |
| `UserProfileService.clearPhotoProfileInTx` | `tx`, the user id | nothing | sets `photo` to `null` on the user row with `deletedAt: null` |
| `UserProfileService.deleteOwnedPhotoInTx` | `tx`, the user id, a `UserPhoto` or `null` | nothing | adds the `deletePhoto` outbox row when the photo is not `null` and its key starts with the path of `user.uploadPhotoProfilePathPattern`, else adds nothing |
| `UserQueue.deletePhotoEffect` | the user id, a `UserPhoto` | the effect on the `user` queue | job `deletePhoto`, priority low, no business key, data `{ userId, key, access }` |
| `UserProcessDeletePhotoUseCase.execute` | the job payload | the job message and the key | deletes the object with `AwsS3Service.deleteItem(key, { access })` through `UserProfileService.deletePhotoObject` |

- `user.uploadPhotoProfilePathPattern` is a config key with the value `users/{userId}/profile` ([Configuration Reference][ref-doc-reference-configuration-user]).
- A user with a held photo: `UserDeletePhotoProfileUseCase.execute` opens the one transaction that `clearPhotoProfileInTx` and `deleteOwnedPhotoInTx` join. The same transaction adds the activity action `userPhotoProfileDeleted` as an outbox row, built by `ActivityLogQueue.recordEffect` and added through `OutboxService.addInTx` ([Activity Log Reference][ref-doc-reference-activity-log]).
- A user whose `photo` is `null`: `UserDeletePhotoProfileUseCase.execute` returns before the transaction, so no photo write, no delete row, and no activity entry exist.
- Both cases answer the message `user.deletePhotoProfile`.
- `deleteOwnedPhotoInTx` also serves the photo replacement, through `UserProfileService.replacePhotoProfileInTx` and its `deletePreviousPhotoInTx`, and the self-deletion, through `UserProcessDeleteSelfUseCase`.
- The removal request throws no exception of its own. The S3 delete of the job can raise the AWS errors the Errors section lists.

## Errors

Storage failures use `StorageKeyInvalidException` (400), `StorageSignedRequestInvalidException` (403), `StorageSizeInvalidException` (422), `StorageObjectNotFoundException` (404), `StorageObjectConflictException` (409), and `StorageServiceUnavailableException` (503), which covers both disks.

The file kit's and the storage adapter's exceptions all extend `AppBaseException`. The number and the message of each are in [Status Codes][ref-doc-reference-status-codes-file] for the `file` exceptions and [Status Codes][ref-doc-reference-status-codes-storage] for the storage ones.

| Exception | HTTP status | Raised by |
| --- | --- | --- |
| `FileRequiredException` | 422 | `FileRequiredPipe`, `FileCsvParsePipe` |
| `FileExtensionInvalidException` | 415 | `FileExtensionPipe`, `FileCsvParsePipe` |
| `FileRequiredExtractFirstException` | 422 | `FileCsvValidationPipe` with no rows |
| `FileExceedMaxDataImportException` | 422 | `FileCsvValidationPipe` over its cap |
| `FileImportException` | 422 | `FileCsvValidationPipe`, rendered by `AppValidationImportFilter` |
| `FileExceedMaxSizeUploadException` | 413 | `FileUploadErrorInterceptor` |
| `FileExceedMaxFilesException` | 422 | `FileUploadErrorInterceptor` |
| `FileFieldUnexpectedException` | 422 | `FileUploadErrorInterceptor` |
| `FileMultipartInvalidException` | 422 | `FileUploadErrorInterceptor` |
| `FileExceedMaxDataExportException` | 422 | `ResponseFileInterceptor` for a CSV over its cap, and an export request over the module's cap |
| `FileExceedMaxSizeExportException` | 422 | `ResponseFileInterceptor` for a response over `file.maxSizeExportInBytes` |

<!-- REFERENCES -->

[ref-doc-concept-file-upload]: ../concepts/file-upload.md
[ref-doc-guide-file-upload]: ../guides/file-upload.md
[ref-doc-reference-status-codes-file]: status-codes.md#file
[ref-doc-reference-status-codes-storage]: status-codes.md#storage
[ref-doc-reference-configuration-file]: configuration.md#file
[ref-doc-reference-configuration-user]: configuration.md#user
[ref-doc-reference-middleware-upload]: middleware.md#upload-interceptors
[ref-doc-reference-activity-log]: activity-log.md
