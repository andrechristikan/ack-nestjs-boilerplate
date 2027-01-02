---
title: Security
description: The transport-level protections of the API, from security headers and rate limiting to CORS, environment gating, the request timeout, and the cryptography it uses.
---

# Security

The request kit protects every API route, from security headers to rate limits, and the application signs, hashes, and encrypts with a fixed set of algorithms. Come here to configure a protection or to audit one.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Headers](#headers)
- [Rate limiting](#rate-limiting)
- [CORS](#cors)
- [Environment protection](#environment-protection)
- [Request timeout](#request-timeout)
- [Cryptography used](#cryptography-used)

## Related Documents

- [Request Pipeline][ref-doc-request-pipeline]: where the middleware, guards, and interceptors below sit on a request
- [Middleware Reference][ref-doc-reference-middleware]: the order and config key of each middleware
- [Configuration Reference: request][ref-doc-reference-configuration-request]: the `request` keys and environment variables this page names
- [Production][ref-doc-production]: the trusted proxy list and CORS origins a production boot requires
- [Dependencies][ref-doc-dependencies]: why the rate limiter answers 503 when the cache Redis is down
- [Error Handling][ref-doc-error-handling]: the filter that renders a throttle or timeout refusal
- [Authentication][ref-doc-authentication]: the flows that use the tokens, hashes, and codes under Cryptography used
- [Authorization][ref-doc-authorization]: the route guards that run after the throttle guards
- [Logging][ref-doc-concept-logging]: the redaction that keeps a sensitive field out of a log line
- [Sensitive Data Reference][ref-doc-reference-sensitive-data]: the protection level, form at rest, and retention of each sensitive datum
- [Sentry][ref-doc-concept-sentry]: the scrub that keeps a sensitive field out of a Sentry payload

## Overview

The diagram shows the order of the request-hardening steps and where the throttle guards count and reject.

```mermaid
flowchart TB
    REQ["Request"] --> MW["Middleware chain<br/>Helmet headers, CORS"]
    MW --> DEFAULT["RequestThrottleDefaultGuard<br/>per client IP, every route"]
    DEFAULT --> ROUTE["RequestThrottleRouteGuard<br/>strict, moderate, relaxed"]
    ROUTE --> RG["Route guards<br/>RequestThrottleUserGuard,<br/>per user after the JWT guard<br/>RequestEnvGuard,<br/>where a route names environments"]
    RG --> TI["RequestTimeoutInterceptor<br/>408 past request.timeoutInMs"]
    TI --> HD["Handler"]
    DEFAULT --> STORE["RequestThrottleStorageService"]
    ROUTE --> STORE
    RG -->|user counter| STORE
    STORE --> REDIS[("Cache Redis<br/>sliding window counters")]
    DEFAULT -.->|limit breached| BLOCK["429 with retry-after"]
    ROUTE -.->|limit breached| BLOCK
    RG -.->|limit breached| BLOCK
```

- Every API response carries the security headers, and every route sits behind the per-IP rate limit. The Swagger documentation routes carry two headers and no rate limit. You add a stricter tier or a per-user limit to a route by decorator.
- The allowed origins are an explicit list. The boot refuses a wildcard origin and an unset trusted proxy list in production.
- A route can be limited to a list of environments, and every handler has a time limit.
- Passwords, and the secrets, tokens, and codes the application itself issues, are hashed or encrypted before they are stored, and the algorithms are fixed in the helper kit.
- Controls in the authentication area follow the OWASP Application Security Verification Standard 5.0, level 2.

## Headers

`RequestHelmetMiddleware` runs on every route and sets the headers below. The API answers JSON and file downloads, never a browsing document, so the options hold the headers that still apply to those bodies and turn off the ones that govern how a browser renders a page.

This method from `src/common/request/middlewares/request.helmet.middleware.ts` sets `cache-control` and passes the Helmet options that produce the headers below:

```typescript
use(req: Request, res: Response, next: NextFunction): void {
    res.setHeader(
        EnumResponseHeader.cacheControl,
        RequestHelmetCacheControlHeaderValue
    );
    helmet({
        contentSecurityPolicy: {
            useDefaults: false,
            directives: RequestHelmetCspDirectives,
        },
        crossOriginOpenerPolicy: false,
        originAgentCluster: false,
        referrerPolicy: { policy: 'no-referrer' },
        xDnsPrefetchControl: false,
        xXssProtection: false,
        crossOriginResourcePolicy: { policy: 'same-origin' },
        strictTransportSecurity: {
            maxAge: this.maxAgeInSeconds,
            includeSubDomains: this.includeSubDomainsEnabled,
            preload: this.preloadEnabled,
        },
        xContentTypeOptions: true,
        xDownloadOptions: true,
        xFrameOptions: { action: 'deny' },
        xPermittedCrossDomainPolicies: { permittedPolicies: 'none' },
        xPoweredBy: false,
    })(req, res, next);
}
```

- `cache-control: no-store`
- `Content-Security-Policy: default-src 'none';base-uri 'none';object-src 'none';frame-ancestors 'none'`
- `Referrer-Policy: no-referrer`
- `Cross-Origin-Resource-Policy: same-origin`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `X-Download-Options: noopen`
- `X-Frame-Options: DENY`
- `X-Permitted-Cross-Domain-Policies: none`

- `Strict-Transport-Security` is the one value driven by config: `request.helmet.maxAgeInSeconds` is the `max-age`, and `request.helmet.includeSubDomainsEnabled` and `request.helmet.preloadEnabled` add the two directives.
- The Cross-Origin-Opener-Policy, Origin-Agent-Cluster, DNS-prefetch-control, and X-XSS-Protection headers are off.
- No response carries `X-Powered-By`: `configure(app)` disables it in Express, and the `xPoweredBy: false` Helmet option tells Helmet to leave the header alone.
- The Swagger routes register before the module middleware, so `src/swagger.ts` sets a CSP that allows the Swagger UI assets (`RequestHelmetCspDocDirectives`) and the same referrer policy on the documentation prefix itself. Those two are the only security headers the Swagger routes carry. The documentation is built only outside production.
- The Swagger routes are no NestJS controllers, so the global throttle guards never run on them: they have no rate limit.

## Rate limiting

Three limiters run independently on a request. Each keeps its own counter, its own block, and its own response headers, and all three store their counters in the cache Redis, so the limits hold across every `apis` instance.

- The `default` limiter counts the client IP on every route with no opt-in. It allows 300 requests per 60 seconds and blocks for 60 seconds on a breach.
- The `user` limiter counts the authenticated user id on a route that sets `user: true`. It allows 100 requests per 60 seconds and blocks for 60 seconds.
- The `route` limiter counts the client IP per handler on a route that names a tier. The tiers are `strict` (5 requests per 60 seconds), `moderate` (20), and `relaxed` (60), and each blocks for 5 minutes.

- Every number lives in `request.throttle` in `src/configs/request.config.ts`. A route decorator carries a switch or a tier name, never a number: `@RequestThrottleProtected({ user: true, route: EnumRequestThrottleRoute.strict })`.
- `RequestThrottleDefaultGuard` and `RequestThrottleRouteGuard` are global guards, so a flood is rejected before any guard a route mounts does its work, a database read included.
- `RequestThrottleUserGuard` is mounted by the decorator on the handler, directly above the JWT decorator, so it runs after the JWT guard. It counts by the acting user id that the JWT guard stored, and it throws `RequestContextMissingException` when no user id is stored.
- The `route` tracker is `{tier}:{Controller}.{handler}:{ip}`, so the same client has a separate counter on each handler.
- `RequestThrottleDefaultGuard` extends the `@nestjs/throttler` guard, which counts the hit through the storage service and writes the default limiter's headers. `RequestThrottleService.evaluate` does the same for the `route` and `user` limiters: it counts the hit, sets `retry-after`, throws `ThrottlerException` on a block, and writes the rate-limit headers. `AppHttpFilter` renders the exception as a 429.

The client IP is `req.ip` under Express `trust proxy`, which `configure(app)` sets from `app.http.trustedProxies` (`APP_HTTP_TRUSTED_PROXIES`).

- The value is a list of trusted networks: the presets `loopback`, `linklocal`, and `uniquelocal`, IP addresses, or CIDRs. It is never a hop count and never `true`.
- Unset, it trusts no proxy, so `req.ip` is the direct peer and a client cannot forge it through `X-Forwarded-For`. Production requires it.
- Behind a CDN or edge proxy, the list names the proxy's networks. Without them every client shares the proxy's address and one rate-limit bucket.

`RequestThrottleStorageService` implements the Throttler storage with one Lua script per check against the cache Redis connection. The algorithm is an exact sliding window log, which counts the requests of the last window and so allows no double burst across a window boundary:

- Each allowed request is appended to a sorted set scored by the Redis clock.
- Entries older than the window are trimmed on every check of a key that is not blocked.
- A rejected request is not recorded, so a client that keeps hitting a blocked route cannot extend its own window.
- A breach sets a block key for the limiter's block duration. While it exists every request is rejected with the remaining time, and nothing is counted.

The keys come from three patterns in `request.throttle`. These lines are from `src/configs/request.config.ts`, where `{name}` is `default`, `user`, or `route`:

```typescript
keyPattern: 'Request:Throttle:{name}:{tracker}',
blockKeyPattern: 'Request:Throttle:Block:{name}:{tracker}',
sequenceKeyPattern: 'Request:Throttle:Seq:{name}:{tracker}',
```

- The `@nestjs/throttler` guard behind the default limiter writes `x-ratelimit-limit`, `x-ratelimit-remaining`, and `x-ratelimit-reset`. `RequestThrottleService.evaluate` writes the same three with a `-route` or `-user` suffix.
- `retry-after` is unsuffixed, in seconds, and set when any limiter blocks. A blocked request carries `retry-after` and no `x-ratelimit-*` headers of the limiter that blocked it; a limiter that already admitted the request leaves its headers on the response.
- All of them are in `request.cors.exposedHeaders`, so a browser client can read them across origins.
- A Redis error in the storage throws `RedisUnavailableException`, which answers 503 ([Required: MongoDB and Redis][ref-doc-dependencies-required]): the cache Redis is a required dependency and it is down. A script reply in an unexpected shape means Redis answered, so the limiter logs a warning and lets the request through: a counting fault refuses no traffic.

## CORS

`RequestCorsMiddleware` answers cross-origin requests from the allowed origins in `request.cors.allowedOrigins`, filled from `REQUEST_CORS_ALLOWED_ORIGINS`.

- A request with no `Origin` header passes.
- An origin that is not `http` or `https`, or that carries a path, query, or fragment, is refused.
- A pattern is a host, optionally with a scheme and a port. A pattern with no scheme matches `http` and `https`. A pattern with no port matches the default port of the scheme, so `example.com` does not match `example.com:3000`.
- A pattern of the form `*.example.com` matches any subdomain and the base domain.
- A `*` entry allows every origin and turns credentials off. Any other list allows credentials. The boot refuses `*` in production.
- The allowed methods, allowed request headers, exposed response headers, and the preflight `max-age` (one day) come from `request.cors`. A preflight that passes the origin check answers 204.
- The allowed request headers include `sentry-trace` and `baggage`, which a browser client that traces with Sentry sends.
- The exposed response headers include `content-disposition` and `x-response-time`, so a browser client reads the file name of a download and the handling time.
- A new header that your cross-origin browser client sends or reads is a member of `EnumRequestHeader` or `EnumResponseHeader` and is listed in the allowed or exposed list in `src/configs/request.config.ts`.

## Environment protection

`@RequestEnvProtected(...environments)` limits a route to the listed `EnumAppEnvironment` values. `RequestEnvGuard` compares them with `app.env`, and a request in any other environment throws `RequestEnvNotAllowedException`. It answers HTTP 404 with the generic not-found message, which an unknown route also answers. The body carries `statusCode` `50302`, `statusCodeKey` `envNotAllowed`, and the module `request`, where an unknown route carries `statusCode` `404` and the module `http`.

- The decorator throws `RequestEnvProtectedEmptyException` when it is called with no environment, so the boot fails.
- The decorator is available to any route. No route uses it.

## Request timeout

`RequestTimeoutInterceptor` fails a handler that runs longer than `request.timeoutInMs` (30 seconds) with `RequestTimeoutException`, which answers 408.

- `@RequestTimeout('1m')` sets another limit for one handler, in the [ms][ref-ms] format.
- The limit covers the route's interceptors on the way in, the validation pipe, and the handler. It ends when the handler's result reaches the response interceptor, so that interceptor's own work is not counted. The middleware and the guards run before the limit starts.

## Cryptography used

Every use of `node:crypto` in the application goes through the `Helper*` services in `src/common/helper/`, which wrap it. The protocol cryptography runs in libraries:

- `AuthJwtService` signs tokens with `JwtService` of `@nestjs/jwt`, and the Passport strategies verify them against the JWKS.
- `google-auth-library` verifies a Google ID token.
- `otplib` generates and checks authenticator codes.
- `@simplewebauthn/server` builds the passkey options and verifies the passkey responses.

- Access tokens are signed with ES256 (ECDSA with SHA-256), live one hour, and verify against a JWKS ([RFC 7518][ref-rfc-7518], [RFC 7519][ref-rfc-7519]).
- Refresh tokens are signed with ES512 (ECDSA with SHA-512), live 30 days, and verify against a JWKS. The two token kinds have separate keys and algorithms, so a key for one never verifies the other.
- Passwords and backup codes are hashed with argon2id: 19 MiB of memory, 2 passes, 1 lane, a 16-byte salt, and a 32-byte tag.
- Authenticator codes are TOTP with SHA-1, 6 digits, a 30-second period, and one step of drift into the past: a code of the current or the previous step is accepted ([RFC 6238][ref-rfc-6238]).
- Verification tokens, reset tokens, invite tokens, social login nonces, session `jti` values, MFA challenge tokens, and API key credentials are stored as SHA-256 digests.
- A digest compared in application code (the session `jti` and the API key) goes through `HelperHashService.sha256Compare`, which uses `timingSafeEqual`. A verification, reset, invite, or MFA challenge token, or a social login nonce, is found by an equality query on its digest.
- Every generated token, code, and secret draws from `randomBytes` or `randomInt` of `node:crypto`, except two that a library draws itself: the authenticator (TOTP) secret, from `generateSecret` of `otplib`, and the passkey challenge, from the option generators of `@simplewebauthn/server`.
- A value that must be read back is encrypted with AES-256-GCM, described below. A value that is only compared is stored as its digest.
- `MFA_TOTP_ENCRYPTION_SECRET` seals the authenticator (TOTP) secrets. `APP_ENCRYPTION_SECRET` seals everything else that is encrypted: pagination cursors, notification payloads (the recipient email address, mobile number, device tokens, temporary passwords, links, and one-time codes), the push token of an MFA challenge, the social provider token, and the email address of an admin import row.
- An encrypted value gets its own key. `HelperEncryptionService.aes256Encrypt` derives a 32-byte key with HKDF-SHA-256 from the root secret, a random 16-byte salt, and a purpose string. It uses a random 12-byte IV and a 16-byte authentication tag, and it binds a context string as authenticated data.
- The purpose names one use, such as `PaginationCursor`. The context is the owning id, or a fixed string where the value has no owner: a cursor token has none.
- A root secret is 48 random bytes written as 64 base64url characters. `pnpm generate:secret:encryption` creates both.
- A root has no rotation path: a payload names no key, so replacing a root makes what it sealed unreadable.
- Every sensitive datum with its protection level, its form at rest, and its retention is in [Sensitive Data Reference][ref-doc-reference-sensitive-data].
- A sensitive field never reaches a log line or a Sentry payload: `LoggerSensitiveFields` lists the redacted keys, and the Pino `redact` option, `LoggerUtil`, and the scrubbers in `src/instrument.ts` apply the list. See [Redaction][ref-doc-concept-logging-redaction] and [Scrubbing][ref-doc-concept-sentry-scrubbing].

<!-- REFERENCES -->

[ref-rfc-7518]: https://datatracker.ietf.org/doc/html/rfc7518
[ref-rfc-7519]: https://datatracker.ietf.org/doc/html/rfc7519
[ref-rfc-6238]: https://datatracker.ietf.org/doc/html/rfc6238
[ref-ms]: https://github.com/vercel/ms
[ref-doc-request-pipeline]: request-pipeline.md
[ref-doc-reference-middleware]: ../reference/middleware.md
[ref-doc-reference-configuration-request]: ../reference/configuration.md#request
[ref-doc-production]: ../production.md
[ref-doc-dependencies]: dependencies.md
[ref-doc-dependencies-required]: dependencies.md#required-mongodb-and-redis
[ref-doc-error-handling]: error-handling.md
[ref-doc-authentication]: authentication.md
[ref-doc-authorization]: authorization.md
[ref-doc-concept-logging]: logging.md
[ref-doc-concept-logging-redaction]: logging.md#redaction
[ref-doc-concept-sentry]: sentry.md
[ref-doc-concept-sentry-scrubbing]: sentry.md#scrubbing
[ref-doc-reference-sensitive-data]: ../reference/sensitive-data.md
