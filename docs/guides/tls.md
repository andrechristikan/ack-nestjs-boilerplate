---
title: TLS Guide
description: Put TLS in front of the application and BullBoard, on the connections to your own dependencies, and on the Docker Compose dependencies that a client from a local machine reaches.
---

# TLS Guide

Add TLS to your production deployment, whether the application runs in Docker or Docker Compose. It helps to know first whether your dependencies are your own or run under Docker Compose.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Production][ref-doc-production]: the two deployment ways and the recommendations these steps carry out
- [Sensitive Data Reference: Transit][ref-doc-reference-sensitive-data]: TLS in transit as a deployment setting for the data these connections carry
- [Configuration Reference][ref-doc-reference-configuration]: `APP_HTTP_TRUSTED_PROXIES` and the connection variables the steps set
- [Dependencies][ref-doc-dependencies]: the database health check that confirms the MongoDB and both Redis connections

## Prerequisites

- The application runs in Docker or Docker Compose: [Production][ref-doc-production].
- A domain name for client traffic and a certificate for it. You add the proxy and the certificates, because the boilerplate ships neither.
- For step 3, MongoDB, both Redis instances, and the JWKS host of your own dependencies, each with a certificate that you or your provider issue.
- For step 4, a Docker Compose host and the addresses of the local machines that connect.

## Steps

1. Put a TLS proxy in front of the application. It ends TLS for the domain and forwards to the loopback port the container publishes:
    - `apis`: `127.0.0.1:3000`, or `127.0.0.1:<DOCKER_HOST_PORT>` in a CI/CD release.
    - BullBoard on a Compose host: `127.0.0.1:3010`, on its own host name on the proxy. It keeps its `DOCKER_BULLBOARD_*` login behind the proxy.
    - Send `X-Forwarded-For` and `X-Forwarded-Proto` from the proxy.
    - Several hosts: TLS ends at each host's proxy, and a load balancer reaches each host's proxy. A load balancer whose addresses are not private joins `APP_HTTP_TRUSTED_PROXIES`, as the CDN bullet of [Variables set by hand][ref-doc-production-variables] says.
2. Set the trusted proxies in `.env` and restart the application container. A container behind a port published on loopback sees its peer as the gateway of the Docker network it runs on, a private address that `uniquelocal` covers. With `app-network` the peer is the gateway address, for example `172.18.0.1`:

    ```bash
    APP_HTTP_TRUSTED_PROXIES=uniquelocal
    ```

    Restart the container, so the application reads the new value:

    ```bash
    docker restart <container>
    ```

3. With your own dependencies, set TLS in every connection of `.env`:
    - Use `rediss://` in `REDIS_CACHE_URL` and `REDIS_QUEUE_URL`.
    - Add `tls=true` to the query string of `DATABASE_URL`, for example `...&replicaSet=<name>&tls=true`. A `mongodb+srv://` URL turns TLS on by default.
    - Use `https://` in `AUTH_JWT_ACCESS_TOKEN_JWKS_URI` and `AUTH_JWT_REFRESH_TOKEN_JWKS_URI`.
    - Issue the certificates from your provider or your own authority.
    - For a private authority, mount its certificate read-only into every container that connects, the `migrate` and seed containers included.
    - For the private authority on MongoDB, add `tlsCAFile=<path of the certificate in the container>` to the query string of `DATABASE_URL`. Prisma connects through its own engine, which does not read `NODE_EXTRA_CA_CERTS`.
    - For the private authority on Redis and the JWKS host, set `NODE_EXTRA_CA_CERTS` to the same path in the container environment. Node.js reads the variable at start, before `.env` loads.
    - Admit only the application hosts to each dependency.

    The connection lines of `.env` then read:

    ```bash
    DATABASE_URL=mongodb://<user>:<password>@<host>:<port>/<database>?authSource=<database>&retryWrites=true&w=majority&replicaSet=<name>&tls=true
    REDIS_CACHE_URL=rediss://:<password>@<cache host>:<port>/0
    REDIS_QUEUE_URL=rediss://:<password>@<queue host>:<port>/0
    AUTH_JWT_ACCESS_TOKEN_JWKS_URI=https://<your host>/.well-known/access-jwks.json
    AUTH_JWT_REFRESH_TOKEN_JWKS_URI=https://<your host>/.well-known/refresh-jwks.json
    ```

    Then restart the application container with `docker restart <container>`. A new mount or container environment variable takes a new container: remove it and run it again with both.

4. To open the Docker Compose dependencies to a client on a local machine, publish them over TLS. `ci/docker-compose.yml` publishes no MongoDB or Redis port, so you add the publication:
    - Add a TCP TLS proxy (for example nginx `stream`) that joins `app-network` in a Compose override and publishes its ports on the host address the local machine reaches. MongoDB and Redis stay unpublished and keep their plain connections to `apis` on `app-network`.
    - Admit only that client's addresses in the firewall. Docker publishes ports past host firewall front-ends such as ufw, so a rule for a published port goes in the `DOCKER-USER` iptables chain or in the cloud security group.
    - Connect the MongoDB client with `directConnection=true&tls=true`. The replica set keeps advertising `mongo:27017` (`ci/docker-compose.yml`), the name `apis` connects to, and a driver reconnects to the advertised member name, so `directConnection=true` keeps the client on the proxy address.
    - Connect the Redis clients with `rediss://`.
    - A published dependency answers every address the firewall admits, so the allowlist is the boundary.
    - The JWKS server stays internal, because only `apis` reads it.

Several `apis` hosts use the Docker way, because a Compose host stays one failure domain with a single-node replica set, and a second `apis` host is no client of step 4.

## Check the result

- The certificate chain verifies. `<domain>` is the certificate's host name, and the output prints `Verify return code: 0 (ok)`. With a private authority, add `-CAfile <ca file>`:

    ```bash
    openssl s_client -connect <domain>:443 -servername <domain> </dev/null
    ```

- The liveness route answers 200 through the proxy:

    ```bash
    curl -i https://<domain>/api/public/hello
    ```

- With `LOGGER_ENABLED=true` and `LOGGER_ACCESS_LOG_ENABLED=true`, the access log records the client's address and not the gateway's. The liveness route writes no access-log line, so send a request to another route.
- With your own dependencies, the database health check answers 200 once the application connects over TLS, and the third-party check reports `jwksAccessToken` and `jwksRefreshToken` as `up`. Both checks take a system API key: [Health checks][ref-doc-dependencies-health].
- For step 4, the MongoDB and Redis addresses present their certificates. `<name>` is the certificate's host name, and a private authority takes `-CAfile <ca file>`:

    ```bash
    openssl s_client -connect <host>:<port> -servername <name> </dev/null
    ```

- The MongoDB client connects and prompts for the password. With a private authority, add `--tlsCAFile <ca file>`:

    ```bash
    mongosh "mongodb://<user>@<host>:<port>/<database>?authSource=<database>&directConnection=true&tls=true"
    ```

- The Redis client prompts for the password and answers `PONG`. With a private authority, add `--cacert <ca file>`:

    ```bash
    redis-cli --tls -h <host> -p <port> --askpass ping
    ```

- A connection from an address outside the allowlist fails.

## Related tasks

- [Deploy the application][ref-doc-production-deploy]: the Docker and Docker Compose ways these steps follow.
- [Vault as a network service][ref-doc-concept-vault-network]: the TLS on a Vault that several hosts reach.

<!-- REFERENCES -->

[ref-doc-production]: ../production.md
[ref-doc-production-variables]: ../production.md#variables-set-by-hand
[ref-doc-production-deploy]: ../production.md#deploy-the-application
[ref-doc-reference-sensitive-data]: ../reference/sensitive-data.md#transit
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-dependencies]: ../concepts/dependencies.md
[ref-doc-dependencies-health]: ../concepts/dependencies.md#health-checks
[ref-doc-concept-vault-network]: ../concepts/vault.md#vault-as-a-network-service
