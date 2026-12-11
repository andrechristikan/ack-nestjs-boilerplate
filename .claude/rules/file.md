---
paths:
    - 'src/common/file/**'
    - 'src/common/aws/**'
    - 'src/common/storage/**'
    - 'src/modules/user/**'
    - 'src/modules/term-policy/**'
---

# File: upload, CSV import, export, object storage

The file kit (`FileService`, `src/common/file/`) says what a file is: media types, the content check, CSV parsing, and row validation, with no I/O; it imports nothing from the storage kit. `ObjectStorageService` (`src/common/storage/`) holds every object read, write, signature, confirm, and delete; a feature imports no disk or provider SDK. `@nestjs/storage` owns the local and S3-compatible adapters, registered once by `StorageMainModule`. Procedure: `.claude/skills/ack-build/references/add-upload.md`.

## Upload validation

- Presign is the only upload path: the client PUTs to the link `ObjectStorageService.createSignedUpload` returns, and no route carries an upload decorator, interceptor, or pipe.
- A presign names an `EnumFileExtension` member the feature fixes or limits (the photo's `EnumFileExtensionImage`, `hbs` for term-policy content, `csv` for an import) and the declared size, checked against the feature's `InBytes` config key before signing. The signed link locks the extension's media type and that size; the kit generates the key under the feature's scope prefix.
- The browser follows the returned upload method and headers unchanged.
- No scan job, quarantine state, or scanner service exists, an accepted difference from ASVS 5.4.3: the content check vouches for an upload, and an upload type it cannot vouch for reopens the choice.

## CSV import

- The admin presigns the CSV on the private disk under the module's import scope (`user.import.scopePrefixPattern`), then calls the import route with its `key`.
- Before its transaction the request checks, in order: the key lies under the calling admin's import scope; `confirm` passes under the module's import cap (`user.import.maxSizeInBytes`); `FileService.readCsv` parses the confirmed `body`, so the file is read once; the `FileService` row validation passes; the database checks pass.
- The row validation takes the rows, the request schema (`dto.md`), and the module's row cap (`user.maxDataImport`); a caller passing `null` gets `file.maxDataImport`. It collects every row failure into one `FileImportException` carrying `{ row, errors }[]`, never failing fast, and throws `FileExceedMaxDataImportException` above the cap. `FileImportException` answers 422 and is caught by `AppValidationImportFilter` (`filter.md`).
- Every refusal but an unowned key adds the CSV delete in a transaction holding that add alone, then throws; an unowned key deletes nothing, since it may be another admin's file. The accepted import's transaction adds the import job and the CSV delete together.

## CSV and PDF export

`file.maxDataExport` is the row cap, overridden per module (`user.maxDataExport`).

- An export job writes its file to the private disk at the deterministic `user.export.pathPattern` key through `ObjectStorageService.write`; retrying the same outbox row overwrites that key.
- Exports and import CSVs live under `storage.temporaryPath`, in folders named by the module's plural kebab-case noun: each pattern starts with `{temporaryPath}`, filled from `storage.temporaryPath` (`user.export.pathPattern` `{temporaryPath}/exports/users/{outboxId}.csv`, `user.import.scopePrefixPattern` `{temporaryPath}/imports/users/{userId}/`). On `s3` the private bucket's lifecycle rule expires that path; on the local driver nothing expires it. No job deletes an export file, on either driver.
- The request counts and throws `FileExceedMaxDataExportException` above the module's cap (`UserImportService.assertExportByAdminWithinCap`); the job reads at the cap and throws nothing (`UserImportService.exportByAdmin`).
- A file a request answers carries `@ResponseFile({ maxDataExportConfigKey })`, which applies the mixin `ResponseFileInterceptor` (`src/common/response/interceptors/response.file.interceptor.ts`). A CSV whose `FileService.readCsv` row count exceeds the cap throws `FileExceedMaxDataExportException`, and a PDF counts no rows. `file.maxSizeExportInBytes` is checked next, `FileExceedMaxSizeExportException` on the finished buffer. `Content-Disposition` is built through `FileService.sanitizeFilename` (`src/common/file/services/file.service.ts`) and `encodeURIComponent`, never interpolated.

## Stored assets and signed transfers

- Persist logical metadata only: `disk`, `key`, `contentType`, `size`, and nullable `etag`. Resolve an embedded asset with `ObjectStorageService.toAssetResponse`, which returns no `disk`, at its use-case boundary; persist no visibility, bucket, provider URL, CDN URL, or signed link.
- Two disks, `public` and `private`, serve every resource. A feature chooses one through `EnumStorageDisk`, never the adapter.
- Photos upload to the public disk, draft term-policy content to the private disk (publishing it: `role.md`). Term-policy scopes include type, version, and language.
- `EnumFileExtension` (`src/common/file/enums/file.enum.ts`) is the allow-list, and `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`) the one media-type map: each row carries its `mediaType` (`EnumFileMediaType`), its `signatures`, and `isText`. A reader of an extension's media type reads its row; a new uploadable extension adds its member and its row.
- `FileService.isContentOfExtension` is the one content check: a binary row passes when the sniffed type is in its signatures, a text row (`csv`, `hbs`) when the whole body is valid UTF-8, holds no NUL byte, and sniffs no binary signature.
- `ObjectStorageService.confirm(asset, extension, maxSizeInBytes)` is the one confirm, run on a saved key before any business write. It returns a verdict, `IStorageConfirm` (the confirmed asset and `body`, or one refusal of `missing`, `empty`, `tooLarge`, `invalidContent`), and throws no feature exception: it reads the real size through `stat`, refuses a missing, empty, or oversized object before reading a byte, then checks the leading `FileSniffSizeInBytes` bytes, or the whole object for a text type, which it returns as `body`. Photo, term-policy content, and the CSV import call it, each with its own `InBytes` config key, and map each refusal to their own typed exception. A request's claimed size or media type is never trusted.
- A signature is a credential: return it to its caller, redact it from logs and Sentry, and persist no signed URL. Upload signatures live for `storage.signedUpload.expiresInMs`; a private download uses the configured default or its caller's explicit lifetime.
- The export download link is encrypted in the notification payload, delivered by email, and valid for `user.export.signedDownloadExpiresInMs` (`effects.md`, Payloads).

## Object deletes

An object delete caused by a database write is its owning module's outbox effect in the same transaction. An uploaded object refused for size or content gets a delete row in a transaction holding that add alone, then the feature's refusal throws. A failed confirm of several objects confirms all of them and deletes the refused objects only. Replacing or removing a photo or term-policy content deletes its former key through the outbox, never an entire directory or a best-effort sweep. The photo key stays under `UserProfileService.createPhotoScopePrefix`; its ownership check also protects account deletion. The multipart caller aborts a failed upload (`abortMultipartUpload`), and a bucket lifecycle rule aborts one left incomplete.

Saving a profile photo key outside the user's profile path is rejected with 400 (`UserPhotoKeyInvalidException`); the replace, the removal, and the account self-delete add a photo delete only for a key the ownership check accepts. Removing a profile photo the user does not have answers 200 and writes nothing.

## Disk configuration

- `STORAGE_DRIVER` picks the driver per deployment (`config.md`, Files): `s3` puts both disks in S3-compatible buckets, `local` in the `public/` and `private/` folders under `STORAGE_LOCAL_ROOT_PATH`, its links signed with `STORAGE_LOCAL_SIGNING_KEY`. Every feature runs unchanged on either.
- With more than one instance, the deployment mounts the local root on one shared volume every instance reads and writes, so no instance's own disk holds a file another needs.
- The local driver's routes are the one place file bytes cross the API: `StorageLocalController` (`src/common/storage/controllers/storage.local.controller.ts`), listed in `StorageMainModule.forRoot()`'s `controllers`, carries `@ApiExcludeController()`, `@StorageLocalDriverProtected()` (404 unless the driver is `local`), and `@Controller({ path: 'storage', version: VERSION_NEUTRAL })`. Its routes, `GET public/*key`, `GET private`, `GET upload`, `PUT upload`, and `PUT private`, call `ObjectStorageService`'s serve and receive methods. The signature alone authenticates a signed route, with no API key or JWT guard; a bad or expired one answers `StorageSignedRequestInvalidException`. The `PUT` routes skip the body parser and carry `@RequestTimeout(RequestUploadTimeout)` directly above `@Put`.
- Multipart lives in the storage kit and is stateless: no model and no cache entry; the caller passes the same declaration (extension, total size, part size) to each call, and completing runs `confirm`. On a local disk every multipart method throws `StorageMultipartUnsupportedException`.
- The buckets are unversioned: a delete or a listing names no version, and the old versions a versioned bucket keeps are no finding.
- The storage key pair holds only the object actions the app calls on its two buckets. Bucket provisioning, access policies, CORS, encryption, and retention belong to the deployment. SES stays in the AWS kit.
