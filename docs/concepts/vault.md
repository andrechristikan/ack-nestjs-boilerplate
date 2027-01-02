---
title: Vault
description: How the bundled HashiCorp Vault containers, the key-value layout, and the push and pull helpers store an env file and render it back on the Vault host.
---

# Vault

The bundled HashiCorp Vault setup stores your env files and renders them back into `.env`. If you keep secrets there, this is how its containers and helpers fit together.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Containers and bootstrap](#containers-and-bootstrap)
- [KV layout](#kv-layout)
- [The helpers](#the-helpers)
- [Vault as a network service](#vault-as-a-network-service)

## Related Documents

- [Vault Guide][ref-doc-guide-vault]: the steps that run the containers and helpers described here
- [Configuration][ref-doc-concept-configuration]: how the application reads the env file that `pnpm vault:pull` writes
- [Configuration Reference][ref-doc-reference-configuration]: the keys of the env file Vault stores

## Overview

The diagram shows how an env file moves into Vault and back out to the application.

```mermaid
flowchart TB
    BOOT["vault-bootstrap<br/>mount, policies, AppRoles"] --> KV["Vault service<br/>kv-v2 mount, one path per environment"]
    FILE["Env file"] -->|"pnpm vault:push"| KV
    KV -->|"pnpm vault:pull"| ENV[".env"]
    ENV --> APIS["apis instance"]
```

- Vault is optional. It stores one env file per environment and renders it back to a file on demand.
- The application never connects to Vault. It reads its `.env`, which `pnpm vault:pull` writes on the bundled host.
- The `vault` and `vault-bootstrap` services exist in `ci/docker-compose.yml` under the `vault` profile. A command that neither activates that profile nor names one of the two services leaves both stopped.
- `pnpm vault:push` and `pnpm vault:pull` are helpers that run on the host Vault runs on. Delivering an env file to another host, and Vault in local development, are up to you or your deployment.
- The helpers run on the Vault host because the Vault container publishes no port, and the root token and the AppRole credential files exist only in `generated/vault/` on that host, which `ci/docker-compose.yml` bind-mounts into the `vault` and `vault-bootstrap` containers at `/vault/init`. Each helper reaches Vault through `docker compose exec` into the container.

## Containers and bootstrap

The `vault` service runs `hashicorp/vault` from `ci/docker-compose.yml`:

- `ci/vault/entrypoint.sh` starts `vault server -config=/vault/config.hcl` in the background and waits for the API.
- On a fresh volume it runs `vault operator init` with one key share and a threshold of one, and writes the output to `generated/vault/init.json`. On every cold boot it unseals Vault with the key in that file.
- `ci/vault/config.hcl` sets file storage at `/vault/file`, a TCP listener on `0.0.0.0:8200` with TLS off, and the UI on. The `vault_data` volume holds the storage.
- The service joins `vault-network` under the alias `vault` and publishes no port.
- Its health check calls `/v1/sys/health`, so a dependent service waits until Vault is unsealed.

The `vault-bootstrap` service runs `ci/vault/bootstrap.sh` once and exits. The script is idempotent:

1. It reads the root token from `init.json`.
2. It enables a kv-v2 mount at `ack-nestjs-boilerplate/` when missing.
3. It enables AppRole auth when missing.
4. For each environment it writes a read-only policy from `ci/vault/policies/<environment>-ro.hcl` and creates an AppRole bound to that policy with a 5 minute token TTL and a 15 minute maximum.
5. It writes each role's `role_id` and `secret_id` to `generated/vault/<environment>.approle`.

Bootstrap writes nothing to the mount. Each path starts empty and an operator fills it with `pnpm vault:push`.

## KV layout

- The mount is the project, `ack-nestjs-boilerplate`, and each environment is a path under it: `production`, `staging`, and `development`.
- One secret holds one env file: each `KEY=value` line is one field.
- A policy grants `read` on `ack-nestjs-boilerplate/data/<environment>` and `read` and `list` on its metadata path, and nothing else. An environment's AppRole reads its own path only.
- The bootstrap script reads `KV_MOUNT` (default `ack-nestjs-boilerplate`) and `KV_ENVS` (default `production staging development`). `ci/docker-compose.yml` sets `KV_MOUNT` on `vault-bootstrap` and passes no `KV_ENVS`. A second project changes that value and the policy files, and runs the helpers with `KV_MOUNT` set in the shell.

This is `ci/vault/policies/development-ro.hcl`, the policy of the `development` AppRole:

```hcl
path "ack-nestjs-boilerplate/data/development" {
  capabilities = ["read"]
}

path "ack-nestjs-boilerplate/metadata/development" {
  capabilities = ["read", "list"]
}
```

## The helpers

Both helpers run from the repository root on the host Vault runs on. Each takes the environment as an argument and defaults none, so no run touches a path by accident.

- `pnpm vault:push <environment> <env-file>` replaces the environment's path with the keys of an env file.
    - A blank line, a `#` line, and a line with no key before an `=` are skipped, and a value is taken as written after the first `=`.
    - The helper reads the file line by line, so each value sits on one line.
    - The write needs a token that can write. The policies are read-only, so the helper authenticates as root. The root token sits in `generated/vault/init.json` on the host, and the helper reads it from `/vault/init/init.json` inside the container, where the host's `generated/vault/` is bind-mounted, so the token never appears on the host command line and is never printed.
    - The data goes to `vault kv put` on standard input, so no value is parsed as an argument.
- `pnpm vault:pull <environment> [out-file]` renders the path to an env file, `.env` by default.
    - It logs in with the environment's AppRole credentials from `<environment>.approle`, never the root token, and reads with the scoped token.
    - It flattens the secret to `KEY=value` lines with Node.js and writes a temporary file first, then moves it into place, so a failed read never truncates an existing file. The file is mode 600.
    - The output holds one line per field, so the comments and blank lines of the pushed file are not in it.
- Both helpers call `docker compose --env-file .env.docker -f ci/docker-compose.yml --profile vault exec -T vault ...` and reach Vault on the container's loopback, `VAULT_ADDR_INTERNAL`, default `http://127.0.0.1:8200`.

The unseal key, the root token, and the AppRole credentials stay in `generated/vault/` on the Vault host, which holds them next to the data. A Vault that several hosts reach: [Vault as a network service](#vault-as-a-network-service).

## Vault as a network service

The boilerplate ships only the single-host Vault: the `vault` profile of `ci/docker-compose.yml`, the scripts in `ci/vault/`, and `pnpm vault:pull` and `pnpm vault:push` serve the Compose host they run on. A Vault that serves several hosts is a different deployment. Its needs assume the AWS deployment of [Production][ref-doc-production], with EC2 instances released through SSM, plus KMS and IAM.

Three facts keep another host out of the bundled Vault:

- The `vault` service publishes no port, so no other host reaches it.
- The helpers reach Vault only through `docker compose exec` into the local container.
- The AppRole credentials sit in `generated/vault/` on the Vault host, so an `apis` host elsewhere has none to pull with.

Four facts make the bundled Vault unfit to expose:

- The listener is plain HTTP (`tls_disable = true` in `ci/vault/config.hcl`) on `vault-network`.
- Storage is the file backend on the one `vault_data` volume of one node.
- The unseal key sits in `init.json` beside the data.
- The root token sits in `init.json` beside the data.

A Vault that several hosts reach needs the following:

- TLS on the listener, or at an nginx proxy that terminates it on the Vault node itself, so the plain HTTP hop never leaves the node. The secrets cross the network, so they travel encrypted. `VAULT_ADDR` names one address in front of the nodes (a load balancer or a DNS name) and `VAULT_CACERT` is set on each application instance. The [TLS Guide][ref-doc-guide-tls] covers the TLS proxy of the application.
- Nodes of its own, with port 8200 open to the security group of the application instances and to the operator's address. The application instances reach Vault on 8200, which the bundled container never publishes.
- Integrated (Raft) storage on three nodes in place of the file backend. The cluster serves while a majority of its nodes is up, so it survives the loss of one, and a scheduled `vault operator raft snapshot save` backs it up.
- KMS auto-unseal with `seal "awskms"` and a KMS key, in place of the unseal key beside the data. A restarted node unseals itself and no key share sits on a host's disk. The Vault nodes' IAM role holds `kms:Encrypt`, `kms:Decrypt`, and `kms:DescribeKey`.
- The `aws` auth method (IAM type) in place of the AppRole credentials on disk. An instance proves itself by its IAM role, so no credential sits on disk. One Vault role per environment binds the instance role of that environment's application instances to that environment's read-only policy, so a staging instance cannot read the production path.
- The root token revoked after setup, because a root token passes every policy. With auto-unseal, `vault operator init` returns recovery keys in place of unseal keys. They are kept offline and generate a root token again when an operator needs one (`vault operator generate-root`), revoked after use.
- An audit device, which records every request, so each read of an env file is traceable. The bundled Vault has none: neither `ci/vault/config.hcl` nor the scripts in `ci/vault/` enable one.
- The env files loaded by an operator, and a pull step on each application instance in the release. `pnpm vault:push` and `pnpm vault:pull` reach only the local container, and the application reads its `.env` and never connects to Vault. `release.yml` replaces the container on the EC2 instance through an SSM command ([CI/CD][ref-doc-production-cicd]) and holds no pull step. The added step logs in with the vault CLI's `-method=aws` and writes `.env` before the `migrate` run, which mounts that file.

The setup runs in one order: the initial root token enables the kv-v2 mount at `ack-nestjs-boilerplate/`, writes the policies, enables the auth method and the audit device, writes the roles, and loads the env files once the audit device is on. It is then revoked. A later load or snapshot runs with a root token generated again and revoked after. The policies are the same as `ci/vault/policies/<environment>-ro.hcl`: `read` on the data path and `read` and `list` on the metadata path. The load keeps the layout of [KV layout](#kv-layout).

The networked Vault's own configuration turns the UI on, as `ci/vault/config.hcl` does for the bundled one, and it is served at `https://<vault address>:8200/ui` to the addresses the security group admits. The bundled UI is on, but with no published port no other host reaches it.

<!-- REFERENCES -->

[ref-doc-guide-vault]: ../guides/vault.md
[ref-doc-guide-tls]: ../guides/tls.md
[ref-doc-production]: ../production.md
[ref-doc-production-cicd]: ../production.md#cicd
[ref-doc-concept-configuration]: configuration.md
[ref-doc-reference-configuration]: ../reference/configuration.md
