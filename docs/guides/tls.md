---
title: TLS Guide
description: Put TLS in front of the application and BullBoard, on the connections to your own dependencies, and on the Docker Compose dependencies that a client from a local machine reaches.
---

# TLS Guide

This guide shows how to add TLS to a production deployment, for an operator who runs the application in Docker or Docker Compose.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Production][ref-doc-production]: the two deployment ways and the recommendations these steps carry out
- [Sensitive Data Reference][ref-doc-reference-sensitive-data]: the transit level these connections meet
- [Configuration Reference][ref-doc-reference-configuration]: `APP_HTTP_TRUSTED_PROXIES` and the connection variables the steps set
- [Dependencies][ref-doc-dependencies]: the database health check that confirms the PostgreSQL and both Redis connections

## Prerequisites

- The application runs in Docker or Docker Compose: [Production][ref-doc-production].
- A domain name for client traffic and a certificate for it. The deployment adds the proxy and the certificates, and the boilerplate ships neither.
- For step 3, PostgreSQL, both Redis instances, and the JWKS host of your own dependencies, each with a certificate the provider or the deployment issues.
- For step 4, a Docker Compose host and the addresses of the local machines that connect.

## Steps

1. Put a TLS proxy in front of the application. It ends TLS for the domain and forwards to the loopback port the container publishes:
    - `apis`: `127.0.0.1:3000`, or `127.0.0.1:<DOCKER_HOST_PORT>` in a CI/CD release.
    - BullBoard on a Compose host: `127.0.0.1:3010`, on its own host name on the proxy. It keeps its `DOCKER_BULLBOARD_*` login behind the proxy.
    - Send `X-Forwarded-For` and `X-Forwarded-Proto` from the proxy.
    - Several hosts: TLS ends at each host's proxy, and a load balancer reaches each host's proxy. A load balancer whose addresses are not private joins `APP_HTTP_TRUSTED_PROXIES`, as the CDN bullet of [Variables set by hand][ref-doc-production-variables] says.
2. Set the trusted proxies in `.env` and restart the application container. A container behind a port published on loopback sees its peer as the gateway of the Docker network it runs on, a private address that `uniquelocal` covers. With `app-network` the peer is, for example, `::ffff:172.18.0.1`, from the gateway `172.18.0.1`:

    ```bash
    APP_HTTP_TRUSTED_PROXIES=uniquelocal
    ```

    ```bash
    docker restart <container>
    ```

3. With your own dependencies, set TLS in every connection of `.env`:
    - Use `rediss://` in `REDIS_CACHE_URL` and `REDIS_QUEUE_URL`.
    - Add `sslmode=require&sslaccept=strict` to the query string of `DATABASE_URL`. `sslmode=require` alone encrypts the connection and accepts any certificate, and `sslaccept=strict` makes Prisma check the authority and the host name.
    - Use `https://` in `AUTH_JWT_ACCESS_TOKEN_JWKS_URI` and `AUTH_JWT_REFRESH_TOKEN_JWKS_URI`.
    - Issue the certificates from the provider or the deployment's authority.
    - For a private authority, mount its certificate read-only into the container and set `NODE_EXTRA_CA_CERTS` to its path in the container environment. Node reads the variable at start, before `.env` loads, and the Redis client and the JWKS fetch then trust the authority. Prisma does not read that variable: add `sslcert=<path in the container>` to `DATABASE_URL`, and mount the same file into the `migrate` container, which reads the same URL.
    - Admit only the application hosts to each dependency.

    The connection lines of `.env` then read:

    ```bash
    DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<database>?schema=public&sslmode=require&sslaccept=strict
    REDIS_CACHE_URL=rediss://:<password>@<cache host>:<port>/0
    REDIS_QUEUE_URL=rediss://:<password>@<queue host>:<port>/0
    AUTH_JWT_ACCESS_TOKEN_JWKS_URI=https://<your host>/.well-known/access-jwks.json
    AUTH_JWT_REFRESH_TOKEN_JWKS_URI=https://<your host>/.well-known/refresh-jwks.json
    ```

4. To open the Docker Compose dependencies to a client on a local machine, publish them over TLS. `ci/docker-compose.yml` publishes no PostgreSQL or Redis port, so the deployment adds the publication:
    - Add a TCP TLS proxy (for example nginx `stream`) that joins `app-network` in a Compose override and publishes its ports on the host address the local machine reaches. PostgreSQL and Redis stay unpublished and keep their plain connections to `apis` on `app-network`.
    - Admit only that client's addresses in the firewall. Docker publishes ports past host firewall front-ends such as ufw, so a rule for a published port goes in the `DOCKER-USER` iptables chain or in the cloud security group.
    - Set the ALPN protocol `postgresql` on the PostgreSQL listener of the proxy (`ssl_alpn postgresql;` in nginx `stream`), and connect the client with `sslnegotiation=direct`, which libpq 17 and later support. By default a PostgreSQL client opens in plain text and asks the server to switch to TLS, and a proxy that expects TLS from the first byte never answers it. Prisma has no such option, so it does not connect through this proxy.
    - Connect the Redis clients with `rediss://`.
    - A published dependency answers every address the firewall admits, so the allowlist is the boundary.
    - The JWKS server stays internal, because only `apis` reads it.

Several `apis` hosts use the Docker way, because a Compose host stays one failure domain with one PostgreSQL server, and a second `apis` host is no client of step 4.

## Check the result

- The certificate chain verifies. `<domain>` is the certificate's host name, and the output prints `Verify return code: 0 (ok)`. With a private authority, add `-CAfile <ca file>`:

    ```bash
    openssl s_client -connect <domain>:443 -servername <domain> </dev/null
    ```

- The liveness route answers 200 through the proxy:

    ```bash
    curl -i https://<domain>/api/public/hello
    ```

- With `LOGGER_ACCESS_LOG_ENABLED=true`, the access log records the client's address and not the gateway's.
- With your own dependencies, the database health check answers 200 once the application connects over TLS: [Health checks][ref-doc-dependencies-health].
- For step 4, the PostgreSQL and Redis addresses present their certificates. `<name>` is the certificate's host name, a private authority takes `-CAfile <ca file>`, and the PostgreSQL address also takes `-alpn postgresql`:

    ```bash
    openssl s_client -connect <host>:<port> -servername <name> </dev/null
    ```

- The PostgreSQL client connects and prompts for the password. `sslrootcert=system` trusts the public authorities of the machine, and a private authority takes the path of its certificate:

    ```bash
    psql "postgresql://<user>@<host>:<port>/<database>?sslmode=verify-full&sslrootcert=system&sslnegotiation=direct"
    ```

- The Redis client prompts for the password and answers `PONG`:

    ```bash
    redis-cli --tls -h <host> -p <port> --askpass ping
    ```

- A connection from an address outside the allowlist is refused.

## Related tasks

- [Deploy the application][ref-doc-production]: the Docker and Docker Compose ways these steps follow.
- [Run Vault as a network service][ref-doc-guide-vault-network]: the TLS on a Vault that several hosts reach.

<!-- REFERENCES -->

[ref-doc-production]: ../production.md
[ref-doc-production-variables]: ../production.md#variables-set-by-hand
[ref-doc-reference-sensitive-data]: ../reference/sensitive-data.md#transit
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-dependencies]: ../concepts/dependencies.md
[ref-doc-dependencies-health]: ../concepts/dependencies.md#health-checks
[ref-doc-guide-vault-network]: vault.md#vault-as-a-network-service
