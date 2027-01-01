---
title: Middleware Reference
description: Each request middleware and global or response interceptor with its run order, config keys, and behavior.
---

# Middleware Reference

This page lists the middleware that applies to every route and the global and response interceptors, for a developer who looks up what runs on a request and which key tunes it.

## Table of Contents

- [Related Documents](#related-documents)
- [Request store](#request-store)
- [Pino HTTP](#pino-http)
- [Request ID](#request-id)
- [Request log](#request-log)
- [Helmet](#helmet)
- [CORS](#cors)
- [URL version](#url-version)
- [Response time](#response-time)
- [Custom language](#custom-language)
- [Compression](#compression)
- [Body parser](#body-parser)
- [Active workspace](#active-workspace)
- [Sentry tracing](#sentry-tracing)
- [Request timeout](#request-timeout)
- [Response interceptors](#response-interceptors)

## Related Documents

- [Request Pipeline][ref-doc-request-pipeline]: the order of the stages that the middleware chain below is one part of
- [Security][ref-doc-security]: the Helmet, CORS, rate-limit, and timeout behavior these entries configure
- [Configuration Reference][ref-doc-reference-configuration]: the config keys the entries name, with their defaults
- [HTTP Contract Reference][ref-doc-http-contract]: the headers and metadata the entries below write
- [I18n][ref-doc-i18n]: the language the custom language middleware resolves
- [Sentry][ref-doc-sentry]: the Sentry setup that the tracing interceptor belongs to

Every entry has the same fields: its class, where it is mounted, the order, the config keys, and what it does. A field with no value reads `none`. The chain order is the array order in `src/common/request/request.middleware.module.ts`, and all nine middlewares of the chain apply to every route. NestJS registers the middleware of global modules first and the other modules by distance from the root, so the two entries before the chain run first and `WorkspaceIdMiddleware` runs after it.

## Request store

- Class: `ClsMiddleware`, mounted by `ClsModule.forRoot` in `RequestModule`.
- Order: before the chain, ahead of the Pino HTTP middleware.
- Config keys: none.
- Behavior: it opens the request store, so the access log line and the chain find it ready.

## Pino HTTP

- Class: the HTTP middleware of `nestjs-pino`, mounted by the logger module.
- Order: before the chain, after the request store.
- Config keys: `logger.enabled`, `logger.accessLogEnabled`, and `logger.excludedRoutes`.
- Behavior: when `logger.enabled` and `logger.accessLogEnabled` are on, it writes the access log of every route that `logger.excludedRoutes` does not match.

## Request ID

- Class: `RequestRequestIdMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 1.
- Config keys: none.
- Behavior:
    - It keeps the inbound `x-request-id` when it is a string of at most 128 characters from `A-Z a-z 0-9 . _ -`. Any other value, and a missing header, gets a new UUID v7.
    - It resolves `x-correlation-id` by the same rule. A missing correlation id becomes a new UUID v7 of its own, not a copy of the request id.
    - It writes both ids to `req.id` and `req.correlationId`, to the matching request headers, and to the request store, where the logger and the response metadata read them.

## Request log

- Class: `RequestRequestLogMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 2.
- Config keys: none.
- Behavior: it resolves the user agent, the client IP, and the geo-location once, through `RequestUtil.buildRequestLog`, and writes the result to the request store. The IP is `req.ip` with the socket address as a fallback. A field it cannot resolve is stored as `null`.

## Helmet

- Class: `RequestHelmetMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 3.
- Config keys: `request.helmet.maxAgeInSeconds`, `request.helmet.includeSubDomainsEnabled`, and `request.helmet.preloadEnabled`.
- Behavior: it sets `cache-control: no-store` and runs Helmet with an explicit options object. The headers it sets are listed in [Security][ref-doc-security-headers].

## CORS

- Class: `RequestCorsMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 4.
- Config keys: `request.cors.allowedOrigins`, `request.cors.allowedMethods`, `request.cors.allowedHeaders`, `request.cors.exposedHeaders`, and `request.cors.maxAgeInSeconds`.
- Behavior: it matches the `Origin` against the allowed patterns, allows credentials unless the list holds `*`, and answers a preflight that passes the origin check with 204. The matching rules are in [Security][ref-doc-security-cors].

## URL version

- Class: `RequestUrlVersionMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 5.
- Config keys: `app.globalPrefix`, `app.urlVersioning.enabled`, `app.urlVersioning.prefix`, and `app.urlVersioning.defaultVersion`.
- Behavior: when versioning is on and the URL starts with the global prefix and the version prefix, it reads the version from the second path segment, so `/api/v1/...` is version `1`. Otherwise it takes the default version. It writes the result to the request store, which the response metadata reads.

## Response time

- Class: `RequestResponseTimeMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 6.
- Config keys: none.
- Behavior: it wraps the `response-time` package and sets the `x-response-time` header with the handling time in milliseconds.

## Custom language

- Class: `RequestCustomLanguageMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 7.
- Config keys: `message.availableLanguages` and `message.defaultLanguage`.
- Behavior: it normalizes the `x-custom-lang` header, keeps it only when it names an available language, takes `message.defaultLanguage` otherwise, and writes the result to the request store and back to the header. Normalizing takes the first entry of a `,` or `;` list, drops the region subtag after `-` or `_`, trims, and lower-cases, so `en-US,en;q=0.9` becomes `en`. The rules are in [I18n][ref-doc-i18n-resolution].

## Compression

- Class: `RequestCompressionMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 8.
- Config keys: none.
- Behavior: it wraps the `compression` package with its defaults and compresses responses the client accepts.

## Body parser

- Class: `RequestBodyParserMiddleware`, mounted by `RequestMiddlewareModule`.
- Order: 9.
- Config keys: `request.body.json.limitInBytes`, `request.body.text.limitInBytes`, `request.body.urlencoded.limitInBytes`, and `request.body.applicationOctetStream.limitInBytes`.
- Behavior:
    - It picks the parser from the `content-type`: `application/json`, `application/x-www-form-urlencoded`, `text/*`, or `application/octet-stream`. Any other type, `multipart/form-data` included, passes through unparsed, and no route takes a multipart body.
    - A parser error with status 413 becomes `RequestPayloadTooLargeException`, and 415 becomes `RequestUnsupportedMediaTypeException`.
    - Any other 4xx becomes a `RequestValidationException` with one `invalid_format` issue on `body`.

## Active workspace

- Class: `WorkspaceIdMiddleware`, mounted by `WorkspaceModule` in its own `configure`.
- Order: after the chain, outside the array above.
- Config keys: none.
- Behavior: it copies the `x-workspace-id` header into the request store, or `null` when the header is absent or not a string. It validates nothing, because the workspace guard resolves and validates the id.

## Sentry tracing

- Class: `SentryTracingInterceptor` of `@sentry/nestjs`, an `APP_INTERCEPTOR` registered by the `SentryModule.forRoot()` of `@sentry/nestjs/setup`, which `src/common/sentry/sentry.module.ts` imports.
- Order: the outermost interceptor.
- Config keys: none.
- Behavior: it names the Sentry transaction after the HTTP method and route path, and it leaves the response as it is.

## Request timeout

- Class: `RequestTimeoutInterceptor`, an `APP_INTERCEPTOR` provided by `RequestModule.forRoot()`.
- Order: inside `SentryTracingInterceptor` and around the interceptors of a route. A global interceptor runs before the interceptors of a route and, on the way out, after them.
- Config keys: `request.timeoutInMs`.
- Behavior:
    - It fails a handler that runs past the limit with `RequestTimeoutException` (HTTP 408).
    - The limit covers the route's interceptors on the way in, the validation pipe, and the handler. It ends when the handler's result reaches the response interceptor, so that interceptor's own work is not counted: it maps the result with an async callback, which emits a promise at once, and the timeout ends at that emission.
    - `@RequestTimeout('1m')` sets another limit for one handler, in the [ms][ref-ms] format.

## Response interceptors

Three interceptors build the response. A route mounts one through its response decorator, and each runs inside the timeout interceptor. All three set the metadata headers through `ResponseMetadataService`. The behavior of each is in [Response][ref-doc-response].

### ResponseInterceptor

- Class: `ResponseInterceptor`, mounted by `@Response`.
- Order: innermost, around the handler.
- Config keys: none.
- Behavior: it validates the payload against the route schema, resolves the message, and wraps both in the success envelope.

### ResponsePaginationInterceptor

- Class: `ResponsePaginationInterceptor`, mounted by `@ResponsePagination`.
- Order: innermost, around the handler.
- Config keys: none.
- Behavior: it serializes each row, then merges the page fields (`type`, `count`, `perPage`, `hasNext`, and the cursor or page position) and the request-store list state into the metadata.

### ResponseFileInterceptor

- Class: `ResponseFileInterceptor`, mounted by `@ResponseFile`.
- Order: innermost, around the handler.
- Config keys: `response.filenameExportPattern`, `file.maxSizeExportInBytes`, and `file.maxDataExport`, or the config key the route names for its row cap.
- Behavior: it validates the file payload, enforces the size cap and, for a CSV file, the row cap, and answers a `StreamableFile` with a `content-disposition: attachment` header.

<!-- REFERENCES -->

[ref-ms]: https://github.com/vercel/ms
[ref-doc-request-pipeline]: ../concepts/request-pipeline.md
[ref-doc-security]: ../concepts/security.md
[ref-doc-security-headers]: ../concepts/security.md#headers
[ref-doc-security-cors]: ../concepts/security.md#cors
[ref-doc-reference-configuration]: configuration.md
[ref-doc-http-contract]: http-contract.md
[ref-doc-i18n]: ../concepts/i18n.md
[ref-doc-i18n-resolution]: ../concepts/i18n.md#language-resolution
[ref-doc-response]: ../concepts/response.md
[ref-doc-sentry]: ../concepts/sentry.md
