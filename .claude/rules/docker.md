---
paths:
    - 'docker-compose*.yml'
    - 'ci/**'
    - 'dockerfile'
    - '.dockerignore'
    - '.env.example'
---

# Docker compose

Production: `docker-production.md`. Images: `docker-image.md`.

## Local

- The root `docker-compose.yml` runs the dependencies and the application on a developer's machine. Every image takes `latest` except `jwks-server` on `nginx:alpine`.
- Every service sits in one profile, the same name in both compose files, and `up` with no profile starts nothing:
    - `deps`: Mongo, `redis-queue` and `redis-cache` (host ports in the file), `bullboard`, the JWKS server.
    - `apis`: the application, `migrate` and `apis` in production; it starts only beside `deps`.
    - `vault`: `vault` and `vault-bootstrap`, in production only.
- The root `docker-compose.yml` takes no container hardening, and each published port binds every interface.
- The storage buckets and SES are each developer's own account: no emulator runs in either compose file.
- Both compose files run two Redis services, and no instance serves both: `redis-queue` with `noeviction`, append-only, on the `redis_queue_data` volume; `redis-cache` with `allkeys-lru` under `--maxmemory 256mb`, no persistence, no volume.
- No service sets `init: true`.
- `apis` sets `NODE_OPTIONS: --max-old-space-size=2048` and a `4G` memory limit, so `start:dev` runs `typecheck:watch` beside the SWC watcher and logs `Found 0 errors`.
- `apis` bind-mounts `./src` and `./prisma`: `src/` recompiles in the container. `typecheck:watch` checks `tsconfig.build.json`, `src/` only; `test/` stays out of the image (`.dockerignore`); the host's `pnpm typecheck` covers it and `scripts/`, which the production `pnpm generate` needs. A change outside the mounts (`package.json`, the lockfile, `pnpm-workspace.yaml`, `.swcrc`, `nest-cli.json`, `tsconfig*.json`) needs `--build` (`.claude/references/boot.md`, step 3).
- `src/generated` never crosses into a container: `apis` mounts a tmpfs at `/app/src/generated` over the `./src` bind and fills it with `pnpm generate` at every start, and `.dockerignore` keeps the host copy out of both images. The host copy serves typecheck, specs, and host-run commands. After a schema edit run `pnpm db:generate`, then `docker compose --env-file .env.docker --profile deps --profile apis restart apis`.
- `apis` reaches Mongo, Redis, and the JWKS server by service name over `app-network`, and no service sets `extra_hosts`. `apis` reads the owner's `.env` as it is, with no `environment:` override of an `AppEnvSchema` key. The application runs one way, in `apis` or on the host, and `.env` holds that way's values: the service names, the container ports, and `APP_HTTP_HOST` `0.0.0.0`, or `localhost` and the host ports. With `apis`, a command that reads `.env` (`pnpm db:migrate`, the seeds) runs in `apis`.
- `DATABASE_URL` is a discovery URI (`replicaSet=rs0`, a provider's `mongodb+srv`) wherever the client resolves the advertised member host, a multi-node replica set included; `directConnection=true` only where it cannot: the application on the host against the `mongo` service of the root `docker-compose.yml`, and an instance on another host through the address the deployment exposes (`docker-production.md`).

## Credentials and variables

- Auth is opt-in locally. Mongo turns on `--keyFile` and `--auth` and creates the root user only when `DOCKER_MONGO_ROOT_PASSWORD` is set; each Redis instance, run as user `redis`, takes `--requirepass` only when its own password is set: `DOCKER_REDIS_CACHE_PASSWORD` for `redis-cache`, `DOCKER_REDIS_QUEUE_PASSWORD` for `redis-queue`, with which BullBoard authenticates. The two Redis instances never share one password.
- With `DOCKER_MONGO_ROOT_PASSWORD` set and no application account, `DATABASE_URL` carries `<DOCKER_MONGO_ROOT_USERNAME>:<password>@` and `authSource=admin`: the root user lives in `admin`, and without it Prisma fails with `SCRAM failure: Authentication failed`. With an instance's password set, its URL, `REDIS_CACHE_URL` or `REDIS_QUEUE_URL`, carries `redis://:<password>@`.
- Every `DOCKER_` key lives in the owner's `.env.docker`, each optional locally, which every Compose command passes as `--env-file`; the root `docker-compose.yml` reads each as `${DOCKER_X:-default}`, production each required key (the `:?` entries of `ci/docker-compose.yml`) as `${DOCKER_X:?message}` with no default. No tracked `.env.docker.example` exists, and no Compose secret holds a password.
- With `DOCKER_MONGO_APP_USERNAME`, `DOCKER_MONGO_APP_PASSWORD`, and `DOCKER_MONGO_APP_DATABASE` set, the entrypoint creates that user with `readWrite` on that database, and the application's `DATABASE_URL` carries it with `authSource=<database>`. Production requires the three; the root account serves administration and the healthcheck.
- Before the first `up` of either compose file the owner generates `keys/` and `.env` (`pnpm generate:secret`), writes `.env.docker` (production: every `:?` key of `ci/docker-compose.yml`), and, for production, sets the `.env` keys of `docs/production.md`, Variables set by hand. After that `up`, the schema reaches the database (`pnpm db:migrate` locally, `migrate` in production), then the owner runs the seeds (`AGENTS.md`).

## Volumes

- One pattern in both compose files: a long-syntax object (`type`, `target`, `source` on a bind), `read_only: true` where the container only reads; the `apis` source binds of the root `docker-compose.yml` stay writable.
- Every bind sets `bind: { create_host_path: false }`, failing the start on a missing host path, except the `generated/vault` output directory (`create_host_path: true`).
- `apis` and `migrate` mount root `.env` at `/app/.env` and no `keys/` or `logs/` path; the application loads it itself (`ConfigModule.forRoot`, `src/common/common.module.ts`).
