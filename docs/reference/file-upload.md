---
title: File Upload Reference
description: The allowed extensions, size limits and link lifetimes, FileService and StorageObjectService methods, the wire shapes of a signed upload and a stored asset, the profile photo removal members, and the file and storage errors.
---

# File Upload Reference

This page lists the facts of the file and storage kits, for a developer who looks up an extension, a limit, a link lifetime, a kit method, a wire shape, or an error.

## Table of Contents

- [Related Documents](#related-documents)
- [Extensions](#extensions)
- [Limits](#limits)
- [Link lifetimes and key patterns](#link-lifetimes-and-key-patterns)
- [FileService](#fileservice)
- [StorageObjectService](#storageobjectservice)
- [Wire shapes](#wire-shapes)
- [Profile photo removal](#profile-photo-removal)
- [Errors](#errors)

## Related Documents

- [File Upload][ref-doc-concept-file-upload]: how the presigned flow, the confirm, the import, the export, and the cleanup use these members
- [File Upload Guide][ref-doc-guide-file-upload]: add a presigned upload, an import, an export, or a removal
- [Status Codes Reference][ref-doc-reference-status-codes-file]: the status code and message of each file error
- [Configuration Reference][ref-doc-reference-configuration-file]: the `file`, `storage`, `user`, and `termPolicy` keys
- [Activity Log Reference][ref-doc-reference-activity-log]: the `userPhotoProfileDeleted` action a removal of a held photo writes

## Extensions

`EnumFileExtension` is the union of five per-kind enums. `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`) holds one row per extension: the `mediaType` a signed upload locks, the `signatures` `file-type` may report for the bytes, and `isText`.

| Extension | Kind enum | Media type | Accepted signatures | Text |
| --- | --- | --- | --- | --- |
| `jpg` | `EnumFileExtensionImage` | `image/jpeg` | `jpg` | no |
| `jpeg` | `EnumFileExtensionImage` | `image/jpeg` | `jpg` | no |
| `png` | `EnumFileExtensionImage` | `image/png` | `png` | no |
| `pdf` | `EnumFileExtensionDocument` | `application/pdf` | `pdf` | no |
| `csv` | `EnumFileExtensionDocument` | `text/csv` | none | yes |
| `mpeg` | `EnumFileExtensionAudio` | `audio/mpeg` | `mp3` | no |
| `m4a` | `EnumFileExtensionAudio` | `audio/mp4` | `m4a` | no |
| `mp3` | `EnumFileExtensionAudio` | `audio/mpeg` | `mp3` | no |
| `mp4` | `EnumFileExtensionVideo` | `video/mp4` | `mp4` | no |
| `hbs` | `EnumFileExtensionTemplate` | `text/x-handlebars-template` | none | yes |

- A binary extension passes `FileService.isContentOfExtension` only when the sniffed type is in its signature list, and an object that sniffs no type is refused.
- A text extension passes only when nothing is sniffed and the whole body is valid UTF-8 with no NUL byte.
- An extension with no row cannot be signed, so an uploadable extension needs its member in a kind enum and its row in the contract.

## Limits

The byte values come from `bytes('<n>mb')`, which counts 1024 × 1024 bytes per unit, so `2mb` is 2 MiB.

| Limit | Value | Source | Kind | Applied by |
| --- | --- | --- | --- | --- |
| Bytes read to sniff a binary object | 4100 | `FileSniffSizeInBytes` | constant | `StorageObjectService.confirm` |
| Length of an object key | 1024 characters | `StorageObjectKeyMaxLength` | constant | `StorageObjectKeySchema` |
| Smallest part of a multipart upload but the last | 5 MiB | `StorageMultipartMinPartSizeInBytes` | constant | the multipart methods of `StorageObjectService` |
| Parts in one multipart upload | 10000 | `StorageMultipartMaxPartCount` | constant | the multipart methods of `StorageObjectService` |
| Timeout of one bucket request | 30 seconds | `storage.requestTimeoutInMs` | config key | the bucket clients |
| Attempts of one bucket request | 3 | `storage.maxAttempts` | config key | the bucket clients |
| Timeout of the health probe | 3 seconds | `storage.probeTimeoutInMs` | config key | `StorageObjectService.probe` |
| Rows in one CSV import | 100 | `file.maxDataImport` | config key | `FileService.validateCsvRows`, when the caller passes no cap |
| Rows in one CSV export response | 1000 | `file.maxDataExport` | config key | `ResponseFileInterceptor` of a `@ResponseFile` response only, or the key the route passes as `maxDataExportConfigKey` |
| Size of an export response | 2 MiB | `file.maxSizeExportInBytes` | config key | `ResponseFileInterceptor` of a `@ResponseFile` response only |
| Rows validated per batch, concurrently | 10 | `file.importValidationConcurrency` | config key | `FileService.validateCsvRows` |
| Rows in a user import | 50 | `user.maxDataImport` | config key | `UserImportService.readImportRowsByAdmin` |
| Size of a user import file | 10 MiB | `user.importMaxSizeInBytes` | config key | the import presign and the import confirm |
| Rows in a user export | 5000 | `user.maxDataExport` | config key | the user export job: `UserImportService.assertExportByAdminWithinCap` for the request and `UserImportService.exportByAdmin` for the rows it reads |
| Size of a profile photo | 2 MiB | `user.photoMaxSizeInBytes` | config key | `UserProfileService` presign and confirm |
| Size of a term-policy content file | 10 MiB | `termPolicy.content.maxSizeInBytes` | config key | `TermPolicyContentService` presign and confirm |

## Link lifetimes and key patterns

The kit holds no lifetime of its own. Each flow's config key holds the lifetime listed below, and the flow passes it as `expiresInMs` on every signature.

| Value | Default | Key | Used by |
| --- | --- | --- | --- |
| Signed upload of a profile photo | 2 minutes | `user.photoSignedUploadExpiresInMs` | `UserProfileService.generatePhotoProfilePresign` |
| Signed upload of a user import file | 2 minutes | `user.importSignedUploadExpiresInMs` | `UserImportService.generateImportPresignByAdmin` |
| Signed upload of a term-policy content file | 2 minutes | `termPolicy.content.signedUploadExpiresInMs` | `TermPolicyContentService.generateContentPresignByAdmin` |
| Download link of a user export | 24 hours | `user.export.signedDownloadExpiresInMs` | `UserProcessExportByAdminUseCase` |
| Download link of a term-policy content file | 5 minutes | `termPolicy.content.signedDownloadExpiresInMs` | `TermPolicyContentService.getContentByAdmin` |

| Pattern | Default | Key |
| --- | --- | --- |
| Profile photo prefix | `users/{userId}/profile/` | `user.photoScopePrefixPattern` |
| User import prefix | `{temporaryPath}/imports/users/{userId}/` | `user.importScopePrefixPattern` |
| User export object | `{temporaryPath}/exports/users/{outboxId}.csv` | `user.export.pathPattern` |
| User export download name | `users.csv` | `user.export.filename` |
| Term-policy content path | `term-policies/{type}/v{version}` is the config value, and `TermPolicyUtil.getContentScopePrefix` appends `/{language}/` | `termPolicy.uploadContentPathPattern` |
| Temporary path | `temporary` | `storage.temporaryPath` |

## FileService

`FileModule.forRoot()` is `@Global()` and exports `FileService`, so a feature injects it with no import.

| Method | Takes | Returns |
| --- | --- | --- |
| `readCsv(file)` | the CSV text as a string | the rows as objects, with `;` as the delimiter and the first line as the header. Empty lines are skipped and an empty cell is `null` |
| `writeCsv(rows)` | an array of objects | the CSV text with `;` as the delimiter and formula cells escaped |
| `validateCsvRows(rows, schema, maxRows)` | the parsed rows, a standard-schema zod schema, and a row cap or `null` | the validated rows. A `null` cap reads `file.maxDataImport`. It throws `FileRequiredExtractFirstException` for no rows, `FileExceedMaxDataImportException` over the cap, and one `FileImportException` that holds every failing row |
| `extractExtensionFromFilename(filename)` | a file name | the lower-case text after the last dot |
| `extractFilenameFromPath(filePath)` | a path | the last segment |
| `sanitizeFilename(filename)` | a file name | the trimmed name without non-printable characters (`FileNonPrintableRegex`), double quotes, slashes, and backslashes (`FileUnsafeFilenameCharRegex`) |
| `sniffExtensionFromBuffer(buffer)` | the bytes | the extension `file-type` detects, or `null` |
| `isContentOfExtension(body, extension)` | the bytes and a declared extension | `true` for a text extension whose body sniffs no type, holds no NUL byte, and is valid UTF-8, and for a binary extension whose sniffed type is in its signature list; otherwise `false` |

`FileImportException` carries `errors`, a list of `{ row, errors }`: `row` is the zero-based index among the data rows, so the first row under the header is `0`, and `errors` holds the row's issues.

## StorageObjectService

`StorageModule.forRoot()` is `@Global()` and exports `StorageObjectService` and `StorageErrorUtil`. A bucket method takes an `EnumStorageDisk`, `public` or `private`, in an asset reference `{ disk, key }` or a target `{ disk, scopePrefix }`. `probe(disk)` takes a disk alone, and `copy(asset, disk)` takes a second disk, the one it copies to. A failure of the bucket client becomes a storage exception through `StorageErrorUtil.translate` ([Errors](#errors)).

| Method | Takes | Returns |
| --- | --- | --- |
| `createSignedUpload(target, { extension, size, expiresInMs })` | a target and the upload options | an `IStorageSignedUpload`: the key is `<scopePrefix><objectId>.<extension>`, and the signed `PUT` locks the media type of the extension and the content length `size` |
| `confirm(asset, extension, maxSizeInBytes)` | an asset reference, the declared extension, a size cap | an `IStorageConfirm` verdict ([Confirm verdicts](#confirm-verdicts)) |
| `signedDownload(asset, { expiresInMs, filename? })` | an asset reference and the options | an `IStorageSignedDownload`. A `filename` sets the download name |
| `write(asset, body, contentType)` | an asset reference, a buffer, a media type | the `IStorageAsset` written |
| `store(target, body, extension)` | a target, a buffer, an extension | the `IStorageAsset` written under a generated key in the prefix |
| `stat(asset)` | an asset reference | the `IStorageAsset`, or `null` when no object exists |
| `readBytes(asset, length)` | an asset reference and a byte count | the first `length` bytes as a `Buffer`, or `null` when no object exists |
| `copy(asset, disk)` | an `IStorageAsset` and a target disk | the `IStorageAsset` of the copy at the same key on `disk`, which overwrites any object there, or `null` when the source is missing. The source stays |
| `delete(asset)` | an asset reference | nothing |
| `toAssetView(asset)` | an `IStorageAsset` or `null` | an `IStorageAssetView`, or `null` for `null`. The `url` of a public asset is `STORAGE_PUBLIC_BASE_URL` joined with the key, and `null` for a private asset |
| `probe(disk)` | a disk | nothing. It lists one key within `storage.probeTimeoutInMs` and throws `StorageUnavailableException` when the timeout passes |

The multipart methods exist on `StorageObjectService`, and no route calls them. A declaration is `{ extension, totalSize, partSize }`.

| Method | Takes | Returns |
| --- | --- | --- |
| `startMultipartUpload(target, declaration)` | a target and a declaration | `{ key, uploadId }` |
| `signMultipartPart(asset, uploadId, partNumber, declaration, expiresInMs)` | the upload and the part | an `IStorageSignedUpload` for the part, with the part's exact content length |
| `listMultipartParts(asset, uploadId)` | the upload | the `{ partNumber, etag, size }` list, or `null` when the upload is gone |
| `completeMultipartUpload(asset, uploadId, declaration, maxSizeInBytes)` | the upload, the declaration, a size cap | the `IStorageConfirm` of the completed object, or `missing` when the upload is gone |
| `abortMultipartUpload(asset, uploadId)` | the upload | nothing |

- A declaration needs a `totalSize` that is a positive integer, a `partSize` that is an integer of at least `StorageMultipartMinPartSizeInBytes`, and at most `StorageMultipartMaxPartCount` parts.
- `completeMultipartUpload` lists the parts and requires every part, in order, at the size the declaration implies, or it throws `StorageMultipartPartsInvalidException`.

### Confirm verdicts

`EnumStorageConfirmStatus` holds the verdicts of `confirm`, in the order the checks run:

| Verdict | Meaning |
| --- | --- |
| `missing` | the bucket holds no object at the key, or the multipart upload `completeMultipartUpload` completes is gone |
| `empty` | the object has zero bytes |
| `tooLarge` | the object is larger than `maxSizeInBytes` |
| `invalidContent` | the bytes fail `FileService.isContentOfExtension` |
| `confirmed` | every check passed. The verdict carries `asset` and `body`, the whole object for a text extension and `null` for a binary one |

## Wire shapes

The schemas are in `src/common/storage/dtos/`.

| Schema | Direction | Fields |
| --- | --- | --- |
| `StorageSignedUploadRequestSchema` | request | `size`: an integer of at least 1, the exact size in bytes of the file the client uploads |
| `StorageSignedUploadCompleteRequestSchema` | request | `key`: the key the signed upload returned |
| `StorageSignedUploadResponseSchema` | response | `key`, `url`, `method` (`PUT`), `headers` (a string map the upload request sends unchanged), and `expiresInMs` |
| `StorageSignedDownloadResponseSchema` | response | `url` and `expiresInMs` |
| `StorageAssetResponseSchema` | response | `key`, `contentType`, `size` in bytes, and `url`, which is `null` for a private asset |

- `StorageObjectKeySchema` validates a `key`: 1 to `StorageObjectKeyMaxLength` characters from letters, digits, `.`, `_`, `/`, and `-`, with no leading or trailing `/`, no `//`, and no `.` or `..` segment.
- A stored asset is recorded as `key`, `disk`, `contentType`, `size`, and `etag` (`IStorageAsset`), with no URL.
- `IStorageSignedUpload` is the shape `StorageSignedUploadResponseSchema` answers, `IStorageSignedDownload` the shape `StorageSignedDownloadResponseSchema` answers, and `IStorageAssetView` the shape `StorageAssetResponseSchema` answers.
- The lifetime of a link is `expiresInMs` on the wire.

## Profile photo removal

| Member | Takes | Returns | Effect |
| --- | --- | --- | --- |
| `UserDeletePhotoProfileUseCase.execute` | the request, API key, JWT, and user contexts | `{}` with HTTP 200 | for a held photo, runs the one transaction; for no photo, nothing |
| `UserProfileService.clearPhotoProfileInTx` | `tx`, the user id | nothing | sets `photo` to `null` on the user row with `deletedAt: null` |
| `UserProfileService.deleteOwnedPhotoInTx` | `tx`, the user id, a `UserPhoto` or `null` | nothing | adds the `deletePhoto` outbox row when the photo is not `null` and its key sits under the user's `user.photoScopePrefixPattern` prefix, else adds nothing |
| `UserQueue.deletePhotoEffect` | the user id, an asset reference | the effect on the `user` queue | job `deletePhoto`, priority low, no business key, data `{ userId, disk, key }` |
| `UserProcessDeletePhotoUseCase.execute` | the job payload | the job message and the key | deletes the object with `StorageObjectService.delete` through `UserProfileService.deletePhotoObject` |

- A user with a held photo: `UserDeletePhotoProfileUseCase.execute` opens the one transaction that `clearPhotoProfileInTx` and `deleteOwnedPhotoInTx` join. The same transaction adds the activity action `userPhotoProfileDeleted` as an outbox row, built by `ActivityLogQueue.recordEffect` and added through `OutboxService.addInTx` ([Activity Log Reference][ref-doc-reference-activity-log]).
- A user whose `photo` is `null`: `UserDeletePhotoProfileUseCase.execute` returns before the transaction, so no photo write, no delete row, and no activity entry exist.
- Both cases answer the message `user.deletePhotoProfile`.
- `deleteOwnedPhotoInTx` also serves the photo replacement, through `UserProfileService.replacePhotoProfileInTx` and its `deletePreviousPhotoInTx`, and the self-deletion, through `UserProcessDeleteSelfUseCase`.
- The removal request throws no exception of its own. The bucket delete of the job can raise the storage errors the Errors section lists.

## Errors

Every exception extends `AppBaseException`. The status code and the message of each are in the [Status Codes Reference][ref-doc-reference-status-codes-file] under its module.

| Exception | HTTP status | Raised by |
| --- | --- | --- |
| `FileRequiredExtractFirstException` | 422 | `FileService.validateCsvRows` with no rows |
| `FileExceedMaxDataImportException` | 422 | `FileService.validateCsvRows` over its cap |
| `FileImportException` | 422 | `FileService.validateCsvRows`, rendered by `AppValidationImportFilter` |
| `FileExceedMaxDataExportException` | 422 | `ResponseFileInterceptor` for a CSV over its cap, and an export request over the module's cap |
| `FileExceedMaxSizeExportException` | 422 | `ResponseFileInterceptor` for a response over `file.maxSizeExportInBytes` |
| `StorageUnavailableException` | 503 | a bucket server or network fault, and a probe past its timeout. A throttling answer (`SlowDown`, `Throttling`, `TooManyRequests`) is no outage: it becomes `AppUnknownException` (500) |
| `StorageKeyInvalidException` | 400 | a key the bucket client refuses |
| `StorageSizeInvalidException` | 422 | a body streamed to a bucket whose length differs from the declared content length, which `copy` raises when the source stream's length differs from the size the source reports (`write` declares the buffer's own length), and a multipart `totalSize` that is not a positive integer |
| `StorageMultipartPartSizeInvalidException` | 422 | a declaration whose `partSize` is not an integer or is below the minimum |
| `StorageMultipartPartCountExceededException` | 422 | a declaration that needs more than the maximum parts |
| `StorageMultipartPartNumberInvalidException` | 422 | `signMultipartPart` with a part number outside the declaration |
| `StorageMultipartPartsInvalidException` | 422 | `completeMultipartUpload` with a part layout that differs from the declaration |
| `StorageInitializationFailedException` | none | the boot, when the disk factory cannot build a disk. It extends `AppUnknownException` and carries the raw error |
| `UserPhotoKeyInvalidException` | 400 | the photo confirm for a key outside the user's prefix or with no object |
| `UserPhotoSizeExceededException` | 400 | the photo presign over the cap, and the confirm for a `tooLarge` object |
| `UserPhotoContentInvalidException` | 415 | the photo confirm for an `empty` or `invalidContent` object |
| `UserImportKeyInvalidException` | 400 | the import confirm for a key outside the admin's prefix or with no object |
| `UserImportSizeExceededException` | 400 | the import presign over the cap, and the confirm for a `tooLarge` object |
| `UserImportContentInvalidException` | 415 | the import confirm for an `empty` or `invalidContent` object |
| `UserImportEmailExistException` | 409 | a user import with an email that already exists or repeats in the file |
| `UserImportUsernameExistException` | 409 | a user import with a username that already exists or repeats in the file |
| `UserUsernameContainBadWordException` | 400 | a user import with a username that holds a bad word |
| `TermPolicyContentKeyInvalidException` | 400 | the content confirm for a key outside the policy path or with no object |
| `TermPolicyContentSizeExceededException` | 400 | the content presign over the cap, and the confirm for a `tooLarge` object |
| `TermPolicyContentEmptyException` | 400 | the content confirm for an `empty` object, and a publish of a draft with no content |
| `TermPolicyContentTypeInvalidException` | 415 | the content confirm for an `invalidContent` object |
| `AppUnknownException` | 500 | a bucket client failure that no storage exception covers |

<!-- REFERENCES -->

[ref-doc-concept-file-upload]: ../concepts/file-upload.md
[ref-doc-guide-file-upload]: ../guides/file-upload.md
[ref-doc-reference-status-codes-file]: status-codes.md#file
[ref-doc-reference-configuration-file]: configuration.md#file
[ref-doc-reference-activity-log]: activity-log.md
