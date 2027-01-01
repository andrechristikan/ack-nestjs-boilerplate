# Vault is optional, its pull and push run as helpers on the Vault host

Vault serves deployed environments only, and a deployment may run without it; pull and push run on the Vault host, each naming its environment, and the boilerplate ships no network Vault service, log shipper, log cap, or unseal mechanism.

## Considered Options

- Vault in the root `docker-compose.yml`: a local run reads its env file directly, and a local Vault holds only example values.
- Seeding a path from `.env.example`: a deployed Vault would serve placeholder values as secrets.
- A default environment on the pull: a run with no argument would render another environment's secrets on the instance.
- A `.production` segment in a `ci/` file name: the folder already says it.
- Vault as a network service every application host reaches: pull and push would need its network address, a TLS listener or a TLS proxy in front, and AppRole credentials stored on each application host, and the boilerplate would own the certificates, the unsealing (auto-unseal, the `aws` auth method), and the storage backups (integrated storage with snapshots) each deployment runs its own way.
- Forcing Vault: every user of the boilerplate would have to run it.
- A log shipper in the compose file: the platform that runs the containers collects stdout.
- A `json-file` log cap in the compose files and the release's `docker run`: the host's Docker daemon sets the log driver and its rotation for every container it runs, so one host setting covers the compose services and the release's container alike.
- KMS auto-unseal: securing the hosts that run Vault belongs to the deployment.
