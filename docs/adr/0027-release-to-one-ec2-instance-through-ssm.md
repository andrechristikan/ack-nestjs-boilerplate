# The repository ships one release workflow, to one EC2 instance through SSM

The release workflow deploys from a GitHub environment through OIDC to one EC2 instance over SSM, and applies the schema with `prisma db push` before it replaces the application.

## Considered Options

- An SSH workflow: a stored private key and registry password, and an open SSH port.
- An ECS workflow or task-definition example: an orchestrator is the deployment's.
- A manual schema push by the owner: a release that needs an index ships without it.
- `--accept-data-loss`: a destructive change needs a person.
- Repository secrets with a per-environment prefix: every dispatch reaches every environment's secrets, and no approval gate exists.
- Stored AWS access keys: they outlive the job that uses them.
