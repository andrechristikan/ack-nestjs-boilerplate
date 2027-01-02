---
title: Request Pipeline
description: How an HTTP request travels from the middleware chain through guards, the validation pipe, the use case, interceptors, and exception filters.
---

# Request Pipeline

Every HTTP request walks the same stages, and each kit component has its own place among them. Find that place here before you add a route or a middleware.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Middleware chain](#middleware-chain)
- [Guards](#guards)
- [Validation pipe](#validation-pipe)
- [Handler and use case](#handler-and-use-case)
- [Interceptors](#interceptors)
- [Filters](#filters)
- [Request store](#request-store)

## Related Documents

- [Middleware Reference][ref-doc-reference-middleware]: the order, config key, and behavior of each middleware in the chain above
- [Security][ref-doc-security]: the security headers and the rate limits the chain and the throttle guards apply
- [Request Validation][ref-doc-request-validation]: the strict schemas the validation pipe checks
- [Response][ref-doc-response]: how the response interceptors build the envelope
- [Error Handling][ref-doc-error-handling]: the filters every stage hands a failure to
- [HTTP Contract Reference][ref-doc-http-contract]: the envelope, metadata, and headers the interceptors and filters write
- [Guard pipeline][ref-doc-authorization]: what each guard a route stacks checks
- [Architecture][ref-doc-architecture]: the controller, use case, service, and repository layers behind the handler

## Overview

The diagram shows the stages a request passes in order and the exception filters every stage hands a failure to.

```mermaid
flowchart TB
    REQ["Request"] --> MW["Middleware chain<br/>RequestMiddlewareModule"]
    MW --> GUARD["Guards<br/>throttle, then route guards"]
    GUARD --> IN["Interceptors, entering<br/>SentryTracingInterceptor,<br/>RequestTimeoutInterceptor"]
    IN --> PIPE["RequestSchemaValidationPipe"]
    PIPE --> UC["Controller and use case"]
    UC --> OUT["Interceptors, leaving<br/>Response interceptors"]
    OUT --> RES["Response envelope"]
    MW -.->|throws| FILTER["Exception filters"]
    GUARD -.->|throws| FILTER
    PIPE -.->|throws| FILTER
    UC -.->|throws| FILTER
    OUT -.->|throws| FILTER
    FILTER --> ERR["Error envelope"]
```

- A request passes through six stages in NestJS's fixed order: middleware, guards, interceptors on the way in, pipes, the handler, and interceptors on the way out.
- A stage that throws hands the error to the exception filters, which build the error envelope.
- The kit registers its own components once, so your route gets the request id, the security headers, the per-IP rate limit, the validation, the timeout, and the error envelope even when it adds nothing.
- Your route opts in to the rest: guards through its `*Protected` decorators, a per-route or per-user limit through `@RequestThrottleProtected`, and the success envelope through `@Response` or `@ResponsePagination`. `@ResponseFile` answers the file bytes with no envelope.

## Middleware chain

`RequestMiddlewareModule` applies one chain to every route in `configure`. Each entry is an `@Injectable` middleware class, and the array order is the run order (`src/common/request/request.middleware.module.ts`):

```typescript
consumer
    .apply(
        RequestRequestIdMiddleware,
        RequestRequestLogMiddleware,
        RequestHelmetMiddleware,
        RequestCorsMiddleware,
        RequestUrlVersionMiddleware,
        RequestResponseTimeMiddleware,
        RequestCustomLanguageMiddleware,
        RequestCompressionMiddleware,
        RequestBodyParserMiddleware
    )
    .forRoutes('{*wildcard}');
```

- Two middlewares run before the chain and are mounted by global modules: `ClsMiddleware`, which `RequestModule` mounts through `ClsModule.forRoot` and which opens the request store, and then the HTTP middleware of `nestjs-pino`. The store therefore exists for the access log line and when the first chain middleware writes to it.
- `WorkspaceModule` mounts one more middleware, `WorkspaceIdMiddleware`, on every route from its own `configure`. NestJS registers the middleware of global modules first and then the other modules by distance from the root, so it runs after the whole chain, never inside it. It copies the `x-workspace-id` header into the request store and validates nothing: the workspace guard resolves the id later.
- A middleware you need on every route joins the array in `RequestMiddlewareModule` at the position its reads and writes require. A middleware one feature needs is mounted by that feature's module in its own `configure`, as `WorkspaceIdMiddleware` is.
- The request id comes first, so every log line and error response of the request carries it.
- The body parser comes last, so the other middlewares of the chain have run when it refuses a body. The refusal (413, 415, or 422) carries the CORS headers, the Helmet headers, `x-response-time`, and the version of its URL, and its message follows `x-custom-lang`.
- `x-response-time` therefore counts the time spent reading the body. The CORS middleware answers a preflight that passes the origin check with 204 before any body is parsed.
- `configure(app)` in `src/configure.ts` mounts no middleware. It attaches the Pino logger, sets the global prefix, sets Express `trust proxy`, turns `x-powered-by` off, and enables URI versioning when `app.urlVersioning.enabled` is on. The NestJS body parser is off (`bodyParser: false` in `ConfigureOptions`), so `RequestBodyParserMiddleware` is the only parser. `ConfigureOptions` also makes the boot fail on a duplicate or shadowed route and resolves overlapping routes by specificity.
- The body parser reads `application/json`, `application/x-www-form-urlencoded`, `text/*`, and `application/octet-stream` bodies. Any other content type passes through unparsed, and no route takes a multipart body.
- A body-parser failure becomes a typed exception: status 413 maps to `RequestPayloadTooLargeException`, 415 to `RequestUnsupportedMediaTypeException`, and any other 4xx to a `RequestValidationException` with an `invalid_format` issue on `body`.
- Each middleware, its config key, and its behavior: [Middleware Reference][ref-doc-reference-middleware].

## Guards

Two global guards run before any handler guard. Both come from `RequestMiddlewareModule` as `APP_GUARD` providers, so they count a request before any work of a route's own guards starts:

- `RequestThrottleDefaultGuard` counts every request that reaches a route against the per-IP limit, with no opt-in.
- `RequestThrottleRouteGuard` applies a route tier when the handler carries one.

After them, the guards a route mounts through its `*Protected` decorators run, a route taking only the ones it declares, in this order: API key, JWT, feature flag, social login, user, workspace, project, role, policy, and term-policy acceptance. Each one that loads a row stores it in the request store, so a later guard and the handler read it from there and never load it a second time.

- `@RequestEnvProtected(...envs)` mounts `RequestEnvGuard`, which answers `RequestEnvNotAllowedException` (HTTP 404, status code `50302`) when `app.env` is not in the list.
- The user limiter is not global. `@RequestThrottleProtected({ user: true })` mounts `RequestThrottleUserGuard` on the handler, directly above the JWT decorator, so it runs right after the JWT guard. It reads the user id the JWT guard stored in the request store and counts by it.
- A guard that depends on the store entry of an earlier guard throws a guard-only exception when the entry is empty: the exception its subject's module owns for a missing context, such as `WorkspaceGuardMissingException` (403) or `UserGuardMissingException` (401). The exception marks a route whose guard stack is incomplete or misordered, and it surfaces on the request, because nothing checks the stack when the route is decorated. The user limiter alone answers a missing user id with `RequestContextMissingException` (500).
- A decorator argument error throws when the decorator is evaluated, so the boot fails.
- The per-route and per-user limits: [Rate limiting][ref-doc-security-rate-limiting].
- What each guard checks: [Guard pipeline][ref-doc-authorization].

This is the decorator in `src/common/request/decorators/request.decorator.ts`. It stores its options as metadata, which `RequestThrottleRouteGuard` reads for the `route` tier, and mounts the user guard:

```typescript
export function RequestThrottleProtected(
    options: IRequestThrottleOptions
): MethodDecorator {
    return applyDecorators(
        SetMetadata(RequestThrottleOptionsMetaKey, options),
        UseGuards(RequestThrottleUserGuard)
    );
}
```

## Validation pipe

`RequestModule.forRoot()` registers `RequestSchemaValidationPipe` once as the `APP_PIPE`. It validates the body and the path params of every handler against the zod schema bound on the parameter, and a query when a schema is bound.

- A body or path param with no schema throws `RequestSchemaMissingException`, so a route cannot skip validation.
- A failed schema throws `RequestValidationException`, which carries the raw issues for `AppValidationFilter`.
- The mechanism, the strict schemas, and the issue-to-message mapping: [Request Validation][ref-doc-request-validation].

## Handler and use case

A controller method returns one use case's `execute`. The pipe has already replaced each bound parameter with its parsed value, and the request contexts a guard stored reach the controller through parameter decorators.

- The use case runs the flow: it calls services, opens the transaction when the flow needs one, and returns the data and the optional response metadata, `IResponseReturn`, `IResponsePaginationReturn`, or `IResponseFileReturn`.
- A processor calls a use case the same way, but a job has no request, so it has no middleware, guards, pipe, or request store.
- The layers behind the handler: [Architecture][ref-doc-architecture].

This create route returns one use case's `execute`. The pipe validates `body` against the schema bound on `@Body`, and the parameter decorators hand the stored contexts to the handler (`src/modules/role/controllers/role.admin.controller.ts`):

```typescript
@Post('/create')
async create(
    @RequestContext() requestContext: IRequestContext,
    @ApiKeyContext() apiKeyContext: IApiKeyContext,
    @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
    @UserContext() userContext: IUserContext,
    @Body({ schema: RoleCreateRequestSchema })
    body: RoleCreateRequestDto
): Promise<IResponseReturn<RoleDto>> {
    return this.roleCreateByAdminUseCase.execute(
        requestContext,
        apiKeyContext,
        authContext,
        userContext,
        body
    );
}
```

## Interceptors

Two interceptors are global, and the rest ride on route decorators.

- `SentryTracingInterceptor` of `@sentry/nestjs` is an `APP_INTERCEPTOR` that the kit's `SentryModule.forRoot()` brings in. It names the Sentry transaction after the method and route path, leaves the response as it is, and runs outside every other interceptor.
- `RequestTimeoutInterceptor` is an `APP_INTERCEPTOR` registered by `RequestModule.forRoot()`. It fails a handler that outlasts `request.timeoutInMs` with `RequestTimeoutException`, and `@RequestTimeout` sets another limit for one route.
- `@Response` mounts `ResponseInterceptor`, `@ResponsePagination` mounts `ResponsePaginationInterceptor`, and `@ResponseFile` mounts `ResponseFileInterceptor`. Each turns the handler's return into the response and sets the metadata headers. The first two also validate the data against the route's schema and resolve the message. `ResponseFileInterceptor` checks the file payload and its size caps.
- How the response interceptors build the envelope: [Response][ref-doc-response].

`@RequestTimeout` only stores two metadata entries, which the global interceptor reads from the handler (`src/common/request/decorators/request.decorator.ts`):

```typescript
export function RequestTimeout(seconds: ms.StringValue): MethodDecorator {
    return applyDecorators(
        SetMetadata(RequestCustomTimeoutMetaKey, true),
        SetMetadata(RequestCustomTimeoutValueMetaKey, seconds)
    );
}
```

## Filters

Four exception filters are registered as `APP_FILTER` providers in `src/app/app.module.ts`. A thrown error reaches the most specific matching filter, and every filter builds the same error envelope.

- The filters, their order, and the typed exceptions they render: [Error Handling][ref-doc-error-handling].
- The envelope and its headers: [HTTP Contract Reference][ref-doc-http-contract].

## Request store

`RequestStoreService` (`src/common/request/services/request.store.service.ts`) wraps `nestjs-cls`, which keeps one store per request in `AsyncLocalStorage`. Middleware and guards write to it, and guards, filters, interceptors, the kit's services, the logger, and the parameter decorators read from it. A list use case writes to it too, and no feature service, use case, or processor reads it.

- The kit's middleware write the request id, the correlation id, the request log (user agent, IP address, and geo-location, resolved once), the resolved language, and the resolved API version.
- `WorkspaceIdMiddleware` writes the raw `x-workspace-id` header, which the workspace guard reads.
- The JWT guards write the acting user id, which the per-user limiter, the feature-flag guard, the audit stamping of the database client, and the logger read.
- Each feature module owns its own context: its guard or middleware translates a credential or header into a typed context under a store key the module declares.
- A parameter decorator such as `@RequestContext()` or `@AuthJwtAccessContext()` reads the store for the handler. The controller passes the contexts down to the use case and its services as typed parameters. A repository receives what it needs as method parameters.
- A job runs outside any request, so no store is active in a worker. A value a job needs crosses the boundary as data on its payload.
- A paginated list's use case merges the page state (`storePatch`) into the store, and `ResponsePaginationInterceptor` reads it to build the metadata ([Pagination][ref-doc-pagination]).

<!-- REFERENCES -->

[ref-doc-reference-middleware]: ../reference/middleware.md
[ref-doc-security]: security.md
[ref-doc-security-rate-limiting]: security.md#rate-limiting
[ref-doc-request-validation]: request-validation.md
[ref-doc-response]: response.md
[ref-doc-error-handling]: error-handling.md
[ref-doc-http-contract]: ../reference/http-contract.md
[ref-doc-authorization]: authorization.md#guard-pipeline
[ref-doc-architecture]: architecture.md
[ref-doc-pagination]: pagination.md
