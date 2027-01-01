---
paths:
    - 'src/common/file/**'
    - 'src/common/storage/**'
    - 'src/common/response/interceptors/response.file.interceptor.ts'
    - 'src/modules/user/**'
    - 'src/modules/term-policy/**'
---

# File: upload, CSV import, export, stored assets

`FileService` and `StorageObjectService` are the kit; a feature never re-implements them, and a stored file goes through `StorageObjectService` only, never a disk or a provider client a feature holds. Procedure: `.claude/skills/ack-build/references/add-upload.md`. The bucket is unversioned: a delete or a listing carries no `VersionId` and lists no versions, and old objects a versioned bucket keeps are no finding.

## Uploads

- Presign is the only upload path: the browser PUTs straight to the bucket; the API signs and never proxies bytes.
- The extension allow-list is `EnumFileExtension` (`src/common/file/enums/file.enum.ts`). The shared confirm (Stored assets) checks the stored bytes through `FileService.isContentOfExtension`: a sniffed type passes only when it belongs to the declared extension's own signature list in `FileExtensionContract` (`src/common/file/contracts/file.extension.contract.ts`). `csv` and `hbs` are signature-less: an empty sniff passes for them only, and one with a sniffed binary signature is refused. Adding an uploadable extension adds its row to that contract.
- No scan job, quarantine state, or scanner service exists, an accepted difference from ASVS 5.4.3: the signature check vouches for an upload, and an upload type it cannot vouch for reopens the choice.

## CSV import

1. The admin presigns a CSV key on the private disk and uploads the file.
2. The import route takes the key. The request reads the file once and checks key ownership, real size, content, parsing (`FileService.readCsv`), row cap, and row schema before the transaction opens.
3. One transaction holds the import job and the delete row of the CSV.

Every row is validated against a request schema (`dto.md`), and every failure is collected into one `FileImportException` carrying `{ row, errors }[]`, never the first alone; it answers 422 through `AppValidationImportFilter` (`filter.md`). `file.maxDataImport` is the row cap, overridden per module (`user.maxDataImport`); exceeding it throws `FileExceedMaxDataImportException`.

## CSV and PDF export

`file.maxDataExport` is the row cap, overridden per module (`user.maxDataExport`).

- An export a job produces writes its file to the private disk under `<storage.temporaryPath>/exports/`, in a folder named by the module's plural kebab-case noun as its other storage paths use it (`exports/users/`, `user.export.pathPattern`). The deployment's lifecycle rule deletes everything under `<storage.temporaryPath>/`; no code sets that rule, and no delete job runs per file.
- The download link is valid for `user.export.signedDownloadExpiresInMs` and downloads as `user.export.filename`. It is encrypted in the notification payload (`effects.md`, Payloads) and sent by email only: never a short-lived link, and no status route serves it.
- The request counts and throws `FileExceedMaxDataExportException` above the module's cap (`UserImportService.assertExportByAdminWithinCap`); the job reads at the cap and throws nothing (`UserImportService.exportByAdmin`).
- A file a request answers carries `@ResponseFile({ maxDataExportConfigKey })`, which applies the mixin `ResponseFileInterceptor` (`src/common/response/interceptors/response.file.interceptor.ts`). A CSV whose `FileService.readCsv` row count exceeds the cap throws `FileExceedMaxDataExportException`, and a PDF counts no rows. `file.maxSizeExportInBytes` is checked next, `FileExceedMaxSizeExportException` on the finished buffer. `Content-Disposition` is built through `FileService.sanitizeFilename` (`src/common/file/services/file.service.ts`) and `encodeURIComponent`, never interpolated.

## Stored assets

- A stored file is its `disk`, `key`, `contentType`, `size`, and `etag`. Its URL is built on read; no URL or signed link is stored.
- `EnumStorageDisk` (`public` / `private`) is a required argument wherever a kit method reaches a bucket; when in doubt, `private`.
- Each upload, import, and export flow holds its own key pattern and link lifetime, and an upload or import its size cap, in its module's config (`user.photoScopePrefixPattern`, `user.photoMaxSizeInBytes`, `user.photoSignedUploadExpiresInMs`); the kit holds no default lifetime, and the caller passes one on every signature.
- A signature is a credential (`security.md`): one a request returns travels in the response and nowhere else, with a short expiry.
- A signed upload locks the content type and the exact length: the client sends the returned headers unchanged.
- A link's lifetime on the wire is `expiresInMs`, never the library's `expiresAt`.
- Photo, term-policy content, and CSV import share one confirm, `StorageObjectService.confirm`, each passing its own size cap and mapping a refusal to its own exceptions.
- The service that saves a key reads the object's real size and content through that confirm before any business write, never a size the request states; a confirm body carries no `size` field.
- An object refused for its size or its content, public or private, gets its delete row (Deletes), then the module's refusal throws (`UserProfileService.checkPhotoProfile`, then `deleteRejectedPhotoInTx` in `UserUpdatePhotoProfileUseCase`).
- A confirm of several objects (`TermPolicyService.prepareCreateByAdmin` in `TermPolicyCreateByAdminUseCase`) reads every object before it throws, and deletes the refused objects only.

## Deletes

A stored-object delete is a side effect: an outbox row of the module owning the object, added in the database write's transaction, or in one holding the add alone when no write happens (an object refused after its key check) (`effects.md`, Writing). A `missing` verdict adds no delete row: no object exists.

- Deleted this way: a replaced or deleted term-policy content object, a user's profile photo once a new one replaces it or the user removes it, and the import CSV (`deleteImport`) once its import job is queued, or when the import is refused after the key check: size, content, parsing, row cap, row schema, or an email or username it cannot take. A key outside the admin's own import prefix is refused with no delete row.
- Saving a profile photo key outside the user's own prefix (`user.photoScopePrefixPattern`) is rejected with 400 (`UserPhotoKeyInvalidException`); the replace, the removal, and the self-deletion add a photo delete only for a key `UserProfileService.isPhotoProfileKeyOwned` (`src/modules/user/services/user.profile.service.ts`) accepts.
- Removing a profile photo the user does not have answers 200 and writes nothing.

## Endpoints and buckets

- `STORAGE_ENDPOINT` and `AWS_SES_ENDPOINT` (`src/app/dtos/app.env.dto.ts`) point the clients elsewhere. A set `STORAGE_ENDPOINT` means path-style addressing, with no key of its own.
- A public URL comes from `STORAGE_PUBLIC_BASE_URL`.
- Bucket policy, CORS, encryption, and lifecycle are the deployment's: no code sets them.
