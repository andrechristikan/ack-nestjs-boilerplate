---
title: Vault Guide
description: Start the bundled Vault, push an env file into it, pull it back, reset it, and prepare Vault as a service that several hosts reach.
---

# Vault Guide

This guide shows how to run the bundled HashiCorp Vault, move an env file through it, and prepare Vault as a service several hosts reach, for an operator who keeps env files in Vault.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Vault as a network service](#vault-as-a-network-service)
- [Related tasks](#related-tasks)

## Related Documents

- [Vault][ref-doc-concept-vault]: how the containers, the key-value layout, and the helpers work
- [Production][ref-doc-production]: where a release expects the env file that Vault renders, and the recommendation to run Vault as a network service
- [TLS Guide][ref-doc-guide-tls]: the proxy and certificates a Vault TLS listener has in common with the application proxy
- [Configuration Reference][ref-doc-reference-configuration]: the `DOCKER_*` variables Compose requires
- [Commands][ref-doc-reference-commands]: every `pnpm` script and Compose command

## Prerequisites

- Docker with the Compose plugin, and Node.js 26.13.x+ on the host: the helpers turn the env file into JSON with Node.
- The repository root as the working directory.
- A `.env.docker` file holding the eleven variables `ci/docker-compose.yml` requires. Compose interpolates the whole file, so a command that names only the Vault services still stops on an empty required variable: [Compose variables][ref-doc-reference-configuration-compose].
- An env file to store, such as the `.env` that `pnpm generate:secret --direct-insert` wrote.

## Steps

1. Start Vault and the bootstrap job. The command starts only the two services of the `vault` profile:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault up -d vault vault-bootstrap
    ```

2. Follow the logs until bootstrap reports it is done, then press Ctrl+C to stop following:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault logs -f vault vault-bootstrap
    ```

3. Push an env file to an environment's path. The command replaces what the path holds with the keys of the file:

    ```bash
    pnpm vault:push development .env
    ```

4. Pull the path back into an env file. The command overwrites the target file:

    ```bash
    pnpm vault:pull development .env
    ```

5. To change a value, edit the env file and run the push again. Every push replaces the whole path, so a key missing from the file is dropped from Vault.
6. To wipe Vault and start over, stop it, remove its volume, and start it again. Removing the volume makes the entrypoint initialize Vault again and overwrite `generated/vault/init.json`:

    ```bash
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault down
    docker volume rm ack-nestjs-boilerplate_vault_data
    docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault up -d vault vault-bootstrap
    ```

7. After the reset every path is empty, so push each environment's env file again with `pnpm vault:push <environment> <env-file>`.

Keep the volume and `generated/vault/init.json` together: deleting `init.json` while the volume persists makes the unseal fail, because the key is gone.

## Check the result

- The `vault` log ends with `entrypoint: vault unsealed and ready.` and the `vault-bootstrap` log ends with `bootstrap: done.`.
- The push prints `vault:push: wrote ack-nestjs-boilerplate/development from .env`.
- The pull prints `vault:pull: wrote .env (env=development)`, and the file is mode 600.
- A pull of a path nothing was pushed to fails and prints the command that starts Vault and the `vault:push` command that fills the path.

## Vault as a network service

`ci/vault/` (the `vault` profile of `ci/docker-compose.yml`, `pnpm vault:pull`, and `pnpm vault:push`) serves the single Compose host only. A deployment that keeps its env files in Vault for several hosts prepares the service itself, and the boilerplate ships only the single-host Vault.

The bundled Vault listens on plain HTTP (`tls_disable = true`) on `vault-network` with no published port, stores in a file backend, and keeps its unseal key and AppRole credentials in `generated/vault/` on its host, so an `apis` host elsewhere cannot pull its env file from it. The service needs:

1. Host and network: Vault on its own instance, with port 8200 open only to the application hosts' security group.
2. TLS: a certificate on the Vault listener, or TLS ended at an nginx proxy in front of Vault. Each host sets `VAULT_ADDR` and `VAULT_CACERT`.
3. Storage: integrated storage (Raft) in place of the file backend, with scheduled `vault operator raft snapshot save` backups and three nodes for high availability.
4. Unseal: `seal "awskms"` with a KMS key. Vault's IAM role holds `kms:Encrypt`, `kms:Decrypt`, and `kms:DescribeKey`.
5. Auth: the `aws` auth method (IAM type), one role per environment bound to the EC2 instance role, with the read-only policy of `ack-nestjs-boilerplate/<environment>`. No AppRole credential sits on disk.
6. Root token: revoked after bootstrap, with the recovery keys kept offline.
7. Deploy: a step the deployment adds to the release's SSM command list pulls the env file on each instance, logging in with `-method=aws`, before the container runs. `release.yml` carries no pull step.
8. Audit: an audit device is enabled.

The Vault UI (`ui = true` in `ci/vault/config.hcl`) is served at `https://<vault address>:8200/ui` to the addresses the security group admits.

## Related tasks

- [Deploy the application][ref-doc-production]: where a release expects the env file on its host.
- [Add TLS to the deployment][ref-doc-guide-tls]: the proxy, certificates, and connection URLs of the application and its dependencies.

<!-- REFERENCES -->

[ref-doc-concept-vault]: ../concepts/vault.md
[ref-doc-production]: ../production.md
[ref-doc-guide-tls]: tls.md
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-configuration-compose]: ../reference/configuration.md#compose-variables
[ref-doc-reference-commands]: ../reference/commands.md
