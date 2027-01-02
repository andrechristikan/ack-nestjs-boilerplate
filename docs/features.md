---
title: Features
description: Every feature of the boilerplate in a few sentences, grouped by domain, with the pages that explain it.
---

# Features

Here is what ACK NestJs Boilerplate gives your project, and where each feature is documented. Read it while you decide whether to start from the boilerplate, or when you need the pages of a feature.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Identity and auth](#identity-and-auth)
- [Access control](#access-control)
- [Workspace and project](#workspace-and-project)
- [Platform](#platform)
- [Kit](#kit)

## Related Documents

- [Architecture][ref-doc-architecture]: the Controller or Processor, Use case, Service, and Repository shape and the module levels every feature on this page follows

## Overview

ACK NestJs Boilerplate is a NestJS starter with a working layer for identity and auth, access control, workspace and project, and platform. The diagram shows the four domain groups, each built on the kit.

```mermaid
flowchart LR
    IDENTITY["Identity and auth<br/>password and JWT, social login,<br/>sessions, API keys, MFA,<br/>devices, users"]
    ACCESS["Access control<br/>roles and policies, term policy,<br/>feature flags"]
    WORKSPACE["Workspace and project<br/>workspaces, projects"]
    PLATFORM["Platform<br/>notifications and email, file upload,<br/>activity log, analytic, i18n,<br/>health, hello, country data"]
    KIT["Kit<br/>configuration and secrets, database,<br/>cache, queue and outbox,<br/>request and response, errors,<br/>logging and Sentry, pagination,<br/>helpers, API docs"]
    IDENTITY --> KIT
    ACCESS --> KIT
    WORKSPACE --> KIT
    PLATFORM --> KIT
```

- The features sit in four domain groups: identity and auth, access control, workspace and project, and platform. The kit under them holds the shared infrastructure.
- Every feature module follows one shape: Controller or Processor, Use case, Service, and a Repository where it stores data.

## Identity and auth

Password and JWT:

- A user logs in with email and password. The API issues an ES256 access token and an ES512 refresh token, verified against the JWKS endpoints that serve the JWKS files (`auth.jwt.accessToken.jwksUri` and `auth.jwt.refreshToken.jwksUri`), and rotates the refresh token on every refresh.
- A password keeps a history, an admin-issued temporary password expires, and a budget of failed attempts locks the password login for `passwordLockDurationInMinutes`, a metadata key of the `loginWithCredential` flag. The password login and sign-up answer alike whether or not an account holds the email.
- Needed when clients log in with credentials and call the API with bearer tokens.
- Pages: [Authentication][ref-doc-concept-authentication], [Route Protection Guide][ref-doc-guide-route-protection].

Social login:

- GitHub and Google log a user in through an authorization-code exchange the API completes with PKCE and a nonce it issued. A user lists the linked providers, self-deletion revokes each stored provider token, and an unset provider answers 501.
- Needed when users log in with a GitHub or Google account.
- Pages: [Authentication][ref-doc-concept-authentication], [Social Login Guide][ref-doc-guide-social-login].

Sessions:

- Each login creates a session row in MongoDB. The access-token strategy of the access guard checks a login entry in Redis on every request, filled from the row on a miss, and a revoked session fails the check once a queued job deletes the entry.
- A logout revokes the current session, and a refresh-token reuse revokes the reused session.
- A password change, a TOTP disable, and a passkey delete revoke every session of the user but the caller's.
- A password reset, a password change by an admin, an MFA reset by an admin, and self-deletion revoke every session of the user.
- A status change by an admin to `inactive` or `blocked` revokes every session of the user.
- A login on a device revokes the sessions already open on that device.
- A device removal revokes the sessions of that device ownership.
- A user revokes one of their own sessions after a reauthentication, and an admin revokes one session or all of them.
- Needed when you list or revoke logged-in clients, or decide what ends a login.
- Pages: [Session][ref-doc-concept-session].

API keys:

- Every route but `hello` checks the `x-api-key` header through an API key decorator. The default key serves the public, user, shared, and admin routes, and the system key serves the system routes such as health. An admin soft-deletes a key, and the activity-log entries it caused stay listable.
- Needed when a route must identify the calling application, or an operator calls a system route.
- Pages: [API Key][ref-doc-concept-api-key].

MFA:

- A user with a password enrolls TOTP, passkeys, or both, and holds backup codes. A login challenge and a password reset each ask for one proof, a reauthentication asks for the password plus one proof, and failed attempts lock the factor for `mfaLockDurationInMinutes`, a metadata key of the `mfa` flag. Each factor change sends the owner a security alert.
- A passkey alone can log a user in when the `loginWithPasskey` flag allows it.
- Needed when an account needs a second proof at login, at a password reset, or before a sensitive action.
- Pages: [MFA][ref-doc-concept-mfa], [Passkeys Guide][ref-doc-guide-passkeys].

Devices:

- A device is a client identified by a fingerprint. Users own it through a device ownership, which carries the push token, and a device holds one logged-in user at a time.
- Needed when a push token or the one-user-per-device rule matters.
- Pages: [Device][ref-doc-concept-device].

Users:

- Sign-up, email and mobile verification, forgot password, profile, and self-deletion are user flows. An admin creates, imports, and exports users, and an import reports at once every row that fails the row schema.
- Needed when you manage accounts, import or export users, or change a user flow.
- Pages: [User][ref-doc-concept-user], [File Upload][ref-doc-concept-file-upload].

## Access control

Roles and policies:

- Roles rank `superAdmin`, `admin`, then `user`. A role of type `admin` holds policies, and CASL turns them into abilities that a route checks with its subject and action. A `superAdmin` passes every role and policy check, and a role of type `user` holds no policies.
- Needed when a route needs a permission check beyond a login.
- Pages: [Authorization][ref-doc-concept-authorization], [Role Guide][ref-doc-guide-role], [Decorators and Guards Reference][ref-doc-reference-decorators-and-guards].

Term policy:

- Legal documents are versioned, their content lives in the storage buckets, and publishing a version emails the users. A guard asks a user to accept the latest published version of each required type.
- Needed when users must accept a legal document before they continue.
- Pages: [Term Policy][ref-doc-concept-term-policy].

Feature flags:

- A flag turns a route or a sub-feature on or off, targets user ids, rolls out to a percentage, and carries metadata the feature reads. Results are cached.
- Needed when a feature needs a runtime switch or a gradual rollout.
- Pages: [Feature Flag][ref-doc-concept-feature-flag], [Feature Flag Guide][ref-doc-guide-feature-flag], [Feature Flag Reference][ref-doc-reference-feature-flag].

## Workspace and project

Workspaces:

- Every user owns one personal workspace, marked `isPersonal` and created with the account. Sign-up, social login, admin user creation, user import, and the `workspace` seed each write it. An invited sign-up gets one and also joins the inviting workspace.
- A request selects the active workspace with the `x-workspace-id` header.
- Members hold the roles `owner`, `admin`, or `member`. An invite goes to an email address, and a join request asks to enter a public workspace. Ownership rules stop a workspace from ending with nobody in charge.
- The owner of a personal workspace cannot leave, transfer, or delete it. A platform admin can transfer it only while its owner is blocked, and the workspace then stops being personal.
- Self-deletion deletes the workspaces the user owns, the personal workspace included. It is refused while one of them has another member.
- The `workspace` flag gates the `/user` and `/public` workspace routes, the `/user` project and workspace analytics routes, and the `/shared` workspace activity-log list. An `/admin` route carries no flag.
- Needed when data belongs to a team or to a user's own space, which holds for every workspace-scoped route.
- Pages: [Workspace][ref-doc-concept-workspace].

Projects:

- A project belongs to one workspace and carries its own members with the roles `admin`, `member`, and `viewer`. A workspace owner or admin reaches every project of the workspace.
- Needed when work inside a workspace needs its own members and roles.
- Pages: [Project][ref-doc-concept-project].

## Platform

Notifications and email:

- A notification has a kind, such as `forgotPassword`, and a type: `userActivity`, `securityAlert`, `transactional`, or `marketing`. It goes out over the channels `email`, `push`, `sms`, `inApp`, and `silent`, filtered by each user's settings per type and channel where the contract lets the user switch the pair.
- The in-app list holds every notification of a type the user has not disabled for `inApp`, a notification with a `silent` delivery included. The `silent` channel delivers nothing outside the application.
- Email uses AWS SES templates and push uses Firebase. `sms` is a channel whose adapter is a stub with no provider: it logs and sends nothing.
- A notification is an outbox row written with the action that causes it, and BullMQ jobs deliver it step by step so a retry skips finished steps.
- Needed when a user must hear about an event by email, push, or inside the app.
- Pages: [Notification][ref-doc-concept-notification], [Notification Guide][ref-doc-guide-notification], [Email Template Guide][ref-doc-guide-email-template], [Notification Reference][ref-doc-reference-notification].

File upload:

- A file reaches an S3-compatible bucket through a presigned URL: the API signs a `PUT`, the client sends the bytes to the bucket, and a second request takes the object key and checks the stored object's size and content. No route takes a multipart body. A CSV import follows the same three steps and validates every row against its schema, reporting every invalid row together.
- Needed when users upload files or an admin imports a CSV.
- Pages: [File Upload][ref-doc-concept-file-upload], [File Upload Guide][ref-doc-guide-file-upload], [File Upload Reference][ref-doc-reference-file-upload].

Activity log:

- An audited action adds its entry as an outbox row in the action's transaction, and a queue job writes the activity-log row after the commit. An action one user takes on another writes a row for the actor and a row for the target. Each row records the API key of its request, and a daily job deletes rows older than a year.
- Needed when you audit what a user or an admin did.
- Pages: [Activity Log][ref-doc-concept-activity-log], [Activity Log Guide][ref-doc-guide-activity-log], [Activity Log Reference][ref-doc-reference-activity-log].

Analytic:

- Admins read dashboard metrics, anomaly summaries, and fraud reports, and workspace admins read the metrics of their workspace. The routes are read-only.
- Needed when admins need dashboards or anomaly and fraud signals.
- Pages: [Analytic][ref-doc-concept-analytic].

i18n:

- Messages resolve through `nestjs-i18n` from JSON files in `src/languages/`. The `x-custom-lang` header selects the language, and English is the one shipped.
- Needed when a message must follow the language of the caller.
- Pages: [I18n][ref-doc-concept-i18n], [I18n Guide][ref-doc-guide-i18n].

Health:

- The system routes, behind the system API key, report MongoDB, Redis, the queue, object storage, SES, Firebase, Sentry, Google, GitHub, the JWKS endpoints, and the instance itself.
- Needed when an operator checks that the dependencies and the instance are healthy.
- Pages: [Dependencies: health checks][ref-doc-dependencies-health].

Hello:

- The public `hello` route is served without the `/v1` version segment (`/api/public/hello`), needs no API key, and answers with the current time in ISO format, the application name, environment, and timezone, and the available and default languages. The `healthcheck` of the `apis` service in the Compose files calls it.
- Needed when a client, a load balancer, or a container check asks whether the API answers.
- Pages: [Architecture: router scopes][ref-doc-architecture-router].

Country data:

- A seeded country collection serves one public route behind the default API key. It returns countries by cursor, ordered by creation time, name, or alpha-2 code, each with its id, name, alpha-2 and alpha-3 codes, continent, timezone, and phone codes.
- Sign-up, social login, admin user creation, profile, and mobile number flows check that the country id the client sends names a stored country. A mobile number's phone code belongs to the list of the country the request names.
- A user import reads the `user.default.country` alpha-2 code, resolves it to a country id, and stores that country on every imported user.
- Needed when a client offers a country or phone code picker, or a flow stores a user's country.
- Pages: [Architecture: modules and their domains][ref-doc-architecture-modules].

## Kit

Configuration and secrets:

- `AppEnvSchema` validates every environment key at boot: a missing required key or a malformed value stops the boot with one fatal log line, and an optional key left empty leaves its integration off. One factory per concern in `src/configs/` turns the environment and the values set in code into a typed namespace that `ConfigService` serves.
- Vault is optional. The `vault` profile of `ci/docker-compose.yml` runs it and stores one env file per environment. `pnpm vault:push` writes an env file into Vault and `pnpm vault:pull` renders it back to a file, and both run on the host Vault runs on.
- The application never calls Vault. It reads the env file. Delivering that file to another host is the developer's or the deployment's job.
- Needed when you add or read a setting, or keep the environment files of a deployment in Vault.
- Pages: [Configuration][ref-doc-concept-configuration], [Configuration Reference][ref-doc-reference-configuration], [Vault][ref-doc-concept-vault], [Vault Guide][ref-doc-guide-vault].

Database:

- Prisma runs on a MongoDB replica set. A use case opens the transaction of a flow, the Prisma client stamps audit fields, and a repository maps database errors to typed exceptions.
- Needed when you write a flow that writes more than one model or adds an outbox row.
- Pages: [Database][ref-doc-concept-database], [Module Guide][ref-doc-guide-module], [Seed Guide][ref-doc-guide-seed], [Database Reference][ref-doc-reference-database].

Cache:

- Redis holds cache entries with a TTL, read through a loader on a miss and invalidated by an outbox job.
- Needed when a read is expensive and may be a little stale.
- Pages: [Cache][ref-doc-concept-cache].

Queue and outbox:

- BullMQ runs background jobs on the queue Redis. A side effect is an outbox row committed with the action, the enqueue follows the commit, and a sweep re-dispatches rows that were never enqueued. A daily job scrubs the payload of old finished rows. Daily purge jobs delete expired sessions, MFA challenges, verifications, forgot-password tokens, password history, and activity-log rows.
- Needed when work must run in the background after a write commits.
- Pages: [Queue][ref-doc-concept-queue], [Queue Guide][ref-doc-guide-queue], [Queue Reference][ref-doc-reference-queue].

Request and response:

- Every request and response shape is a zod schema. A global pipe validates what comes in and an interceptor serializes what goes out. The request kit also sets the security headers, rate limits every route, checks CORS origins, and enforces a time limit per handler.
- Needed when you add a route and the shapes it takes and returns.
- Pages: [Request Pipeline][ref-doc-concept-request-pipeline], [Request Validation][ref-doc-concept-request-validation], [Response][ref-doc-concept-response], [Security][ref-doc-concept-security], [Schema Guide][ref-doc-guide-schema], [HTTP Contract Reference][ref-doc-reference-http-contract], [Middleware Reference][ref-doc-reference-middleware].

Errors:

- Every failure is a typed exception with its own status code and message. A chain of exception filters turns it into one error body.
- Needed when a failure needs its own status code and message.
- Pages: [Error Handling][ref-doc-concept-error-handling], [Status Code Guide][ref-doc-guide-status-code], [Status Codes Reference][ref-doc-reference-status-codes].

Logging and Sentry:

- Pino writes structured logs with request ids and redacts sensitive fields. Sentry, when a DSN is set, receives 5xx errors, failed jobs, traces, and logs with credentials scrubbed.
- Needed when you trace a request or report an error.
- Pages: [Logging][ref-doc-concept-logging], [Sentry][ref-doc-concept-sentry], [Logging Reference][ref-doc-reference-logging].

Pagination:

- List routes page by offset on admin-scope routes and by cursor elsewhere, with ordering presets and filters.
- Needed when a route returns a list.
- Pages: [Pagination][ref-doc-concept-pagination], [Pagination Guide][ref-doc-guide-pagination], [Pagination Reference][ref-doc-reference-pagination].

Helpers:

- Array, date, encryption, hash, number, and string services hold the in-memory operations every module shares.
- Needed when you format a date, hash a value, or encrypt a payload.
- Pages: [Helper Reference][ref-doc-reference-helper].

API docs:

- Swagger and `generated/swagger.json` come from the route decorators and the same zod schemas. The document is the route list.
- Needed when you document a route.
- Pages: [API Documentation][ref-doc-concept-api-documentation], [API Documentation Guide][ref-doc-guide-api-documentation].

<!-- REFERENCES -->

[ref-doc-architecture]: concepts/architecture.md
[ref-doc-architecture-modules]: concepts/architecture.md#modules-and-their-domains
[ref-doc-architecture-router]: concepts/architecture.md#router-scopes
[ref-doc-concept-authentication]: concepts/authentication.md
[ref-doc-concept-session]: concepts/session.md
[ref-doc-concept-api-key]: concepts/api-key.md
[ref-doc-concept-mfa]: concepts/mfa.md
[ref-doc-concept-user]: concepts/user.md
[ref-doc-concept-device]: concepts/device.md
[ref-doc-guide-route-protection]: guides/route-protection.md
[ref-doc-guide-social-login]: guides/social-login.md
[ref-doc-guide-passkeys]: guides/passkeys.md
[ref-doc-concept-file-upload]: concepts/file-upload.md
[ref-doc-guide-file-upload]: guides/file-upload.md
[ref-doc-reference-file-upload]: reference/file-upload.md
[ref-doc-concept-authorization]: concepts/authorization.md
[ref-doc-concept-term-policy]: concepts/term-policy.md
[ref-doc-guide-role]: guides/role.md
[ref-doc-reference-decorators-and-guards]: reference/decorators-and-guards.md
[ref-doc-concept-feature-flag]: concepts/feature-flag.md
[ref-doc-concept-workspace]: concepts/workspace.md
[ref-doc-concept-project]: concepts/project.md
[ref-doc-concept-notification]: concepts/notification.md
[ref-doc-concept-activity-log]: concepts/activity-log.md
[ref-doc-concept-analytic]: concepts/analytic.md
[ref-doc-guide-feature-flag]: guides/feature-flag.md
[ref-doc-guide-notification]: guides/notification.md
[ref-doc-guide-email-template]: guides/email-template.md
[ref-doc-guide-activity-log]: guides/activity-log.md
[ref-doc-reference-feature-flag]: reference/feature-flag.md
[ref-doc-reference-notification]: reference/notification.md
[ref-doc-reference-activity-log]: reference/activity-log.md
[ref-doc-dependencies-health]: concepts/dependencies.md#health-checks
[ref-doc-concept-configuration]: concepts/configuration.md
[ref-doc-reference-configuration]: reference/configuration.md
[ref-doc-concept-vault]: concepts/vault.md
[ref-doc-guide-vault]: guides/vault.md
[ref-doc-concept-database]: concepts/database.md
[ref-doc-guide-module]: guides/module.md
[ref-doc-guide-seed]: guides/seed.md
[ref-doc-reference-database]: reference/database.md
[ref-doc-reference-helper]: reference/helper.md
[ref-doc-concept-cache]: concepts/cache.md
[ref-doc-concept-queue]: concepts/queue.md
[ref-doc-guide-queue]: guides/queue.md
[ref-doc-reference-queue]: reference/queue.md
[ref-doc-concept-logging]: concepts/logging.md
[ref-doc-concept-sentry]: concepts/sentry.md
[ref-doc-reference-logging]: reference/logging.md
[ref-doc-concept-i18n]: concepts/i18n.md
[ref-doc-guide-i18n]: guides/i18n.md
[ref-doc-concept-request-pipeline]: concepts/request-pipeline.md
[ref-doc-concept-request-validation]: concepts/request-validation.md
[ref-doc-concept-response]: concepts/response.md
[ref-doc-concept-security]: concepts/security.md
[ref-doc-guide-schema]: guides/schema.md
[ref-doc-reference-http-contract]: reference/http-contract.md
[ref-doc-reference-middleware]: reference/middleware.md
[ref-doc-concept-error-handling]: concepts/error-handling.md
[ref-doc-guide-status-code]: guides/status-code.md
[ref-doc-reference-status-codes]: reference/status-codes.md
[ref-doc-concept-pagination]: concepts/pagination.md
[ref-doc-guide-pagination]: guides/pagination.md
[ref-doc-reference-pagination]: reference/pagination.md
[ref-doc-concept-api-documentation]: concepts/api-documentation.md
[ref-doc-guide-api-documentation]: guides/api-documentation.md
