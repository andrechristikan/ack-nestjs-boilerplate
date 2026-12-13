---
paths:
    - '**/repositories/**'
    - 'prisma/**'
    - 'src/common/database/**'
    - '**/constants/**'
---

# Repositories and schema

Who opens a transaction, guarded statements, and retries: `transaction.md`.

## Writes

- The extension stamps `createdBy` / `updatedBy` from the CLS actor (`RequestActorStoreKey`, set by the JWT guards on HTTP only) on `create`, `createMany`, `update`, `updateMany`, `upsert`, filling a top-level payload field the caller left null. A nested write passes its audit values explicitly. A processor, a seed, and a public route have no actor: a row that names a user passes it explicitly; a system row (a nonce, a snapshot, an outbox row) leaves `createdBy` unset. An explicit `createdBy` is the admin on an admin path, the job it queues included, and the user themself on sign-up and social sign-in.
- Prisma on MongoDB matches `field: null` only where `null` is stored, so every create writes `null` into each nullable column a read filters by `null`. A soft-deletable model's live-row read filters `deletedAt: null`.
- `User`, `Workspace`, `Project`, `ApiKey`, and `UserMobileNumber` are soft-deleted. A soft delete with no guard is `client.<model>.softDelete({ where, data? })`, a guarded one a live-row `update()` or `updateMany` (`transaction.md`, Queries) with `deletedAt` and `deletedBy` in `data`; restore is `restore(...)`. Both stamp the audit fields; hard `delete` writes none. Soft-deleting a `Workspace` or `Project` rewrites its slug to `deleted-<id>`, and a `UserMobileNumber` its `number` (`user.deletedMobileNumberPattern`), one statement per row; another many-row delete is one live-row `updateMany` with the same `data`.
- A guarded write, and a write its contract names, catches with `throw this.toException(error);`; a guarded `updateMany` or `deleteMany` keeps its count answer (`SessionRepository.revokeInTx`), and a bulk or unguarded write keeps no catch. Its repository extends `DatabaseRepositoryBase` (`src/common/database/bases/`) and fills `databaseUtil` and `errorContract`: its own `<Module>[<Concern>]DatabaseErrorContract`, else the kit's `DatabaseEmptyErrorContract`.
- A contract (`satisfies IDatabaseErrorContract`) keys an `EnumDatabasePrismaErrorCode` member to an exception class, and `EnumDatabasePrismaErrorCode.uniqueConstraint` to a map from `Prisma.<Model>ScalarFieldEnum.<field>` to a class, over a model the repository writes, a satellite included (`TermPolicyUserAcceptance` in `TermPolicyRepository`). It names a generated field a retry loop acts on (`transaction.md`) or a business answer no fail-fast read gives; any other database error, a race included, is `AppUnknownException`.

## Queries

- A flow is measured by its Prisma calls. A result is fetched by one statement, never by a first query whose rows drive a second: ids then details, a query per row, a little data first and an aggregate after. A parent and its children are one builder call: `include`, a nested `select`, or a relation filter on the model holding the selective predicate. A read over several parents is one statement by `{ in }`, in a job as in a request.
- A repository outside `src/modules/analytic/` uses the Prisma builder; where no single builder call fetches the result, it runs one `aggregateRaw` pipeline (`analytic.md`, One statement): a list cuts its page inside the pipeline, and `<Module><Computation>PipelineSchema` (`dtos/<module>.<computation>-pipeline.dto.ts`) parses the result into its `I*` shape, a parse failure throwing `AppUnknownException`. No `findRaw`, `$queryRaw`, or `$executeRaw`. `$runCommandRaw({ ping: 1 })` belongs to `DatabaseService` and the database health indicator.
- Reads of different subjects stay separate statements, concurrent where independent (`concurrency.md`). A write issues the statements its flow needs; a read that checks its row first, and ids it reads for its `updateMany`, are part of the write. A bulk `createMany` or `updateMany` returns a count; a later step that needs its rows re-reads them.

## Selects

- A model's select map holds its full row (no `select`), at most one `<Model>RefSelect` for internal reads (ids, foreign keys, a few small scalars, never a hash or a secret), and its default response shapes. Every response of the model reads a default shape: a field one response needs joins the default or leaves that response. A list and a detail keep two shapes only where their data differs.
- A read that returns a primitive or an id list takes its field from the model's `RefSelect`.
- A read asking only whether a list relation holds a row includes it with `select: { id: true }, take: 1`, written in its own module's constant where importing the related `RefSelect` would close an import cycle (`RoleWithUserIdInclude`).
- Every select and include is a constant in `<module>.constant.ts`, `satisfies Prisma.<Model>Select` or `Include`; an include whose `where` takes an argument is its repository's private builder method, its fields from the constants. A repository writes no select or include object inline.
- The `User` relation shapes are `UserRefSelect` (a response's user), `UserMemberSelect` (plus `email`), `UserRecipientSelect` (an address to send to), and `UserStateSelect` (a status check). `<Prefix>` is the module-prefixed model name: `<Prefix>WithUserInclude` carries `user` through `UserRefSelect`, or `UserMemberSelect` on a member model; an internal read's `User` include is `<Prefix>WithUser<Shape>Include`, `<Shape>` `State` or `Recipient` (`WorkspaceMemberWithUserStateInclude`, `UserForgotPasswordWithUserRecipientInclude`).

## Schema

Match the existing models: `id String @id @default(auto()) @map("_id") @db.ObjectId`; `createdAt createdBy` on every model; `updatedAt updatedBy` with `@updatedAt` on a model whose rows are updated, a one-time token marked on use included; `deletedAt deletedBy` on a soft-deletable model; a row only created and hard-deleted (a link, a nonce, a log or history row) carries `createdAt createdBy` alone; `@@map("<PluralPascalCase>")`; relation scalars `String @db.ObjectId`, and every `@db.ObjectId` field but `id` and the audit fields is one, carrying its `@relation`; an embedded shape is a composite `type`; an enum is `Enum<Module><Concept>` with camelCase members, imported from `@generated/prisma-client/client`; every index for a query that exists, and none on a relation scalar no query filters on. A schema edit's hand-back names the index the query needs. A persisted enum value or column rename changes the schema and every call site together.

- The file holds every `model`, then every `enum`, then every composite `type`.
- A model runs in four blocks, one blank line between them: its own fields, `id` first, relation scalars and composite `type` fields included; the audit pairs it carries, `createdAt createdBy`, `updatedAt updatedBy`, `deletedAt deletedBy`, in that order; its `@relation` fields, every singular one (optional or not) before every list; its `@@unique` lines, then its `@@index` lines, then its `@@map`. A block the model lacks is left out with its blank line. Inside a block, and among the models, enums, and types, the existing order stays.
- Every relation is named on both sides and declares `onUpdate: Restrict` and an `onDelete`, never `NoAction`: toward a parent the code hard-deletes (`Role`, a `TermPolicy` draft), the action it means (`Cascade` for children going with it, `SetNull` for a child outliving it, `Restrict` where a guard refuses a parent with children); toward any other parent `Restrict`, `User.lastWorkspace` aside (`SetNull`: a preference pointer the `workspace` seed's `remove()` clears, which `Restrict` would refuse).
- A generated value that references no row (a batch id, a claim nonce) is a plain `String` with no `@db.ObjectId`, and no model is added only to give it a relation.
- A `Json` or `Json[]` field holds a free-form payload only and is named `metadata` or `data`, never `meta`; a payload with a fixed shape is plain fields or a composite `type`.
- Workspace settings are groups the application defines, each of one or more setting keys. A group is one typed model with one row per workspace and one column per setting key, never one row per key, created by each use case that creates the workspace and changed only by the group's update; a write-only field is one ciphertext column, `null` when unset (`WorkspaceAiSetting`, the first group).

- A row the application stops reading past its `expiredAt` is hard-deleted by its owning repository's `deleteExpiredBefore(threshold)`, never soft-deleted, scrubbed, or expired through a TTL index; its history lives in `ActivityLog`, and its model carries `@@index(fields: [expiredAt])`. `AuthSocialNonce` is swept on issue (`login.md`).
