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
- [4. Set the storage and email keys](#4-set-the-storage-and-email-keys)
- [5. Start the dependencies](#5-start-the-dependencies)
- [6. Push the schema and seed](#6-push-the-schema-and-seed)
- [7. Run the API](#7-run-the-api)
- [8. Check it works](#8-check-it-works)
- [What you have now](#what-you-have-now)
- [Troubleshooting](#troubleshooting)
- [Next](#next)

## Related Documents

- [Commands Reference][ref-doc-reference-commands]: the `pnpm` scripts and Compose commands the steps run
- [Configuration Reference][ref-doc-reference-configuration]: the `.env` keys and `DOCKER_*` variables the steps set
- [Docker Guide][ref-doc-guide-docker]: the API in the `apis` container, the other way to run it
- [Hosted Dependencies Guide][ref-doc-guide-hosted-dependencies]: the same steps against hosted MongoDB and Redis, without Docker
- [Production][ref-doc-production]: the bucket setup the storage keys of step 4 point at

## Prerequisites

- [Node.js][ref-nodejs] 26.13.x+.
- [pnpm][ref-pnpm] 12.5.x+. `engines` and the `preinstall` guard reject npm and yarn.
- [Git][ref-git] 2.39.x+.
- [Docker][ref-docker] 28.5.x+ with Docker Compose 2.40.x+.
- Two S3-compatible buckets, one public and one private, set up as [S3 buckets][ref-doc-production-s3-buckets] describes, and an access key pair that [Runtime IAM policies][ref-doc-production-iam] describes.
- An AWS SES access key pair. A random value boots the API.
- Free ports on the host: `27017` (MongoDB), `6379` and `6380` (the queue and cache Redis), `3010` (BullBoard), `3011` (the JWKS server), and `3000` (the API).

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

- An empty value starts MongoDB and Redis without authentication, and BullBoard with the login `admin` and `admin123`.
- To turn authentication on or move a port, set a `DOCKER_*` variable: [Compose variables][ref-doc-reference-configuration-compose].

Result: the file exists in the repository root. Git ignores it.

## 3. Generate keys and .env

The script writes the JWT key pairs, the JWKS files, both encryption secrets, the local storage signing key, and the MongoDB keyfile under `keys/`. `--direct-insert` also creates `.env` from `.env.example`, writes each `<placeholder>` value empty, and writes the JWT keys and KIDs, `APP_ENCRYPTION_SECRET`, `MFA_TOTP_ENCRYPTION_SECRET`, and `STORAGE_LOCAL_SIGNING_KEY` into it. The script selects no storage driver: `STORAGE_DRIVER` stays `s3`, as `.env.example` sets it:

```bash
pnpm generate:secret --direct-insert
```

- `.env.example` already points at the local Compose ports: MongoDB on `27017`, the cache Redis on `6380`, the queue Redis on `6379`, and the JWKS server on `3011`. `DATABASE_URL` carries `directConnection=true`, which keeps the driver on `localhost` and off the member host MongoDB advertises.
- The values the script leaves empty are `STORAGE_LOCAL_ROOT_PATH`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `AWS_SES_IDENTITY_ARN`, and `AWS_SES_ENDPOINT`. The API refuses to boot while `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, `AWS_SES_ACCESS_KEY_ID`, or `AWS_SES_SECRET_ACCESS_KEY` is empty, and step 4 fills them.
- Both Compose files mount `keys/access-jwks.json`, `keys/refresh-jwks.json`, and `keys/mongo-keyfile`, and a missing file stops the start.
- Every run replaces the keys. New JWT keys invalidate every issued token, and new encryption secrets leave existing ciphertext undecryptable. A new `STORAGE_LOCAL_SIGNING_KEY` stops every issued local signed URL from verifying. Back up `keys/` and `.env` before you run it again.

Result: `keys/` holds the PEM files, `access-jwks.json`, `refresh-jwks.json`, `encryption-secret.env`, and `mongo-keyfile`, `.env` exists with mode 600, and the empty keys above are the ones left to fill.

## 4. Set the storage and email keys

Both storage disks are S3 buckets, so the buckets exist before the first boot. Create them and apply the setup of [S3 buckets][ref-doc-production-s3-buckets], then fill these keys in `.env`:

- `STORAGE_S3_PUBLIC_BUCKET` and `STORAGE_S3_PRIVATE_BUCKET`: the names of the two buckets. `.env.example` holds example names.
- `STORAGE_S3_REGION`: the bucket region. The example is `us-east-1`.
- `STORAGE_S3_ACCESS_KEY_ID` and `STORAGE_S3_SECRET_ACCESS_KEY`: the key pair of an identity with the [runtime S3 policy][ref-doc-production-iam].
- `STORAGE_PUBLIC_BASE_URL`: the public bucket base URL, for example `https://acknestjs-public.s3.us-east-1.amazonaws.com`. A public file URL is that base followed by the key.
- `STORAGE_S3_FORCE_PATH_STYLE`: `false` for AWS, `true` for a path-style provider such as MinIO, which also sets `STORAGE_S3_ENDPOINT`.
- `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY`: a random value in each is enough to boot the API. The region and the sender addresses already have examples. An email send fails until keys of your own AWS account replace them.

Result: none of the four access key values is empty, and both buckets exist in the region you set.

To store files on your machine instead, set `STORAGE_DRIVER=local`, `STORAGE_LOCAL_ROOT_PATH=./.storage` (Git ignores `.storage/`), and `STORAGE_PUBLIC_BASE_URL=http://localhost:3000`, and leave the `STORAGE_S3_*` keys empty. The limits of that driver are in [Object storage][ref-doc-production-object-storage].

## 5. Start the dependencies

The diagram shows the API on the host and the services of the `deps` profile it connects to.

```mermaid
flowchart TB
    API["API on the host<br/>pnpm start:dev"]
    subgraph DEPS["Compose deps profile"]
        BB["BullBoard<br/>3010"]
        MONGO["MongoDB<br/>replica set, 27017"]
        RC["Redis cache<br/>6380"]
        RQ["Redis queue<br/>6379"]
        JWKS["JWKS server<br/>3011"]
    end
    API --> MONGO
    API --> RC
    API --> RQ
    API --> JWKS
    BB --> RQ
```

Start the `deps` profile of the local Compose file:

```bash
docker compose --env-file .env.docker --profile deps up -d
```

Check that every service is healthy. MongoDB takes a minute or two to initiate its replica set:

```bash
docker compose --env-file .env.docker --profile deps ps
```

Result: `mongo`, `redis-queue`, `redis-cache`, `bullboard`, and `jwks-server` report `healthy`.

## 6. Push the schema and seed

Apply the Prisma schema to MongoDB, build the seed commands, and seed the initial rows, including the API keys. The `termPolicy` seed writes each policy's content to the public bucket with the storage keys of step 4. `pnpm migration:seed` runs no email template seed, so a random SES key does not fail this step:

```bash
pnpm db:migrate
pnpm migration:build
pnpm migration:seed
```

Result: `pnpm db:migrate` reports the schema applied, and each seed logs its rows. A seed that throws exits with code 1 after one `FATAL [Bootstrap]` line.

## 7. Run the API

Start the API in watch mode:

```bash
pnpm start:dev
```

The command stays in the foreground and prints the log, so leave it running and open a second terminal for the next step.

Result: the log prints `App URL` with `http://localhost:3000/api`, and a type check runs beside the watcher.

## 8. Check it works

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

- MongoDB as a replica set, two Redis instances, a JWKS server, and BullBoard, running in Docker.
- A seeded database.
- The API on port 3000 with live reload.

## Troubleshooting

- A port is in use: Compose publishes `27017`, `6379`, `6380`, `3010`, and `3011`, so a process already on one blocks the start. `DOCKER_MONGO_PORT` moves MongoDB, and the port in `DATABASE_URL` then changes to match.
- The API cannot reach MongoDB although `mongo` reports `healthy`: MongoDB advertises the replica set member host `mongo:27017`, a name only containers resolve. Keep `directConnection=true` in the `DATABASE_URL` of an API that runs on the host.
- The API exits at boot with an environment validation error: a key of step 4 is empty.
- A bind mount error names a file under `keys/`: the file does not exist. Run `pnpm generate:secret --direct-insert`.
- The replica set is still starting: wait for `mongo` to report `healthy`.
- `SCRAM failure: Authentication failed` from Prisma: `DOCKER_MONGO_ROOT_PASSWORD` turned authentication on and `DATABASE_URL` carries no credentials, or its `authSource` is wrong. Write `mongodb://<user>:<password>@localhost:27017/ACKNestJs?authSource=admin&retryWrites=true&w=majority&directConnection=true`, with `<user>` the value of `DOCKER_MONGO_ROOT_USERNAME`. With an application user (`DOCKER_MONGO_APP_*`), `authSource` is that user's database.
- `NOAUTH Authentication required` in the log: a Redis password is set and the URL carries none. Write `redis://:<password>@localhost:6380/0` and `redis://:<password>@localhost:6379/0`.
- A `$` in a `DOCKER_*` password makes the stored password and the one in the URL differ: Compose interpolates `$` in the values it reads from `.env.docker`, and the application reads `.env` literally. Percent-encode a special character in a URL password.
- The `apis` profile container resets connections on port 3000 or cannot reach MongoDB, Redis, or the JWKS server: the container reads the same `.env`, and `.env.example` holds the host values, where `localhost` inside the container is the container itself. The container takes the service names and container ports instead: [Docker Guide][ref-doc-guide-docker].

## Next

- Look up a command: [Commands Reference][ref-doc-reference-commands].
- Read how the code is organized: [Architecture][ref-doc-architecture].
- Look up a setting: [Configuration Reference][ref-doc-reference-configuration].
- Run the API in Docker: [Docker Guide][ref-doc-guide-docker].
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
[ref-doc-guide-docker]: ../guides/docker.md
[ref-doc-guide-hosted-dependencies]: ../guides/hosted-dependencies.md
[ref-doc-architecture]: ../concepts/architecture.md
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-production]: ../production.md
[ref-doc-production-object-storage]: ../production.md#object-storage
[ref-doc-production-s3-buckets]: ../production.md#s3-buckets
[ref-doc-production-iam]: ../production.md#runtime-iam-policies
