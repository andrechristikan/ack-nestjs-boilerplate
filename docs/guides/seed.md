---
title: Seed Guide
description: Push the schema, run the seeds, reset a local database, add a seed, and remove seeded data.
---

# Seed Guide

This guide shows how to push the Prisma schema to MongoDB and manage the seeds that write the reference rows, for a developer who works against a local database.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Seed a database](#seed-a-database)
    - [Run one seed](#run-one-seed)
    - [Reset a local database](#reset-a-local-database)
    - [Add a seed](#add-a-seed)
    - [Remove seeded data](#remove-seeded-data)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Database Reference][ref-doc-reference-database]: the seeded rows of every seed
- [Database][ref-doc-concept-database]: the client, transactions, and audit stamping a seed uses
- [Commands Reference][ref-doc-reference-commands]: every `db:*` and `migration*` script
- [Production][ref-doc-production-seed]: seeding a deployed environment

## Prerequisites

- MongoDB runs as a replica set and both Redis instances run ([Installation][ref-doc-installation]).
- `.env` holds `DATABASE_URL`, `REDIS_CACHE_URL`, and `REDIS_QUEUE_URL`. A seed builds the same `CommonModule` as the API and validates the whole `.env`.
- The packages are installed and the Prisma client is generated (`pnpm generate`).
- With the Docker way, where `.env` holds the service names, these commands run in `apis` through `docker compose --env-file .env.docker --profile deps --profile apis exec apis ...`: [Docker Guide][ref-doc-guide-docker]. There the schema push, `pnpm migration:build`, and `pnpm migration:seed` are three separate commands, in that order.
- `.env` holds the `STORAGE_*` keys of two buckets the `termPolicy` seed writes to: [Object storage][ref-doc-production-storage].

## Steps

Each task below is its own numbered list. Run the first task once on a fresh database, then any other task on its own.

### Seed a database

1. Push the schema. The project has no migration files, so this applies `prisma/schema.prisma` as it is:

    ```bash
    pnpm db:migrate
    ```

2. Build the seed commands. They run from `dist/migration.js`, which this script builds:

    ```bash
    pnpm migration:build
    ```

3. Run every seed. `pnpm migration:seed` runs `apiKey`, `country`, `featureFlag`, `role`, `policy`, `termPolicy`, `user`, `workspace`, and `commonPassword`, in that order:

    ```bash
    pnpm migration:seed
    ```

    - Every seed is safe to run again. `apiKey`, `country`, `featureFlag`, `role`, `policy`, and `user` upsert on a unique key, and the update branch writes `updatedBy`, which also moves `updatedAt`. `termPolicy` creates only the missing type and version pairs, `commonPassword` writes only the values that are missing, and `workspace` creates a personal workspace only for a seeded user who owns no live one.
    - A seed whose prerequisite is missing logs a warning, writes nothing, and exits 0. A seed that throws ends the run with exit code 1 and skips the seeds after it.
    - Each seed command ends by flushing the cache Redis, so a run of nine commands flushes nine times.

### Run one seed

1. Run the command by its name:

    ```bash
    pnpm migration user --type seed
    ```

    The commands are `apiKey`, `commonPassword`, `country`, `featureFlag`, `policy`, `role`, `templateEmailNotification`, `termPolicy`, `user`, and `workspace`.

2. For `templateEmailNotification`, use SES setup keys passed to the one-off container with `--env-file` ([Setup keys for the seeds][ref-doc-production-setup-keys]).
    - The `termPolicy` seed writes each body to the private bucket, copies it to the public bucket, and deletes the private copy, so it needs the runtime storage permissions on both buckets and no setup key.
    - `templateEmailNotification` always runs against SES. The setup file holds `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY`. A random value in each required SES key boots the application and fails the seed.

### Reset a local database

On the host:

1. Build the seed commands, because the reset seeds again from `dist/migration.js`:

    ```bash
    pnpm migration:build
    ```

2. Drop every collection, push the schema, and seed again:

    ```bash
    pnpm migration:fresh
    ```

In the `apis` container, the schema push regenerates the client under `src/generated/` while the watcher rebuilds `dist/`, so `pnpm migration:fresh` as one command fails there with `ERR_MODULE_NOT_FOUND`. Run three commands in this order:

1. Drop every collection and push the schema:

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm prisma db push --force-reset
    ```

2. Build the seed commands:

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm migration:build
    ```

3. Seed again:

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm migration:seed
    ```

Either way, a seed keeps each row it finds and changes at most its `updatedBy` and `updatedAt`, so a change to a seed data file reaches the database through this reset.

### Add a seed

1. Add the data to `src/migration/data/migration.<concern>.data.ts` as a `PascalCase` constant typed `IMigrationEnvironmentData<...>`, one value per `EnumAppEnvironment`. A literal credential belongs under `local` only. This is `src/migration/data/migration.country.data.ts`:

    ```typescript
    const CountryData = [
        {
            name: 'Indonesia',
            alpha2Code: 'ID',
            alpha3Code: 'IDN',
            phoneCode: ['62'],
            continent: 'Asia',
            timezone: 'Asia/Jakarta',
        },
    ];

    export const MigrationCountryData: IMigrationEnvironmentData<
        Prisma.CountryCreateInput[]
    > = {
        [EnumAppEnvironment.local]: CountryData,
        [EnumAppEnvironment.development]: CountryData,
        [EnumAppEnvironment.staging]: CountryData,
        [EnumAppEnvironment.production]: CountryData,
    };
    ```

2. Create `src/migration/seeds/migration.<concern>.seed.ts`. The class is `Migration<Concern>Seed`, carries `@Command({ name, description, allowUnknownOptions: false })` with a camelCase `name`, extends `MigrationSeedBase`, and implements `IMigrationSeed` with `seed()` and `remove()`. Its constructor takes `CacheService` first and calls `super(cacheService)`. `src/migration/seeds/migration.country.seed.ts` is the reference, and this is its header and constructor:

    ```typescript
    @Command({
        name: 'country',
        description: 'Seed/Remove Countries',
        allowUnknownOptions: false,
    })
    export class MigrationCountrySeed
        extends MigrationSeedBase
        implements IMigrationSeed
    {
        private readonly logger = new Logger(MigrationCountrySeed.name);

        private readonly env: EnumAppEnvironment;
        private readonly countries: Prisma.CountryCreateInput[] = [];
        private readonly seedTransactionTimeoutInMs: number;

        constructor(
            protected override readonly cacheService: CacheService,
            private readonly databaseService: DatabaseService,
            private readonly configService: ConfigService
        ) {
            super(cacheService);

            this.env = this.configService.get<EnumAppEnvironment>('app.env')!;
            this.countries = MigrationCountryData[this.env];
            this.seedTransactionTimeoutInMs = this.configService.get<number>(
                'database.seedTransactionTimeoutInMs'
            )!;
        }
    ```

3. Write the rows in `seed()` on the `tx` of `withTransaction(fn, { timeout })` with `database.seedTransactionTimeoutInMs`, whatever models the seed writes. Run the independent upserts together in one `Promise.all` on `tx`. A seed never goes through a feature repository. Draw hashes and keys before the callback, so the transaction holds statements only. This is the transaction of `MigrationCountrySeed.seed` in `src/migration/seeds/migration.country.seed.ts`, which also sets the audit fields of step 4:

    ```typescript
    await this.databaseService.withTransaction(
        async tx => {
            const upsertCountries = this.countries.map(country =>
                tx.country.upsert({
                    where: {
                        alpha2Code: country.alpha2Code,
                    },
                    create: {
                        ...country,
                        createdBy: MigrationUserSuperAdminId,
                        updatedBy: MigrationUserSuperAdminId,
                    },
                    update: {
                        updatedBy: MigrationUserSuperAdminId,
                    },
                })
            );
            await Promise.all(upsertCountries);
        },
        { timeout: this.seedTransactionTimeoutInMs }
    );
    ```

4. Set `createdBy` on every row and `updatedBy` where the model has it, including the `update` branch of an upsert, to `MigrationUserSuperAdminId` from `src/migration/data/migration.user.data.ts`.
5. Catch a failed write: rethrow an `AppBaseException` as it is, and wrap any other error in `throw new AppUnknownException(error, 'Seeding <things> failed')`. Log a warning and return when a prerequisite row is missing.
6. Make `remove()` delete the rows the seed owns, children before parents: a relation with `onDelete: Restrict` refuses to delete a parent while a child row holds it.
7. Add the class to `providers` of `src/migration/migration.module.ts`, and a feature module it injects from, such as `NotificationModule`, to `imports`. `CommonModule` already provides the kit, `StorageObjectService` included.
8. Add `node dist/migration.js <name> --type seed` to the `migration:seed` script in `package.json`, after the seeds it needs. Add the `--type remove` form to `migration:remove`, which runs dependents first: place it after every seed that depends on its rows and before the seeds whose rows it depends on. A seed that writes to SES alone, with no database row, stays outside both scripts and runs by its command.
9. Rebuild the seed commands, then run the new seed:

    ```bash
    pnpm migration:build
    pnpm migration <name> --type seed
    ```

### Remove seeded data

1. Remove every seed. `pnpm migration:remove` runs `workspace`, `user`, `apiKey`, `featureFlag`, `country`, `policy`, `role`, `termPolicy`, and `commonPassword`, in that order, dependents first:

    ```bash
    pnpm migration:remove
    ```

2. Or remove one seed by its command:

    ```bash
    pnpm migration <command> --type remove
    ```

What `remove()` deletes, per seed:

- `apiKey`, `featureFlag`, `country`, `role`, `policy`, `termPolicy`, and `commonPassword` delete every row of their models, seeded or not. `featureFlag` and `termPolicy` also delete their dependent rows.
- `workspace` deletes every project member, workspace invite, join request, activity log, workspace member, project, and workspace, seeded or not, so it never belongs on a database that holds real data.
- `user` deletes every user and every row that depends on a user, so it never belongs on a database that holds real data.
- `templateEmailNotification` deletes the SES email templates of each notification kind. It is outside `pnpm migration:remove`.

## Check the result

1. Each seed logs `<things> seeded successfully.` and the run exits 0.
2. Start the application and log in. With `APP_ENV=local` the `user` seed writes `superadmin@mail.com`, `admin@mail.com`, and `user@mail.com`, each with the password `aaAA@123`. In every other environment each new account gets a random password that the seed prints once, under `Generated user passwords, shown once:`.
3. Each seeded user owns one personal workspace named `{username}'s workspace`, such as `superadmin's workspace`.
4. A second `pnpm migration:seed` writes no new row.
5. With `APP_ENV=local` and the application running, the system API key from [Seeded rows][ref-doc-reference-database-api-key] reaches the database health check, which answers 200 with `database` as `up` in `data.details`, the body of [Check it works][ref-doc-installation-check]:

    ```bash
    curl -i -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/system/health/database
    ```

6. A new seed logs its success line and exits 0, and its rows exist in MongoDB.

## Related tasks

- [Module Guide][ref-doc-guide-module]: add a module whose empty database needs reference rows
- [Hosted Dependencies Guide][ref-doc-guide-hosted-dependencies]: run the seeds against hosted MongoDB and Redis

<!-- REFERENCES -->

[ref-doc-reference-database]: ../reference/database.md
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-concept-database]: ../concepts/database.md
[ref-doc-reference-commands]: ../reference/commands.md#database-and-seeds
[ref-doc-production-seed]: ../production.md#schema-push-and-seed
[ref-doc-production-setup-keys]: ../production.md#setup-keys-for-the-seeds
[ref-doc-production-storage]: ../production.md#object-storage
[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-installation-check]: ../getting-started/installation.md#7-check-it-works
[ref-doc-guide-docker]: docker.md
[ref-doc-guide-module]: module.md
[ref-doc-guide-hosted-dependencies]: hosted-dependencies.md
