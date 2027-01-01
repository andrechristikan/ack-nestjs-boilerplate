---
title: Vault Guide
description: Start the bundled Vault, push an env file into it, pull it back, and reset it.
---

# Vault Guide

This guide shows how to run the bundled HashiCorp Vault, and move an env file through it, for a developer who keeps env files in Vault.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Start Vault](#start-vault)
    - [Push and pull an env file](#push-and-pull-an-env-file)
    - [Reset Vault](#reset-vault)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Vault][ref-doc-concept-vault]: how the containers, the key-value layout, the helpers, and a Vault that several hosts reach work
- [Production][ref-doc-production]: where a release expects the env file that Vault renders, and the recommendation to run Vault as a network service
- [TLS Guide][ref-doc-guide-tls]: the TLS proxy and certificates in front of the application
- [Configuration Reference][ref-doc-reference-configuration]: the `DOCKER_*` variables Compose requires
- [Commands Reference][ref-doc-reference-commands]: every `pnpm` script and Compose command

## Prerequisites

- Docker with the Compose plugin, and Node.js 26.13.x+ and pnpm 12.10.x+ on the host: `vault:push` and `vault:pull` are pnpm scripts, and the helpers convert between the env file and JSON with Node.js.
- The repository root as the working directory.
- A `.env.docker` file holding the eleven variables `ci/docker-compose.yml` requires. Compose interpolates the whole file, so a command that names only the Vault services still stops on an empty required variable: [Compose variables][ref-doc-reference-configuration-compose].
- An env file to store, such as the `.env` that `pnpm generate:secret --direct-insert` wrote.

## Steps

Start Vault before you push, pull, or reset.

### Start Vault

1. Start Vault and the bootstrap job. The command starts only the two services of the `vault` profile:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault up -d vault vault-bootstrap
    ```

2. Follow the logs until the `vault-bootstrap` log ends with `bootstrap: done.`, then press Ctrl+C to stop following:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault logs -f vault vault-bootstrap
    ```

### Push and pull an env file

1. Push an env file to an environment's path, where `<environment>` is `development`, `staging`, or `production`. The command replaces what the path holds with the keys of the file:

    ```bash
    pnpm vault:push development .env
    ```

2. Pull the path back into an env file. The command overwrites the target file with one `KEY=value` line per field, so comments in that file are lost:

    ```bash
    pnpm vault:pull development .env
    ```

3. To change a value, edit the env file and run the push again. Every push replaces the whole path, so the current version of the secret holds no key that is missing from the file.

### Reset Vault

1. Pull each environment's env file into a file of its own, because removing the volume deletes every path. This command saves `production`. Run it for each environment whose path holds a file:

    ```bash
    pnpm vault:pull production .env.production
    ```

2. Stop Vault, remove its volume, and start it again. Removing the volume makes the entrypoint initialize Vault again and overwrite `generated/vault/init.json`. The `ack-nestjs-boilerplate_` prefix of the volume comes from `name:` in `ci/docker-compose.yml`:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault down
    docker volume rm ack-nestjs-boilerplate_vault_data
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault up -d vault vault-bootstrap
    ```

3. Follow the logs until the `vault-bootstrap` log ends with `bootstrap: done.`:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault logs -f vault vault-bootstrap
    ```

4. Push each environment's env file again with `pnpm vault:push <environment> <env-file>`, because every path is empty after the reset.

Keep the volume and `generated/vault/init.json` together: deleting `init.json` while the volume persists makes the unseal fail, because the key is gone.

## Check the result

- The `vault` log holds the line `entrypoint: vault unsealed and ready.` and the `vault-bootstrap` log ends with `bootstrap: done.`.
- The push prints `vault:push: wrote ack-nestjs-boilerplate/development from .env`.
- The pull prints `vault:pull: wrote .env (env=development)`, and the file is mode 600.
- A pull of a path nothing was pushed to fails and prints the command that starts Vault and the `vault:push` command that fills the path.

## Related tasks

- [Prerequisites on each instance][ref-doc-production-instance]: where a release expects the env file on its host.
- [Vault as a network service][ref-doc-concept-vault-network]: what a Vault that several hosts reach needs.
- [TLS Guide][ref-doc-guide-tls]: the proxy, certificates, and connection URLs of the application and its dependencies.

<!-- REFERENCES -->

[ref-doc-concept-vault]: ../concepts/vault.md
[ref-doc-concept-vault-network]: ../concepts/vault.md#vault-as-a-network-service
[ref-doc-production]: ../production.md
[ref-doc-production-instance]: ../production.md#prerequisites-on-each-instance
[ref-doc-guide-tls]: tls.md
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-compose]: ../reference/configuration.md#compose-variables
[ref-doc-reference-commands]: ../reference/commands.md
