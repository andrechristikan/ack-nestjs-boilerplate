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
- [Status Codes Reference][ref-doc-reference-status-codes-file]: the numeric code and message of each file error
- [Configuration Reference][ref-doc-reference-configuration-file]: the `file` and `aws` keys
- [Middleware Reference][ref-doc-reference-middleware-upload]: the upload interceptors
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
| Bytes read to sniff a type | 4100 | `FileSniffSizeInBytes` | constant | the `getItemBytes` read of a presigned confirm step |
| Upload request timeout | `1m` | `RequestUploadTimeout` | constant | `@RequestTimeout(RequestUploadTimeout)` on the route |
| Rows in one CSV import | 100 | `file.maxDataImport` | config key | `FileCsvValidationPipe`, or the key the route passes as `maxDataImportConfigKey` |
| Rows in one CSV export | 1000 | `file.maxDataExport` | config key | `ResponseFileInterceptor`, or the key the route passes to `ResponseFile` as `maxDataExportConfigKey` |
| Size of an export response | 2 MB | `file.maxSizeExportInBytes` | config key | `ResponseFileInterceptor` |
| Rows validated per batch, concurrently | 10 | `file.importValidationConcurrency` | config key | `FileCsvValidationPipe` |
| Rows in a user import | 50 | `user.maxDataImport` | config key | `FileCsvValidationPipe` on the user import route |
| Rows in a user export | 5000 | `user.maxDataExport` | config key | `UserImportService` |
| Size of a profile photo | 2 MB | `user.photo.maxSizeInBytes` | config key | `UserProfileService` |
| Size of a term-policy content file | 10 MB | `termPolicy.content.maxSizeInBytes` | config key | `TermPolicyUtil.isContentSizeAllowed` |
| Lifetime of the user export download link | 24 hours | `user.export.presignExpiresInSeconds` | config key | `UserProcessExportByAdminUseCase` |
| Presign lifetime | 30 minutes | `aws.s3.presignExpiresInSeconds` | config key | `AwsS3Service` presign methods |
| Export object lifetime under `temporary/` | 1 day | `aws.s3.temporaryExpiresInDays` | config key | the bucket lifecycle rule |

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

`presignPutItem`, `presignPutItemPart`, and `presignGetItem` return their presign shape, and `mapPresign` makes no S3 call. Every method below throws `AwsS3KeyInvalidException` for a key that starts with `/`.

| Method | Takes | Options | Result |
| --- | --- | --- | --- |
| `presignPutItem` | `{ key, size }` | `{ access, forceUpdate?, expiresInSeconds? }` | `IAwsS3Presign` |
| `presignPutItemPart` | `{ key, size, uploadId, partNumber }` | `{ access, expiresInSeconds? }` | `IAwsS3PresignPart` |
| `presignGetItem` | `key` | `{ access, expiresInSeconds? }` | `IAwsS3Presign` |
| `mapPresign` | `{ key, size }` | `{ access }` | `IAwsS3`, the stored-object shape, built with no S3 call |

- `access` is a required `EnumAwsS3Accessibility`, `public` or `private`.
- `expiresInSeconds` defaults to `aws.s3.presignExpiresInSeconds`.
- The signed content type is the MIME type of the key's extension, or `application/octet-stream` when the extension has none.
- `presignPutItem` signs `content-type`, `content-length`, and `host`, so the client PUTs with `content-type` set to the returned `mime` and no other signed header. It throws `AwsS3ObjectExistException` when the object exists, unless `forceUpdate` is `true`.
- Encryption at rest is the bucket default (SSE-S3). `AwsS3Service.putItem` stores the object with `ContentType` set to the mime of the key, `ServerSideEncryption` `AES256`, and `ChecksumAlgorithm` `SHA256`, and throws `AwsS3FileRequiredException` for a call with no file buffer.
- The `S3Client` takes `requestChecksumCalculation: 'WHEN_REQUIRED'`, so a presigned PUT carries no checksum.
- `presignPutItemPart` signs one part of a multipart upload that `createMultiPart` started, and signs `host` only.
- The multipart methods (`createMultiPart`, `putItemMultiPart`, `presignPutItemPart`, `completeMultipart`, `abortMultipart`) declare no checksum algorithm, so S3 attaches its default checksum: algorithm `CRC64NVME`, reported as the `ChecksumCRC64NVME` field with `ChecksumType` `FULL_OBJECT`. No feature calls them.

`IAwsS3Presign` fields: `key`, `mime`, `extension`, `presignUrl`, and `expiresInSeconds`. `presignUrl` is a PUT URL from `presignPutItem` and a GET URL from `presignGetItem`; an upload sends `mime`, unchanged, as the `Content-Type` header of the PUT. `AwsS3PresignResponseSchema` (`src/common/aws/dtos/response/aws.s3-presign.response.dto.ts`) is the response shape of an upload presign and of a read presign; `AwsS3PresignPartResponseSchema` inherits its fields. `IAwsS3PresignPart` adds `partNumber` and `size`.

`IAwsS3` fields: `bucket`, `key`, `mime`, `extension`, `access`, `size`, `completedUrl`, and `cdnUrl` (`null` for a bucket with no CDN). `IAwsS3Item` extends it with `data`, the object body as a `Buffer`.

The request schemas are in `src/common/aws/dtos/request/`:

| Schema | Field | Rule |
| --- | --- | --- |
| `AwsS3PresignRequestSchema` | `key` | 1 to 1024 characters matching `AwsS3ObjectKeyRegex`: letters, digits, `.`, `_`, `/`, `-`, no leading `/`, no `//`, no `..` |
| `AwsS3PresignRequestSchema` | `size` | an integer of at least 1, in bytes: the size of the whole object for `presignPutItem`, the signed `ContentLength` |
| `AwsS3PresignPartRequestSchema` | `key`, `size` | the same rule, with `size` the size of the part |
| `AwsS3PresignPartRequestSchema` | `partNumber` | an integer from 1 to `AwsS3MaxPartNumber` (10000) |
| `AwsS3PresignPartRequestSchema` | `uploadId` | 1 to 1024 characters |

Other `AwsS3Service` methods a flow uses: `putItem({ key, size, file }, { access, forceUpdate? })`, `checkItem(key, { access })`, which returns the `IAwsS3` of the object (`size` is its `ContentLength`) or `null` when the object is missing, `getItem(key, { access })`, which returns an `IAwsS3Item` or `null`, `getItemBytes(key, bytes, { access })`, which returns the first bytes as a `Buffer` or `null`, `checkBucket({ access })`, which returns `false` for a missing bucket, `deleteItem(key, { access })`, `copyItem(source, destination, { accessFrom, accessTo })`, which returns the `IAwsS3` of the copy, and the multipart methods `createMultiPart`, `putItemMultiPart`, `completeMultipart`, and `abortMultipart`.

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

The file kit's and the S3 adapter's exceptions all extend `AppBaseException`. The number and the message of each are in [Status Codes Reference][ref-doc-reference-status-codes-file] for the `file` exceptions and [Status Codes Reference][ref-doc-reference-status-codes-aws] for the `Aws*` ones.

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
| `AwsS3ObjectExistException` | 409 | `presignPutItem`, `putItem`, or `createMultiPart` without `forceUpdate` |
| `AwsS3KeyInvalidException` | 500 | an `AwsS3Service` method given a key with a leading `/`, or `putItem` given a key holding `..` or `//` |
| `AwsS3FileRequiredException` | 500 | `putItem` given no file buffer |
| `AwsS3MaxPartNumberExceededException` | 500 | `createMultiPart` given a `maxPartNumber` above 10000 |
| `AwsS3IterationLimitExceededException` | 500 | `deleteDir` past `aws.s3.deleteDirMaxIterations` rounds |
| `AwsUnavailableException` | 503 | an S3 or SES server or network fault |
| `AppUnknownException` | 500 | an S3 or SES client fault (`$fault: 'client'`) that is not a method's not-found answer |

<!-- REFERENCES -->

[ref-doc-concept-file-upload]: ../concepts/file-upload.md
[ref-doc-guide-file-upload]: ../guides/file-upload.md
[ref-doc-reference-status-codes-file]: status-codes.md#file
[ref-doc-reference-status-codes-aws]: status-codes.md#aws
[ref-doc-reference-configuration-file]: configuration.md#file
[ref-doc-reference-configuration-user]: configuration.md#user
[ref-doc-reference-middleware-upload]: middleware.md#upload-interceptors
[ref-doc-reference-activity-log]: activity-log.md
