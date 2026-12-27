# Add an upload, an import, or an export

Invariants: `.claude/rules/file.md`, read whole before step 1. Reference implementations, both in `src/modules/user/services/`: `UserProfileService` for a signed upload and a saved key, `UserImportService` for a CSV import through presign.

1. A signed upload: the service calls `StorageObjectService.createSignedUpload` with its flow's scope prefix, extension, size, and its own `expiresInMs`. A new uploadable type adds its member to the per-kind enum `EnumFileExtension` spreads (`src/common/file/enums/file.enum.ts`) and its `FileExtensionContract` row.
2. The confirm: the service checks key ownership, calls `StorageObjectService.confirm` with its own size cap, and maps each refusal to its module's exception (`file.md`, Stored assets). A CSV import reads the confirmed body (`file.md`, CSV import).
3. An export is a job: the request counts against the module's cap, and the job writes the file under the module's export folder (`file.md`, CSV and PDF export) and notifies with the link, its lifetime and file name from the flow's config (`add-queue.md`, New job on an existing queue; `add-notification.md`). Reference implementation: `UserProcessExportByAdminUseCase`.
4. Every flow takes the kit DTOs in `src/common/storage/dtos/request/`, names an `EnumStorageDisk` on every kit call, and holds its key pattern and link lifetime, and an upload or import its size cap, in its module's config.
5. A replaced or refused object is deleted through an outbox effect (`file.md`, Deletes; `.claude/rules/effects.md`).

Verify: the unit specs of the use case and the service; a booted call only when the dispatch names it (`.claude/skills/ack-build/references/boot.md`).
