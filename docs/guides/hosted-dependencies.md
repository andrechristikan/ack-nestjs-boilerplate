---
title: Hosted Dependencies Guide
description: Run the application on the host against a hosted PostgreSQL and hosted Redis instances, with the JWKS files served from your own static host.
---

# Hosted Dependencies Guide

This guide shows how to run the application locally without Docker, against hosted services, for a developer who knows the local stack and cannot run Compose.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Installation][ref-doc-installation]: the Docker path, the alternative to this guide
- [Dependencies][ref-doc-dependencies]: what the application needs from PostgreSQL and Redis, which the Prerequisites list
- [Configuration Reference][ref-doc-reference-configuration]: every variable `.env` takes, the connection values of step 4 among them
- [Production][ref-doc-production]: hosted dependencies on a deployed host

## Prerequisites

- Node.js 26.13.x+, pnpm 12.5.x+, and Git.
- A PostgreSQL server on version 18.0.x+, such as [Amazon RDS for PostgreSQL][ref-rds-postgresql], with an empty database and an account that owns it. The default of every `id` calls `uuidv7()`, which earlier versions lack.
- Two Redis 6.2.x+ instances, one for the cache and one for the queue, such as [Amazon ElastiCache][ref-elasticache]. The local Compose file runs the cache with `allkeys-lru`, no persistence, and a 256 MB cap, and the queue with `noeviction` and append-only persistence.
- A static host that serves two JSON files over HTTPS, such as an S3 bucket behind a CDN.
- The repository cloned and `pnpm install` run.

## Steps

1. Generate the Prisma client and the package fields:

    ```bash
    pnpm generate
    ```

2. Create `.env` and write the keys into it. The script creates `.env` from `.env.example` when it is missing:

    ```bash
    pnpm generate:secret --direct-insert
    ```

    AWS S3 and SES are required, so set the six keys the script leaves empty (`AWS_S3_ACCESS_KEY_ID`, `AWS_S3_SECRET_ACCESS_KEY`, `AWS_S3_PUBLIC_ARN`, `AWS_S3_PRIVATE_ARN`, `AWS_SES_ACCESS_KEY_ID`, and `AWS_SES_SECRET_ACCESS_KEY`): [Required: AWS S3 and SES][ref-doc-dependencies-aws].

3. Set the eviction policy of each Redis instance in its configuration or parameter group:
    - Queue instance: the `noeviction` policy, because the instance holds BullMQ jobs that must never be evicted. Keep persistence on.
    - Cache instance: an evicting policy such as `allkeys-lru`, because the cache drops keys when it is full.
4. Set the connection values in `.env`. Each URL carries its credentials, and a special character in a password is percent-encoded:
    - `DATABASE_URL`: `postgresql://<user>:<password>@<host>:<port>/<database>?schema=public`, with `&sslmode=require&sslaccept=strict` for TLS. A certificate from an authority the machine does not trust also takes `&sslcert=<path>` with that authority's file: [TLS Guide][ref-doc-guide-tls].
    - `REDIS_CACHE_URL`: `redis://:<password>@<cache host>:<port>/0`, with `rediss://` for TLS.
    - `REDIS_QUEUE_URL`: `redis://:<password>@<queue host>:<port>/0`, with `rediss://` for TLS.
5. Publish the JWKS files. Upload `keys/access-jwks.json` and `keys/refresh-jwks.json` to the static host, then point `.env` at them. The `kid` of each file equals the matching `AUTH_JWT_ACCESS_TOKEN_KID` or `AUTH_JWT_REFRESH_TOKEN_KID` that step 2 wrote, and the API verifies tokens against these URIs:

    ```bash
    AUTH_JWT_ACCESS_TOKEN_JWKS_URI=https://<your host>/.well-known/access-jwks.json
    AUTH_JWT_REFRESH_TOKEN_JWKS_URI=https://<your host>/.well-known/refresh-jwks.json
    ```

6. Apply the migrations, build the seeds, and seed the database. `pnpm db:migrate:prod` applies the committed migration files alone. `pnpm db:migrate` also writes new ones, and for that it creates a temporary second database, which a hosted account is often not allowed to do. The `termPolicy` seed uploads to S3, so set the S3 keys and buckets of a real AWS account: [Required: AWS S3 and SES][ref-doc-dependencies-aws].

    ```bash
    pnpm db:migrate:prod
    pnpm migration:build
    pnpm migration:seed
    ```

7. Start the API on the host:

    ```bash
    pnpm start:dev
    ```

## Check the result

- The log shows the application listening, and no `FATAL [Bootstrap]` line. A PostgreSQL or Redis that is unreachable stops the boot with that line and exit code 1.
- `http://localhost:3000/api/public/hello` answers 200 with the date, the application name, and a message.
- `http://localhost:3000/docs` serves Swagger.
- The database health check answers 200 once PostgreSQL, the cache Redis, and the queue are reachable. It needs a system API key: [Health checks][ref-doc-dependencies-health].
- The third-party health check reports both JWKS endpoints `up` once the two files answer `GET` with a `keys` array. It needs the same system API key.
- With `APP_ENV=local`, the `apiKey` seed wrote the system key listed under [apiKey][ref-doc-reference-database-api-key], and both checks run with it:

    ```bash
    curl -i -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/system/health/database
    curl -i -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/system/health/third-party
    ```

## Related tasks

- [Run the local Docker stack][ref-doc-installation]: the tutorial that is the alternative to this guide.
- [Deploy against existing dependencies][ref-doc-production-own-dependencies]: the same services on a deployed host.

<!-- REFERENCES -->

[ref-rds-postgresql]: https://aws.amazon.com/rds/postgresql/
[ref-elasticache]: https://aws.amazon.com/elasticache/
[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-dependencies]: ../concepts/dependencies.md
[ref-doc-dependencies-health]: ../concepts/dependencies.md#health-checks
[ref-doc-dependencies-aws]: ../concepts/dependencies.md#required-aws-s3-and-ses
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-production]: ../production.md
[ref-doc-guide-tls]: tls.md
[ref-doc-production-own-dependencies]: ../production.md#docker
