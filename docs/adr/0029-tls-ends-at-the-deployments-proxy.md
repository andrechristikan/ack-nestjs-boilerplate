# The production application binds to loopback, and TLS ends at the deployment's proxy in front of it

The production compose file binds the application to loopback for a proxy the deployment runs in front of it, and the connections inside the compose network stay unencrypted.

## Considered Options

- A bind-address variable: the compose file serves one host with a proxy in front, and a public deployment adds its own layer.
- A Caddy service in the compose file: the boilerplate knows neither the domain nor the certificate.
- An internal certificate authority for MongoDB, Redis, and the JWKS server: the compose network stays on one host, and a connection between hosts takes TLS through its URL, its certificates the deployment's.
