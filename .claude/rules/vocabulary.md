---
paths:
    - 'docs/**'
    - 'README.md'
    - 'SECURITY.md'
    - 'CONTRIBUTING.md'
    - 'CODE_OF_CONDUCT.md'
    - '.github/**/*.md'
    - '.github/ISSUE_TEMPLATE/**'
    - 'src/languages/**'
    - 'src/modules/*/templates/**'
    - '.claude/**'
    - 'AGENTS.md'
    - '.scratch/pr/**'
---

# Vocabulary

Prose writes one term per concept, the Write column. A code name in backticks keeps its own spelling (`AuthSocialGithubProtected`, `deleteSelf`, the `term-policy` module, `invitationAllowed`), and a value quoted from the code or a seed stays verbatim. A word in the Never column is replaced only where it names the row's concept: cryptographic signing (a token signed with ES256, a signed URL), a passkey being registered, a module registering a provider, the JWKS server, and a user or outbox status keep their words. It binds no copied skill and no `.claude/evals/` replay data, which stay verbatim.

| Concept | Write | Never |
| --- | --- | --- |
| this repository as a product | `ACK NestJs Boilerplate` as a name, "the boilerplate" in prose | `ACK NestJS Boilerplate`, `Ack NestJs` |
| the framework | NestJS | NestJs, Nestjs, Nest alone |
| the runtime and the package manager | Node.js, pnpm | NodeJs, Node alone, PNPM |
| the act of authenticating | login (noun and adjective: credential login, social login, passkey login, the login route), log in (verb), logged-in (before a noun: a logged-in user), logged in (after a verb) | sign in, sign-in, signed-in, log-in, logon |
| the end of a session | logout (noun), log out (verb) | sign out, sign-out, log-out |
| creating an account | sign-up (noun and adjective), sign up (verb) | signup; registration or register for an account |
| proving identity again before a sensitive action | reauthentication (noun), reauthenticate (verb), reauthenticated (adjective) | re-authentication, re-authenticate |
| a user deleting their own account | self-deletion (noun), delete their own account (verb phrase), the self-deletion job | account deletion, self-delete as a noun |
| `/public`, `/system`, `/admin`, `/user`, `/shared` | scope: a route's scope, the five scopes, router scopes | surface, router surface |
| a path the API serves | route; a URL of another service (the JWKS URL, a storage or SES endpoint) stays an endpoint | endpoint, for an API route |
| the running NestJS process | the application (it boots, reads `.env`, connects, logs) | the app; the server, for the application |
| the numeric code of an exception (`50501`) | status code, the `statusCode` field | error code |
| the HTTP response status (`409`) | HTTP status | HTTP code |
| a value set in `.env` or the environment | environment variable | env var, env variable |
| a workspace invitation | invite (noun) | invitation |
| the workspace every user owns, marked `isPersonal` | personal workspace | own workspace, default workspace; last workspace, for the personal workspace |
| the work a write causes outside its transaction | side effect, written as an outbox row | outbox entry, outbox record |
| MongoDB, the two Redis instances, the JWKS server, and BullBoard in the `deps` profile | the Compose dependencies | the Docker dependencies |
| the root Compose file, which runs the dependencies and the application on a developer's machine | the file: `docker-compose.yml`, "the root `docker-compose.yml`" where the text also covers `ci/docker-compose.yml`; what it runs: a service by name, "the Compose dependencies", or "the application and the Compose dependencies" | local Compose, local Compose file, local stack |
| the two S3-compatible buckets, on any provider | object storage, storage | a provider's name (AWS S3, Cloudflare R2), unless the sentence is about the provider, such as one naming which providers work |
| the email service | AWS SES where a page introduces it, SES after | SES alone, at a page's first mention |
| the UI at `/docs`; the JSON it renders | Swagger; the OpenAPI document | Swagger document; the spec, for the OpenAPI document |
| multi-factor authentication | MFA | 2FA, two-factor |

A two-word term is open as a noun (term policy, feature flag, activity log, use case, join request, side effect) and hyphenated as a modifier before a noun (the term-policy gate, the feature-flag guard, an activity-log entry, the use-case module, a join-request status).

Storage and SES are two dependencies, each introduced in its own bullet and section. A sentence true of both, such as one on their credential keys, may name both.

A link names:

- a page by its title (`Status Codes Reference`)
- a section of another page by its heading
- a section of another page whose heading is unclear without its page, such as a bare module name or one several pages share, by the heading above it where that heading is clear alone (`Seeded rows`, for a link that lands on `apiKey` under it), otherwise by its own heading with the page's title in front (`Configuration Reference: mfa`)
- in `docs/readme.md`, each page by its topic alone under its folder heading
