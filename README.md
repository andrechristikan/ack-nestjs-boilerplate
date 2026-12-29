[![Contributors][ack-contributors-shield]][ref-ack-contributors] [![Forks][ack-forks-shield]][ref-ack-forks] [![Stargazers][ack-stars-shield]][ref-ack-stars] [![Issues][ack-issues-shield]][ref-ack-issues] [![MIT License][ack-license-shield]][ref-ack-license]

[![NestJS][nestjs-shield]][ref-nestjs] [![Node.js][nodejs-shield]][ref-nodejs] [![TypeScript][typescript-shield]][ref-typescript] [![MongoDB][mongodb-shield]][ref-mongodb] [![JWT][jwt-shield]][ref-jwt] [![Vitest][vitest-shield]][ref-vitest] [![pnpm][pnpm-shield]][ref-pnpm] [![Docker][docker-shield]][ref-docker]

# ACK NestJs Boilerplate

[ACK NestJs Boilerplate][ref-ack] is built on [NestJS 12.6.x+][ref-nestjs] with JWT, GitHub and Google login, MFA (TOTP and passkeys), and RBAC. It runs Prisma on MongoDB (replica set required), uses native ESM, and stays modular with a repository layer for data access. You clone the repository and build your application in it.

_[Request a feature][ref-ack-issues] or [report a bug][ref-ack-issues]._

## Ideal For

A good fit when you are building:

- Enterprise apps: auth with roles, CASL policies, and an activity log
- Auth services: JWT, GitHub and Google login, and MFA
- Mobile backends: a REST API with social login, device tracking, and push notifications
- Multi-tenant SaaS: every user belongs to a workspace, and projects stay workspace-scoped, with invites and join requests
- Startup MVPs: auth, workspaces, notifications, and file upload already wired

## Table of Contents

- [ACK NestJs Boilerplate](#ack-nestjs-boilerplate)
    - [Ideal For](#ideal-for)
    - [Table of Contents](#table-of-contents)
    - [Important](#important)
    - [TODO](#todo)
    - [Prerequisites](#prerequisites)
    - [Built with](#built-with)
    - [Objective](#objective)
    - [Features](#features)
    - [Quick Start](#quick-start)
    - [Database](#database)
    - [Release](#release)
    - [License](#license)
    - [Contribute](#contribute)
    - [Contributors](#contributors)
    - [Contact](#contact)
        - [Support This Project](#support-this-project)

## Important

- MongoDB runs as a replica set because Prisma transactions need one: [Dependencies][ref-doc-dependencies].
- Two Redis instances, the cache and the queue, are required: [Dependencies][ref-doc-dependencies].
- Two S3-compatible buckets, one public and one private, and AWS SES are required. The seeds, uploads, and emails need the keys, buckets, and SES identity of your own cloud dev account: [Cloud setup][ref-doc-cloud-setup].
- A random value in each storage and SES credential key lets the application boot, with `STORAGE_PUBLIC_BASE_URL` a URL without a trailing slash and each `EMAIL_*_ADDRESS` an email address. The seeds, uploads, and emails then fail.
- Firebase, GitHub and Google login, and Sentry are optional, and an empty value leaves one off: [Integration triggers][ref-doc-integration-triggers].
- A route carries only the protection decorators it needs, in a fixed order: [Decorator order][ref-doc-authorization].
- Swagger is served at `/docs` outside production. The settings of a deployed environment: [Production][ref-doc-production].

## TODO

- [ ] Move to PostgreSQL
- [ ] Move to a monorepo (backend application and a separate documentation website)
- [ ] Publish the documentation website with Fumadocs, API reference rendered from the OpenAPI document
- [ ] Mobile number verification by WhatsApp and/or SMS

## Prerequisites

You will get more out of this project if you already know:

1. [NestJS Fundamentals][ref-nestjs]: decorators, modules, services, and dependency injection
2. [TypeScript][ref-typescript]: strong typing, interfaces, and generics
3. [Prisma ORM][ref-prisma]: schema design, `prisma db push`, and type-safe queries
4. [MongoDB][ref-mongodb]: NoSQL basics, especially replica sets for transactions
5. [Redis][ref-redis]: caching, the session login entry, and queues
6. Repository Design Pattern: keeping data access behind a clear layer
7. SOLID Principles: clean architecture and dependencies
8. Queue Systems: background jobs with [BullMQ][ref-bullmq]
9. [Docker][ref-docker] (optional): runs the Compose dependencies locally, and the [Hosted Dependencies Guide][ref-doc-hosted-dependencies] runs without it

## Built with

Versions this project expects:

| Name           | Version                                      |
| -------------- | -------------------------------------------- |
| NestJS         | 12.6.x+                                      |
| Node.js        | 26.13.x+                                     |
| pnpm           | 12.10.x+                                     |
| TypeScript     | 6.0.x+                                       |
| Prisma         | 6.19.x+                                      |
| MongoDB        | 8.0.x+ replica set (compose: `mongo:latest`) |
| Redis          | 6.2.x+ (compose: `redis:latest`)             |
| Git            | 2.39.x+                                      |
| Docker         | 28.5.x+                                      |
| Docker Compose | 2.40.x+                                      |

See [package.json][ref-package-json] for the full list.

## Objective

- Modular, component-based folder structure
- Modular monolith: one deployable split by domain, running as several instances
- Stateful authentication and authorization: every JWT is checked against its session row through a session cache ([Session][ref-doc-session])
- Repository Design Pattern
- Twelve-Factor App practices
- Native ESM
- Multi-workspace tenancy with workspace-scoped projects

## Features

- Identity and auth
    - JWT access and refresh tokens with JWKS
    - GitHub and Google login
    - Sessions and devices
    - MFA: TOTP, passkeys, and backup codes
    - API keys
- Access control
    - Roles and CASL policies
    - Term-policy gating
    - Feature flags
- Workspace and project
    - Mandatory multi-workspace
    - Invites and join requests
    - Workspace-scoped projects
- Platform
    - Notifications: email, push, and in-app
    - File upload through presigned links to S3-compatible buckets
    - Activity log
    - Analytic
    - I18n
    - Health checks
    - Country data

Every feature with its pages: [Features][ref-doc-features]. Every page by folder: [Documentation][ref-doc-readme].

## Quick Start

```bash
git clone https://github.com/andrechristikan/ack-nestjs-boilerplate && cd ack-nestjs-boilerplate
pnpm install
pnpm generate
pnpm generate:secret --direct-insert
```

The tutorial continues with the Compose dependencies, the schema push, the seeds, and the first run: [Installation][ref-doc-installation].

## Database

The boilerplate uses MongoDB and applies the schema with `prisma db push`, with no migration files: [Commands Reference][ref-doc-commands] and [Database][ref-doc-database]. PostgreSQL is on the [TODO](#todo).

## Release

Releasing the application against existing services, on one Docker Compose host, or through the release workflow: [Production][ref-doc-production].

## License

[MIT License][ref-ack-license].

## Contribute

Contributions are welcome. Start with [CONTRIBUTING.md][ref-doc-contributing].

## Contributors

The contributors and the features they built: [Contributors][ref-doc-contributors].

## Contact

Andre Christi Kan [andrechristikan@gmail.com][ref-author-email]

[![Github][github-shield]][ref-author-github] [![LinkedIn][linkedin-shield]][ref-author-linkedin]

### Support This Project

ACK NestJs Boilerplate is free and open source. If it saved you some setup time, a coffee is a nice way to say thanks, and a [star on GitHub][ref-ack-stars] helps too.

<div style="display: flex; gap: 10px; flex-wrap: wrap;">
  <a href='https://ko-fi.com/andrechristikan' target='_blank'>
    <img src='https://cdn.ko-fi.com/cdn/kofi3.png?v=3' alt='Buy Me a Coffee at ko-fi.com' width='200'/>
  </a>
</div>

PayPal works as well:

<div style="display: flex; gap: 10px; flex-wrap: wrap;">
  <a href='https://www.paypal.me/andrechristikan' target='_blank'>
    <img src='https://www.paypalobjects.com/webstatic/mktg/logo/pp_cc_mark_37x23.jpg' alt='Donate with PayPal' />
  </a>
</div>

<!-- REFERENCES -->

<!-- BADGE LINKS -->

[ack-contributors-shield]: https://img.shields.io/github/contributors/andrechristikan/ack-nestjs-boilerplate?style=for-the-badge
[ack-forks-shield]: https://img.shields.io/github/forks/andrechristikan/ack-nestjs-boilerplate?style=for-the-badge
[ack-stars-shield]: https://img.shields.io/github/stars/andrechristikan/ack-nestjs-boilerplate?style=for-the-badge
[ack-issues-shield]: https://img.shields.io/github/issues/andrechristikan/ack-nestjs-boilerplate?style=for-the-badge
[ack-license-shield]: https://img.shields.io/github/license/andrechristikan/ack-nestjs-boilerplate?style=for-the-badge
[nestjs-shield]: https://img.shields.io/badge/nestjs-%23E0234E.svg?style=for-the-badge&logo=nestjs&logoColor=white
[nodejs-shield]: https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white
[typescript-shield]: https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white
[mongodb-shield]: https://img.shields.io/badge/MongoDB-white?style=for-the-badge&logo=mongodb&logoColor=4EA94B
[jwt-shield]: https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=JSON%20web%20tokens&logoColor=white
[vitest-shield]: https://img.shields.io/badge/-vitest-%236E9F18?style=for-the-badge&logo=vitest&logoColor=white
[pnpm-shield]: https://img.shields.io/badge/pnpm-%232C8EBB.svg?style=for-the-badge&logo=pnpm&logoColor=white&color=F9AD00
[docker-shield]: https://img.shields.io/badge/docker-%230db7ed.svg?style=for-the-badge&logo=docker&logoColor=white
[github-shield]: https://img.shields.io/badge/GitHub-100000?style=for-the-badge&logo=github&logoColor=white
[linkedin-shield]: https://img.shields.io/badge/LinkedIn-0077B5?style=for-the-badge&logo=linkedin&logoColor=white

<!-- CONTACTS -->

[ref-author-linkedin]: https://linkedin.com/in/andrechristikan
[ref-author-email]: mailto:andrechristikan@gmail.com
[ref-author-github]: https://github.com/andrechristikan

<!-- Repo LINKS -->

[ref-ack]: https://github.com/andrechristikan/ack-nestjs-boilerplate
[ref-ack-issues]: https://github.com/andrechristikan/ack-nestjs-boilerplate/issues
[ref-ack-stars]: https://github.com/andrechristikan/ack-nestjs-boilerplate/stargazers
[ref-ack-forks]: https://github.com/andrechristikan/ack-nestjs-boilerplate/network/members
[ref-ack-contributors]: https://github.com/andrechristikan/ack-nestjs-boilerplate/graphs/contributors
[ref-ack-license]: LICENSE.md

<!-- THIRD PARTY -->

[ref-nestjs]: http://nestjs.com
[ref-prisma]: https://www.prisma.io
[ref-mongodb]: https://docs.mongodb.com/
[ref-redis]: https://redis.io
[ref-bullmq]: https://bullmq.io
[ref-nodejs]: https://nodejs.org/
[ref-typescript]: https://www.typescriptlang.org/
[ref-docker]: https://docs.docker.com
[ref-pnpm]: https://pnpm.io
[ref-package-json]: package.json
[ref-jwt]: https://jwt.io
[ref-vitest]: https://vitest.dev/guide/

<!-- DOCS LINKS -->

[ref-doc-readme]: docs/readme.md
[ref-doc-hosted-dependencies]: docs/guides/hosted-dependencies.md
[ref-doc-features]: docs/features.md
[ref-doc-session]: docs/concepts/session.md
[ref-doc-installation]: docs/getting-started/installation.md
[ref-doc-commands]: docs/reference/commands.md
[ref-doc-database]: docs/concepts/database.md
[ref-doc-dependencies]: docs/concepts/dependencies.md
[ref-doc-integration-triggers]: docs/reference/configuration.md#integration-triggers
[ref-doc-authorization]: docs/reference/decorators-and-guards.md#decorator-order
[ref-doc-production]: docs/production.md
[ref-doc-cloud-setup]: docs/production.md#cloud-setup
[ref-doc-contributors]: docs/contributors.md
[ref-doc-contributing]: CONTRIBUTING.md
