---
title: Commands Reference
description: Every pnpm script in package.json, every seed command, and the Docker Compose commands of both Compose files, with what each one runs and when to use it.
---

# Commands Reference

This page lists every `pnpm` script, seed command, and Docker Compose command of the repository, for a developer who looks up what a command runs.

## Table of Contents

- [Related Documents](#related-documents)
- [Setup and keys](#setup-and-keys)
- [Run and build](#run-and-build)
- [Checks](#checks)
- [Tests](#tests)
- [Database and seeds](#database-and-seeds)
- [Seed commands](#seed-commands)
- [Vault](#vault)
- [Maintenance](#maintenance)
- [Docker Compose](#docker-compose)

## Related Documents

- [Installation][ref-doc-installation]: the commands in the order a first run needs them
- [Configuration Reference][ref-doc-reference-configuration]: the `DOCKER_*` variables every Compose command reads
- [Docker Guide][ref-doc-guide-docker]: the `.env` values and the `exec` commands of the `apis` container, in order
- [Production][ref-doc-production]: the commands a deployed host runs
- [Vault Guide][ref-doc-guide-vault]: the Vault commands in order
- [Contributing][ref-doc-contributing]: the checks a commit runs
- [AI Harness Reference][ref-doc-reference-ai-harness]: the third-party skills that the `skills:` scripts install and update

## Setup and keys

The lifecycle scripts run on their own, so each sits in the row of the command that triggers it: `preinstall` and `prepare` with `pnpm install`, and the `pre` script of `build` with `pnpm build`.

| Script | Runs | When |
| --- | --- | --- |
| `pnpm install` | `preinstall` (`npx only-allow pnpm`) first, then the install, then `prepare` (`husky`, which installs the git hooks). `engines` and `.npmrc` reject npm and yarn, and `engineStrict` in `pnpm-workspace.yaml` rejects a Node.js or pnpm version below `engines` | After a clone, and after a change to `package.json` or the lockfile |
| `pnpm generate` | `pnpm db:generate && pnpm generate:package` | After a clone, a `package.json` version bump, or a schema change. It writes `src/generated/prisma-client` and `src/generated/package/package.ts` |
| `pnpm generate:package` | `node scripts/generate-package.ts` | Writes `src/generated/package/package.ts` alone |
| `pnpm generate:secret` | `node scripts/generate-secret.ts all` | Writes the JWT keys, the JWKS files, both encryption secrets, and the MongoDB keyfile under `keys/`. `--direct-insert` also writes the JWT and encryption values into `.env` |
| `pnpm generate:secret:jwt` | `node scripts/generate-secret.ts jwt` | The JWT key pairs and JWKS files alone. `--direct-insert` writes the keys and key ids into `.env` |
| `pnpm generate:secret:encryption` | `node scripts/generate-secret.ts encryption` | `APP_ENCRYPTION_SECRET` and `MFA_TOTP_ENCRYPTION_SECRET` in `keys/encryption-secret.env`. `--direct-insert` writes them into `.env` |
| `pnpm generate:secret:mongo` | `node scripts/generate-secret.ts mongo` | The MongoDB replica set keyfile `keys/mongo-keyfile`. It never writes `.env` |
| `pnpm skills:install` | The pinned `skills` CLI (`install -a claude-code --copy --frozen-lockfile --force`), then the removal of the `.agents/` folder the CLI writes, then a copy of `skills-lock.json` to `.claude/skills/.installed-lock.json` | For Claude Code, after a clone and after a pull that changes `skills-lock.json`. It installs the third-party skills under `.claude/skills/`, over a changed copy too |

## Run and build

| Script | Runs | When |
| --- | --- | --- |
| `pnpm start:dev` | `nest start application --watch` beside `pnpm typecheck:watch` (`tsc --noEmit --watch --preserveWatchOutput -p tsconfig.build.json`) | Local development with reload and a live typecheck |
| `pnpm start` | `nest start application` | A run without the watcher |
| `pnpm build` | `nest build application`, then `pnpm typecheck`. Its `pre` script runs `rimraf dist` first | Before a production start, and in CI |
| `pnpm start:prod` | `node dist/main.js` | Runs the build output |

## Checks

| Script | Runs | When |
| --- | --- | --- |
| `pnpm typecheck` | `tsc --noEmit` | After a code change |
| `pnpm typecheck:watch` | `tsc --noEmit --watch --preserveWatchOutput -p tsconfig.build.json` | Beside the watcher |
| `pnpm lint` | `eslint --max-warnings 0` | Before a commit |
| `pnpm lint:fix` | `eslint --fix` | To apply the fixable lint rules |
| `pnpm format` | Prettier over `src/`, `test/`, and the root config files | To format code |
| `pnpm deadcode` | `knip` | To find an unused file, export, type, enum member, or dependency |
| `pnpm spell` | `cspell lint` over `src/`, `test/`, `docs/`, the root markdown files, and the markdown under `.github/` | To check spelling |
| `pnpm lint:docs` | markdownlint, remark with link validation, and Vale over `docs/`, the root markdown files, and `.github/` | After a documentation change |
| `pnpm lint:staged` | `lint-staged` | The pre-commit hook runs it |

## Tests

| Script | Runs | When |
| --- | --- | --- |
| `pnpm test` | `TZ=UTC vitest run --project unit` | The unit specs under `test/unit/`, with no Docker. `pnpm test <path-filter>` runs a subset |
| `pnpm test:cov` | `TZ=UTC vitest run --project unit --coverage` | The unit specs with the 100% coverage thresholds |
| `pnpm test:related` | `TZ=UTC NODE_ENV=test vitest related --run --project unit --passWithNoTests` | The specs related to the changed files, which `lint-staged` runs |
| `pnpm test:integration` | `TZ=UTC vitest run --project integration --passWithNoTests` | The integration specs under `test/integration/`. The suite is held, so the run passes with no spec |

## Database and seeds

| Script | Runs | When |
| --- | --- | --- |
| `pnpm db:migrate` | `prisma db push` | Applies `prisma/schema.prisma` to MongoDB. The project has no migration files |
| `pnpm db:generate` | `prisma generate` | Writes the Prisma client into `src/generated/prisma-client` |
| `pnpm db:format` | `prisma format` | Formats the schema file |
| `pnpm db:studio` | `prisma studio` | Opens Prisma Studio on the database |
| `pnpm migration:build` | `nest build migration` | Builds `dist/migration.js`. Run it before a seed command |
| `pnpm migration` | `node dist/migration.js` | Runs one seed command: [Seed commands](#seed-commands) |
| `pnpm migration:seed` | `node dist/migration.js <seed> --type seed` for `apiKey`, `country`, `featureFlag`, `role`, `policy`, `termPolicy`, `user`, `workspace`, and `commonPassword`, in that order | Seeds the initial rows. A seed that throws stops the run |
| `pnpm migration:remove` | The same seeds with `--type remove`, in the order `workspace`, `user`, `apiKey`, `featureFlag`, `country`, `policy`, `role`, `termPolicy`, `commonPassword` | Empties the collections of each seed, rows the seed did not write included, so no workspace, project, or policy is left. The `workspace` removal deletes every workspace and project with their members, invites, join requests, and every activity log. The `user` removal deletes every user and the rows that depend on users: sessions, notifications, and MFA rows among them |
| `pnpm migration:fresh` | `prisma db push --force-reset && pnpm run migration:seed` | Drops all data, pushes the schema, and seeds. `migration:seed` runs `dist/migration.js`, which `pnpm migration:build` and `pnpm build` write, so run a build first. In the `apis` container it fails with `ERR_MODULE_NOT_FOUND`, because the push regenerates the client while the watcher rebuilds `dist/`: run `pnpm prisma db push --force-reset`, `pnpm migration:build`, and `pnpm migration:seed` there, each its own command |

## Seed commands

- `pnpm migration <command> --type seed` runs one seed.
- `pnpm migration <command> --type remove` empties the collections of that seed, rows the seed did not write included. For `templateEmailNotification` it deletes the email templates from SES.
- The commands: `apiKey`, `commonPassword`, `country`, `featureFlag`, `policy`, `role`, `templateEmailNotification`, `termPolicy`, `user`, `workspace`.
- `templateEmailNotification` sits outside `pnpm migration:seed` and `pnpm migration:remove`. It upserts every Handlebars email template in SES, so `--type seed` alone syncs a changed template. It sends one SES request per second: about 20 seconds when SES holds the 22 templates, about 45 seconds when it holds none. It runs on an SES setup key pair passed to the one-off seed container: [Setup keys for the seeds][ref-doc-production-setup-keys].
- The `termPolicy` seed writes to both storage buckets with the runtime storage keys.
- The `apiKey` seed writes keys for `APP_ENV=local` only.
- A seed that throws exits with code 1 after one `FATAL [Bootstrap]` line.

## Vault

| Script | Runs | When |
| --- | --- | --- |
| `pnpm vault:push <environment> <env-file>` | `sh ci/vault/push.sh` | Replaces an environment's path in Vault with an environment file |
| `pnpm vault:pull <environment> [out-file]` | `sh ci/vault/pull.sh` | Renders an environment's path to an environment file, `.env` by default |

Both run on the host Vault runs on, and neither defaults the environment: [Vault][ref-doc-concept-vault].

## Maintenance

| Script | Runs | When |
| --- | --- | --- |
| `pnpm clean` | `rimraf dist && rimraf node_modules && pnpm store prune` | Before a fresh install after a dependency conflict or a broken build |
| `pnpm package:check` | `npx npm-check-updates -i` | To pick dependency upgrades interactively |
| `pnpm package:upgrade` | `npx npm-check-updates -u` | To upgrade every dependency in `package.json` |
| `pnpm skills:update` | The pinned `skills` CLI (`update -p -y`), then a copy of `skills-lock.json` to `.claude/skills/.installed-lock.json` | To update the third-party skills and `skills-lock.json` |

## Docker Compose

`package.json` holds no Docker script. Every Compose command passes `--env-file .env.docker`, and no profile means no service starts.

| Command | What it does |
| --- | --- |
| `docker compose --env-file .env.docker --profile deps up -d` | Starts the Compose dependencies: MongoDB, `redis-queue`, `redis-cache`, BullBoard, and the JWKS server |
| `docker compose --env-file .env.docker --profile deps --profile apis up -d` | Adds the `apis` container, which reads `.env` as it is, bind-mounts `src/` and `prisma/` and runs `pnpm generate` then `pnpm start:dev` |
| `docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm db:migrate` | Pushes the schema from inside `apis`, where the service names in `.env` resolve |
| `docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm migration:build` | Builds the seed commands in `apis` |
| `docker compose --env-file .env.docker --profile deps --profile apis exec apis pnpm migration:seed` | Runs every seed in `apis` |
| `docker compose --env-file .env.docker --profile deps --profile apis restart apis` | Restarts `apis` after `pnpm db:generate` |
| `docker compose --env-file .env.docker ps` | Lists the services and their health |
| `docker compose --env-file .env.docker logs -f` | Follows the logs |
| `docker compose --env-file .env.docker --profile deps --profile apis down` | Stops the application and the Compose dependencies |
| `docker compose --env-file .env.docker -f ci/docker-compose.yml --profile deps up -d` | Starts the dependencies of a deployed environment |
| `docker compose --env-file .env.docker -f ci/docker-compose.yml --profile deps --profile apis up -d` | Starts `migrate`, which pushes the schema, then `apis` |
| `docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault up -d vault vault-bootstrap` | Starts Vault and its bootstrap job |

<!-- REFERENCES -->

[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-reference-configuration]: configuration.md#compose-variables
[ref-doc-production]: ../production.md
[ref-doc-production-setup-keys]: ../production.md#setup-keys-for-the-seeds
[ref-doc-guide-vault]: ../guides/vault.md
[ref-doc-guide-docker]: ../guides/docker.md
[ref-doc-concept-vault]: ../concepts/vault.md
[ref-doc-contributing]: ../../CONTRIBUTING.md
[ref-doc-reference-ai-harness]: ai-harness.md#copied-skills
