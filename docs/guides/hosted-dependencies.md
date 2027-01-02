---
title: Hosted Dependencies Guide
description: Run the application on the host against a hosted MongoDB replica set and hosted Redis instances, with the JWKS files served from your own static host.
---

# Hosted Dependencies Guide

Run the application locally against hosted services, with no Docker. This path is for you if you know the Compose dependencies but cannot run them.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Installation][ref-doc-installation]: the Compose path, the alternative to this guide
- [Dependencies][ref-doc-dependencies]: what the application needs from MongoDB and Redis (listed in the Prerequisites), from object storage, and from AWS SES (both set in step 2)
- [Configuration Reference][ref-doc-reference-configuration]: every variable `.env` takes, the connection values of step 4 among them
- [Production][ref-doc-production]: hosted dependencies on a deployed host

## Prerequisites

- Node.js 26.13.x+, pnpm 12.10.x+, and Git.
- A MongoDB replica set on version 8.0.x+, such as a [MongoDB Atlas][ref-mongodb] cluster. Transactions need a replica set, and a single node without one breaks them.
- Two Redis 6.2.x+ instances, one for the cache and one for the queue, such as [Amazon ElastiCache][ref-elasticache]. `docker-compose.yml` runs the cache with `allkeys-lru`, no persistence, and a 256 MB cap, and the queue with `noeviction` and append-only persistence.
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

    Then fill in `.env` for your own accounts:

    - Object storage is required: set `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY`, which the script leaves empty, and set `STORAGE_PUBLIC_BASE_URL`, `STORAGE_REGION`, and both bucket names to your own buckets: [Required: object storage][ref-doc-dependencies-storage].
    - AWS SES is required: set `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY`, which the script leaves empty: [Required: AWS SES][ref-doc-dependencies-ses].

3. Set the eviction policy of each Redis instance in its configuration or parameter group:
    - Queue instance: the `noeviction` policy, because the instance holds BullMQ jobs that must never be evicted. Keep persistence on.
    - Cache instance: an evicting policy such as `allkeys-lru`, because the cache drops keys when it is full.
4. Set the connection values in `.env`. Each URL carries its credentials, and a special character in a password is percent-encoded:
    - `DATABASE_URL`: the connection string of the replica set. A server that requires authentication takes `<user>:<password>@` before the host and `authSource=<database where the user lives>` in the query. An Atlas string starts with `mongodb+srv://`.
    - `REDIS_CACHE_URL`: `redis://:<password>@<cache host>:<port>/0`, with `rediss://` for TLS.
    - `REDIS_QUEUE_URL`: `redis://:<password>@<queue host>:<port>/0`, with `rediss://` for TLS.
5. Publish the JWKS files. Upload `keys/access-jwks.json` and `keys/refresh-jwks.json` to the static host, then point `.env` at them. The `kid` of each file equals the matching `AUTH_JWT_ACCESS_TOKEN_KID` or `AUTH_JWT_REFRESH_TOKEN_KID` that step 2 wrote, and the application verifies tokens against these URIs:

    ```bash
    AUTH_JWT_ACCESS_TOKEN_JWKS_URI=https://<your host>/.well-known/access-jwks.json
    AUTH_JWT_REFRESH_TOKEN_JWKS_URI=https://<your host>/.well-known/refresh-jwks.json
    ```

6. Push the schema, build the seeds, and seed the database. The `termPolicy` seed writes to the buckets, so set the storage keys and buckets of a real account: [Required: object storage][ref-doc-dependencies-storage].

    ```bash
    pnpm db:migrate
    pnpm migration:build
    pnpm migration:seed
    ```

7. Start the application on the host:

    ```bash
    pnpm start:dev
    ```

## Check the result

- The log shows the application listening, and no `FATAL [Bootstrap]` line. A MongoDB or Redis that is unreachable stops the boot with that line and exit code 1.
- `http://localhost:3000/api/public/hello` answers 200 with the date, the application name, and a message.
- `http://localhost:3000/docs` serves Swagger.
- The database health check answers 200 once MongoDB, the cache Redis, and the queue are reachable. It needs a system API key: [Health checks][ref-doc-dependencies-health].
- The third-party health check reports `jwksAccessToken` and `jwksRefreshToken` as `up` in `data.details` once the two files answer `GET` with a `keys` array. The body has the shape of [Check it works][ref-doc-installation-check], with the indicators `sentry`, `firebase`, `google`, `github`, `jwksAccessToken`, and `jwksRefreshToken`. It needs the same system API key.
- With `APP_ENV=local`, the `apiKey` seed wrote the system key listed under [Seeded rows][ref-doc-reference-database-api-key], and both checks run with it:

    ```bash
    curl -i -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/system/health/database
    curl -i -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/system/health/third-party
    ```

## Related tasks

- [Run the Compose dependencies and the application locally][ref-doc-installation]: the tutorial that is the alternative to this guide.
- [Deploy against existing dependencies][ref-doc-production-own-dependencies]: the same services on a deployed host.

<!-- REFERENCES -->

[ref-mongodb]: https://www.mongodb.com/products/platform/atlas-database
[ref-elasticache]: https://aws.amazon.com/elasticache/
[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-installation-check]: ../getting-started/installation.md#7-check-it-works
[ref-doc-dependencies]: ../concepts/dependencies.md
[ref-doc-dependencies-health]: ../concepts/dependencies.md#health-checks
[ref-doc-dependencies-storage]: ../concepts/dependencies.md#required-object-storage
[ref-doc-dependencies-ses]: ../concepts/dependencies.md#required-aws-ses
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-production]: ../production.md
[ref-doc-production-own-dependencies]: ../production.md#docker
