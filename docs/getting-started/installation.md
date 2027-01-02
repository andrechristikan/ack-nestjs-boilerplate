---
title: Installation
description: Clone the repository, start the Compose dependencies, seed the database, and run the application on your machine.
---

# Installation

Take a fresh clone all the way to a running application on your own machine, with Docker looking after the Compose dependencies.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [1. Clone and install](#1-clone-and-install)
- [2. Create .env.docker](#2-create-envdocker)
- [3. Generate keys and .env](#3-generate-keys-and-env)
- [4. Start the dependencies](#4-start-the-dependencies)
- [5. Push the schema and seed](#5-push-the-schema-and-seed)
- [6. Run the application](#6-run-the-application)
- [7. Check it works](#7-check-it-works)
- [What you have now](#what-you-have-now)
- [Next](#next)

## Related Documents

- [Commands Reference][ref-doc-reference-commands]: the `pnpm` scripts and Compose commands the steps run
- [Configuration Reference][ref-doc-reference-configuration]: the `.env` keys and `DOCKER_*` variables the steps set
- [Docker Guide][ref-doc-guide-docker]: the application in the `apis` container, the other way to run it
- [Hosted Dependencies Guide][ref-doc-guide-hosted-dependencies]: the same steps against hosted MongoDB and Redis, without Docker

## Prerequisites

- [Node.js][ref-nodejs] 26.13.x+.
- [pnpm][ref-pnpm] 12.10.x+. `engines` and the `preinstall` guard reject npm and yarn.
- [Git][ref-git] 2.39.x+.
- [Docker][ref-docker] 28.5.x+ with Docker Compose 2.40.x+.
- [curl][ref-curl] and a POSIX shell (macOS, Linux, or WSL): the steps use `touch` and `curl`.
- Object storage: two S3-compatible buckets on AWS S3, Cloudflare R2, or another S3-compatible provider, because the `termPolicy` seed of step 5 writes to them. A bucket name is global on AWS S3, so the names in `.env.example` are taken: name your own. Also IAM keys with the storage policies of [Cloud setup][ref-doc-production-cloud-setup]: [Object storage][ref-doc-production-object-storage], [S3 buckets][ref-doc-production-s3], and [Runtime IAM policies][ref-doc-production-iam].
- AWS SES: an AWS account, because email goes through SES. Also an SES identity for the two sender addresses, and IAM keys with the SES policies of [Cloud setup][ref-doc-production-cloud-setup]: [SES identity and templates][ref-doc-production-ses] and [Runtime IAM policies][ref-doc-production-iam].
- Free ports on the host: `27017` (MongoDB), `6379` and `6380` (the queue and cache Redis), `3010` (BullBoard), `3011` (the JWKS server), and `3000` (the application).

## 1. Clone and install

Clone the repository, install the packages, and generate the Prisma client and the package fields:

```bash
git clone https://github.com/andrechristikan/ack-nestjs-boilerplate.git
cd ack-nestjs-boilerplate
pnpm install
pnpm generate
```

- Every command in this tutorial runs from the repository root.
- If `pnpm install` stops with an engines error: `engineStrict` in `pnpm-workspace.yaml` stops the install on a Node.js or pnpm version below the ones in Prerequisites. Install those versions and run it again.

Result: `pnpm generate` ends without an error and `src/generated/prisma-client` exists.

## 2. Create .env.docker

Docker Compose reads its variables from `.env.docker`. Every variable is optional locally, so an empty file is enough:

```bash
touch .env.docker
```

- An empty value starts MongoDB and Redis without authentication, and BullBoard with the login `admin` and `admin123`.
- To turn authentication on or move a port, set a `DOCKER_*` variable: [Compose variables][ref-doc-reference-configuration-compose].
- If a `DOCKER_*` password holds a `$`: Compose interpolates `$` in the values it reads from `.env.docker`, so the stored password differs from the one you write in a URL, and step 5 or 6 fails with an authentication error. Use a password without `$`. Percent-encode any other special character in a URL password.

Result: the file exists in the repository root. Git ignores it.

## 3. Generate keys and .env

The script writes the JWT key pairs, the JWKS files, the MongoDB keyfile, and `encryption-secret.env`, which holds `APP_ENCRYPTION_SECRET` and `MFA_TOTP_ENCRYPTION_SECRET`, under `keys/`. `--direct-insert` creates `.env` from `.env.example` when it is absent, writes each `<placeholder>` value empty, and writes the keys and both secrets into it:

```bash
pnpm generate:secret --direct-insert
```

- `.env.example` already points at the ports `docker-compose.yml` publishes on `localhost`: MongoDB on `27017`, the cache Redis on `6380`, the queue Redis on `6379`, and the JWKS server on `3011`. `DATABASE_URL` carries `directConnection=true`, which keeps the driver on `localhost` and off the member host MongoDB advertises.
- Object storage is required, and its keys `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY` come out empty. Set both in `.env` before step 5, or the application fails its boot.
- `STORAGE_PUBLIC_BUCKET` and `STORAGE_PRIVATE_BUCKET` hold the names of your two buckets, `STORAGE_REGION` their region, and `STORAGE_PUBLIC_BASE_URL` the base URL of the public bucket, with no trailing slash, such as `https://<public bucket>.s3.<region>.amazonaws.com`. `STORAGE_ENDPOINT` stays empty for AWS S3 and holds the provider's URL for another S3-compatible provider.
- AWS SES is required, and its keys `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY` come out empty. Set both in `.env` before step 5, or the application fails its boot.
- `AWS_SES_REGION` is the SES region. `AWS_SES_IDENTITY_ARN` is optional: when set, every send passes it as `SourceArn`.
- `EMAIL_NO_REPLY_ADDRESS` and `EMAIL_SUPPORT_ADDRESS` hold addresses your SES identity verifies. `.env.example` holds `example.com` addresses.
- A random value in each credential key boots the application, because the boot reaches neither provider. The `termPolicy` seed of step 5 then fails. `pnpm migration:seed` chains its seeds with `&&`, so the `user`, `workspace`, and `commonPassword` seeds after it never run. An upload and an email fail too, until the keys of your development account replace the random values and the buckets named in `.env` exist at the provider.
- `docker-compose.yml` and `ci/docker-compose.yml` mount `keys/access-jwks.json`, `keys/refresh-jwks.json`, and `keys/mongo-keyfile`, and a missing file stops the start.
- A rerun of `pnpm generate:secret --direct-insert` rewrites every generated key in `.env` and leaves the other values, the storage and SES keys included. New JWT keys invalidate every issued token, and new encryption secrets leave existing ciphertext undecryptable, so back up `keys/` and `.env` before you run it again.
- If the start in step 4 fails with a bind mount error that names a file under `keys/`: the file does not exist. For `keys/mongo-keyfile`, run `pnpm generate:secret:mongo`, which touches nothing else. For `keys/access-jwks.json` or `keys/refresh-jwks.json`, run `pnpm generate:secret:jwt --direct-insert`, which rotates the JWT keys alone and leaves the encryption secrets and the storage and SES values.

Result: `keys/` holds the PEM files, `access-jwks.json`, `refresh-jwks.json`, `encryption-secret.env`, and `mongo-keyfile`, and `.env` exists with mode 600.

## 4. Start the dependencies

The diagram shows the application on the host and the services of the `deps` profile it connects to.

```mermaid
flowchart TB
    API["Application on the host<br/>pnpm start:dev"]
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

Start the `deps` profile of `docker-compose.yml`:

```bash
docker compose --env-file .env.docker --profile deps up -d
```

- If a port is in use: Compose publishes `27017`, `6379`, `6380`, `3010`, and `3011`, so a process already on one blocks the start. For `27017`, set `DOCKER_MONGO_PORT` in `.env.docker` and write the same port in `DATABASE_URL`. For `6379`, `6380`, `3010`, and `3011` no variable moves the port: stop the process that holds it.
- If the command reports that it cannot connect to the Docker daemon: Docker is not running. Start Docker, then run the command again.
- If a service never reports `healthy`: read its log with `docker compose --env-file .env.docker --profile deps logs <service>`, fix the cause it names, and run the start command again.

Check that every service is healthy. MongoDB takes a minute or two to initiate its replica set:

```bash
docker compose --env-file .env.docker --profile deps ps
```

Result: `mongo`, `redis-queue`, `redis-cache`, `bullboard`, and `jwks-server` report `healthy`.

## 5. Push the schema and seed

Apply the Prisma schema to MongoDB, build the seed commands, and seed the initial rows, including the API keys. `pnpm migration:seed` runs `apiKey`, `country`, `featureFlag`, `role`, `policy`, `termPolicy`, `user`, `workspace`, and `commonPassword`, in that order. The `termPolicy` seed writes each policy's content to the buckets, so the storage keys and buckets of step 3 must be real:

```bash
pnpm db:migrate
pnpm migration:build
pnpm migration:seed
```

- If a command cannot reach MongoDB while `mongo` is still starting: wait for `mongo` to report `healthy`, then run it again.
- If a command cannot reach MongoDB although `mongo` reports `healthy`: MongoDB advertises the replica set member host `mongo:27017`, a name only containers resolve. Check that `DATABASE_URL` carries `directConnection=true`, which an application on the host needs.
- If Prisma prints `SCRAM failure: Authentication failed`: `DOCKER_MONGO_ROOT_PASSWORD` turned authentication on and `DATABASE_URL` carries no credentials, or its `authSource` is wrong. Write `mongodb://<user>:<password>@localhost:27017/ACKNestJs?authSource=admin&retryWrites=true&w=majority&directConnection=true`, with `<user>` the value of `DOCKER_MONGO_ROOT_USERNAME`. With an application user (`DOCKER_MONGO_APP_*`), `authSource` is the value of `DOCKER_MONGO_APP_DATABASE`.
- If a seed fails: it exits with code 1 after one `FATAL [Bootstrap]` line, and the seeds after it do not run. Fix the cause, then run `pnpm migration:seed` again. Every seed is safe to run again: [Seed Guide][ref-doc-guide-seed]. Run it again after you replace the random storage and SES values in `.env` with the real keys.

Result: `pnpm db:migrate` prints `Your database indexes are now in sync with your Prisma schema.` (`The database is already in sync with the Prisma schema.` when nothing changed), `dist/migration.js` exists, and each seed logs `Seeding <name>...` and ends with a line such as `Common Passwords seeded successfully.`.

## 6. Run the application

Start the application in watch mode:

```bash
pnpm start:dev
```

The command stays in the foreground and prints the log, so leave it running and open a second terminal for the next step.

- The `TypeCheck` lines come from `tsc` in watch mode. They end with `Found 0 errors. Watching for file changes.` after each change, or list each type error. A type error does not stop the application, because the build runs without type checking.
- If the log shows `EADDRINUSE` for port 3000: another process holds the port. Stop it, or set `APP_HTTP_PORT` in `.env` and use that port in step 7.
- If the log shows `NOAUTH Authentication required`: a Redis password is set and the URL carries none. Write the `DOCKER_REDIS_CACHE_PASSWORD` value into `REDIS_CACHE_URL` (port `6380`) as `redis://:<password>@localhost:6380/0`, and the `DOCKER_REDIS_QUEUE_PASSWORD` value into `REDIS_QUEUE_URL` (port `6379`) as `redis://:<password>@localhost:6379/0`.

Result: the log prints `Application URL` with `http://localhost:3000/api`, and the `TypeCheck` lines report `Found 0 errors`.

## 7. Check it works

In a second terminal, call the liveness route, which needs no API key:

```bash
curl -i http://localhost:3000/api/public/hello
```

- The route answers 200 with this body. `app.name` is `APP_NAME` and `app.env` is `APP_ENV`. Every route answers the same `metadata` object ([HTTP Contract Reference][ref-doc-reference-http-contract]):

    ```json
    {
        "statusCode": 200,
        "message": "Hello! Welcome.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "data": {
            "date": { "iso": "2022-08-10T14:22:17.231+07:00" },
            "app": {
                "name": "ACKNestJs",
                "env": "local",
                "timezone": "Asia/Jakarta"
            },
            "message": {
                "availableLanguage": ["en"],
                "defaultLanguage": "en"
            }
        }
    }
    ```

- The `apiKey` seed wrote a system API key, listed under [Seeded rows][ref-doc-reference-database-api-key]. The database health check needs it, and this command sends that key:

    ```bash
    curl -i -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/system/health/database
    ```

- That check answers 200 with the same `statusCode` and `metadata` shape, this `message`, and this `data`:

    ```json
    {
        "message": "The database health check is complete.",
        "data": {
            "status": "ok",
            "info": {
                "database": { "status": "up" },
                "redis": { "status": "up" },
                "queue": { "status": "up" }
            },
            "error": {},
            "details": {
                "database": { "status": "up" },
                "redis": { "status": "up" },
                "queue": { "status": "up" }
            }
        }
    }
    ```

- If `curl` reports connection refused: the application is not running. Start it with step 6.
- If a route answers 401 or 403: the key is wrong, or the `apiKey` seed of step 5 never wrote it.
- If the health check answers 503: a dependency is down. A body with `data.error` names it, and a body with no `data` carries only a general message. Check the services with the `ps` command of step 4.
- Swagger is at `http://localhost:3000/docs`.
- BullBoard is at `http://localhost:3010`. Log in with `admin` and `admin123`, or the values of `DOCKER_BULLBOARD_USERNAME` and `DOCKER_BULLBOARD_PASSWORD`.

Result: the first route answers 200 and the health check reports every dependency `up`.

## What you have now

- The Compose dependencies running in Docker: MongoDB as a replica set, two Redis instances, a JWKS server, and BullBoard.
- A seeded database.
- The application on port 3000 with live reload.

## Next

- Look up a command: [Commands Reference][ref-doc-reference-commands].
- Read how the code is organized: [Architecture][ref-doc-architecture].
- Look up a setting: [Configuration Reference][ref-doc-reference-configuration].
- Run the application in Docker: [Docker Guide][ref-doc-guide-docker].
- Run against hosted dependencies without Docker: [Hosted Dependencies Guide][ref-doc-guide-hosted-dependencies].
- Deploy: [Production][ref-doc-production].

<!-- REFERENCES -->

[ref-nodejs]: https://nodejs.org
[ref-pnpm]: https://pnpm.io
[ref-git]: https://git-scm.com
[ref-curl]: https://curl.se
[ref-docker]: https://docs.docker.com
[ref-doc-reference-commands]: ../reference/commands.md
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-compose]: ../reference/configuration.md#compose-variables
[ref-doc-guide-docker]: ../guides/docker.md
[ref-doc-guide-hosted-dependencies]: ../guides/hosted-dependencies.md
[ref-doc-architecture]: ../concepts/architecture.md
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-reference-http-contract]: ../reference/http-contract.md
[ref-doc-production]: ../production.md
[ref-doc-production-cloud-setup]: ../production.md#cloud-setup
[ref-doc-production-object-storage]: ../production.md#object-storage
[ref-doc-production-s3]: ../production.md#s3-buckets
[ref-doc-production-ses]: ../production.md#ses-identity-and-templates
[ref-doc-production-iam]: ../production.md#runtime-iam-policies
[ref-doc-guide-seed]: ../guides/seed.md
