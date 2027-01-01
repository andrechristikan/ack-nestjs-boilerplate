---
title: Production
description: How to deploy interchangeable apis instances in Docker with your own dependencies or with Docker Compose on one host, with the keys, variables, image, schema push, release workflows, production recommendations, cloud setup, and checks a deployment needs.
---

# Production

This page shows how to deploy the application and lists the values a deployed environment sets, for a developer who runs it on one or several hosts.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Topology](#topology)
- [Keys and secrets](#keys-and-secrets)
- [Variables set by hand](#variables-set-by-hand)
- [The application image](#the-application-image)
- [Schema push and seed](#schema-push-and-seed)
- [Deploy the application](#deploy-the-application)
    - [Docker](#docker)
    - [Docker Compose](#docker-compose)
    - [Security on a single host](#security-on-a-single-host)
- [CI/CD](#cicd)
    - [The release workflow](#the-release-workflow)
    - [GitHub variables and secret](#github-variables-and-secret)
    - [Prerequisites on each instance](#prerequisites-on-each-instance)
    - [Operator steps](#operator-steps)
    - [Version release](#version-release)
    - [Another CI system](#another-ci-system)
- [Production recommendations](#production-recommendations)
- [Cloud setup](#cloud-setup)
    - [Object storage](#object-storage)
    - [S3 buckets](#s3-buckets)
    - [SES identity and templates](#ses-identity-and-templates)
    - [Runtime IAM policies](#runtime-iam-policies)
    - [Setup keys for the seeds](#setup-keys-for-the-seeds)
- [Observability](#observability)
- [Check the deployment](#check-the-deployment)

## Related Documents

- [Installation][ref-doc-installation]: the same stack on one machine, with the Compose dependencies that a deployed host runs
- [Configuration Reference][ref-doc-reference-configuration]: the keys and `DOCKER_*` variables that Variables set by hand and Docker Compose set
- [Commands Reference][ref-doc-reference-commands]: the scripts and Compose commands the deployment runs
- [Dependencies][ref-doc-dependencies]: how the application answers when MongoDB or Redis is down, which the deployment check reports as 503
- [TLS Guide][ref-doc-guide-tls]: the proxy, the dependency URLs, and the local client that Production recommendations apply
- [Vault Guide][ref-doc-guide-vault]: the bundled Vault that serves the single Compose host
- [Vault][ref-doc-vault]: how the bundled Vault works and what a Vault that several hosts reach needs, which Production recommendations list for env files kept in Vault
- [Sensitive Data Reference][ref-doc-reference-sensitive-data]: the personal level that the log sink of Observability applies
- [Architecture][ref-doc-architecture]: the rule that keeps every instance interchangeable, which Topology relies on

## Overview

- The application ships as one image built from `ci/dockerfile`. A second target of the same file, `migrate`, pushes the schema.
- The application always runs in Docker. MongoDB, two Redis instances, and a JWKS host are separate services it connects to, and two ways provide them:
    - [Docker](#docker): your own dependencies on separate hosts, a managed or self-run MongoDB replica set, two Redis instances, and a JWKS host, with the application container started by `docker run`.
    - [Docker Compose](#docker-compose): one host runs the dependencies and the application from `ci/docker-compose.yml`.
- [CI/CD](#cicd): `release.yml` builds the image and replaces the container on an EC2 instance. It delivers the application only, for either way.
- Both ways end with the application answering `GET /api/public/hello`.
- Neither the image nor a workflow runs the seeds: [Schema push and seed](#schema-push-and-seed).
- Every environment (`development`, `staging`, `production`) has its own `.env`, keys, and hosts.
- Before you start: Docker Engine on each host, plus the Compose plugin for Docker Compose, and Node.js 26.13.x+ on the machine that generates the keys.

The two ways differ as follows:

|  | Docker | Docker Compose |
| --- | --- | --- |
| Failure domain | Each dependency fails apart from the `apis` hosts | One host holds `apis`, MongoDB, both Redis instances, the JWKS server, BullBoard, and the optional `vault` profile |
| Scaling `apis` | Instances on any number of hosts behind a load balancer | Containers of the same image on that host, joined to `app-network` |
| MongoDB and Redis backups and upgrades | The provider's, or yours on the hosts you run | The `mongo_data` and `redis_queue_data` volumes are yours to back up, and an upgrade changes the pinned image tags |
| What is exposed | What the dependencies publish, reached from the application hosts over the network, with the TLS that the [TLS Guide][ref-doc-guide-tls] gives | `127.0.0.1:3000` and `127.0.0.1:3010`, which the operator's TLS proxy serves over HTTPS |
| Setup effort | Provision and secure the dependencies, publish the JWKS files, then start the application | Write the Compose variable file, then one Compose command starts the dependencies and the application |

Run your own dependencies on separate hosts; the single host fits a first or small deployment that has none yet.

## Topology

The diagram shows Docker: a proxy in front of interchangeable `apis` instances that share one set of dependencies. Docker Compose runs the same boxes together on one host.

```mermaid
flowchart TB
    LB["Proxy or load balancer<br/>TLS ends here"]
    subgraph APIS["Interchangeable apis instances"]
        A1["apis instance 1"]
        A2["apis instance N"]
    end
    subgraph SHARED["Shared by every instance"]
        MONGO["MongoDB<br/>replica set"]
        RC["Redis cache"]
        RQ["Redis queue"]
        JWKS["JWKS host"]
    end
    LB --> APIS
    APIS --> SHARED
```

- The application runs as several interchangeable `apis` instances. No state another instance needs lives in process memory or on local disk, so a load balancer needs no session affinity.
- Each instance serves HTTP and runs the BullMQ workers, so any instance takes any job. A recurring job is a BullMQ job scheduler, so one instance runs each tick.
- With Docker, instances on any number of hosts share the external MongoDB replica set, the cache Redis, the queue Redis, and the JWKS URLs, behind a load balancer that reaches each host's proxy.
- With Docker Compose, the `deps` profile of `ci/docker-compose.yml` runs MongoDB, both Redis instances, the JWKS server, and BullBoard, and the `apis` profile runs `migrate` and `apis`, all on `app-network`. No database, Redis, or JWKS port is published.
- A further `apis` container on a Compose host is the `docker run` of step 6 of [Docker](#docker) with `--network app-network`, its own name, and its own loopback port, as `release.yml` starts it.
- `apis` publishes `127.0.0.1:3000` and BullBoard publishes `127.0.0.1:3010`. TLS ends at a proxy on the same host: [TLS Guide][ref-doc-guide-tls]. The Compose files hold no proxy service and no bind-address variable.

## Keys and secrets

A deployment needs these files:

- `.env`, which carries the JWT private keys, the key ids, and both encryption secrets.
- `keys/access-jwks.json` and `keys/refresh-jwks.json`, which a JWKS host serves.
- `keys/mongo-keyfile`, which only the Compose `mongo` service mounts.
- `.env.docker`, which carries the Compose variables. A deployed host writes it by hand and never pulls it from Vault. `ci/docker-compose.yml` requires eleven of its variables: [Compose variables][ref-doc-reference-configuration-compose].

One script writes the first three. Run it once per environment before the first start, because every run replaces the keys. Every `apis` instance of an environment shares the same `.env` keys and JWKS files, so copy the results to each instance and never generate them again per host.

1. Generate the files with one of two commands. They are alternatives, so run only one:
    - On a machine with Node.js 26.13.x+ and the repository dependencies:

        ```bash
        pnpm generate:secret --direct-insert
        ```

    - On the host itself, with Node.js 26.13.x+ and no `pnpm install`, because the script uses only built-in modules:

        ```bash
        node scripts/generate-secret.ts all --direct-insert
        ```

2. Move the results to where they run: `.env` to each application host, the JWKS files to the JWKS host, and for a Compose host all of them into its checkout.
3. On a Compose host, `DOCKER_APIS_UID` and `DOCKER_APIS_GID` in `.env.docker` hold the user and group id of the account that owns `.env`, which `stat -c '%u %g' .env` prints on Linux. `.env` stays at mode 600, and `apis` and `migrate` run as that user: [Docker Compose](#docker-compose).

## Variables set by hand

The script leaves these for the operator. The list holds the variables every deployment sets. The integration variables are in [Cloud setup](#cloud-setup) (the storage and SES settings, buckets, and the sender addresses) and [Observability](#observability) (`SENTRY_*` and `LOGGER_*`), and every other key is in the [Configuration Reference][ref-doc-reference-configuration].

- `APP_ENV`: `production`, `staging`, or `development`.
- `APP_HTTP_HOST`: `0.0.0.0` in a container. With `localhost` the application listens on the container's loopback and the published port resets connections.
- `APP_HTTP_PORT`: `3000`. The image exposes 3000 and its health check calls it.
- `APP_HTTP_TRUSTED_PROXIES`: required when `APP_ENV` is `production`. It lists the proxy networks whose forwarding headers Express trusts: the presets `loopback`, `linklocal`, and `uniquelocal`, IP addresses, and CIDRs, never a hop count or `true`.
    - Outside production an empty value trusts no proxy, so `req.ip` is the socket peer and a client cannot forge it through `X-Forwarded-For`.
    - A proxy on the same host reaches the container from the Docker network's gateway, a private address, so `uniquelocal` covers it: [TLS Guide][ref-doc-guide-tls-proxy].
    - Behind a CDN that connects from public addresses, a value without the provider's CIDRs puts every client in one rate-limit bucket.
- `REQUEST_CORS_ALLOWED_ORIGINS`: the allowed origins. A `*` entry is refused in production.
- `DATABASE_DEBUG_ENABLED`: `false`. `true` is refused in production.
- `LOGGER_FILE_ENABLED`: `false`. The `apis` container has a read-only root filesystem and a `/tmp` tmpfs only.
- `MFA_TOTP_ISSUER`, `MFA_PASSKEY_RP_ID`, and `MFA_PASSKEY_ORIGINS`: the passkey origins list exact origins, `https://*.<domain>` under the RP id, or `android:apk-key-hash:<hash>`. A `*` entry is refused in production.
- `FRONTEND_NAME`, `FRONTEND_BASE_URL`, `AUTH_JWT_ISSUER`, and `AUTH_JWT_AUDIENCE`: the values of your deployment.
- `DATABASE_URL`, `REDIS_CACHE_URL`, `REDIS_QUEUE_URL`, and the two JWKS URIs: their values depend on whether the dependencies are your own or the Compose services.
- `STORAGE_PUBLIC_BASE_URL`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_BUCKET`, and `STORAGE_PRIVATE_BUCKET`, plus `STORAGE_ENDPOINT` for a provider other than AWS S3: [Object storage](#object-storage).

The fixed values of the list, for a proxy on the same host:

```bash
APP_ENV=production
APP_HTTP_HOST=0.0.0.0
APP_HTTP_PORT=3000
APP_HTTP_TRUSTED_PROXIES=uniquelocal
DATABASE_DEBUG_ENABLED=false
LOGGER_FILE_ENABLED=false
```

Where the application reads its settings:

- It reads the process environment and `.env` once at boot. The process environment wins, and no `.env.<APP_ENV>` file is loaded.
- A variable in the container environment satisfies validation, so a deployment that sets every variable needs no mounted file. The image creates an empty `.env`, and a mounted file replaces it.
- A container with neither a mounted `.env` nor the variables fails validation at boot and exits with code 1.
- A mounted `.env` must be readable by the container user, so the containers run as the owner of the file: `--user` in the release and in Docker, `DOCKER_APIS_UID:DOCKER_APIS_GID` in Compose.

Passkeys on mobile clients need two files served from the RP id domain:

- iOS reports the origin `https://<rpId>` and needs `/.well-known/apple-app-site-association` with a `webcredentials` entry.
- Android needs `/.well-known/assetlinks.json` and its `android:apk-key-hash:<hash>` entry in `MFA_PASSKEY_ORIGINS`.

## The application image

Build from the repository root:

```bash
docker build -f ci/dockerfile -t ack-nestjs-boilerplate-api .
```

`ci/dockerfile` has four stages:

- `base` starts from the Node.js 26.13.x+ alpine image and enables corepack, so pnpm comes from `packageManager`.
- `builder` installs dependencies with `--frozen-lockfile`, runs `pnpm generate`, then `pnpm build`, whose closing `pnpm typecheck` is the only type check. It then runs `chmod -R a+rX dist prisma package.json`, so `apis` and `migrate`, which run as the host owner of `.env`, read every file whatever mode the checkout gave it.
- `migrate` extends `builder` and runs `prisma db push --skip-generate` through `node`, with no data-loss flag. Build it with `--target migrate`.
- `main` starts from `base`, sets `NODE_ENV=production`, installs production dependencies only, copies `dist/` and `package.json`, creates the user `ec2-user`, and starts as it.

Facts about the image:

- It starts as `ec2-user`, a non-root user, with `node dist/main.js`. No `pnpm` or init wrapper runs.
- `/app` is root-owned, and what the application reads there (`dist/`, `package.json`, `node_modules/`) is world-readable. `ci/docker-compose.yml` and `release.yml` start the container as the host owner of `.env`, which replaces the `ec2-user` default.
- Both `pnpm install` steps keep the pnpm store and cache in BuildKit cache mounts, out of the image.
- The workflows run Node.js `lts/*`, the root `dockerfile` floats on `node:lts-alpine`, and `ci/dockerfile` names one exact Node.js alpine tag from the 26.13.x+ line, which Dependabot bumps within the major. CI follows the LTS line, so CI reaches the next LTS before the `ci/` image does.
- It exposes port 3000, and its health check calls `http://127.0.0.1:3000/api/public/hello`.
- It carries no `keys/`. The build creates an empty `.env`.
- It lacks the Prisma CLI and the Nest CLI, so the schema push runs from the `migrate` image.
- A schema or dependency change ships only in a rebuilt image.
- The application validates and reads `APP_ENV`. `bootstrapApplication` overwrites `NODE_ENV` with that value.

## Schema push and seed

- The `migrate` image pushes the schema with `prisma db push --skip-generate`, never with a data-loss flag. Docker Compose runs it as the `migrate` service. With Docker, build it and run it once on an application host, with the image and the mounts `release.yml` uses (the account that owns `.env` as the user, `.env` mounted read-only) and no network flag, because any Docker bridge network reaches hosts outside Docker and no Compose network is needed:

    ```bash
    docker build -f ci/dockerfile --target migrate -t ack-nestjs-boilerplate-migrate .
    docker run --rm \
      --user "$(stat -c '%u:%g' .env)" \
      --volume "$PWD/.env":/app/.env:ro \
      ack-nestjs-boilerplate-migrate
    ```

- The seeds run in a one-off Node.js container with the checkout mounted. The seed process builds the same `CommonModule` as the API, validates the whole `.env`, and opens the same connections. This command runs as the invoking user and reads the checkout's `.env`. On a Compose host it joins `app-network`, as written. With Docker, run it on an application host's checkout, because the network rules admit only the application hosts, and drop the `--network` line, because any Docker bridge network reaches hosts outside Docker and no Compose network is needed:

    ```bash
    docker run --rm \
      --user "$(id -u):$(id -g)" \
      --network app-network \
      -e HOME=/tmp \
      -e PATH=/tmp/bin:/usr/local/bin:/usr/bin:/bin \
      -v "$PWD":/app -w /app \
      node:26-alpine \
      sh -c 'npm install -g --prefix /tmp corepack && corepack enable --install-directory /tmp/bin && pnpm install --frozen-lockfile --ignore-scripts && pnpm generate && pnpm migration:build && pnpm migration:seed'
    ```

- The order is the schema push, then `pnpm migration:build`, then `pnpm migration:seed`, each its own command. `pnpm migration:fresh` wipes the database with `prisma db push --force-reset`, then runs the seeds, as one command, and it fails in a container whose watcher rebuilds `dist/` (the `apis` container of the root `docker-compose.yml`): [Seed Guide][ref-doc-guide-seed-reset].
- A seed that throws ends `pnpm migration:seed` with exit code 1 and skips the seeds after it.
- Seed data depends on `APP_ENV`:
    - The `apiKey` seed writes keys for `local` only, and `MigrationApiKeyData` (`src/migration/data/migration.api-key.data.ts`) holds an empty list for every other environment. Every public route but the liveness route needs `x-api-key`, so add the keys for your environment there before seeding. The data shape is in [Add a seed][ref-doc-guide-seed-add].
    - The `user` seed writes the superadmin, admin, and user accounts, and outside `local` it gives each new account a random password (`src/migration/data/migration.user.data.ts` holds `password: null`). The seed prints `<email> <password>` for each new account once, under `Generated user passwords, shown once:`. The first administrator logs in as `superadmin@mail.com` with that password, so keep the seed output. A rerun prints nothing for an account that exists.
    - Edit the files in the checkout, seed, then restore them with `git checkout -- src/migration/data`. The edited values hold secrets and are never committed.
- `templateEmailNotification` is a separate command. It runs in the same container with the closing `pnpm migration:seed` replaced by the command, on a setup key pair: [Setup keys for the seeds](#setup-keys-for-the-seeds).

## Deploy the application

The application runs in Docker in both ways below. They differ in where MongoDB, the two Redis instances, and the JWKS host come from: the operator's own hosts or services in Docker, or Compose on the same host.

### Docker

MongoDB, two Redis instances, and a JWKS host run on their own hosts, managed or self-run. This way states what the application needs from them and starts the application container on one or several hosts. It covers neither how to run nor how to size those services.

| Service | Variable | Expected form |
| --- | --- | --- |
| MongoDB | `DATABASE_URL` | `mongodb://<host>:<port>/<database>?retryWrites=true&w=majority&replicaSet=<name>`, or `mongodb+srv://<host>/<database>?retryWrites=true&w=majority` |
| Redis cache | `REDIS_CACHE_URL` | `redis://<host>:<port>/<database number>`, or `rediss://` for TLS |
| Redis queue | `REDIS_QUEUE_URL` | `redis://<host>:<port>/<database number>`, or `rediss://` for TLS |
| JWKS host | `AUTH_JWT_ACCESS_TOKEN_JWKS_URI` | A URL that answers `GET` with the content of `keys/access-jwks.json` |
| JWKS host | `AUTH_JWT_REFRESH_TOKEN_JWKS_URI` | A URL that answers `GET` with the content of `keys/refresh-jwks.json` |

- MongoDB is a replica set, because transactions need one. A server that requires authentication takes `<user>:<password>@` before the host and `authSource=<database where the user lives>` in the query.
- The cache and the queue are two Redis instances. The cache evicts keys when it is full, and the queue holds BullMQ jobs and never evicts them. A password goes in the URL as `redis://:<password>@<host>:<port>/<database number>`.
- A special character in a password is percent-encoded.
- Each JWKS file holds one key whose `kid` equals the matching `AUTH_JWT_ACCESS_TOKEN_KID` or `AUTH_JWT_REFRESH_TOKEN_KID`. The API verifies tokens against the JWKS URIs.

Steps:

1. Clone the repository and stay in its root.
2. Generate the keys and `.env`: [Keys and secrets](#keys-and-secrets).
3. Publish the two JWKS files on the JWKS host at the URLs that go into `.env`.
4. Set the variables of [Variables set by hand](#variables-set-by-hand) and the five in the table.
5. Push the schema with the `migrate` image and seed from an application host's checkout: [Schema push and seed](#schema-push-and-seed).
6. Start the application. This command builds the image and starts it with the hardening of `release.yml`: `.env` mounted read-only, the account that owns the file as the user, a read-only root with a `/tmp` tmpfs, every capability dropped, `no-new-privileges`, and the port published on `127.0.0.1` only. It leaves out the release's `app-network` and its 1 GB memory and 1 CPU limits, so add limits that fit the host. `stat -c` is the Linux form:

    ```bash
    docker build -f ci/dockerfile -t ack-nestjs-boilerplate-api .
    docker run -d --name ack-nestjs-boilerplate-api \
      --publish 127.0.0.1:3000:3000 \
      --user "$(stat -c '%u:%g' .env)" \
      --read-only --tmpfs /tmp \
      --cap-drop ALL --security-opt no-new-privileges:true \
      --restart unless-stopped \
      --volume "$PWD/.env":/app/.env:ro \
      ack-nestjs-boilerplate-api
    ```

7. On each further application host, clone the repository at the same revision, copy the same `.env`, and run step 6, then put a load balancer in front that reaches each host's proxy: [TLS Guide][ref-doc-guide-tls].
8. Check the deployment on `127.0.0.1:3000`: [Check the deployment](#check-the-deployment).

The connection to the dependencies is encrypted only where the URLs say so: [TLS Guide][ref-doc-guide-tls].

### Docker Compose

One host runs the whole stack from the repository checkout with `ci/docker-compose.yml`. It is for one host only: to run `apis` on more than one host, move the deployment to [Docker](#docker).

- The `deps` profile starts `mongo` (a single-node replica set), `redis-queue`, `redis-cache`, `jwks-server`, and `bullboard`.
- The `apis` profile starts `migrate`, which pushes the schema, and then `apis`, which waits for `migrate` to complete and for the dependencies to report healthy.
- `apis` and `migrate` mount the root `.env` read-only at `/app/.env`.
- `apis`, `mongo`, both Redis services, `jwks-server`, `bullboard`, and `vault` restart unless stopped, so the stack returns after a host reboot. `migrate` runs once.
- A missing file under `keys/` fails the start, because the bind mounts set `create_host_path: false`.

Steps:

1. Clone the repository on the host and stay in its root.
2. Generate the keys and `.env`: [Keys and secrets](#keys-and-secrets).
3. Write `.env.docker` with the eleven required variables: [Compose variables][ref-doc-reference-configuration-compose]. `DOCKER_APIS_UID` and `DOCKER_APIS_GID` hold the user and group id of the account that owns `.env`, which `stat -c '%u %g' .env` prints on Linux. Compose reads the whole file, so a host that starts only the `deps` profile still sets all eleven.
4. Set the variables of [Variables set by hand](#variables-set-by-hand), with the URLs pointing at the Compose services and the credentials that `.env.docker` sets. The application account is the `DOCKER_MONGO_APP_*` user:

    ```bash
    DATABASE_URL=mongodb://<app user>:<password>@mongo:27017/<app database>?authSource=<app database>&retryWrites=true&w=majority&replicaSet=rs0
    REDIS_CACHE_URL=redis://:<cache password>@redis-cache:6379/0
    REDIS_QUEUE_URL=redis://:<queue password>@redis-queue:6379/0
    AUTH_JWT_ACCESS_TOKEN_JWKS_URI=http://jwks-server/.well-known/access-jwks.json
    AUTH_JWT_REFRESH_TOKEN_JWKS_URI=http://jwks-server/.well-known/refresh-jwks.json
    ```

5. Start the dependencies and wait until they report healthy:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile deps up -d
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile deps ps
    ```

6. Start `migrate` and `apis`. Compose builds the image on the first start:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile deps --profile apis up -d
    ```

7. Seed the database. The Compose services publish no port, so the seeds run in the one-off container of [Schema push and seed](#schema-push-and-seed) on `app-network`.
8. Check the deployment on `127.0.0.1:3000`: [Check the deployment](#check-the-deployment). The service list shows `apis` as `healthy`:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile deps --profile apis ps
    ```

| Service | Published | Notes |
| --- | --- | --- |
| `apis` | `127.0.0.1:3000` | Plain HTTP, behind the TLS proxy |
| `bullboard` | `127.0.0.1:3010` | Behind the `DOCKER_BULLBOARD_*` login, reached through the TLS proxy |
| `mongo`, `redis-queue`, `redis-cache`, `jwks-server` | none | Reachable on `app-network` only |

### Security on a single host

`ci/docker-compose.yml` already sets:

- No published MongoDB, Redis, or JWKS port: those services are reachable on `app-network` only.
- `apis` on `127.0.0.1:3000` and BullBoard on `127.0.0.1:3010`, so neither listens on a public interface.
- For `apis`, a read-only root, a `/tmp` tmpfs, every capability dropped, and `no-new-privileges`.
- For `redis-queue`, `redis-cache`, and `bullboard`, every capability dropped and `no-new-privileges`. `jwks-server` does the same but keeps `CHOWN`, `SETGID`, and `SETUID`, which nginx needs to start its workers.
- CPU and memory limits on `apis` (1 CPU and 1 GB), `mongo`, both Redis services, `jwks-server`, and `bullboard`.
- Passwords from `.env.docker` for the MongoDB root and application accounts, both Redis instances, and the BullBoard login, which Compose refuses to start without.
- MongoDB with `--keyFile` (`keys/mongo-keyfile`) and `--auth`.

The operator adds what [Production recommendations](#production-recommendations) lists: the TLS proxy with its certificates and the firewall with HTTPS and SSH to the host, HTTP only for an ACME HTTP-01 challenge or a redirect when the proxy uses one, and the published dependency ports for the allowed client addresses only ([TLS Guide][ref-doc-guide-tls]), backups of the volumes `mongo_data` and `redis_queue_data`, and OS and Docker updates.

The traffic inside `app-network` is plain and never leaves the host. The Compose files ship static service credentials, an optional Vault profile, and logs on standard output. Short-lived credentials, a mandatory secret manager, log shipping, and log rotation are the deployment's.

## CI/CD

Two workflows release the application. Both run `ci.yml` first, and both start only on `workflow_dispatch`. CI/CD releases the application container whichever way runs the dependencies, and the dependencies are out of its scope.

- `release.yml` builds the image, pushes it to Amazon ECR, and replaces the container on one EC2 instance through AWS Systems Manager.
- `release-version.yml` creates a GitHub release from `main`.

The diagram shows the jobs of `release.yml` in order.

```mermaid
flowchart TB
    CI["ci"] --> RESOLVE["resolve<br/>branch to environment"]
    RESOLVE --> BUILD["build_image<br/>app and migrate images to ECR"]
    BUILD --> DEPLOY["deploy<br/>SSM command on the instance"]
```

### The release workflow

- `resolve` maps `main` to `production` and keeps `staging` and `development`. Any other branch deploys nothing.
- Each later job declares `environment:` and reads the variables and secrets of that GitHub environment by the plain names in the table below, so `production`, `staging`, and `development` each hold their own values under the same names.
- `build_image` assumes an AWS role through OIDC, builds `ci/dockerfile`, and pushes the application image tagged `sha-<short sha>` and `<environment>`, plus `latest` for `production`. It also pushes the `migrate` target tagged `migrate-sha-<short sha>`. Both carry provenance and an SBOM.
- Neither `docker/build-push-action` step sets `platforms:`, so the images build for the `ubuntu-latest` runner, x86_64, and the EC2 instance runs x86_64.
- An arm64 (Graviton) instance needs `platforms: linux/arm64` on both `docker/build-push-action` steps, built through QEMU (`docker/setup-qemu-action`) or on an arm64 runner.
- `deploy` runs one shell script on the instance with `aws ssm send-command`, one deploy at a time per environment:
    1. Log in to ECR and pull both images.
    2. Run the `migrate` image once on `app-network`. A failed push stops the release before the application is replaced.
    3. Remove the old container.
    4. Start the new container on `app-network` as the owner of `.env` (read through `stat`), with a read-only root, a `/tmp` tmpfs, every capability dropped, `no-new-privileges`, 1 GB, 1 CPU, `127.0.0.1:<DOCKER_HOST_PORT>:3000` published, and `.env` mounted read-only.
    5. Probe `/api/public/hello` with `curl` up to 30 times, 2 seconds apart, until one succeeds. When none succeeds, because nothing answers or the HTTP status is 400 or higher, the job fails with the old container already removed.
    6. Prune unused images older than 24 hours.
- The job waits for the SSM invocation and fails unless it ends in `Success`.
- A release that fails before the old container is removed, at an image pull or at `migrate`, leaves that container in place. A release that fails after the removal leaves no new container or one that does not answer, and reverting the change in the repository and running the release again restores a working one.
- The workflow deploys to one instance per environment: `EC2_INSTANCE_ID` names it, and the job polls that one invocation. Releasing a second instance is the deployment's change to the `deploy` job, which sends the same command list to each instance. Each instance holds its own `.env` and `app-network`. Several instances of one environment share one set of dependencies, so every instance's `.env` points at the same MongoDB and Redis.

### GitHub variables and secret

Each GitHub environment holds these values:

| Kind | Name | Used for |
| --- | --- | --- |
| Variable | `AWS_DEPLOY_ROLE_ARN` | The role the workflow assumes through OIDC |
| Variable | `AWS_REGION` | Region of the role, ECR, and the instance |
| Variable | `AWS_ECR_REPOSITORY_URI` | ECR repository the images go to |
| Variable | `DOCKER_CONTAINER_NAME` | Container name, hostname, and the directory under `/home/ec2-user/` |
| Variable | `DOCKER_HOST_PORT` | Host port published to container port 3000 |
| Secret | `EC2_INSTANCE_ID` | The instance the SSM command targets |

### Prerequisites on each instance

- Docker, the AWS CLI, `curl`, and the SSM agent installed.
- An instance role that pulls from ECR.
- The `/home/ec2-user` home, under which the deploy reads `<DOCKER_CONTAINER_NAME>/.env`.
- An x86_64 CPU, or `platforms:` changed as [The release workflow](#the-release-workflow) says.
- A complete `.env` (the dependency URLs and the keys) at `/home/ec2-user/<DOCKER_CONTAINER_NAME>/.env` at mode 600. The release starts the container as the owner of that file, read through `stat`.
- The Docker network `app-network`, on which `release.yml` runs `migrate` and the application. This command creates it once and is safe to repeat:

    ```bash
    docker network inspect app-network >/dev/null 2>&1 || docker network create app-network
    ```

### Operator steps

1. Create the ECR repository the images go to.
2. Create an IAM OIDC identity provider for GitHub and the deploy role the workflow assumes. The role trusts the repository's GitHub environments and allows the ECR login and image push, `ssm:SendCommand` on the instance with the `AWS-RunShellScript` document, and `ssm:GetCommandInvocation`.
3. Create the GitHub environments `development`, `staging`, and `production`, then set the five variables and the `EC2_INSTANCE_ID` secret in each.
4. Prepare the instance, its `.env` and `app-network` included: [Prerequisites on each instance](#prerequisites-on-each-instance).
5. In GitHub Actions, run the `Release` workflow on `main`, `staging`, or `development`, from the Actions tab or with the GitHub CLI. `ci.yml` runs first, then the images build, the schema is pushed, and the instance updates:

    ```bash
    gh workflow run release.yml --ref main
    ```

6. Check the deployment on the instance at `127.0.0.1:<DOCKER_HOST_PORT>`: [Check the deployment](#check-the-deployment).
7. Seed the database once, after the first release has pushed the schema, with the one-off container of [Schema push and seed](#schema-push-and-seed), from a checkout on a host the dependencies admit, the instance included, with that instance's `.env`.

### Version release

`release-version.yml` runs from `main` only. It builds `sbom.cdx.json` from the lockfile with `pnpm sbom`, then creates the GitHub release `v<version>` with generated notes and the SBOM attached.

### Another CI system

Another CI system needs these steps:

1. Check out the revision to release.
2. Build the application image, `docker build -f ci/dockerfile -t <registry>/<image>:<tag> .`, and the `migrate` image with `--target migrate`.
3. Push both images to a registry the target can pull from.
4. Run the `migrate` image once against the database, with the same `.env`, before replacing the application.
5. Seed the database once with the one-off container: [Schema push and seed](#schema-push-and-seed).
6. Run the application image with port 3000 published and `.env` mounted or the variables set in its environment.
7. Make MongoDB, both Redis instances, and the JWKS host reachable from the container.
8. Check the deployment.

## Production recommendations

A production deployment applies these:

- TLS on client traffic at a proxy and on every dependency connection that crosses a network (your own dependencies, and a local client to the Compose dependencies), while `apis` and the Compose dependencies stay plain on `app-network`: [TLS Guide][ref-doc-guide-tls].
- Vault as a network service when env files are kept in Vault: [Vault as a network service][ref-doc-vault-network].
- Backups of MongoDB and the queue Redis: the volumes `mongo_data` and `redis_queue_data` on Docker Compose, the provider's or yours with Docker.
- A firewall: HTTPS and SSH to the host, HTTP only for an ACME HTTP-01 challenge or a redirect when the proxy uses one, the published dependency ports for the allowed client addresses only, and on a dependency only the application hosts. A rule for a published port goes in the `DOCKER-USER` chain or the cloud security group: [TLS Guide][ref-doc-guide-tls].
- BullBoard, on a Compose host, behind the TLS proxy with its `DOCKER_BULLBOARD_*` login: [TLS Guide][ref-doc-guide-tls].
- OS and Docker updates on every host.
- Log shipping and log rotation, because the containers log to standard output: [Observability](#observability).

## Cloud setup

Object storage and SES each run on their own key pair with the permissions the running application needs, and the `templateEmailNotification` seed runs on a setup key pair that only the one-off seed container reads. The application's env holds no setup key.

### Object storage

Storage is two S3-compatible buckets, the disks `public` and `private`, on one provider. The application starts only with both.

- `STORAGE_REGION`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_BUCKET`, `STORAGE_PRIVATE_BUCKET`, and `STORAGE_PUBLIC_BASE_URL` are required.
- `STORAGE_ENDPOINT` is the one optional key. Blank, the application talks to AWS S3. A set value points it at another S3-compatible provider, such as MinIO, and turns on path-style addressing, so a request goes to `<endpoint>/<bucket>/<key>`.
- `STORAGE_PUBLIC_BASE_URL` is the public bucket's base URL or its CDN base. The application joins it with the key, so a public object URL is `<base>/<key>`.
- Both disks share one key pair, so `STORAGE_ACCESS_KEY_ID` holds the permissions of both buckets: [Runtime IAM policies](#runtime-iam-policies).
- [S3 buckets](#s3-buckets) holds the bucket setup.

### S3 buckets

The buckets are unversioned, and `STORAGE_ACCESS_KEY_ID` holds the object actions and `s3:ListBucket`, and no bucket-configuration action: [Runtime IAM policies](#runtime-iam-policies). The policy, CORS, lifecycle, and public access block below are applied by your deployment tooling with its own credentials. No seed applies them. The policies and commands are AWS examples, and an S3-compatible provider needs its own equivalent.

- The public bucket serves photos and published term-policy content to anyone. Block public access leaves the policy free to apply, the policy allows public reads, and every request over plain HTTP is denied.
- The private bucket holds everything else. Block public access sets all four flags, and the policy denies every request over plain HTTP.
- A browser uploads straight to the provider with a signed `PUT` that carries the `Content-Type` and `Content-Length` headers it signed, so each bucket needs a CORS rule that allows `PUT` from the client origins with the `Content-Type` request header. The browser sets `Content-Length` itself. The client origins are the comma-separated entries of `REQUEST_CORS_ALLOWED_ORIGINS`, one `AllowedOrigins` value each. The rule exposes `ETag`, which a client reads from a part's response in a multipart upload.
- A server write over 8 MiB goes up as a multipart upload of 8 MiB parts, and the kit aborts a failed one on a best-effort basis. Parts of an upload that never completes stay billed until a lifecycle rule aborts them, so both buckets abort incomplete multipart uploads after 3 days.
- Exports and import CSVs live under `temporary/` (`storage.temporaryPath`) on the private bucket. A lifecycle rule scoped to that prefix expires them after 1 day. The rule prefix follows `storage.temporaryPath`: change both together.
- Warning: an expiration rule on the whole private bucket deletes draft term-policy content, so scope the expiration to the `temporary/` prefix.

Disable ACLs on both buckets with Object Ownership set to `BucketOwnerEnforced`:

```bash
aws s3api put-bucket-ownership-controls --bucket <public bucket> --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'
aws s3api put-bucket-ownership-controls --bucket <private bucket> --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'
```

Replace `<public bucket>`, `<private bucket>`, and the origins with your values.

Block public access on the public bucket, saved as `public-access-block-public.json`:

```json
{
    "BlockPublicAcls": true,
    "IgnorePublicAcls": true,
    "BlockPublicPolicy": false,
    "RestrictPublicBuckets": false
}
```

Block public access on the private bucket, saved as `public-access-block-private.json`:

```json
{
    "BlockPublicAcls": true,
    "IgnorePublicAcls": true,
    "BlockPublicPolicy": true,
    "RestrictPublicBuckets": true
}
```

Apply each to its bucket:

```bash
aws s3api put-public-access-block --bucket <public bucket> --public-access-block-configuration file://public-access-block-public.json
aws s3api put-public-access-block --bucket <private bucket> --public-access-block-configuration file://public-access-block-private.json
```

The public bucket policy, saved as `policy-public.json`. `PublicRead` lets every principal read objects, and `DenyInsecureTransport` denies every request that does not use TLS:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Sid": "PublicRead",
            "Effect": "Allow",
            "Principal": "*",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::<public bucket>/*"
        },
        {
            "Sid": "DenyInsecureTransport",
            "Effect": "Deny",
            "Principal": "*",
            "Action": "s3:*",
            "Resource": [
                "arn:aws:s3:::<public bucket>",
                "arn:aws:s3:::<public bucket>/*"
            ],
            "Condition": { "Bool": { "aws:SecureTransport": "false" } }
        }
    ]
}
```

The private bucket policy, saved as `policy-private.json`. It grants nothing: the application's access comes from its identity policy.

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Sid": "DenyInsecureTransport",
            "Effect": "Deny",
            "Principal": "*",
            "Action": "s3:*",
            "Resource": [
                "arn:aws:s3:::<private bucket>",
                "arn:aws:s3:::<private bucket>/*"
            ],
            "Condition": { "Bool": { "aws:SecureTransport": "false" } }
        }
    ]
}
```

Attach each policy to its bucket:

```bash
aws s3api put-bucket-policy --bucket <public bucket> --policy file://policy-public.json
aws s3api put-bucket-policy --bucket <private bucket> --policy file://policy-private.json
```

The public bucket CORS, saved as `cors-public.json`. The first rule takes the browser upload from the client origins. The second lets any origin read, because the public bucket serves its objects to anyone:

```json
{
    "CORSRules": [
        {
            "AllowedOrigins": ["<origin>"],
            "AllowedMethods": ["PUT"],
            "AllowedHeaders": ["Content-Type"],
            "ExposeHeaders": ["ETag"],
            "MaxAgeSeconds": 3000
        },
        {
            "AllowedOrigins": ["*"],
            "AllowedMethods": ["GET", "HEAD"],
            "MaxAgeSeconds": 3000
        }
    ]
}
```

The private bucket CORS, saved as `cors-private.json`. List every origin of the `REQUEST_CORS_ALLOWED_ORIGINS` list. `GET` and `HEAD` let a browser read an object through a signed download URL:

```json
{
    "CORSRules": [
        {
            "AllowedOrigins": ["<origin>"],
            "AllowedMethods": ["PUT", "GET", "HEAD"],
            "AllowedHeaders": ["Content-Type"],
            "ExposeHeaders": ["ETag"],
            "MaxAgeSeconds": 3000
        }
    ]
}
```

Apply each CORS configuration to its bucket:

```bash
aws s3api put-bucket-cors --bucket <public bucket> --cors-configuration file://cors-public.json
aws s3api put-bucket-cors --bucket <private bucket> --cors-configuration file://cors-private.json
```

The public bucket lifecycle, saved as `lifecycle-public.json`:

```json
{
    "Rules": [
        {
            "ID": "AbortIncompleteMultipartUploads",
            "Status": "Enabled",
            "Filter": { "Prefix": "" },
            "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 3 }
        }
    ]
}
```

The private bucket lifecycle, saved as `lifecycle-private.json`. The second rule expires the `temporary/` folder:

```json
{
    "Rules": [
        {
            "ID": "AbortIncompleteMultipartUploads",
            "Status": "Enabled",
            "Filter": { "Prefix": "" },
            "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 3 }
        },
        {
            "ID": "ExpireTemporary",
            "Status": "Enabled",
            "Filter": { "Prefix": "temporary/" },
            "Expiration": { "Days": 1 }
        }
    ]
}
```

Set each lifecycle configuration on its bucket:

```bash
aws s3api put-bucket-lifecycle-configuration --bucket <public bucket> --lifecycle-configuration file://lifecycle-public.json
aws s3api put-bucket-lifecycle-configuration --bucket <private bucket> --lifecycle-configuration file://lifecycle-private.json
```

### SES identity and templates

- `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, and `AWS_SES_REGION` (the SES region) are required.
- `AWS_SES_IDENTITY_ARN` is optional. When set, every send passes it as `SourceArn`. `EMAIL_NO_REPLY_ADDRESS` and `EMAIL_SUPPORT_ADDRESS` are the sender addresses.
- `AWS_SES_ENDPOINT` is optional. Blank, the application talks to AWS SES, and a set URL points the SES client at that endpoint.
- `pnpm migration templateEmailNotification --type seed` upserts every Handlebars template in SES, so it syncs a changed template. It sends one SES request per second: about 20 seconds when SES holds the 22 templates, about 45 seconds when it holds none. It always runs against SES, on the setup key pair: [Setup keys for the seeds](#setup-keys-for-the-seeds).

### Runtime IAM policies

The identity behind `STORAGE_ACCESS_KEY_ID` holds the S3 actions below, and the identity behind `AWS_SES_ACCESS_KEY_ID` holds the SES actions below. Each action maps from the commands the running application sends through `StorageObjectService` and `AwsSesService`.

| S3 action | Resource | Commands that need it |
| --- | --- | --- |
| `s3:GetObject` | the objects of both buckets | `GetObject` (the read of an uploaded object's first bytes, the source of a copy to the public bucket, and a presigned download) and `HeadObject` (the existence and size reads) |
| `s3:PutObject` | the objects of both buckets | `PutObject` (a direct write, the target of a copy, and a presigned upload) and the multipart upload commands (`CreateMultipartUpload`, `UploadPart`, and `CompleteMultipartUpload`), which a server write over 8 MiB sends |
| `s3:DeleteObject` | the objects of both buckets | `DeleteObject` |
| `s3:AbortMultipartUpload` | the objects of both buckets | `AbortMultipartUpload`, which aborts a failed multipart upload |
| `s3:ListMultipartUploadParts` | the objects of both buckets | `ListParts`, which the kit's multipart completion reads |
| `s3:ListBucket` | both buckets | `ListObjectsV2` (the storage health check, which lists one key of each bucket) |

- `s3:ListBucket` also decides the answer for a missing key. With it, `HeadObject` and `GetObject` answer 404, which the application reads as "no such object". Without it, S3 answers 403, which the application treats as an unexpected error (`AppUnknownException`, HTTP 500).
- A presigned URL allows one operation on one object until it expires, and it works only while the signing key is allowed that operation, so the same identity signs uploads and downloads.
- The identity holds the object actions and `s3:ListBucket`, and no bucket-configuration action (`s3:PutBucketPolicy`, `s3:PutBucketCORS`, `s3:PutLifecycleConfiguration`, `s3:PutBucketPublicAccessBlock`), because the application never changes a bucket.

| SES action | Resource | Commands that need it |
| --- | --- | --- |
| `ses:SendTemplatedEmail` | the verified sending identity, `arn:aws:ses:<region>:<account>:identity/<domain or address>`, the ARN `AWS_SES_IDENTITY_ARN` holds when set | `SendTemplatedEmail`, one email |
| `ses:SendBulkTemplatedEmail` | the verified sending identity, `arn:aws:ses:<region>:<account>:identity/<domain or address>`, the ARN `AWS_SES_IDENTITY_ARN` holds when set | `SendBulkTemplatedEmail`, one email per recipient |
| `ses:GetSendQuota` | `*` | `GetSendQuota`, which the SES health check calls |

- The running application sends no template command: it reads, creates, updates, and deletes no SES template. The template seed tries an update and creates the template when SES reports it missing, so it needs no `ses:GetTemplate` or `ses:ListTemplates`.

### Setup keys for the seeds

`templateEmailNotification` changes SES templates using a setup key pair passed to the one-off seed container. `.env` stays unchanged, so the running application keeps its runtime permissions. The term-policy seed writes to both buckets with the runtime storage permissions.

| Seed | Variables in the setup file | Setup actions |
| --- | --- | --- |
| `templateEmailNotification` | `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY` | `ses:CreateTemplate` and `ses:UpdateTemplate` for `--type seed`, `ses:DeleteTemplate` for `--type remove` |

1. Create an IAM identity with the setup actions of the seed and an access key for it.
2. Create the setup file outside the checkout at mode 600, and write the seed's two variables into it, one `KEY=value` per line:

    ```bash
    install -m 600 /dev/null "$HOME/aws-setup.env"
    ```

3. Run the seed command in the one-off container of [Schema push and seed](#schema-push-and-seed) with `--env-file` and the command in place of `pnpm migration:seed`. The process environment wins over `.env`, so the setup pair replaces the runtime pair for this container only:

    ```bash
    docker run --rm \
      --user "$(id -u):$(id -g)" \
      --network app-network \
      --env-file "$HOME/aws-setup.env" \
      -e HOME=/tmp \
      -e PATH=/tmp/bin:/usr/local/bin:/usr/bin:/bin \
      -v "$PWD":/app -w /app \
      node:26-alpine \
      sh -c 'npm install -g --prefix /tmp corepack && corepack enable --install-directory /tmp/bin && pnpm install --frozen-lockfile --ignore-scripts && pnpm generate && pnpm migration:build && pnpm migration templateEmailNotification --type seed'
    ```

4. Delete the setup file:

    ```bash
    rm "$HOME/aws-setup.env"
    ```

## Observability

- Sentry starts only when `SENTRY_DSN` is set. `SENTRY_TRACES_SAMPLE_RATE` and `SENTRY_PROFILE_SESSION_SAMPLE_RATE` set the sampling, from 0 to 1.
- In production Sentry Logs receive `warn`, `error`, and `fatal` only. Every other environment sends every level.
- Set `LOGGER_PRETTY_ENABLED` and `LOGGER_FILE_ENABLED` to `false` for JSON logs on standard output.
- The containers log to standard output through Docker's log driver, and log shipping and log rotation are the deployment's.
- Swagger is off in production.
- With `LOGGER_ACCESS_LOG_ENABLED=true`, the access log records the client IP and user agent of each request, so the log sink restricts who reads the logs and how long it keeps them ([Personal][ref-doc-reference-sensitive-data-personal]).
- A failure while the application starts, such as an invalid `.env` value or an unreachable MongoDB, logs one `FATAL [Bootstrap]` line, reports to Sentry when `SENTRY_DSN` is set, and ends the process with exit code 1.

## Check the deployment

Call the liveness route on the address the deployment published. Docker and Docker Compose publish `127.0.0.1:3000`, and CI/CD publishes `127.0.0.1:<DOCKER_HOST_PORT>` on the instance:

```bash
curl -i http://127.0.0.1:3000/api/public/hello
```

- `/api/public/hello` is the one public route that needs no API key. It answers 200.
- A container started from the image reports `healthy` in `docker ps` once the same route answers inside it.
- The database health check needs a system API key. It answers 200 once MongoDB, the cache Redis, and the queue are reachable, and 503 while one is down: [Health checks][ref-doc-dependencies-health]:

    ```bash
    curl -i -H 'x-api-key: <key>:<secret>' http://127.0.0.1:3000/api/system/health/database
    ```

- The storage health check, behind the same system API key, reports `storagePublic` and `storagePrivate` as `up` once each bucket answers a one-key list, and as `down` when one does not: [Health checks][ref-doc-dependencies-health].
- A second instance answers the same checks and shares the same data.

<!-- REFERENCES -->

[ref-doc-installation]: getting-started/installation.md
[ref-doc-reference-configuration]: reference/configuration.md
[ref-doc-reference-configuration-compose]: reference/configuration.md#compose-variables
[ref-doc-reference-commands]: reference/commands.md
[ref-doc-dependencies]: concepts/dependencies.md
[ref-doc-dependencies-health]: concepts/dependencies.md#health-checks
[ref-doc-vault]: concepts/vault.md
[ref-doc-guide-tls]: guides/tls.md
[ref-doc-guide-tls-proxy]: guides/tls.md#steps
[ref-doc-guide-vault]: guides/vault.md
[ref-doc-vault-network]: concepts/vault.md#vault-as-a-network-service
[ref-doc-architecture]: concepts/architecture.md
[ref-doc-reference-sensitive-data]: reference/sensitive-data.md
[ref-doc-guide-seed-add]: guides/seed.md#add-a-seed
[ref-doc-guide-seed-reset]: guides/seed.md#reset-a-local-database
[ref-doc-reference-sensitive-data-personal]: reference/sensitive-data.md#personal
