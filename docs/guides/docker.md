---
title: Docker Guide
description: Run the application in the apis container beside the Compose dependencies, with the .env values the container takes and the commands that run inside it.
---

# Docker Guide

Run the application inside the `apis` container, the other way to run it locally. Finish the first three steps of the installation tutorial before you start here.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Installation][ref-doc-installation]: the tutorial whose steps 1 to 3 this guide builds on, and the host path it keeps
- [Commands Reference][ref-doc-reference-commands]: every Compose command for `docker-compose.yml`
- [Configuration Reference][ref-doc-reference-configuration]: the `DOCKER_*` variables, `DOCKER_APIS_PORT` among them
- [Dependencies][ref-doc-dependencies]: what the application needs from MongoDB and Redis

## Prerequisites

- Steps 1 to 3 of the tutorial are done: [Clone and install][ref-doc-installation-clone], [Create .env.docker][ref-doc-installation-env-docker], and [Generate keys and .env][ref-doc-installation-keys].
- `.env` holds the four access keys of step 3 (`STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `AWS_SES_ACCESS_KEY_ID`, and `AWS_SES_SECRET_ACCESS_KEY`) and the names of your two buckets, because the container validates the same `.env` as a host run.
- No application runs on the host, and host port `3000` is free. `DOCKER_APIS_PORT` in `.env.docker` moves the published port, and the check URLs and `MFA_PASSKEY_ORIGINS` then take that port.

## Steps

1. Write the container values into `.env`. The `apis` container reads `.env` as it is, and it reaches MongoDB, both Redis instances, and the JWKS server by service name over `app-network`, so six values differ from the host values of `.env.example`:
    - `APP_HTTP_HOST`: `0.0.0.0`, so the published port reaches the application.
    - `DATABASE_URL`: `mongodb://mongo:27017/ACKNestJs?retryWrites=true&w=majority&replicaSet=rs0&authSource=admin`.
    - `REDIS_CACHE_URL`: `redis://redis-cache:6379/0`.
    - `REDIS_QUEUE_URL`: `redis://redis-queue:6379/0`.
    - `AUTH_JWT_ACCESS_TOKEN_JWKS_URI`: `http://jwks-server/.well-known/access-jwks.json`.
    - `AUTH_JWT_REFRESH_TOKEN_JWKS_URI`: `http://jwks-server/.well-known/refresh-jwks.json`.

    `MFA_PASSKEY_RP_ID` and `MFA_PASSKEY_ORIGINS` stay `localhost` and `http://localhost:3000`, because the browser still opens `http://localhost:3000`.

    With a `DOCKER_*` password set, the credentials stay in the URLs, in the form of [Push the schema and seed][ref-doc-installation-push] and [Run the application][ref-doc-installation-run] with the service name and the container port in place of `localhost` and the host port: `mongodb://<user>:<password>@mongo:27017/...` and `redis://:<password>@redis-cache:6379/0`.

2. Start the dependencies and the `apis` container. The first start builds the image:

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis up -d
    ```

3. Check that `apis` and every dependency report `healthy`. The `apis` health check has a 30-second start period:

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis ps
    ```

4. Push the schema and seed from inside `apis`. The host cannot resolve `mongo`, so a command that reads `.env` runs in the container. Run the three commands one at a time, in this order: the push regenerates the client while the watcher rebuilds `dist/`, so `pnpm migration:fresh` as one command fails here with `ERR_MODULE_NOT_FOUND`. The `termPolicy` seed uploads to the two buckets, so the storage keys and buckets must be real: [Generate keys and .env][ref-doc-installation-keys].

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm db:migrate
    docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm migration:build
    docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm migration:seed
    ```

5. Work on the code. `src/` and `prisma/` are bind-mounted, so the watcher in the container rebuilds on an edit under `src/`. Three changes need a command:
    - After a schema edit, run `pnpm db:generate` on the host for its type check, restart the container, whose start runs `pnpm generate` into its own `src/generated`, then push the schema as in step 4:

        ```bash
        pnpm db:generate
        docker compose --env-file .env.docker --profile deps --profile apis restart apis
        docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm db:migrate
        ```

    - After an `.env` edit, restart the container: the application reads `.env` at boot and the watcher does not watch it:

        ```bash
        docker compose --env-file .env.docker --profile deps --profile apis restart apis
        ```

    - After a change to `package.json`, the lockfile, `pnpm-workspace.yaml`, `.swcrc`, `nest-cli.json`, or a `tsconfig*.json`, rebuild the image:

        ```bash
        docker compose --env-file .env.docker --profile deps --profile apis up -d --build
        ```

## Check the result

- The log of `apis` prints `Application URL` as `http://0.0.0.0:3000/api`, the bound host of `APP_HTTP_HOST`. The host reaches the API at `http://localhost:3000/api`, or at the `DOCKER_APIS_PORT` port:

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis logs apis
    ```

- `http://localhost:3000/api/public/hello` answers 200 with the body of [Check it works][ref-doc-installation-check]: the date, the application name, and the message `Hello! Welcome.`.
- The database health check answers 200 and reports `database`, `redis`, and `queue` as `up` in the body of [Check it works][ref-doc-installation-check].
- If `apis` resets connections on port 3000 or cannot reach MongoDB, Redis, or the JWKS server: the container reads the same `.env`, and `.env.example` holds the host values, where `localhost` inside the container is the container itself. Write the six values of step 1.

## Related tasks

- [Run the application on the host][ref-doc-installation]: stop `apis` so host port `3000` is free (the dependencies keep running), set the six keys of step 1 back in `.env`, and run `pnpm start:dev`. Run the application one way at a time.

    ```bash
    docker compose --env-file .env.docker --profile deps --profile apis stop apis
    ```

    The keys: `APP_HTTP_HOST` as `localhost`; `DATABASE_URL` with `localhost` and `directConnection=true`; `REDIS_CACHE_URL` and `REDIS_QUEUE_URL` on `localhost:6380` and `localhost:6379`; both JWKS URIs on `localhost:3011`.

- [Look up a Compose command][ref-doc-reference-commands]: stop, restart, and follow the logs of the application and the Compose dependencies.
- [Deploy the application][ref-doc-production]: the `ci/docker-compose.yml` way, with `migrate` pushing the schema.

<!-- REFERENCES -->

[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-installation-clone]: ../getting-started/installation.md#1-clone-and-install
[ref-doc-installation-env-docker]: ../getting-started/installation.md#2-create-envdocker
[ref-doc-installation-keys]: ../getting-started/installation.md#3-generate-keys-and-env
[ref-doc-installation-check]: ../getting-started/installation.md#7-check-it-works
[ref-doc-installation-push]: ../getting-started/installation.md#5-push-the-schema-and-seed
[ref-doc-installation-run]: ../getting-started/installation.md#6-run-the-application
[ref-doc-reference-commands]: ../reference/commands.md#docker-compose
[ref-doc-reference-configuration]: ../reference/configuration.md#compose-variables
[ref-doc-dependencies]: ../concepts/dependencies.md
[ref-doc-production]: ../production.md
