---
title: Route Protection Guide
description: Stack the protection decorators on a route in the fixed order, from the API key, the JWT, and the per-user throttle to the feature-flag, user, workspace and project, role and policy, and term-policy gates.
---

# Route Protection Guide

This guide shows how to protect a route, for a developer who adds a controller method and decides which guards it needs.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Authorization][ref-doc-concept-authorization]: what each gate decides and why the order matters
- [Authentication][ref-doc-concept-authentication]: the JWT and social guards
- [API Key][ref-doc-concept-api-key]: the default and system keys
- [Term Policy][ref-doc-concept-term-policy]: the acceptance gate
- [Security][ref-doc-concept-security]: the throttle tiers
- [Decorators and Guards Reference][ref-doc-reference-decorators-and-guards]: the full decorator order, each guard's store key, and the missing-entry exceptions
- [Feature Flag][ref-doc-concept-feature-flag]: the flags and their metadata
- [Role Guide][ref-doc-guide-role]: the roles and policies a gate checks
- [HTTP Contract Reference][ref-doc-reference-http-contract]: the error envelope and the metadata fields of the answers shown under Check the result

## Prerequisites

- A controller method that calls one use case ([Module Guide][ref-doc-guide-module]).
- The scope of the route: `/public`, `/system`, `/admin`, `/user`, or `/shared`. The scope picks the decorators below.
- For an admin route, the policy subject and actions it needs ([Role Guide][ref-doc-guide-role]).
- For a flag-gated route, an `EnumFeatureFlagKey` member and its seeded flag.

## Steps

Write the decorators from the bottom of the stack up. NestJS runs the decorator nearest the method first, so each gate runs after the ones below it. Steps 1 to 10 each add a gate.

1. Add the key decorator directly above `@RequestTimeout` or `@HttpCode` when the route has one, otherwise directly above the HTTP method: `@ApiKeyProtected()`, or `@ApiKeySystemProtected()` on a `/system` route. A `/system` route carries no JWT or user guard. Every route but `GET /api/public/hello` (`HelloPublicController`) carries one.
2. Add the route tier directly above the key decorator when the route needs one. The tier is optional and one of `strict`, `moderate`, or `relaxed` (the numbers are in [Rate limiting][ref-doc-concept-security]): `@RequestThrottleProtected({ route: EnumRequestThrottleRoute.strict })`. No `/system` route carries one. A route for logged-in users that needs a tier adds `route` beside `user: true` in step 3.
3. On a route for logged-in users, add `@AuthJwtAccessProtected()` directly above the key decorator, then the per-user throttle `@RequestThrottleProtected({ user: true })` directly above it, so the throttle runs after the JWT guard and counts by the logged-in user. A `/shared` route takes the same stack as a `/user` route: key, JWT, per-user throttle, user, term policy. Only the refresh route uses `@AuthJwtRefreshProtected()`.
4. Add `@FeatureFlagProtected(EnumFeatureFlagKey.<key>)` above the throttle when a flag gates the route. It sits above the JWT decorator so the flag guard sees the logged-in user. On a public route the flag guard has no logged-in user and takes the anonymous branch through `x-anonymous-id`. A workspace-scoped or project-scoped route in `/user`, `/shared`, or `/public` adds `@FeatureFlagProtected(EnumFeatureFlagKey.workspace)` here.
5. On a social login route, add `@AuthSocialGithubProtected()` or `@AuthSocialGoogleProtected()` directly above the flag decorator, so the flag answers before the authorization code is exchanged.
6. Add `@UserProtected()` above the flag. It loads the user, its role, and its policies, and the workspace, role, policy, and term-policy guards read that user. `@UserProtected(false)` skips the verified-email check.
7. On a `/user` or `/shared` route that works inside a workspace, add `@WorkspaceProtected(...roles)` above `@UserProtected()`. It takes the workspace from the `x-workspace-id` header. Add `@ProjectProtected(...roles)` above the workspace decorator for a route with a `:projectId` parameter. With no roles, the workspace guard needs a workspace member row and the project guard a project member row. With roles, the member's role is in the list, a workspace `owner` always passes the workspace list, and a workspace `owner` or `admin` passes the project list without a project member row.
8. On an `/admin` route, add `@RoleProtected(EnumRoleType.admin)` above `@UserProtected()` and `@PolicyProtected({ subject, action: [...] })` above it. A `superAdmin` is never listed, because both guards pass it. An admin route carries no workspace or project guard. `@RoleProtected` also limits one `/user` route by type (`@RoleProtected(EnumRoleType.user)` on `/user/self/delete`).
9. Add `@TermPolicyAcceptanceProtected()` above every guard, on every route for logged-in users that a user may use only after accepting the legal documents. Four routes leave it off: the accept route, the pending list, refresh, and logout ([Acceptance at sign-up and per request][ref-doc-concept-term-policy-guard]).
10. Add `@RequestEnvProtected(...envs)` where the route is limited to some environments. It reads no store entry, so its place only decides which rejection a caller sees first.
11. Write the documentation and response decorators at the top (`@Doc`, then `@Response`, `@ResponsePagination`, or `@ResponseFile`), and `@HttpCode` and the HTTP method at the bottom.
12. Read the guards' results in the handler with the param decorators: `@UserContext()`, `@AuthJwtAccessContext()`, `@AuthJwtRefreshContext()`, `@AuthSocialContext()`, `@ApiKeyContext()`, `@WorkspaceContext()`, `@ProjectContext()`, and `@RequestContext()`. Pass each context to the use case and never read it again below.

An admin route stacks the gates like this (`src/modules/session/controllers/session.admin.controller.ts`):

```typescript
@Doc({
    summary: 'admin get all user sessions',
    description:
        'orderBy presets: latest (createdAt descending, default), recentlyUpdated (updatedAt descending).',
})
@ResponsePagination('session.list', { schema: SessionResponseSchema })
@TermPolicyAcceptanceProtected()
@PolicyProtected(
    {
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.read],
    },
    {
        subject: EnumPolicySubject.session,
        action: [EnumPolicyAction.read],
    }
)
@RoleProtected(EnumRoleType.admin)
@UserProtected()
@RequestThrottleProtected({ user: true })
@AuthJwtAccessProtected()
@ApiKeyProtected()
@Get('/list')
```

A workspace route stacks them like this (`src/modules/project/controllers/project.user.controller.ts`):

```typescript
@Doc({ summary: 'create a project in the current workspace' })
@Response('project.create', { schema: ProjectResponseSchema })
@TermPolicyAcceptanceProtected()
@WorkspaceProtected(EnumWorkspaceMemberRole.admin)
@UserProtected()
@FeatureFlagProtected(EnumFeatureFlagKey.workspace)
@RequestThrottleProtected({ user: true })
@AuthJwtAccessProtected()
@ApiKeyProtected()
@Post('/create')
```

A social login route puts its guard above the flag (`src/modules/user/controllers/user.public.controller.ts`):

```typescript
@Doc({ summary: 'login with social google' })
@Response('user.loginWithSocialGoogle', {
    schema: UserLoginResponseSchema,
})
@AuthSocialGoogleProtected()
@FeatureFlagProtected(EnumFeatureFlagKey.loginWithGoogle)
@RequestThrottleProtected({ route: EnumRequestThrottleRoute.strict })
@ApiKeyProtected()
@HttpCode(HttpStatus.OK)
@Post('/login/social/google')
```

A system route carries the system key decorator and no user guard (`src/modules/feature-flag/controllers/feature-flag.system.controller.ts`):

```typescript
    @Doc({
        summary: 'get all of active feature flags',
        description:
            'orderBy presets: latest (createdAt descending, default), key (key ascending).',
    })
    @ResponsePagination('featureFlag.list', {
        schema: FeatureFlagResponseSchema,
    })
    @ApiKeySystemProtected()
    @Get('/list')
```

The handler reads the results of the guards through the param decorators and passes them to the use case (`src/modules/project/controllers/project.user.controller.ts`):

```typescript
    @Post('/create')
    async create(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @WorkspaceContext() workspaceContext: IWorkspaceContext,
        @Body({ schema: ProjectCreateRequestSchema })
        body: ProjectCreateRequestDto
    ): Promise<IResponseReturn<Project>> {
        return this.projectCreateUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            workspaceContext,
            body
        );
    }
```

## Check the result

1. Run the typecheck and start the API. A decorator argument error fails the boot: an empty `@RoleProtected()`, an empty `@PolicyProtected()` or a policy with an empty `action` list, a nested or empty flag key, and an empty `@RequestEnvProtected()`.

    ```bash
    pnpm typecheck
    pnpm start:dev
    ```

2. Call the route with no key. It answers `ApiKeyXApiKeyRequiredException` (401, `50700`) with this body:

    ```json
    {
        "statusCode": 50700,
        "statusCodeKey": "xApiKeyRequired",
        "module": "apiKey",
        "message": "An API key is required. Add yours and try again.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        }
    }
    ```

3. Add the key header and no token. A route for logged-in users answers `AuthJwtAccessTokenInvalidException` (401, `50800`) with the same shape and these fields: `"statusCode": 50800`, `"statusCodeKey": "jwtAccessTokenInvalid"`, `"module": "auth"`, and the message `You're not authorized. Log in and try again.`. The command sends the seeded default API key ([Seeded rows][ref-doc-reference-database-apikey]) to `GET /api/v1/shared/user/profile/get`, a route for logged-in users:

    ```bash
    curl -i -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' http://localhost:3000/api/v1/shared/user/profile/get
    ```

4. Log in as a seeded user with `POST /api/v1/public/user/login/credential` ([Seeded rows][ref-doc-reference-database-user]) and call the route with the key and the access token. A stack that leaves a guard without the entry it reads boots and answers the exception of that entry on every such call, such as `UserGuardMissingException` (401, `51022`) or `PolicyGuardMissingException` (403, `51103`): [Missing entries][ref-doc-reference-decorators-missing]. A flag decorator below the JWT decorator boots and evaluates the flag for an anonymous caller with no exception, so check the order against the [Decorators and Guards Reference][ref-doc-reference-decorators-and-guards].
5. Call the route with the token of a user the gates should refuse: a `user` role on an admin route answers `RoleForbiddenException` (403, `50502`), a missing policy answers `PolicyForbiddenException` (403, `51100`), and a user with a pending document answers `TermPolicyRequiredInvalidException` (403, `51503`).
6. Open Swagger at `http://localhost:3000/docs`. The operation lists the security scheme of the key and JWT decorators, and the error kit of every `*Protected` decorator except `@RequestThrottleProtected`. A route with `@WorkspaceProtected` also lists the required `x-workspace-id` header, and a route with `@ProjectProtected` the `projectId` path parameter.

## Related tasks

- [Role Guide][ref-doc-guide-role]: create the role and the policy the route checks.
- [Schema Guide][ref-doc-guide-schema]: write the request and response schemas of the route.
- [API Documentation Guide][ref-doc-guide-api-documentation]: add `@Doc` and the error kits.
- [Feature Flag Guide][ref-doc-feature-flag]: gate the route with a flag and read its metadata.

<!-- REFERENCES -->

[ref-doc-concept-authorization]: ../concepts/authorization.md
[ref-doc-concept-authentication]: ../concepts/authentication.md
[ref-doc-concept-api-key]: ../concepts/api-key.md
[ref-doc-concept-term-policy]: ../concepts/term-policy.md
[ref-doc-concept-term-policy-guard]: ../concepts/term-policy.md#acceptance-at-sign-up-and-per-request
[ref-doc-concept-security]: ../concepts/security.md#rate-limiting
[ref-doc-reference-decorators-and-guards]: ../reference/decorators-and-guards.md
[ref-doc-reference-database-apikey]: ../reference/database.md#apikey
[ref-doc-reference-database-user]: ../reference/database.md#user
[ref-doc-reference-decorators-missing]: ../reference/decorators-and-guards.md#missing-entries
[ref-doc-concept-feature-flag]: ../concepts/feature-flag.md
[ref-doc-feature-flag]: feature-flag.md
[ref-doc-guide-role]: role.md
[ref-doc-guide-module]: module.md
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-api-documentation]: api-documentation.md
[ref-doc-reference-http-contract]: ../reference/http-contract.md
