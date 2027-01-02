---
paths:
    - '**/enums/**'
    - 'prisma/schema.prisma'
---

# Enums

A string value equals its key unless it is a wire, stored, or provider-fixed value (a header name, a media type, a URL, a domain, a provider error code such as `P2002`, a character set, an auth scheme, a doc security name, an encryption purpose). Three families take numeric values: status-code enums (5-digit, sequential from the module block, `exception-class.md`), ordered scales where the order is the meaning (`EnumQueuePriority.high = 1`), and quantities where the number is the value (`EnumWorkspaceInviteExpiry.sevenDays = 7`, `src/modules/workspace/enums/workspace.enum.ts`).

## One file per module

One file per module: `naming.md`, Files. An enum lives with the module that owns its concept, never in a file that collects other modules' enums.

## Where an enum lives

- A value the database stores (a status, a type, a role, a platform, a logged action, a queue name) is declared in `prisma/schema.prisma` and imported from `@generated/prisma-client/client`. A module-local re-declaration is a second source of truth with a mapper between two identical enums. Adding or renaming a persisted member is a schema change (`repository.md`).
- A TypeScript enum in `src/` is for what the database never stores: status-code blocks, transport and tooling scales, an option a request carries without being persisted as it stands.
- Three exceptions to both bullets above are TypeScript enums: a seeded key the database stores and code names, which no API adds or renames (a feature-flag key, a metadata sub-key; `feature-flag.md`, Keys), a job name (`queue.md`, Where things live), and `EnumQueuePriority`, through which the `Int` `Outbox.priority` is read, since a Prisma enum holds no number.
- A standard HTTP header, or one of this API's own, is a member of a kit enum, whoever reads it, placed by how this project uses it, not by what the HTTP standard allows: `EnumRequestHeader` (`src/common/request/enums/request.enum.ts`) for one it reads from or sends on a request, one it uses both ways included, `EnumResponseHeader` (`src/common/response/enums/response.enum.ts`) for one it uses only on a response (`Cache-Control`), a response it reads from a provider included. A header only one provider defines is a member of its module's `Enum<Module>Header`. Every value is in lower case: pino's redact paths are case-sensitive.

## Literal unions

- A `{placeholder}` pattern the project fills is never a member, a URL whose host and path the provider fixes aside: `config.md`, Files.
- A call site, a string-literal union on a signature, and a third-party value: `code-style.md`, Literal strings.

## Adding a member

- Reuse before adding; near-synonyms make the surface unreadable.
- A new status-code member follows `.claude/skills/ack-build/references/add-status-code.md`.
- A new member of an enum means revisiting each `switch` that reads it as a plain `string` (`FeatureFlagUpdateMetadataRequestSchema`): nothing reports the missing case.
