---
title: File Upload Reference
description: The allowed extensions, limits, FileService and ObjectStorageService members, presign shapes, import and removal members, and file and storage errors.
---

# File Upload Reference

This page lists the facts of the file kit and the storage kit, for a developer who looks up an extension, a limit, a service member, a presign shape, a profile photo removal member, or an error.

## Table of Contents

- [Related Documents](#related-documents)
- [Extensions and media types](#extensions-and-media-types)
- [Limits](#limits)
- [FileService](#fileservice)
- [Presign](#presign)
- [ObjectStorageService](#objectstorageservice)
- [Confirm verdict](#confirm-verdict)
- [CSV import](#csv-import)
- [Profile photo removal](#profile-photo-removal)
- [Errors](#errors)

## Related Documents

- [File Upload][ref-doc-concept-file-upload]: how the presign flow, the confirm step, and the CSV import work
- [File Upload Guide][ref-doc-guide-file-upload]: add a presigned upload, an import, or an export
- [Status Codes][ref-doc-reference-status-codes-file]: the numeric code and message of each file error
- [Configuration Reference][ref-doc-reference-configuration-file]: the `file` and `storage` keys
- [Activity Log Reference][ref-doc-reference-activity-log]: the `userPhotoProfileDeleted` action a removal of a held photo writes

## Extensions and media types

`EnumFileExtension` is the union of five per-kind enums. `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`) is the one media-type map: each row holds the `mediaType` (`EnumFileMediaType`), the `signatures` that `file-type` may report for the extension, and `isText`. `FileService.isContentOfExtension` reads the row.

| Extension | Kind enum | Media type | Signatures | Text |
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

## Limits

| Limit | Value | Source | Kind | Applied by |
| --- | --- | --- | --- | --- |
| Bytes read to sniff a type | 4100 | `FileSniffSizeInBytes` | constant | `ObjectStorageService.confirm` for a binary extension |
| Size of an `application/octet-stream` body | 10 MiB | `FileSizeInBytes` | constant | the request body parser |
| Upload request timeout | `1m` | `RequestUploadTimeout` | constant | the `PUT` routes of `StorageLocalController` |
| Maximum length of a storage key | 1024 characters | `StorageObjectKeyMaxLength` | constant | the key validation of every `ObjectStorageService` call |
| Minimum multipart part size | 5 MiB | `StorageMultipartMinPartSizeInBytes` | constant | `ObjectStorageService` multipart methods, on the declared `partSize`; the last part holds the remainder and is exempt |
| Parts in one multipart upload | 10000 | `StorageMultipartMaxPartCount` | constant | `ObjectStorageService` multipart methods |
| Rows in one CSV export response | 1000 | `file.maxDataExport` | config key | `ResponseFileInterceptor`, or the key the route passes to `ResponseFile` as `maxDataExportConfigKey` |
| Size of an export response | 2 MiB | `file.maxSizeExportInBytes` | config key | `ResponseFileInterceptor` |
| Rows validated per batch, concurrently | 10 | `file.importValidationConcurrency` | config key | `FileService.validateCsvRows` |
| Rows in a user import | 50 | `user.maxDataImport` | config key | `UserImportService.readImportRows` |
| Size of a user import CSV | 10 MiB | `user.import.maxSizeInBytes` | config key | `UserImportService` |
| Rows in a user export | 5000 | `user.maxDataExport` | config key | `UserImportService` |
| Size of a profile photo | 2 MiB | `user.photo.maxSizeInBytes` | config key | `UserProfileService` |
| Size of a term-policy content file | 10 MiB | `termPolicy.content.maxSizeInBytes` | config key | `TermPolicyContentService` |
| Signed upload lifetime | 2 minutes | `storage.signedUpload.expiresInMs` | config key | `ObjectStorageService.createSignedUpload` |
| Signed download lifetime | 5 minutes | `storage.signedDownload.expiresInMs` | config key | `ObjectStorageService.signedDownload` |
| Storage probe timeout | 3 seconds | `storage.probeTimeoutInMs` | config key | `ObjectStorageService.probe` |
| Export download link lifetime | 24 hours | `user.export.signedDownloadExpiresInMs` | config key | `UserProcessExportByAdminUseCase` |
| Temporary folder | `temporary` | `storage.temporaryPath` | config key | `user.export.pathPattern` and `user.import.scopePrefixPattern` |

## FileService

`FileModule.forRoot()` is `@Global()` and exports `FileService`, so a feature injects it with no import.

| Method | Takes | Returns |
| --- | --- | --- |
| `readCsv(file)` | `file`, the CSV text as a string | the rows as objects, with `;` as delimiter and the first line as header, empty lines skipped, and an empty cell turned into `null` |
| `writeCsv(rows)` | an array of objects | the CSV text with `;` as delimiter and formula cells escaped |
| `validateCsvRows(rows, schema, maxRows)` | the parsed rows, a standard-schema zod schema, and the row cap | the validated rows. It throws `FileRequiredExtractFirstException` for no rows, `FileExceedMaxDataImportException` over `maxRows`, and one `FileImportException` with every failing row |
| `createRandomFilename({ prefix?, path?, extension, randomLength? })` | the parts of a name, `extension` an `EnumFileExtension` | `<path>/<prefix>-<random>.<extension>` with no leading slash, the extension lower-cased, the random part 10 characters by default. A part left out drops its segment: with no `path` and no `prefix` the result is `<random>.<extension>` |
| `extractExtensionFromFilename(filename)` | a file name | the lower-case text after the last dot |
| `extractFilenameFromPath(filePath)` | a path | the last segment |
| `sanitizeFilename(filename)` | a file name | the trimmed name without non-printable characters (`FileNonPrintableRegex`), double quotes, slashes, and backslashes (`FileUnsafeFilenameCharRegex`) |
| `sniffExtensionFromBuffer(buffer)` | the bytes | the extension `file-type` detects, or `null` |
| `isContentOfExtension(body, extension)` | the bytes and an `EnumFileExtension` | `true` for a binary row when the sniffed type is in its signatures, and for a text row when `body` is valid UTF-8 as a whole, holds no NUL byte, and sniffs nothing; otherwise `false` |

- `FileImportException` carries `errors`, a list of `{ row, errors }`: `row` is the zero-based index among the data rows, so the first row under the header is `0`, and `errors` holds the row's issues.
- `validateCsvRows` validates the rows in batches of `file.importValidationConcurrency`: the batches run in turn and the rows of one batch run concurrently.

## Presign

The schemas under `src/common/storage/dtos/` describe the provider-neutral wire shapes.

| Shape | Fields |
| --- | --- |
| Signed upload request | `size`, the exact size in bytes; a feature adds the fields it needs, such as the photo's `extension` |
| Signed upload response | `key`, `url`, `method: PUT`, `headers`, `expiresAt` |
| Completion request | `key` |
| Asset response | `key`, `contentType`, `size`, `url` (null for private assets) |
| Signed download response | `url`, `expiresAt` |

The storage shapes are in `src/common/storage/interfaces/storage.interface.ts`:

- A reference (`IStoredAssetReference`) is `{ disk, key }`, with `disk` an `EnumStorageDisk` (`public` or `private`). Provider buckets and credentials remain configuration.
- A stored asset (`IStoredAsset`) is a reference plus `contentType`, `size`, and `etag` (`string` or `null`). Features persist these five fields.
- A target (`IStorageTarget`) is `{ disk, scopePrefix }`: the disk to write to and the prefix under which the kit generates the key.
- A key has 1 to 1024 characters (`StorageObjectKeyMaxLength`) drawn from letters, digits, `_`, `.`, `/`, and `-`, with no leading or trailing slash, empty segment, or `.` or `..` path segment.

## ObjectStorageService

`ObjectStorageService` is exported by the `@Global()` `StorageMainModule`.

| Member | Takes | Returns |
| --- | --- | --- |
| `createSignedUpload({ disk, scopePrefix }, { extension, size })` | the target and the extension and size | the signed upload response, the key generated under the prefix |
| `confirm(asset, extension, maxSizeInBytes)` | the `{ disk, key }` reference, an `EnumFileExtension`, and the size cap | an `IStorageConfirm` verdict |
| `stat(asset)` | the reference | the stored asset, or `null` for a missing object |
| `readBytes(asset, length)` | the reference and a byte count | the leading bytes, or `null` for a missing object |
| `signedDownload(asset, options?)` | the reference and the library's `StorageSignedUrlRequest` | `{ url, expiresAt }`. The adapter signs the link locally and makes no provider call, so it never answers 503 |
| `write(asset, body, contentType)` | the reference, the bytes, and the content type | the stored asset |
| `store(target, body, extension)` | the target, the bytes, and an `EnumFileExtension` | the stored asset under a generated key; a failed write deletes the key |
| `copy(asset, disk)` | a stored asset and the target disk | the stored asset on the other disk, or `null` for a missing source |
| `delete(asset)` | the reference | nothing |
| `deleteQuietly(asset)` | the reference | nothing; a failure is logged |
| `toAssetResponse(asset)` | a stored asset, or `null` | the asset response, or `null`; a public asset carries its public URL |
| `probe(disk)` | the disk | nothing; it throws `StorageServiceUnavailableException` after `storage.probeTimeoutInMs` (3 seconds) |
| `servePublic`, `serveSigned`, `receiveSigned` | the request and response | the local driver's serve and receive calls, used by `StorageLocalController` |

The multipart members take an `IStorageMultipartDeclaration` (`extension`, `totalSize`, `partSize`) and throw `StorageMultipartUnsupportedException` on a local disk.

| Member | Takes | Returns |
| --- | --- | --- |
| `startMultipartUpload(target, declaration)` | the target and the declaration | `{ key, uploadId }` |
| `signMultipartPart(asset, uploadId, partNumber, declaration)` | the reference, the upload id, a part number from 1 to the part count, and the declaration | the signed upload response for the part, its length fixed by the declaration: `partSize` for every part but the last, and the remainder of `totalSize` for the last |
| `listMultipartParts(asset, uploadId)` | the reference and the upload id | the stored parts (`partNumber`, `etag`, `size`), or `null` when the upload is gone |
| `completeMultipartUpload(asset, uploadId, declaration, maxSizeInBytes)` | the reference, the upload id, the declaration, and the size cap | the `confirm` verdict, `missing` when the upload is gone; a part layout that differs from the declaration throws `StorageMultipartPartsInvalidException` |
| `abortMultipartUpload(asset, uploadId)` | the reference and the upload id | nothing |

## Confirm verdict

`IStorageConfirm` is either `confirmed` or a refusal. A feature maps each refusal to its own exception and `confirm` throws no feature exception.

| Status | Meaning | Carries |
| --- | --- | --- |
| `confirmed` | the object exists, is within the cap, and its content matches the extension | the stored asset, and `body`, a `Buffer` for a text extension and `null` otherwise |
| `missing` | no object at the key | nothing |
| `empty` | the object holds zero bytes | nothing |
| `tooLarge` | the real size is over `maxSizeInBytes` | nothing |
| `invalidContent` | `FileService.isContentOfExtension` answered `false` | nothing |

## CSV import

| Member | Takes | Returns | Effect |
| --- | --- | --- | --- |
| `UserImportService.generateImportPresign` | the JWT context and `{ size }` | the signed upload response | throws `UserImportSizeExceededException` over `user.import.maxSizeInBytes`; signs a `csv` upload on the private disk under `user.import.scopePrefixPattern` |
| `UserImportService.checkImport` | the JWT context and `{ key }` | the `confirm` verdict | throws `UserImportKeyInvalidException` for a key outside the admin's import prefix; confirms the CSV |
| `UserImportService.assertImportConfirmed` | a verdict | the confirmed verdict | throws the import exception of a refusal |
| `UserImportService.readImportRows` | the confirmed `body` | the validated rows | parses with `FileService.readCsv`, validates with `FileService.validateCsvRows` |
| `UserImportService.deleteRejectedImportInTx` | `tx`, the JWT context, the reference | nothing | adds the `deleteImport` outbox row |
| `UserQueue.deleteImportEffect` | the user id and the reference | the effect on the `user` queue | job `deleteImport`, priority low, no business key, data `{ userId, disk, key }` |
| `UserProcessDeleteImportUseCase.execute` | the job payload | the job message and the key | deletes the object through `UserImportService.deleteImportObject` |

- The import use case adds the `deleteImport` row for every refusal below 500 except an unowned key, and for an accepted import together with the `importByAdmin` job. An outage deletes nothing.

## Profile photo removal

| Member | Takes | Returns | Effect |
| --- | --- | --- | --- |
| `UserDeletePhotoProfileUseCase.execute` | the request, API key, JWT, and user contexts | `{}` with HTTP 200 | for a held photo, runs the one transaction; for no photo, nothing |
| `UserProfileService.clearPhotoProfileInTx` | `tx`, the user id | nothing | sets `photo` to `null` on the user row with `deletedAt: null` |
| `UserProfileService.deleteOwnedPhotoInTx` | `tx`, the user id, a `UserPhoto` or `null` | nothing | adds the `deletePhoto` outbox row when the photo is not `null` and its key starts with the path of `user.photo.scopePrefixPattern`, else adds nothing |
| `UserQueue.deletePhotoEffect` | the user id, a stored asset reference | the effect on the `user` queue | job `deletePhoto`, priority low, no business key, data `{ userId, disk, key }` |
| `UserProcessDeletePhotoUseCase.execute` | the job payload | the job message and the key | deletes the object with `ObjectStorageService.delete` through `UserProfileService.deletePhotoObject` |

- `user.photo.scopePrefixPattern` is a config key with the value `users/{userId}/profile/` ([Configuration Reference][ref-doc-reference-configuration-user]).
- A user with a held photo: `UserDeletePhotoProfileUseCase.execute` opens the one transaction that `clearPhotoProfileInTx` and `deleteOwnedPhotoInTx` join. The same transaction adds the activity action `userPhotoProfileDeleted` as an outbox row, built by `ActivityLogQueue.recordEffect` and added through `OutboxService.addInTx` ([Activity Log Reference][ref-doc-reference-activity-log]).
- A user whose `photo` is `null`: `UserDeletePhotoProfileUseCase.execute` returns before the transaction, so no photo write, no delete row, and no activity entry exist.
- Both cases answer the message `user.deletePhotoProfile`.
- `deleteOwnedPhotoInTx` also serves the photo replacement, through `UserProfileService.replacePhotoProfileInTx` and its `deletePreviousPhotoInTx`, and the self-deletion, through `UserProcessDeleteSelfUseCase`.
- The removal request throws no exception of its own. The storage delete of the job can raise the storage errors the Errors section lists.

## Errors

The file kit's and the storage kit's exceptions all extend `AppBaseException`. The number and the message of each are in [Status Codes][ref-doc-reference-status-codes-file] for the `file` exceptions and [Status Codes][ref-doc-reference-status-codes-storage] for the storage ones.

| Exception | HTTP status | Raised by |
| --- | --- | --- |
| `FileRequiredExtractFirstException` | 422 | `FileService.validateCsvRows` with no rows |
| `FileExceedMaxDataImportException` | 422 | `FileService.validateCsvRows` over its cap |
| `FileImportException` | 422 | `FileService.validateCsvRows`, rendered by `AppValidationImportFilter` |
| `FileExceedMaxDataExportException` | 422 | `ResponseFileInterceptor` for a CSV over its cap, and an export request over the module's cap |
| `FileExceedMaxSizeExportException` | 422 | `ResponseFileInterceptor` for a response over `file.maxSizeExportInBytes` |
| `StorageServiceUnavailableException` | 503 | any `ObjectStorageService` call on a server or network fault, for both disks |
| `StorageKeyInvalidException` | 400 | a key the disk refuses |
| `StorageSizeInvalidException` | 422 | a body length that differs from the signed size, and an invalid multipart total size |
| `StorageSignedRequestInvalidException` | 403 | a signed link that is invalid or expired |
| `StorageMultipartUnsupportedException` | 501 | a multipart member on a local disk |
| `StorageMultipartPartSizeInvalidException` | 422 | a part size below 5 MiB |
| `StorageMultipartPartCountExceededException` | 422 | a declaration that needs more than 10000 parts |
| `StorageMultipartPartNumberInvalidException` | 422 | a part number outside the upload |
| `StorageMultipartPartsInvalidException` | 422 | stored parts that differ from the declaration |
| `UserPhotoKeyInvalidException`, `UserPhotoSizeExceededException`, `UserPhotoContentInvalidException` | 400, 400, 415 | the photo presign and confirm; the content exception answers an empty object and invalid content |
| `UserImportKeyInvalidException`, `UserImportSizeExceededException`, `UserImportContentInvalidException` | 400, 400, 415 | the import presign and confirm; the content exception answers an empty object and invalid content |
| `TermPolicyContentKeyInvalidException`, `TermPolicyContentSizeExceededException` | 400, 400 | the term-policy confirm: a missing object, and an object over the cap |
| `TermPolicyContentEmptyException` | 400 | the term-policy confirm for an empty object, and publishing a policy with no content |
| `TermPolicyContentTypeInvalidException` | 415 | the term-policy confirm for invalid content |

- Any other provider client fault answers `AppUnknownException` (500).

<!-- REFERENCES -->

[ref-doc-concept-file-upload]: ../concepts/file-upload.md
[ref-doc-guide-file-upload]: ../guides/file-upload.md
[ref-doc-reference-status-codes-file]: status-codes.md#file
[ref-doc-reference-status-codes-storage]: status-codes.md#storage
[ref-doc-reference-configuration-file]: configuration.md#file
[ref-doc-reference-configuration-user]: configuration.md#user
[ref-doc-reference-activity-log]: activity-log.md
