---
title: Installation
description: Clone the repository, start the local Docker dependencies, seed the database, and run the API on your machine.
---

# Installation

This tutorial takes a newcomer from a fresh clone to a running API on a local machine, with the dependencies in Docker.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [1. Clone and install](#1-clone-and-install)
- [2. Create .env.docker](#2-create-envdocker)
- [3. Generate keys and .env](#3-generate-keys-and-env)
- [4. Start the dependencies](#4-start-the-dependencies)
- [5. Apply the migrations and seed](#5-apply-the-migrations-and-seed)
- [6. Run the API](#6-run-the-api)
- [7. Check it works](#7-check-it-works)
- [What you have now](#what-you-have-now)
- [Troubleshooting](#troubleshooting)
- [Next](#next)

## Related Documents

- [Commands Reference][ref-doc-reference-commands]: the `pnpm` scripts and Compose commands the steps run
- [Configuration Reference][ref-doc-reference-configuration]: the `.env` keys and `DOCKER_*` variables the steps set
- [Hosted Dependencies Guide][ref-doc-guide-hosted-dependencies]: the same steps against hosted PostgreSQL and Redis, without Docker

## Prerequisites

- [Node.js][ref-nodejs] 26.13.x+.
- [pnpm][ref-pnpm] 12.5.x+. `engines` and the `preinstall` guard reject npm and yarn.
- [Git][ref-git] 2.39.x+.
- [Docker][ref-docker] 28.5.x+ with Docker Compose 2.40.x+.
- Free ports on the host: `5432` (PostgreSQL), `6379` and `6380` (the queue and cache Redis), `3010` (BullBoard), `3011` (the JWKS server), and `3000` (the API).

## 1. Clone and install

Clone the repository, install the packages, and generate the Prisma client and the package fields:

```bash
git clone https://github.com/andrechristikan/ack-nestjs-boilerplate.git
cd ack-nestjs-boilerplate
pnpm install
pnpm generate
```

Result: `pnpm generate` ends without an error and `src/generated/prisma-client` exists.

## 2. Create .env.docker

Docker Compose reads its variables from `.env.docker`. Every variable is optional locally, so an empty file is enough:

```bash
touch .env.docker
```

- PostgreSQL starts with the fixed local account of `docker-compose.yml`: the user `ack`, the password `ack_password`, and the database `ACKNestJs`. The `DATABASE_URL` of `.env.example` matches it.
- An empty value starts Redis without authentication, and BullBoard with the login `admin` and `admin123`.
- To set a Redis password, change the BullBoard login, or move the port of the `apis` container, set a `DOCKER_*` variable: [Compose variables][ref-doc-reference-configuration-compose].

Result: the file exists in the repository root. Git ignores it.

## 3. Generate keys and .env

The script writes the JWT key pairs, the JWKS files, and both encryption secrets under `keys/`. `--direct-insert` also creates `.env` from `.env.example`, writes each `<placeholder>` value empty, and writes the keys into it:

```bash
pnpm generate:secret --direct-insert
```

- `.env.example` already points at the local Compose ports: PostgreSQL on `5432`, the cache Redis on `6380`, the queue Redis on `6379`, and the JWKS server on `3011`.
- AWS S3 and SES are required, and six keys come out empty: `AWS_S3_ACCESS_KEY_ID`, `AWS_S3_SECRET_ACCESS_KEY`, `AWS_S3_PUBLIC_ARN`, `AWS_S3_PRIVATE_ARN`, `AWS_SES_ACCESS_KEY_ID`, and `AWS_SES_SECRET_ACCESS_KEY`. The two ARNs are the bucket ARNs of your two buckets, such as `arn:aws:s3:::example-public-bucket`. Set each one in `.env` before step 6, or the boot fails. The regions, the two buckets, and the two sender addresses already hold example values.
- A random value in each credential key is enough to boot the API, and each ARN needs the shape of an S3 bucket ARN. The term-policy seed in step 5, a template seed, an upload, and an email then fail until the keys of your own AWS dev account replace the random values and the buckets named in `.env` exist in that account.
- Both Compose files mount `keys/access-jwks.json` and `keys/refresh-jwks.json`, and a missing file stops the start.
- Every run replaces the keys. New JWT keys invalidate every issued token, and new encryption secrets leave existing ciphertext undecryptable, so back up `keys/` and `.env` before you run it again.

Result: `keys/` holds the PEM files, `access-jwks.json`, `refresh-jwks.json`, and `encryption-secret.env`, and `.env` exists with mode 600.

## 4. Start the dependencies

The diagram shows the API on the host and the services of the `deps` profile it connects to.

```mermaid
flowchart TB
    API["API on the host<br/>pnpm start:dev"]
    subgraph DEPS["Compose deps profile"]
        BB["BullBoard<br/>3010"]
        PG["PostgreSQL<br/>5432"]
        RC["Redis cache<br/>6380"]
        RQ["Redis queue<br/>6379"]
        JWKS["JWKS server<br/>3011"]
    end
    API --> PG
    API --> RC
    API --> RQ
    API --> JWKS
    BB --> RQ
```

Start the `deps` profile of the local Compose file:

```bash
docker compose --env-file .env.docker --profile deps up -d
```

Check that every service is healthy:

```bash
docker compose --env-file .env.docker --profile deps ps
```

Result: `postgres`, `redis-queue`, `redis-cache`, `bullboard`, and `jwks-server` report `healthy`.

## 5. Apply the migrations and seed

Apply the migration files under `prisma/migrations/` to PostgreSQL, build the seed commands, and seed the initial rows, including the API keys. The `termPolicy` seed uploads each policy's content to S3, so the S3 credentials and buckets must be real:

```bash
pnpm db:migrate
pnpm migration:build
pnpm migration:seed
```

Result: `pnpm db:migrate` lists the applied migrations and reports the database in sync with the schema, and each seed logs its rows. A seed that throws exits with code 1 after one `FATAL [Bootstrap]` line.

## 6. Run the API

Start the API in watch mode:

```bash
pnpm start:dev
```

The command stays in the foreground and prints the log, so leave it running and open a second terminal for the next step.

Result: the log prints `App URL` with `http://localhost:3000/api`, and a type check runs beside the watcher.

## 7. Check it works

In a second terminal, call the liveness route, which needs no API key:

```bash
curl -i http://localhost:3000/api/public/hello
```

- The route answers 200 with the date, the application name, and a message.
- The seed wrote a system API key, listed under [apiKey][ref-doc-reference-database-api-key]. The database health check needs it:

    ```bash
    curl -i -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/system/health/database
    ```

- That check answers 200 and reports `database`, `redis`, and `queue` as `up`.
- Swagger is at `http://localhost:3000/docs`.
- BullBoard is at `http://localhost:3010`. Log in with `admin` and `admin123`, or the values of `DOCKER_BULLBOARD_USERNAME` and `DOCKER_BULLBOARD_PASSWORD`.

## What you have now

- PostgreSQL, two Redis instances, a JWKS server, and BullBoard, running in Docker.
- A seeded database.
- The API on port 3000 with live reload.

## Troubleshooting

- A port is in use: Compose publishes `5432`, `6379`, `6380`, `3010`, and `3011`, so a process already on one blocks the start. A PostgreSQL installed on the host is the usual owner of `5432`. Stop that process, then start the profile again.
- A bind mount error names a file under `keys/`: the file does not exist. Run `pnpm generate:secret --direct-insert`.
- `P1000: Authentication failed` from Prisma: the credentials in `DATABASE_URL` differ from the account of the `postgres` service. Write `postgresql://ack:ack_password@localhost:5432/ACKNestJs?schema=public`. PostgreSQL creates that account only on the first start of an empty `postgres_data` volume, so a later change of the values in the Compose file does not reach an existing volume.
- `P1001: Can't reach database server` from Prisma: `postgres` is not running or not yet `healthy`. Read its state with the `ps` command of step 4.
- `NOAUTH Authentication required` in the log: a Redis password is set and the URL carries none. Write `redis://:<password>@localhost:6380/0` and `redis://:<password>@localhost:6379/0`.
- A `$` in a `DOCKER_*` password makes the stored password and the one in the URL differ: Compose interpolates `$` in the values it reads from `.env.docker`, and the application reads `.env` literally. Percent-encode a special character in a URL password.
- The `apis` profile container resets connections on port 3000 or cannot reach PostgreSQL, Redis, or the JWKS server: the container mounts the same `.env`, and `.env.example` writes `localhost`, which inside the container is the container itself. Set `APP_HTTP_HOST=0.0.0.0` and name the Compose services with their container ports: `postgres:5432` in `DATABASE_URL`, `redis-cache:6379` and `redis-queue:6379` in the two Redis URLs, and `http://jwks-server/.well-known/access-jwks.json` and `http://jwks-server/.well-known/refresh-jwks.json` in the two JWKS URIs. Skip this entry when `pnpm start:dev` runs the API on the host.

## Next

- Look up a command: [Commands Reference][ref-doc-reference-commands].
- Read how the code is organized: [Architecture][ref-doc-architecture].
- Look up a setting: [Configuration Reference][ref-doc-reference-configuration].
- Run without Docker: [Hosted Dependencies Guide][ref-doc-guide-hosted-dependencies].
- Deploy: [Production][ref-doc-production].

<!-- REFERENCES -->

[ref-nodejs]: https://nodejs.org
[ref-pnpm]: https://pnpm.io
[ref-git]: https://git-scm.com
[ref-docker]: https://docs.docker.com
[ref-doc-reference-commands]: ../reference/commands.md
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-compose]: ../reference/configuration.md#compose-variables
[ref-doc-guide-hosted-dependencies]: ../guides/hosted-dependencies.md
[ref-doc-architecture]: ../concepts/architecture.md
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-production]: ../production.md
